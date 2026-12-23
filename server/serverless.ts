import type { Express, NextFunction, Request, Response } from "express";
import dotenv from "dotenv";
import { createApiApp } from "./app";
import { validateProductionConfig } from "./config/productionConfig";
import { db } from "./db";

dotenv.config();

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

let cachedAppPromise: Promise<Express> | null = null;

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
      console.warn(`${levelPrefix} ${msg}`);
    }
    if (mustFail) {
      throw new Error(
        `Production configuration validation failed with ${configReport.errors.length} error(s): ${configReport.errors.join(" | ")}`
      );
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

    // Keep /api/health a pure, lightweight liveness check without Postgres sync queries.
    if (!isHealthEndpoint) {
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

    if (MUTATING_METHODS.has(req.method.toUpperCase())) {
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

        db.flushPersistence()
          .then(() => {
            finishResponse();
          })
          .catch((err: any) => {
            console.error("[Keedohub Serverless] Persistence flush failed:", err?.message || err);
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
    cachedAppPromise = (async () => {
      validateStartupConfig();
      await db.initialize();
      return createApiApp({
        preApiMiddleware: createServerlessPersistenceMiddleware(),
      });
    })().catch((err) => {
      // Clear cached rejection so transient DB cold-start errors can recover on retry.
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

/**
 * Clears the cached serverless Express app (primarily for isolated tests).
 */
export function resetServerlessAppCache(): void {
  cachedAppPromise = null;
}

/**
 * Default Vercel Node Serverless Function handler.
 */
export default async function handler(req: Request, res: Response): Promise<void> {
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
    console.error("[Keedohub Serverless] Handler initialization error:", err?.message || err);
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          error: "Service temporarily unavailable while initializing.",
          code: "SERVERLESS_INIT_FAILED",
        })
      );
    }
  }
}
