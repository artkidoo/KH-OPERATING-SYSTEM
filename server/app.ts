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
  extractSafeFileName,
  hydrateCampaignMediaIfMissing,
  isReleaseCoverPubliclyEligible,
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
import { generateThumbnailDerivative, parseThumbnailVariant } from "./audio/thumbnailService";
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

function computeIndexInlineScriptHashes(): string[] {
  try {
    const candidates = [
      path.resolve(process.cwd(), "dist", "index.html"),
      path.resolve(process.cwd(), "index.html"),
    ];
    for (const indexPath of candidates) {
      if (!fs.existsSync(indexPath)) continue;
      const html = fs.readFileSync(indexPath, "utf8");
      const hashes: string[] = [];
      for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
        if (match[1]) {
          const digest = crypto.createHash("sha256").update(match[1], "utf8").digest("base64");
          hashes.push(`'sha256-${digest}'`);
        }
      }
      if (hashes.length > 0) return hashes;
    }
    return [];
  } catch {
    return [];
  }
}

const INDEX_INLINE_SCRIPT_HASHES = computeIndexInlineScriptHashes();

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
      ? [
          "'self'",
          ...INDEX_INLINE_SCRIPT_HASHES,
          "https://www.googletagmanager.com",
          "https://js-cdn.music.apple.com",
        ]
          .filter(Boolean)
          .join(" ")
      : "'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://js-cdn.music.apple.com";

    const csp = [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      "frame-src 'self' https://authorize.music.apple.com https://idmsa.apple.com",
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

  // Scoped 15mb JSON parser for unified 8 MB reference image uploads (base64 expands ~1.33x to ~10.7 MB)
  const REFERENCE_IMAGE_UPLOAD_ROUTES: RegExp[] = [
    /^\/api\/workspaces\/[^/]+\/intelligence\/cover-art-brain\/request\/?$/,
    /^\/api\/admin\/ai-intelligence\/cover-art-brain\/generate-concept\/?$/,
    /^\/api\/admin\/artwork-brain\/references\/upload\/?$/,
    /^\/api\/admin\/artist-artwork\/projects\/[^/]+\/references\/?$/,
  ];
  const referenceImageJsonParser = express.json({ limit: "15mb", verify: captureRawBody });
  app.use(REFERENCE_IMAGE_UPLOAD_ROUTES, (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST") {
      return referenceImageJsonParser(req, res, next);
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
  // Fail-closed security boundary:
  //   1. Only explicitly public, released, approved artist release covers are served unauthenticated.
  //   2. Campaign kit deliverables, promo pack media, motion clips, draft/unreleased/private covers, and
  //      workspace-owned internal assets require either a valid expiring signed ?token= or an authorized
  //      owning-workspace session / full system admin (super_admin or admin — never support).
  //   3. Orphaned, unmatched, missing-ownership, or stale-metadata files always default to 403 deny.
  app.get("/uploads/covers/:fileName", async (req: Request, res: Response) => {
    const rawOriginalPath = String(req.originalUrl || "").split("?")[0];
    if (
      rawOriginalPath.includes("..") ||
      rawOriginalPath.includes("\\") ||
      rawOriginalPath.includes("\0") ||
      /%2e|%2f|%5c|%00/i.test(rawOriginalPath)
    ) {
      return res.status(400).json({ error: "Invalid media path.", code: "INVALID_MEDIA_PATH" });
    }

    const rawFileName = String(req.params.fileName || "");
    const safeFileName = extractSafeFileName(rawFileName);
    if (!safeFileName) {
      return res.status(400).json({ error: "Invalid media path.", code: "INVALID_MEDIA_PATH" });
    }

    const stripQuery = (u: unknown): string =>
      typeof u === "string" ? u.trim().split("?")[0].split("#")[0] : "";

    const fileName = safeFileName;
    const targetUrl = `/uploads/covers/${fileName}`;

    const isAuthorizedFullAdminToken = (verified: { ok: boolean; payload?: { a?: 1; u?: string } }): boolean => {
      if (!verified.ok || verified.payload?.a !== 1 || !verified.payload?.u) return false;
      const tokenUser = db.getUserById(verified.payload.u);
      return Boolean(tokenUser && isFullSystemAdmin(tokenUser.systemRole));
    };

    const isWorkspaceMemberOrOwner = (userId: string, workspaceId: string): boolean => {
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws || ws.status === "suspended" || ws.status === "archived") return false;
      return ws.ownerId === userId || Boolean(db.getWorkspaceMember(workspaceId, userId));
    };

    const meta = await readCampaignMediaMetadataDurable(fileName);
    const metaRelease = meta?.releaseId ? db.getReleaseByIdGlobal(meta.releaseId) : undefined;
    const isStaleMeta = Boolean(
      meta?.releaseId &&
        (!metaRelease || (meta.workspaceId && metaRelease.workspaceId !== meta.workspaceId))
    );

    const allReleases = db.getAllReleases();

    // 1. Live lookup for protected campaign kit / promo pack / motion deliverable ownership
    let protectedOwner: { workspaceId: string; release: any } | null = null;
    for (const rel of allReleases) {
      const pkg = rel.campaignPackage as any;
      if (!pkg) continue;
      const hitsDeliverable =
        Array.isArray(pkg.deliverables) &&
        pkg.deliverables.some(
          (d: any) =>
            stripQuery(d?.visualPreviewUrl) === targetUrl ||
            stripQuery(d?.videoPreviewUrl) === targetUrl ||
            (Array.isArray(d?.variants) &&
              d.variants.some(
                (v: any) => stripQuery(v?.previewUrl) === targetUrl || stripQuery(v?.url) === targetUrl
              ))
        );
      const hitsPromo =
        stripQuery(pkg.promoPack?.contactSheetUrl) === targetUrl ||
        (Array.isArray(pkg.promoPack?.posts) &&
          pkg.promoPack.posts.some(
            (p: any) =>
              stripQuery(p?.visualPreviewUrl) === targetUrl || stripQuery(p?.videoPreviewUrl) === targetUrl
          ));
      if (hitsDeliverable || hitsPromo) {
        protectedOwner = { workspaceId: rel.workspaceId, release: rel };
        break;
      }
    }

    // Fallback to non-stale release metadata for any non-cover file (covers deliverable/campaign/promo/motion/unknown/missing categories)
    if (!protectedOwner && !isStaleMeta && meta?.workspaceId && metaRelease && metaRelease.workspaceId === meta.workspaceId) {
      if (stripQuery(metaRelease.coverUrl) !== targetUrl) {
        protectedOwner = { workspaceId: meta.workspaceId, release: metaRelease };
      }
    }

    let isAdminRequest = false;
    let isPublicCover = false;
    let tokenWantsWatermark = false;

    if (protectedOwner) {
      const { workspaceId, release } = protectedOwner;
      const access = evaluateReleaseCampaignAccess({ workspaceId, release });
      const rawToken = typeof req.query.token === "string" ? req.query.token.trim() : "";
      let authorized = false;

      if (rawToken) {
        const verified = verifyCampaignMediaToken(rawToken, fileName, workspaceId, release.id);
        const isValidAdminToken = isAuthorizedFullAdminToken(verified);
        if (verified.ok && (access.unlocked || isValidAdminToken) && (verified.payload?.a !== 1 || isValidAdminToken)) {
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
          if (isFullSystemAdmin(optUser.systemRole)) {
            authorized = true;
            isAdminRequest = true;
          } else if (isWorkspaceMemberOrOwner(optUser.id, workspaceId) && access.unlocked) {
            authorized = true;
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
    } else {
      // Stale or inconsistent metadata never grants public or fallback access
      if (isStaleMeta) {
        return res.status(403).json({
          error: "Access denied for stale or inconsistent media metadata.",
          code: "STALE_MEDIA_METADATA",
        });
      }

      // 2. Check live release cover ownership (never assume matching coverUrl alone means public!)
      const matchingCoverReleases = allReleases.filter((rel) => {
        if (stripQuery(rel.coverUrl) !== targetUrl) return false;
        if (meta?.workspaceId && meta.workspaceId !== rel.workspaceId) return false;
        if (meta?.releaseId && meta.releaseId !== rel.id) return false;
        return true;
      });

      if (matchingCoverReleases.length > 0) {
        const publicMatch = matchingCoverReleases.find((rel) =>
          isReleaseCoverPubliclyEligible(rel, db.getWorkspaceById(rel.workspaceId))
        );
        if (publicMatch) {
          isPublicCover = true;
        } else {
          // Draft, unreleased, scheduled, cancelled, archived, private, unapproved, or suspended-workspace cover
          const rawToken = typeof req.query.token === "string" ? req.query.token.trim() : "";
          let authorized = false;

          if (rawToken) {
            for (const rel of matchingCoverReleases) {
              const verified = verifyCampaignMediaToken(rawToken, fileName, rel.workspaceId, rel.id);
              if (!verified.ok) continue;
              if (verified.payload?.a === 1) {
                if (isAuthorizedFullAdminToken(verified)) {
                  authorized = true;
                  isAdminRequest = true;
                  break;
                }
              } else {
                authorized = true;
                break;
              }
            }
          }

          if (!authorized) {
            const optUser = resolveOptionalUser(req);
            if (optUser) {
              if (isFullSystemAdmin(optUser.systemRole)) {
                authorized = true;
                isAdminRequest = true;
              } else if (matchingCoverReleases.some((rel) => isWorkspaceMemberOrOwner(optUser.id, rel.workspaceId))) {
                authorized = true;
              }
            }
          }

          if (!authorized) {
            return res.status(403).json({
              error: "This release artwork is private and requires authorization.",
              code: "PRIVATE_COVER_UNAUTHORIZED",
            });
          }
        }
      } else {
        // 3. Check live workspace-owned asset record (e.g., replaced cover / library visual)
        const matchingAssets = db
          .getAllAssetsAdmin()
          .filter(
            (a) =>
              (stripQuery(a.url) === targetUrl || a.storageKey === fileName) &&
              (!meta?.workspaceId || a.workspaceId === meta.workspaceId)
          );

        if (matchingAssets.length > 0) {
          const rawToken = typeof req.query.token === "string" ? req.query.token.trim() : "";
          let authorized = false;

          if (rawToken) {
            for (const asset of matchingAssets) {
              const scopeReleaseId = asset.releaseId || meta?.releaseId || asset.id;
              const verified = verifyCampaignMediaToken(rawToken, fileName, asset.workspaceId, scopeReleaseId);
              if (!verified.ok) continue;
              if (verified.payload?.a === 1) {
                if (isAuthorizedFullAdminToken(verified)) {
                  authorized = true;
                  isAdminRequest = true;
                  break;
                }
              } else {
                authorized = true;
                break;
              }
            }
          }

          if (!authorized) {
            const optUser = resolveOptionalUser(req);
            if (optUser) {
              if (isFullSystemAdmin(optUser.systemRole)) {
                authorized = true;
                isAdminRequest = true;
              } else if (matchingAssets.some((a) => isWorkspaceMemberOrOwner(optUser.id, a.workspaceId))) {
                authorized = true;
              }
            }
          }

          if (!authorized) {
            return res.status(403).json({
              error: "Unauthorized access to private artwork.",
              code: "PRIVATE_ARTWORK_UNAUTHORIZED",
            });
          }
        } else {
          // 4. Default deny: orphaned, unmatched, or missing-ownership file
          return res.status(403).json({
            error: "Access denied for unmatched or orphaned media.",
            code: "MEDIA_ACCESS_DENIED",
          });
        }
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
      matchedDeliverable = deliverables.find((d) => stripQuery(d?.visualPreviewUrl) === targetUrl);
      if (!matchedDeliverable) {
        for (const d of deliverables) {
          const v = Array.isArray(d?.variants)
            ? d.variants.find(
                (item: any) => stripQuery(item?.previewUrl) === targetUrl || stripQuery(item?.url) === targetUrl
              )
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

    const thumbVariant = parseThumbnailVariant(req.query as Record<string, unknown>);
    const canDeriveThumb = Boolean(
      thumbVariant &&
        !shouldWatermark &&
        /^image\/(png|jpeg|jpg|webp)$/i.test(mime)
    );

    const cacheControl = shouldWatermark
      ? "private, no-store"
      : isPublicCover
      ? "public, max-age=300"
      : "private, max-age=300";

    const sendMaybeThumb = async (sourceBuf: Buffer, sourceMime: string) => {
      if (canDeriveThumb && thumbVariant) {
        const derived = await generateThumbnailDerivative({
          sourceBuffer: sourceBuf,
          sourceMimeType: sourceMime,
          cacheKey: `cover:${fileName}`,
          variant: thumbVariant,
        });
        res.setHeader("Content-Type", derived.mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader(
          "Cache-Control",
          isPublicCover ? "public, max-age=86400, immutable" : "private, max-age=300"
        );
        res.setHeader("X-KH-Image-Variant", thumbVariant);
        res.setHeader("X-KH-Thumb-Derived", String(derived.isDerivative));
        return res.send(derived.buffer);
      }
      res.setHeader("Content-Type", sourceMime);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", cacheControl);
      return res.send(sourceBuf);
    };

    if (!shouldWatermark && !canDeriveThumb) {
      const streamed = await streamCampaignMediaFromStorage(req, res, fileName, {
        contentType: mime,
        cacheControl,
      });
      if (streamed) {
        return;
      }
    }

    const sendPngBuffer = async (cleanPngBuffer: Buffer) => {
      if (shouldWatermark) {
        const outBuffer = await applyPrepWatermarkToPngBuffer(cleanPngBuffer, {
          unlockDate: watermarkUnlockDate,
        });
        res.setHeader("Content-Type", "image/png");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");
        return res.send(outBuffer);
      }
      return sendMaybeThumb(cleanPngBuffer, "image/png");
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
    if (canDeriveThumb && thumbVariant) {
      const sourceBuf = fs.readFileSync(resolved);
      return await sendMaybeThumb(sourceBuf, mime);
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

  // Catch any malformed or multi-segment path under /uploads/covers so it never falls through to SPA HTML
  app.use("/uploads/covers", (_req: Request, res: Response) => {
    return res.status(400).json({ error: "Invalid media path.", code: "INVALID_MEDIA_PATH" });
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
            mode: emailHealth.mode,
            isTestMode: emailHealth.isTestMode,
            fromAddressConfigured: emailHealth.fromAddressConfigured,
            appBaseUrlConfigured: emailHealth.appBaseUrlConfigured,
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
