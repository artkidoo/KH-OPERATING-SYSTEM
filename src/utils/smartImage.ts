/**
 * Smart data-saving image helpers:
 * - Maps static artwork style previews to lightweight 420px thumbnail derivatives.
 * - Appends opt-in `?variant=thumb` to KeedoHub media routes without breaking signed tokens.
 * - Deduplicates concurrent authorized image fetches and caches blob URLs in a bounded LRU cache.
 * - Respects browser Data Saver (`navigator.connection.saveData`) preferences.
 */

export type ImageVariant = "thumb" | "card" | "full";

const MAX_BLOB_CACHE_ENTRIES = 80;
const BLOB_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes (aligned with private cache lifetimes)

interface CachedBlobEntry {
  url: string;
  createdAt: number;
  refCount: number;
}

const blobCache = new Map<string, CachedBlobEntry>();
const inFlightFetches = new Map<string, Promise<string>>();

export function isSaveDataEnabled(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
  if (!conn) return false;
  if (conn.saveData === true) return true;
  const eff = String(conn.effectiveType || "").toLowerCase();
  return eff === "slow-2g" || eff === "2g";
}

export function getArtworkStyleThumbUrl(imageUrl: string): string {
  if (!imageUrl || typeof imageUrl !== "string") return imageUrl;
  const clean = imageUrl.trim();
  const match = clean.match(/^\/artwork-styles\/([^/?#]+)\.(jpe?g|png|webp)$/i);
  if (!match) return clean;
  return `/artwork-styles/thumbs/${match[1]}.jpg`;
}

export function withImageVariant(url: string | null | undefined, variant: ImageVariant = "thumb"): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || variant === "full") return trimmed;
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;

  // Static style previews map directly to pre-generated 420px JPEG derivatives
  if (trimmed.startsWith("/artwork-styles/") && !trimmed.startsWith("/artwork-styles/thumbs/")) {
    return getArtworkStyleThumbUrl(trimmed);
  }

  // Only append ?variant=... on KeedoHub-owned media endpoints
  const isKeedoMedia =
    trimmed.startsWith("/uploads/covers/") ||
    trimmed.includes("/intelligence/assets/") ||
    trimmed.includes("/admin/artwork-brain/references/media/") ||
    trimmed.includes("/content-studio/v2/assets/") ||
    trimmed.includes("/content-studio/producer/assets/");

  if (!isKeedoMedia) return trimmed;
  if (/[?&]download=(1|true)\b/i.test(trimmed)) return trimmed;
  if (/[?&]variant=/i.test(trimmed)) return trimmed;
  const sep = trimmed.includes("?") ? "&" : "?";
  return `${trimmed}${sep}variant=${variant}`;
}

function getFreshCachedUrl(key: string): string | null {
  const entry = blobCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > BLOB_CACHE_TTL_MS) {
    blobCache.delete(key);
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      /* ignore */
    }
    return null;
  }
  // Refresh LRU order
  blobCache.delete(key);
  blobCache.set(key, entry);
  return entry.url;
}

function storeCachedUrl(key: string, url: string): void {
  const existing = blobCache.get(key);
  if (existing && existing.url !== url) {
    blobCache.delete(key);
    try {
      URL.revokeObjectURL(existing.url);
    } catch {
      /* ignore */
    }
  }
  while (blobCache.size >= MAX_BLOB_CACHE_ENTRIES) {
    const oldestKey = blobCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = blobCache.get(oldestKey);
    blobCache.delete(oldestKey);
    if (oldest) {
      try {
        URL.revokeObjectURL(oldest.url);
      } catch {
        /* ignore */
      }
    }
  }
  blobCache.set(key, { url, createdAt: Date.now(), refCount: 1 });
}

/**
 * Fetches an authenticated image URL once, deduplicates concurrent in-flight requests,
 * and reuses the resulting object URL across component rerenders and tab switches.
 * Callers MUST NOT revoke the returned URL directly (managed by the LRU cache).
 */
export async function fetchCachedAuthorizedImageUrl(
  url: string,
  fetcher: (targetUrl: string) => Promise<Blob>
): Promise<string> {
  const cached = getFreshCachedUrl(url);
  if (cached) return cached;

  const existingFlight = inFlightFetches.get(url);
  if (existingFlight) return existingFlight;

  const flight = (async () => {
    try {
      const blob = await fetcher(url);
      const objectUrl = URL.createObjectURL(blob);
      storeCachedUrl(url, objectUrl);
      return objectUrl;
    } finally {
      inFlightFetches.delete(url);
    }
  })();

  inFlightFetches.set(url, flight);
  return flight;
}

export function getAuthorizedImageCacheStats(): {
  cachedCount: number;
  inFlightCount: number;
} {
  return {
    cachedCount: blobCache.size,
    inFlightCount: inFlightFetches.size,
  };
}

export function clearAuthorizedImageCache(): void {
  for (const entry of blobCache.values()) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      /* ignore */
    }
  }
  blobCache.clear();
  inFlightFetches.clear();
}
