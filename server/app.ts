import crypto from "crypto";
import express, { Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import { apiRouter } from "./routes";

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
  /^\/api\/workspaces\/[^/]+\/studio\/deliverables(?:\/[^/]+)?\/?$/,
  /^\/api\/workspaces\/[^/]+\/revisions\/?$/,
  /^\/api\/admin\/production\/jobs\/[^/]+\/deliverables\/[^/]+\/versions\/?$/,
  /^\/api\/admin\/production\/requests\/[^/]+\/deliver\/?$/,
];

export function createApiApp() {
  const app = express();

  app.disable("x-powered-by");

  // Security headers compatible with embedded HTTPS preview iframes
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isProd = process.env.NODE_ENV === "production";
    const scriptSrc = isProd
      ? ["'self'", INDEX_INLINE_SCRIPT_HASH].filter(Boolean).join(" ")
      : "'self' 'unsafe-inline' 'unsafe-eval'";

    const csp = [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      "connect-src 'self' https:",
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

  // Scoped binary body parser solely for private Artist release master audio upload
  const PRIVATE_AUDIO_UPLOAD_ROUTE = /^\/api\/workspaces\/[^/]+\/releases\/[^/]+\/audio\/?$/;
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

  // Mount Keedohub Persistent Creative OS REST API
  app.use("/api", apiRouter);

  // Health check endpoint
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "online",
      version: "3.0.0",
      system: "Keedohub Creative OS",
      timestamp: new Date().toISOString(),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Global JSON error handler — handles malformed JSON cleanly and never leaks stack traces
  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      return res.status(400).json({ error: "Invalid JSON payload" });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request payload exceeds size limit" });
    }
    console.error("[Keedohub API Error]", err?.name || "UnhandledError");
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
