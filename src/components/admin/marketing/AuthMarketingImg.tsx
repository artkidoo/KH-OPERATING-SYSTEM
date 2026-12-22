import React, { useEffect, useState } from "react";
import { api } from "../../../services/api";
import type { MarketingPlatformFormat } from "../../../types";

interface AuthMarketingImgProps {
  itemId: string;
  format?: MarketingPlatformFormat;
  safeZones?: boolean;
  /** Bump this key whenever item copy/style changes so the preview re-fetches. */
  cacheKey?: string;
  alt: string;
  className?: string;
}

export const AuthMarketingImg: React.FC<AuthMarketingImgProps> = ({
  itemId,
  format,
  safeZones,
  cacheKey,
  alt,
  className = "w-full h-full object-cover",
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    setLoading(true);
    setError(null);

    api.khMarketing
      .fetchRenderBlob(itemId, { format, safeZones })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || "Preview unavailable");
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [itemId, format, safeZones, cacheKey]);

  if (loading && !src) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-neutral-900/10 dark:bg-white/[0.04] animate-pulse`}
        aria-label={`Loading preview for ${alt}`}
      >
        <span className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
          Rendering…
        </span>
      </div>
    );
  }

  if (error || !src) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center p-3 text-center bg-neutral-900/10 dark:bg-white/[0.04] border border-dashed border-theme-main`}
      >
        <span className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
          Render Failed
        </span>
        {error && (
          <span className="text-[10px] text-theme-muted mt-1 line-clamp-2">{error}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={`${className} ${loading ? "opacity-60 transition-opacity" : "opacity-100 transition-opacity"}`}
    />
  );
};
