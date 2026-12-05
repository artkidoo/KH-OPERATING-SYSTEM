import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createApiApp } from "./server/app";
import { db } from "./server/db";
import { notificationService } from "./server/notifications/notificationService";

dotenv.config();

async function startServer() {
  const isProduction = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  const PORT =
    isProduction && !process.env.NGINX_PORT
      ? Number(process.env.PORT) || 3000
      : Number(process.env.DEFAULT_APP_PORT) || 3000;

  // Initialize the persistence layer before accepting requests.
  // Explicit DB_ENGINE=postgres or configured DATABASE_URL fails fast if unreachable.
  await db.initialize();

  const app = createApiApp();

  // Vite middleware setup
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      // The preview host manages reloads outside the app server. Disabling Vite's
      // middleware websocket prevents stale HMR clients from reconnecting to a
      // closed development server after the Express process restarts.
      server: { middlewareMode: true, hmr: false, allowedHosts: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Keedohub Creative OS server running on http://0.0.0.0:${PORT}`);
    notificationService.startOutboxWorker(30_000);
  });

  // Graceful shutdown: stop background workers and drain pending DB writes before exiting.
  const shutdown = async (signal: string) => {
    console.log(`\n[Keedohub] ${signal} received — shutting down gracefully…`);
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
    // Force-exit if graceful shutdown takes too long.
    setTimeout(() => process.exit(1), 15000).unref();
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

startServer().catch((err) => {
  console.error("[Keedohub] Fatal startup error:", err?.message || err);
  process.exit(1);
});
