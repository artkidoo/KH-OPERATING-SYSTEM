import React, { lazy } from "react";

const CHUNK_RELOAD_KEY = "kh:chunk-reload-ts";
const CHUNK_RELOAD_COOLDOWN_MS = 12_000;

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
      ? error
      : String(error || "");
  return /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading chunk [\w-]+ failed|chunkloaderror/i.test(
    message
  );
}

async function waitForServerReady(maxWaitMs = 2400): Promise<void> {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  const deadline = Date.now() + maxWaitMs;
  let stepDelay = 300;
  while (Date.now() < deadline) {
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 1200) : null;
      try {
        const res = await fetch("/api/health", {
          cache: "no-store",
          signal: controller?.signal,
        });
        if (res.ok) return;
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch {
      // Server may still be restarting; wait briefly and retry probe.
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(stepDelay, remaining)));
    stepDelay = Math.min(900, Math.round(stepDelay * 1.6));
  }
}

/**
 * Resilient lazy-loader helper.
 * Retries transient failures, and on browser-cached ESM dynamic import failures
 * (which Chromium caches per-specifier until page reload), waits briefly for
 * server readiness before performing one guarded page reload so Vite/production
 * chunk updates recover automatically without looping.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
  interval = 400
): React.LazyExoticComponent<T> {
  return lazy(() => {
    const attempt = async (remaining: number, delay: number): Promise<{ default: T }> => {
      try {
        return await factory();
      } catch (error) {
        if (remaining > 0 && !isDynamicImportError(error)) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          return attempt(remaining - 1, delay * 2);
        }

        if (typeof window !== "undefined" && isDynamicImportError(error)) {
          try {
            const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
            const now = Date.now();
            if (!lastReload || now - lastReload > CHUNK_RELOAD_COOLDOWN_MS) {
              await waitForServerReady(2400);
              window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
              window.location.reload();
              return new Promise<{ default: T }>(() => {
                // Keep Suspense pending while browser reloads cleanly.
              });
            }
          } catch {
            // If sessionStorage is blocked, fall through to RouteErrorBoundary.
          }
        }

        throw error;
      }
    };
    return attempt(retries, interval);
  });
}
