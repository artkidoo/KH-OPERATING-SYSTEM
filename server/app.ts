import compression from "compression";
import crypto from "crypto";
import express, { Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import { apiRouter, resolveOptionalUser } from "./routes";
import { db } from "./db";
import { getAudioStorageReadiness } from "./audio/audioStorage";
import { resolveStoredCoverPath } from "./audio/imageInspector";
import {
  hydrateCampaignMediaIfMissing,
  readCampaignMediaMetadataDurable,
  streamCampaignMediaFromStorage,
  verifyCampaignMediaToken,
} from "./audio/campaignObjectStorage";
import { getObjectStorageSummary } from "./audio/objectStorageClient";
import { evaluateReleaseCampaignAccess } from "./domain/membershipBilling";
import {
  computeSequentialDeliverableProgression,
  renderCampaignVariantPngBufferAsync,
  renderPromoPackMediaBufferAsync,
} from "./domain/releaseCampaignEngine";
import { applyPrepWatermarkToPngBuffer } from "./audio/serverlessImageRenderer";
import { isFullSystemAdmin } from "./security/guards";
import { notificationService } from "./notifications/notificationService";
import { getGeminiProviderSummary } from "./ai/geminiClient";
import { getPaymentProviderStatuses } from "./billing/paymentProviders";
import { resolveTrustProxySetting, validateProductionConfig } from "./config/productionConfig";
import { buildRobotsTxt, buildSitemapXml } from "./seo/seoService";

const SENSITIVE_KEY_RE = /^(authorization|cookie|set-cookie|token|access_token|refresh_token|secret|password|apikey|api_key|x-api-key|x-paystack-signature|verif-hash|stripe-signature|signature|code)$/i;

export function sanitizeRequestPathForLogs(rawUrl: string): string {
  const str = String(rawUrl || "/");
  const qIdx = str.indexOf("?");
  if (qIdx === -1) return str;
  const pathname = str.slice(0, qIdx);
  const rawQuery = str.slice(qIdx + 1);
  if (!rawQuery) return pathname;
  try {
    const params = new URLSearchParams(rawQuery);
    const safePairs: string[] = [];
    for (const [k, v] of params.entries()) {
      if (SENSITIVE_KEY_RE.test(k)) {
        safePairs.push(`${encodeURIComponent(k)}=[redacted]`);
      } else {
        safePairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(v.slice(0, 80))}`);
      }
    }
    return safePairs.length > 0 ? `${pathname}?${safePairs.join("&")}` : pathname;
  } catch {
    return `${pathname}?[redacted]`;
  }
}

export function sanitizeLogContext<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogContext(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = "[redacted]";
    } else if (v && typeof v === "object") {
      out[k] = sanitizeLogContext(v);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function computeIndexInlineScriptHash(): string | null {
  try {
    const candidates = [
      path.resolve(process.cwd(), "dist", "index.html"),
      path.resolve(process.cwd(), "index.html"),
    ];
    for (const indexPath of candidates) {
      if (!fs.existsSync(indexPath)) continue;
      const html = fs.readFileSync(indexPath, "utf8");
      const match = html.match(/<script>([\s\S]*?)<\/script>/);
      if (match?.[1]) {
        const digest = crypto.createHash("sha256").update(match[1], "utf8").digest("base64");
        return `'sha256-${digest}'`;
      }
    }
    return null;
  } catch {
    return null;
  }
}

const INDEX_INLINE_SCRIPT_HASH = computeIndexInlineScriptHash();

const LARGE_MEDIA_ROUTES: RegExp[] = [
  /^\/api\/workspaces\/[^/]+\/assets\/?$/,
  /^\/api\/workspaces\/[^/]+\/releases(?:\/[^/]+)?\/?$/,
  /^\/api\/workspaces\/[^/]+\/releases\/[^/]+\/cover\/?$/,
  /^\/api\/workspaces\/[^/]+\/artist-artwork\/projects\/[^/]+\/references\/?$/,
  /^\/api\/workspaces\/[^/]+\/artist-artwork\/projects\/[^/]+\/(?:export|save-to-library)\/?$/,
  /^\/api\/workspaces\/[^/]+\/studio\/deliverables(?:\/[^/]+)?\/?$/,
  /^\/api\/workspaces\/[^/]+\/revisions\/?$/,
  /^\/api\/admin\/production\/jobs\/[^/]+\/deliverables\/[^/]+\/versions\/?$/,
  /^\/api\/admin\/production\/requests\/[^/]+\/deliver\/?$/,
  /^\/api\/admin\/content-studio\/v2\/workspaces\/[^/]+\/items\/[^/]+\/assets\/upload\/?$/,
];

export interface CreateApiAppOptions {
  preApiMiddleware?: express.RequestHandler;
}

export function createApiApp(options: CreateApiAppOptions = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", resolveTrustProxySetting());
  app.use(
    compression({
      filter: (req, res) => {
        const url = req.originalUrl || req.url || "";
        const accept = String(req.headers.accept || "");
        if (
          url.includes("/notifications/stream") ||
          accept.includes("text/event-stream")
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );

  // Request correlation ID + sanitized API telemetry middleware
  app.use((req: Request, res: Response, next: NextFunction) => {
    const incomingId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"].trim() : "";
    const requestId = /^[a-zA-Z0-9._:-]{4,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
    (req as Request & { requestId?: string }).requestId = requestId;
    res.setHeader("X-Request-Id", requestId);

    const startNs = process.hrtime.bigint();
    const shouldLogHttp =
      req.originalUrl?.startsWith("/api") &&
      (process.env.KEEDOHUB_HTTP_LOGS === "true" ||
        ((process.env.NODE_ENV || "").toLowerCase() !== "test" &&
          !process.env.NODE_TEST_CONTEXT));

    if (shouldLogHttp) {
      res.on("finish", () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
        const statusCode = res.statusCode;
        const level = statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";
        const entry = {
          level,
          type: "http_request",
          requestId,
          method: req.method,
          path: sanitizeRequestPathForLogs(req.originalUrl || req.url),
          statusCode,
          durationMs: Math.round(durationMs * 10) / 10,
        };
        if (level === "error") {
          console.error(JSON.stringify(entry));
        } else if (level === "warn") {
          console.warn(JSON.stringify(entry));
        } else {
          console.log(JSON.stringify(entry));
        }
      });
    }

    next();
  });

  // Security headers compatible with embedded HTTPS preview iframes
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isProd = process.env.NODE_ENV === "production";
    const scriptSrc = isProd
      ? ["'self'", INDEX_INLINE_SCRIPT_HASH, "https://www.googletagmanager.com"].filter(Boolean).join(" ")
      : "'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com";

    const csp = [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      isProd ? "connect-src 'self' https:" : "connect-src 'self' https: wss: ws:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self' https:",
    ].join("; ");

    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

    const isHttps =
      req.secure ||
      req.headers["x-forwarded-proto"] === "https" ||
      process.env.FORCE_HSTS === "true";
    if (isProd && isHttps) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    next();
  });

  const captureRawBody = (req: Request, _res: Response, buf: Buffer) => {
    (req as Request & { rawBody?: Buffer }).rawBody = buf;
  };

  // Scoped binary body parser solely for private Artist release master audio & multi-track uploads
  const PRIVATE_AUDIO_UPLOAD_ROUTE =
    /^\/api\/workspaces\/[^/]+\/releases\/[^/]+\/(?:audio|tracks)(?:\/[^/]+\/audio)?\/?$/;
  const rawAudioParser = express.raw({
    type: (req) => {
      const ct = String(req.headers["content-type"] || "").toLowerCase();
      return ct.startsWith("audio/") || ct.startsWith("application/octet-stream");
    },
    limit: "105mb",
  });
  app.use(PRIVATE_AUDIO_UPLOAD_ROUTE, (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST") {
      return rawAudioParser(req, res, next);
    }
    return next();
  });

  // Scoped binary body parser for direct image uploads on release cover route
  const COVER_UPLOAD_BINARY_ROUTE = /^\/api\/workspaces\/[^/]+\/releases\/[^/]+\/cover\/?$/;
  const rawCoverParser = express.raw({
    type: (req) => {
      const ct = String(req.headers["content-type"] || "").toLowerCase();
      return (
        ct.startsWith("image/png") ||
        ct.startsWith("image/jpeg") ||
        ct.startsWith("image/jpg") ||
        ct.startsWith("image/webp") ||
        ct.startsWith("application/octet-stream")
      );
    },
    limit: "35mb",
  });
  app.use(COVER_UPLOAD_BINARY_ROUTE, (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST") {
      return rawCoverParser(req, res, next);
    }
    return next();
  });

  // Scoped large JSON parser for atomic new release creation carrying master audio + cover artwork
  const ATOMIC_RELEASE_CREATE_ROUTE = /^\/api\/workspaces\/[^/]+\/releases\/create-with-assets\/?$/;
  const atomicReleaseCreateParser = express.json({ limit: "85mb", verify: captureRawBody });
  app.use(ATOMIC_RELEASE_CREATE_ROUTE, (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST") {
      return atomicReleaseCreateParser(req, res, next);
    }
    return next();
  });

  // Scoped higher limit solely for media/asset upload & delivery endpoints
  const largeMediaJsonParser = express.json({ limit: "35mb", verify: captureRawBody });
  app.use(LARGE_MEDIA_ROUTES, (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
      return largeMediaJsonParser(req, res, next);
    }
    return next();
  });

  // Compact default limits for all standard API routes
  app.use(express.json({ limit: "2mb", verify: captureRawBody }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  if (options.preApiMiddleware) {
    app.use("/api", options.preApiMiddleware);
    app.use("/uploads/covers", options.preApiMiddleware);
  }

  // Mount Keedohub Persistent Creative OS REST API
  app.use("/api", apiRouter);

  // Serve stored release cover artwork & rendered MP4 clips safely (PNG/JPEG/WEBP/MP4, nosniff, Range streaming).
  // Protected campaign kit deliverables and promo pack media require either a valid signed ?token=
  // or an authorized admin / owning-workspace session with an unlocked release campaign.
  app.get("/uploads/covers/:fileName", async (req: Request, res: Response) => {
    const fileName = String(req.params.fileName || "");
    const targetUrl = `/uploads/covers/${fileName}`;

    // Identify whether this file belongs to a release's protected campaign kit / promo pack
    let protectedOwner: { workspaceId: string; release: any } | null = null;
    const meta = await readCampaignMediaMetadataDurable(fileName);
    const metaCategory = String(meta?.category || "").toLowerCase();
    const isMetaCampaignMedia =
      metaCategory.includes("campaign") ||
      metaCategory.includes("promo") ||
      metaCategory.includes("motion") ||
      metaCategory.includes("canvas") ||
      metaCategory.includes("reel");

    if (meta?.workspaceId && meta?.releaseId && isMetaCampaignMedia) {
      const rel = db.getReleaseByIdGlobal(meta.releaseId);
      if (rel && rel.workspaceId === meta.workspaceId) {
        protectedOwner = { workspaceId: meta.workspaceId, release: rel };
      }
    }

    if (!protectedOwner) {
      const allReleases = db.getAllReleases();
      for (const rel of allReleases) {
        if (rel.coverUrl === targetUrl) continue; // Plain public release cover art
        const pkg = rel.campaignPackage as any;
        if (!pkg) continue;
        const hitsDeliverable =
          Array.isArray(pkg.deliverables) &&
          pkg.deliverables.some(
            (d: any) =>
              d?.visualPreviewUrl === targetUrl ||
              d?.videoPreviewUrl === targetUrl ||
              (Array.isArray(d?.variants) &&
                d.variants.some((v: any) => v?.previewUrl === targetUrl || v?.url === targetUrl))
          );
        const hitsPromo =
          pkg.promoPack?.contactSheetUrl === targetUrl ||
          (Array.isArray(pkg.promoPack?.posts) &&
            pkg.promoPack.posts.some(
              (p: any) => p?.visualPreviewUrl === targetUrl || p?.videoPreviewUrl === targetUrl
            ));
        if (hitsDeliverable || hitsPromo) {
          protectedOwner = { workspaceId: rel.workspaceId, release: rel };
          break;
        }
      }
    }

    let isAdminRequest = false;
    let tokenWantsWatermark = false;

    if (protectedOwner) {
      const { workspaceId, release } = protectedOwner;
      const access = evaluateReleaseCampaignAccess({ workspaceId, release });
      const rawToken = typeof req.query.token === "string" ? req.query.token.trim() : "";
      let authorized = false;

      if (rawToken) {
        const verified = verifyCampaignMediaToken(rawToken, fileName, workspaceId, release.id);
        const isValidAdminToken = Boolean(
          verified.ok &&
            verified.payload?.a === 1 &&
            verified.payload?.u &&
            (() => {
              const tokenUser = db.getUserById(verified.payload.u);
              return Boolean(
                tokenUser &&
                  ["super_admin", "admin", "support"].includes(String(tokenUser.systemRole || ""))
              );
            })()
        );
        if (verified.ok && (access.unlocked || isValidAdminToken)) {
          authorized = true;
          if (isValidAdminToken) {
            isAdminRequest = true;
          } else if (verified.payload?.wm === 1) {
            tokenWantsWatermark = true;
          }
        }
      }

      if (!authorized) {
        const optUser = resolveOptionalUser(req);
        if (optUser) {
          if (
            isFullSystemAdmin(optUser.systemRole) ||
            ["super_admin", "admin", "support"].includes(String(optUser.systemRole || ""))
          ) {
            authorized = true;
            isAdminRequest = true;
          } else {
            const ws = db.getWorkspaceById(workspaceId);
            const isMember =
              Boolean(ws && ws.ownerId === optUser.id) ||
              Boolean(db.getWorkspaceMember(workspaceId, optUser.id));
            if (isMember && access.unlocked) {
              authorized = true;
            }
          }
        }
      }

      if (!authorized) {
        return res.status(403).json({
          error: access.unlocked
            ? "Unauthorized access to protected campaign media."
            : "This campaign asset is locked until the release campaign is activated.",
          code: access.unlocked ? "CAMPAIGN_MEDIA_UNAUTHORIZED" : "RELEASE_ACTIVATION_REQUIRED",
        });
      }
    }

    const lower = fileName.toLowerCase();
    const mime = lower.endsWith(".mp4")
      ? "video/mp4"
      : lower.endsWith(".png")
      ? "image/png"
      : lower.endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";

    // Resolve matched deliverable + live sequential/daily-pace watermark state for non-admin PNG requests
    let matchedDeliverable: any = undefined;
    let matchedVariantId: string | undefined;
    let shouldWatermark = false;
    let watermarkUnlockDate: string | null = null;
    if (protectedOwner) {
      const pkg = protectedOwner.release?.campaignPackage as any;
      const deliverables: any[] = Array.isArray(pkg?.deliverables) ? pkg.deliverables : [];
      matchedDeliverable = deliverables.find((d) => d?.visualPreviewUrl === targetUrl);
      if (!matchedDeliverable) {
        for (const d of deliverables) {
          const v = Array.isArray(d?.variants)
            ? d.variants.find((item: any) => item?.previewUrl === targetUrl || item?.url === targetUrl)
            : undefined;
          if (v) {
            matchedDeliverable = d;
            matchedVariantId = v.id;
            break;
          }
        }
      }
      if (!isAdminRequest && lower.endsWith(".png")) {
        if (matchedDeliverable && deliverables.length > 0) {
          const eligible =
            pkg?.status === "delivered"
              ? deliverables
              : deliverables.filter((d) => d?.approvalStatus === "approved");
          const progression = computeSequentialDeliverableProgression(eligible);
          const seqMeta = progression.byKey.get(matchedDeliverable.key);
          watermarkUnlockDate = seqMeta?.nextPostEligibleDate || null;
        }
        shouldWatermark = tokenWantsWatermark;
      }
    }

    const cacheControl = shouldWatermark
      ? "private, no-store"
      : protectedOwner
      ? "private, max-age=300"
      : "private, max-age=86400, immutable";

    if (!shouldWatermark) {
      const streamed = await streamCampaignMediaFromStorage(req, res, fileName, {
        contentType: mime,
        cacheControl,
      });
      if (streamed) {
        return;
      }
    }

    const sendPngBuffer = async (cleanPngBuffer: Buffer) => {
      const outBuffer = shouldWatermark
        ? await applyPrepWatermarkToPngBuffer(cleanPngBuffer, {
            unlockDate: watermarkUnlockDate,
          })
        : cleanPngBuffer;
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", cacheControl);
      return res.send(outBuffer);
    };

    let resolved = resolveStoredCoverPath(fileName);
    if (!resolved || !fs.existsSync(resolved)) {
      resolved = await hydrateCampaignMediaIfMissing(fileName);
    }
    if ((!resolved || !fs.existsSync(resolved)) && protectedOwner && lower.endsWith(".png")) {
      const rel = protectedOwner.release;
      if (matchedDeliverable) {
        try {
          const rendered = await renderCampaignVariantPngBufferAsync({
            release: rel,
            deliverable: matchedDeliverable,
            variantId: matchedVariantId,
          });
          if (rendered?.buffer?.length > 0) {
            const targetPath = resolveStoredCoverPath(fileName);
            if (targetPath) {
              const dir = path.dirname(targetPath);
              const safeBase = path.basename(targetPath);
              try {
                fs.mkdirSync(dir, { recursive: true });
                const tmpPath = path.join(dir, `.${safeBase}.${process.pid}.${Date.now()}.tmp`);
                fs.writeFileSync(tmpPath, rendered.buffer);
                fs.renameSync(tmpPath, targetPath);
              } catch {
                /* still serve buffer even if disk cache write fails */
              }
            }
            return await sendPngBuffer(rendered.buffer);
          }
        } catch (err) {
          console.warn("[CampaignMedia] Self-heal render failed:", fileName, (err as any)?.message || err);
        }
      } else {
        try {
          const promoBuffer = await renderPromoPackMediaBufferAsync({
            release: rel,
            targetUrl,
          });
          if (promoBuffer && promoBuffer.length > 0) {
            const targetPath = resolveStoredCoverPath(fileName);
            if (targetPath) {
              const dir = path.dirname(targetPath);
              const safeBase = path.basename(targetPath);
              try {
                fs.mkdirSync(dir, { recursive: true });
                const tmpPath = path.join(dir, `.${safeBase}.${process.pid}.${Date.now()}.tmp`);
                fs.writeFileSync(tmpPath, promoBuffer);
                fs.renameSync(tmpPath, targetPath);
              } catch {
                /* still serve buffer even if disk cache write fails */
              }
            }
            return await sendPngBuffer(promoBuffer);
          }
        } catch (err) {
          console.warn("[CampaignMedia] Promo pack self-heal failed:", fileName, (err as any)?.message || err);
        }
      }
    }
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).end();
    }
    if (shouldWatermark && lower.endsWith(".png")) {
      const cleanBuf = fs.readFileSync(resolved);
      return await sendPngBuffer(cleanBuf);
    }
    res.setHeader("Content-Type", mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", cacheControl);
    res.setHeader("Accept-Ranges", "bytes");

    const rangeHeader = req.headers.range;
    if (rangeHeader && lower.endsWith(".mp4")) {
      const stat = fs.statSync(resolved);
      const total = stat.size;
      const match = /^bytes=(\d+)-(\d*)$/.exec(String(rangeHeader).trim());
      if (!match) {
        res.setHeader("Content-Range", `bytes */${total}`);
        return res.status(416).end();
      }
      const start = Math.min(total - 1, Math.max(0, Number(match[1])));
      const end = match[2] ? Math.min(total - 1, Math.max(start, Number(match[2]))) : total - 1;
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
      res.setHeader("Content-Length", String(chunkSize));
      const stream = fs.createReadStream(resolved, { start, end });
      return stream.pipe(res);
    }

    return res.sendFile(resolved);
  });

  // SEO & Discoverability dynamic endpoints
  app.get("/robots.txt", (req: Request, res: Response) => {
    const origin = `${req.protocol}://${req.get("host") || "keedohub.com.ng"}`;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(buildRobotsTxt(origin));
  });

  app.get("/sitemap.xml", (req: Request, res: Response) => {
    const origin = `${req.protocol}://${req.get("host") || "keedohub.com.ng"}`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.send(buildSitemapXml(origin));
  });

  // Liveness health check endpoint (always 200 while Express process is healthy)
  app.get("/api/health", (req: Request, res: Response) => {
    res.json({
      status: "online",
      version: "3.0.0",
      system: "Keedohub Creative OS",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      requestId: (req as Request & { requestId?: string }).requestId,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Deep readiness check (essential dependencies vs optional providers — zero secrets/paths)
  app.get("/api/ready", async (req: Request, res: Response) => {
    try {
      const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
      const persistence = await db.getPersistenceHealth();
      const audio = getAudioStorageReadiness();
      const emailHealth = notificationService.getAdminHealth();
      const ai = getGeminiProviderSummary();
      const billing = getPaymentProviderStatuses().map((p) => ({
        provider: p.provider,
        configured: p.configured,
        webhookConfigured: p.webhookConfigured,
        mode: p.mode,
      }));

      const configReport = validateProductionConfig();
      const durablePersistenceOk = !isProd || persistence.engine === "postgres";
      const durableAudioSecretOk = !isProd || audio.configuredSecret;
      const ready = Boolean(
        persistence.ok &&
        audio.ok &&
        audio.writable &&
        durablePersistenceOk &&
        durableAudioSecretOk
      );

      return res.status(ready ? 200 : 503).json({
        status: ready ? "ready" : "degraded",
        timestamp: new Date().toISOString(),
        requestId: (req as Request & { requestId?: string }).requestId,
        checks: {
          productionRequirements: {
            enforced: isProd,
            durablePersistence: persistence.engine === "postgres",
            durableSigningSecret: audio.configuredSecret,
            appBaseUrlValid: configReport.summary.appBaseUrlValid,
            strictValidationReady: configReport.strictProductionReady,
          },
          persistence: {
            ok: persistence.ok,
            engine: persistence.engine,
            latencyMs: persistence.latencyMs,
            counts: persistence.counts,
          },
          audioStorage: {
            ok: audio.ok,
            writable: audio.writable,
            durableSigningSecret: audio.configuredSecret,
            driver: audio.driver,
            provider: audio.provider,
          },
          objectStorage: getObjectStorageSummary(),
          emailDelivery: {
            readiness: emailHealth.providerReadiness,
            activeProvider: emailHealth.activeProvider,
            workerActive: emailHealth.workerActive,
            outbox: emailHealth.stats,
          },
          ai,
          billing,
        },
      });
    } catch {
      return res.status(503).json({
        status: "degraded",
        timestamp: new Date().toISOString(),
        requestId: (req as Request & { requestId?: string }).requestId,
        error: "Readiness check failed",
      });
    }
  });

  // Return structured JSON 404 for unknown /api/* endpoints rather than SPA HTML
  app.use("/api", (req: Request, res: Response) => {
    return res.status(404).json({
      error: "API endpoint not found",
      requestId: (req as Request & { requestId?: string }).requestId,
    });
  });

  // Global JSON error handler — handles malformed JSON cleanly and never leaks stack traces
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const requestId = (req as Request & { requestId?: string }).requestId;
    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      return res.status(400).json({ error: "Invalid JSON payload", requestId });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request payload exceeds size limit", requestId });
    }
    console.error("[Keedohub API Error]", { requestId, name: err?.name || "UnhandledError" });
    return res.status(500).json({ error: "Internal server error", requestId });
  });

  return app;
}

const BLOCKED_STATIC_PATHS_RE = /(^|\/)(server\.cjs(\.map)?|\.[^/]+)$/i;

/**
 * Mounts compiled Vite static assets and SPA fallback safely in production.
 * Explicitly blocks bundled server code (`dist/server.cjs`), sourcemaps (`*.map`),
 * and dotfiles so server build artifacts colocated in `dist/` are never exposed.
 */
export function mountProductionStatic(app: express.Express, distPath: string): void {
  const indexHtmlPath = path.join(distPath, "index.html");

  app.use((req: Request, res: Response, next: NextFunction) => {
    let decodedPath = req.path || "/";
    try {
      decodedPath = decodeURIComponent(decodedPath);
    } catch {
      return res.status(400).end();
    }
    const normalized = decodedPath.replace(/\\/g, "/");
    if (
      BLOCKED_STATIC_PATHS_RE.test(normalized) ||
      normalized.toLowerCase().endsWith(".map")
    ) {
      return res.status(404).end();
    }
    return next();
  });

  app.use(
    express.static(distPath, {
      dotfiles: "ignore",
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(`${path.sep}index.html`)) {
          res.setHeader("Cache-Control", "no-cache");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    })
  );

  app.get("*", (req: Request, res: Response, next: NextFunction) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) {
      return next();
    }
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(indexHtmlPath);
  });
}
