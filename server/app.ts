import express, { Request, Response, NextFunction } from "express";
import { apiRouter } from "./routes";

export function createApiApp() {
  const app = express();

  app.disable("x-powered-by");

  // Security headers compatible with embedded preview iframes (intentionally avoids X-Frame-Options: DENY)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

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
