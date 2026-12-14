import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  apiRequest,
  invalidateClientCache,
  clearClientCache,
  setStoredToken,
} from "../src/services/api";

if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  } as any;
}

describe("KeedoHub — Client API Caching, 304 Handling & Coalescing", () => {
  beforeEach(() => {
    clearClientCache();
    setStoredToken("test_token_123");
  });

  it("1. Successfully returns cached body on HTTP 304 Not Modified", async () => {
    let requestCount = 0;
    const originalFetch = globalThis.fetch;
    const testPayload = { preferences: { releaseAlerts: true, clarificationAlerts: true } };

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      requestCount++;
      const headers = new Headers(init?.headers as any);
      const ifNoneMatch = headers.get("If-None-Match");

      if (ifNoneMatch === '"etag-abc-123"') {
        return new Response(null, {
          status: 304,
          statusText: "Not Modified",
          headers: {
            ETag: '"etag-abc-123"',
            "Cache-Control": "private, no-cache",
          },
        });
      }

      return new Response(JSON.stringify(testPayload), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ETag: '"etag-abc-123"',
          "Cache-Control": "private, no-cache",
        },
      });
    }) as any;

    try {
      // First request -> returns 200 and caches body
      const res1 = await apiRequest<typeof testPayload>("/api/workspaces/ws_test/notification-preferences");
      assert.equal(requestCount, 1);
      assert.deepEqual(res1, testPayload);

      // Second request -> server returns 304 -> apiRequest returns cached data
      const res2 = await apiRequest<typeof testPayload>("/api/workspaces/ws_test/notification-preferences");
      assert.equal(requestCount, 2);
      assert.deepEqual(res2, testPayload, "Must return cached data on HTTP 304");

      // Invalidate cache
      invalidateClientCache((k) => k.includes("notification-preferences"));

      // Third request -> sends without If-None-Match -> server returns 200
      const res3 = await apiRequest<typeof testPayload>("/api/workspaces/ws_test/notification-preferences");
      assert.equal(requestCount, 3);
      assert.deepEqual(res3, testPayload);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("2. Does NOT fabricate empty data when 304 is received without cached body", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      return new Response(null, {
        status: 304,
        statusText: "Not Modified",
      });
    }) as any;

    try {
      await assert.rejects(
        async () => {
          await apiRequest("/api/workspaces/ws_test/notification-preferences");
        },
        (err: Error) => {
          return err.message.includes("HTTP 304 Not Modified received without cached client data");
        },
        "Must throw error when 304 arrives with no cached body instead of fabricating empty data"
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("3. Coalesces concurrent identical GET requests onto a single network call", async () => {
    let networkFetchCount = 0;
    const originalFetch = globalThis.fetch;
    const mockData = { notifications: [{ id: "notif_1", title: "Test" }] };

    globalThis.fetch = (async () => {
      networkFetchCount++;
      await new Promise((r) => setTimeout(r, 50));
      return new Response(JSON.stringify(mockData), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as any;

    try {
      // Fire 3 simultaneous GET requests to the exact same URL
      const [r1, r2, r3] = await Promise.all([
        apiRequest<{ notifications: any[] }>("/api/workspaces/ws_test/workflow/notifications"),
        apiRequest<{ notifications: any[] }>("/api/workspaces/ws_test/workflow/notifications"),
        apiRequest<{ notifications: any[] }>("/api/workspaces/ws_test/workflow/notifications"),
      ]);

      assert.equal(networkFetchCount, 1, "Concurrent identical GET requests must be coalesced into 1 network call");
      assert.deepEqual(r1, mockData);
      assert.deepEqual(r2, mockData);
      assert.deepEqual(r3, mockData);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("4. Automatically retries once on transient TypeError network failure for GET requests", async () => {
    let attempts = 0;
    const originalFetch = globalThis.fetch;
    const mockData = { ok: true };

    globalThis.fetch = (async () => {
      attempts++;
      if (attempts === 1) {
        throw new TypeError("Failed to fetch");
      }
      return new Response(JSON.stringify(mockData), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as any;

    try {
      const res = await apiRequest<{ ok: boolean }>("/api/test-transient");
      assert.equal(attempts, 2, "Must retry once after transient TypeError");
      assert.deepEqual(res, mockData);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
