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

/**
 * Resilient lazy-loader helper.
 * Retries transient failures, and on browser-cached ESM dynamic import failures
 * (which Chromium caches per-specifier until page reload), performs one guarded
 * page reload so Vite/production chunk updates recover automatically without looping.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
  interval = 400
): React.LazyExoticComponent<T> {
  return lazy(() => {
    const attempt = (remaining: number, delay: number): Promise<{ default: T }> =>
      factory().catch((error) => {
        if (remaining > 0 && !isDynamicImportError(error)) {
          return new Promise<{ default: T }>((resolve, reject) => {
            setTimeout(() => {
              attempt(remaining - 1, delay * 2)
                .then(resolve)
                .catch(reject);
            }, delay);
          });
        }

        if (typeof window !== "undefined" && isDynamicImportError(error)) {
          try {
            const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
            const now = Date.now();
            if (!lastReload || now - lastReload > CHUNK_RELOAD_COOLDOWN_MS) {
              window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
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
      });
    return attempt(retries, interval);
  });
}
