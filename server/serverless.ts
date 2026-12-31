import crypto from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import dotenv from "dotenv";
import { createApiApp } from "./app";
import { validateProductionConfig } from "./config/productionConfig";
import { db } from "./db";
import {
  attachInitDiagnostic,
  buildInitDiagnostic,
  readAttachedInitDiagnostic,
  sanitizeDiagnosticMessage,
  type InitDiagnostic,
  type InitStage,
} from "./db/initDiagnostics";

dotenv.config();

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const SERVERLESS_FLUSH_TIMEOUT_MS = 20_000;
const COLD_START_FRESHNESS_MS = 500;

let cachedAppPromise: Promise<Express> | null = null;
let lastColdStartCompletedAt = 0;
let lastInitDiagnostic: InitDiagnostic | null = null;

function validateStartupConfig(): void {
  const isProduction = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  const allowEphemeralPreview =
    (process.env.ALLOW_EPHEMERAL_JSON_FALLBACK || "").toLowerCase().trim() === "true";
  const configReport = validateProductionConfig();

  for (const warning of configReport.warnings) {
    console.warn(`[Keedohub Config Warning] ${warning}`);
  }

  if (configReport.errors.length > 0) {
    const mustFail =
      configReport.strictValidationEnabled || (isProduction && !allowEphemeralPreview);
    const levelPrefix = mustFail ? "[Keedohub Config Error]" : "[Keedohub Config Notice]";
    for (const msg of configReport.errors) {
      console.warn(`${levelPrefix} ${sanitizeDiagnosticMessage(msg, 240)}`);
    }
    if (mustFail) {
      const sanitizedErrors = configReport.errors.map((m) => sanitizeDiagnosticMessage(m, 160));
      const err = new Error(
        `Production configuration validation failed with ${configReport.errors.length} error(s): ${sanitizedErrors.join(" | ")}`
      );
      (err as any).__khInitStage = "config_validation";
      (err as any).__khDbConnected = false;
      throw err;
    }
  }
}

/**
 * Ensures each warm serverless request sees commits written by concurrent
 * invocations and durably flushes any mutated state before the response closes
 * (preventing Vercel from freezing pending background writes).
 */
function isPathMatch(req: Request, targetPath: string): boolean {
  const rawUrl = String(req.originalUrl || req.url || "");
  const pathname = rawUrl.split("?")[0] || "/";
  return pathname === targetPath || (req.baseUrl === "/api" && req.path === targetPath.slice(4));
}

function createServerlessPersistenceMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const isHealthEndpoint = isPathMatch(req, "/api/health");
    const isReadyEndpoint = isPathMatch(req, "/api/ready");
    const isMutating = MUTATING_METHODS.has(req.method.toUpperCase());

    // Keep /api/health a pure, lightweight liveness check without Postgres sync queries.
    // Skip redundant sync query for non-mutating requests immediately following a cold-start load.
    const justColdStarted =
      !isMutating &&
      lastColdStartCompletedAt > 0 &&
      Date.now() - lastColdStartCompletedAt < COLD_START_FRESHNESS_MS;

    if (!isHealthEndpoint && !justColdStarted) {
      try {
        await db.syncFromStoreIfStale();
      } catch (err: any) {
        console.error("[Keedohub Serverless] Store freshness sync failed:", err?.name || "SyncError");
        // Let /api/ready run its own dependency probe so it reports structured degraded status.
        if (!isReadyEndpoint) {
          return res.status(503).json({
            error: "Database temporarily unavailable; please retry shortly.",
            code: "DB_REFRESH_FAILED",
            requestId: (req as Request & { requestId?: string }).requestId,
          });
        }
      }
    }

    if (isMutating) {
      const originalEnd = res.end.bind(res);
      let flushDone = false;

      (res as any).end = function (chunk?: any, encoding?: any, cb?: any) {
        if (flushDone) {
          return originalEnd(chunk, encoding, cb);
        }
        flushDone = true;

        const finishResponse = () => {
          return originalEnd(chunk, encoding, cb);
        };

        if (!db.hasPendingWrites()) {
          return finishResponse();
        }

        let settled = false;
        const flushTimer = setTimeout(() => {
          if (settled) return;
          settled = true;
          console.error("[Keedohub Serverless] Persistence flush timed out");
          if (!res.headersSent) {
            res.statusCode = 503;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            return originalEnd(
              JSON.stringify({
                error: "Database write timed out; please retry safely.",
                code: "PERSISTENCE_WRITE_TIMEOUT",
                requestId: (req as Request & { requestId?: string }).requestId,
              })
            );
          }
          return finishResponse();
        }, SERVERLESS_FLUSH_TIMEOUT_MS);
        flushTimer.unref?.();

        db.flushPersistence()
          .then(() => {
            if (settled) return;
            settled = true;
            clearTimeout(flushTimer);
            finishResponse();
          })
          .catch((err: any) => {
            if (settled) return;
            settled = true;
            clearTimeout(flushTimer);
            console.error(
              "[Keedohub Serverless] Persistence flush failed:",
              sanitizeDiagnosticMessage(err?.message || err)
            );
            if (!res.headersSent) {
              res.statusCode = 503;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              return originalEnd(
                JSON.stringify({
                  error: "Persistence write failed; please retry shortly.",
                  code: "PERSISTENCE_WRITE_FAILED",
                  requestId: (req as Request & { requestId?: string }).requestId,
                })
              );
            }
            return finishResponse();
          });
        return res;
      };
    }

    return next();
  };
}

/**
 * Builds and caches the Express application for serverless execution.
 * - Never calls app.listen().
 * - Never starts background outbox workers or permanent setInterval timers.
 * - Retries initialization on the next request if a cold-start initialization fails.
 */
export async function getServerlessApp(): Promise<Express> {
  if (!cachedAppPromise) {
    const initStartedAt = Date.now();
    let currentStage: InitStage = "config_validation";
    cachedAppPromise = (async () => {
      currentStage = "config_validation";
      validateStartupConfig();
      currentStage = "store_init";
      await db.initialize();
      lastColdStartCompletedAt = Date.now();
      currentStage = "express_app_init";
      const app = createApiApp({
        preApiMiddleware: createServerlessPersistenceMiddleware(),
      });
      lastInitDiagnostic = null;
      console.log(
        JSON.stringify({
          level: "info",
          type: "serverless_init",
          ok: true,
          durationMs: Date.now() - initStartedAt,
        })
      );
      return app;
    })().catch((err) => {
      const existing = readAttachedInitDiagnostic(err);
      const diag =
        existing ||
        buildInitDiagnostic(currentStage, err, {
          durationMs: Date.now() - initStartedAt,
          dbConnected: false,
        });
      lastInitDiagnostic = diag;
      console.error(
        JSON.stringify({
          level: "error",
          type: "serverless_init",
          ok: false,
          ...diag,
        })
      );
      // Clear cached rejection so transient DB cold-start errors can recover on retry.
      cachedAppPromise = null;
      lastColdStartCompletedAt = 0;
      throw attachInitDiagnostic(err, diag);
    });
  }
  return cachedAppPromise;
}

/**
 * Returns the latest sanitized serverless initialization failure diagnostic (or null when healthy).
 */
export function getLastServerlessInitDiagnostic(): InitDiagnostic | null {
  return lastInitDiagnostic;
}

/**
 * Clears the cached serverless Express app (primarily for isolated tests).
 */
export function resetServerlessAppCache(): void {
  cachedAppPromise = null;
  lastColdStartCompletedAt = 0;
  lastInitDiagnostic = null;
}

/**
 * Default Vercel Node Serverless Function handler.
 */
export default async function handler(req: Request, res: Response): Promise<void> {
  const incomingId =
    typeof req.headers?.["x-request-id"] === "string"
      ? req.headers["x-request-id"].trim()
      : "";
  const requestId = /^[a-zA-Z0-9._:-]{4,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
  const isHealth = isPathMatch(req, "/api/health");
  const isReady = isPathMatch(req, "/api/ready");

  try {
    const app = await getServerlessApp();
    await new Promise<void>((resolve, reject) => {
      res.once("finish", resolve);
      res.once("close", resolve);
      app(req, res, (err: any) => {
        if (err) reject(err);
        else resolve();
      });
    });
  } catch (err: any) {
    const diag =
      readAttachedInitDiagnostic(err) ||
      lastInitDiagnostic ||
      buildInitDiagnostic("unknown", err, { durationMs: 0, dbConnected: false });

    console.error(
      JSON.stringify({
        level: "error",
        type: "serverless_handler_init_failed",
        requestId,
        stage: diag.stage,
        category: diag.category,
        errorName: diag.errorName,
        ...(diag.pgCode ? { pgCode: diag.pgCode } : {}),
        ...(diag.missingRelation ? { missingRelation: diag.missingRelation } : {}),
        dbConnected: diag.dbConnected,
        retryable: diag.retryable,
        durationMs: diag.durationMs,
        sanitizedMessage: diag.sanitizedMessage,
      })
    );

    if (!res.headersSent) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("X-Request-Id", requestId);
      if (isHealth) {
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            status: "online",
            initialized: false,
            degraded: true,
            requestId,
            init: {
              stage: diag.stage,
              category: diag.category,
              retryable: diag.retryable,
            },
          })
        );
        return;
      }
      res.statusCode = 503;
      if (isReady) {
        res.end(
          JSON.stringify({
            status: "degraded",
            initialized: false,
            code: "SERVERLESS_INIT_FAILED",
            requestId,
            init: {
              stage: diag.stage,
              category: diag.category,
              errorName: diag.errorName,
              ...(diag.pgCode ? { pgCode: diag.pgCode } : {}),
              ...(diag.missingRelation ? { missingRelation: diag.missingRelation } : {}),
              dbConnected: diag.dbConnected,
              retryable: diag.retryable,
              durationMs: diag.durationMs,
            },
          })
        );
        return;
      }
      res.end(
        JSON.stringify({
          error: "Service temporarily unavailable while initializing.",
          code: "SERVERLESS_INIT_FAILED",
          stage: diag.stage,
          category: diag.category,
          retryable: diag.retryable,
          requestId,
        })
      );
    }
  }
}
