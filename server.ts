import express from "express";
import { createServer } from "node:http";
import path from "path";
import dotenv from "dotenv";
import { createApiApp, mountProductionStatic } from "./server/app";
import { validateProductionConfig } from "./server/config/productionConfig";
import { db } from "./server/db";
import { notificationService } from "./server/notifications/notificationService";
import { runLifecycleEvaluationSweep } from "./server/routes/lifecycleRoutes";

dotenv.config();

async function startServer() {
  const isProduction = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  const PORT =
    isProduction && !process.env.NGINX_PORT
      ? Number(process.env.PORT) || 3000
      : Number(process.env.DEFAULT_APP_PORT) || 3000;

  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error(`Invalid server PORT configuration: "${process.env.PORT || process.env.DEFAULT_APP_PORT}"`);
  }

  const configReport = validateProductionConfig();
  for (const warning of configReport.warnings) {
    console.warn(`[Keedohub Config Warning] ${warning}`);
  }
  const allowEphemeralPreview = (process.env.ALLOW_EPHEMERAL_JSON_FALLBACK || "").toLowerCase().trim() === "true";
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

  // Initialize the persistence layer before accepting requests.
  // Explicit DB_ENGINE=postgres or configured DATABASE_URL fails fast if unreachable.
  await db.initialize();

  const app = createApiApp();
  const server = createServer(app);
  let vite: import("vite").ViteDevServer | undefined;

  // Vite middleware setup
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server },
        allowedHosts: true,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    mountProductionStatic(app, distPath);
  }

  let lifecycleSweepTimer: NodeJS.Timeout | null = null;
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Keedohub Creative OS server running on http://0.0.0.0:${PORT}`);
    notificationService.startOutboxWorker(30_000);
    lifecycleSweepTimer = setInterval(() => {
      void runLifecycleEvaluationSweep({ triggerRetentionAlerts: true }).catch((err) =>
        console.warn("[LifecycleSweep] Scheduled pass warning:", (err as Error)?.message)
      );
    }, 30 * 60_000);
    lifecycleSweepTimer.unref?.();
  });

  // Graceful shutdown: stop background workers and drain pending DB writes before exiting.
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[Keedohub] ${signal} received — shutting down gracefully…`);
    // Force-exit if graceful shutdown takes too long.
    setTimeout(() => process.exit(1), 15000).unref();
    if (lifecycleSweepTimer) {
      clearInterval(lifecycleSweepTimer);
      lifecycleSweepTimer = null;
    }
    try {
      await vite?.close();
    } catch (err) {
      console.error("[Keedohub] Error during Vite shutdown:", err);
    }
    server.close(async () => {
      try {
        await notificationService.stopOutboxWorker();
        await db.shutdown();
      } catch (err) {
        console.error("[Keedohub] Error during DB shutdown:", err);
      } finally {
        process.exit(0);
      }
    });
    if (typeof (server as any).closeIdleConnections === "function") {
      (server as any).closeIdleConnections();
    }
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

startServer().catch((err) => {
  console.error("[Keedohub] Fatal startup error:", err?.message || err);
  process.exit(1);
});
