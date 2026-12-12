import React, { useState, useEffect } from "react";
import {
  Globe,
  ExternalLink,
  Copy,
  Download,
  Building2,
  Package,
  Sparkles,
  Palette,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { buildQrSvgString } from "../../utils/qrSvg";

export function PublicBrandPage({
  slug,
  onNotify,
}: {
  slug: string;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const [loading, setLoading] = useState(true);
  const [brandData, setBrandData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const fetchPublicBrand = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/public/brands/${encodeURIComponent(slug)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Public brand profile not found or not published.");
        }
        if (mounted && data.brand) {
          setBrandData(data.brand);
        }
      } catch (err: any) {
        if (mounted) setError(err.message || "Failed to load public brand profile.");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    if (slug) fetchPublicBrand();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const publicUrl = typeof window !== "undefined" ? window.location.href : `https://keedohub.com.ng/brand/${slug}`;

  const copyUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      onNotify("Public Brand link copied to clipboard.", "success");
    }
  };

  const downloadQr = () => {
    try {
      const svgStr = buildQrSvgString(publicUrl, { size: 320 });
      const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slug}-brand-qr.svg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotify("QR code downloaded successfully.", "success");
    } catch {
      onNotify("Could not generate QR code.", "error");
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-[var(--bento-bg)] text-[var(--bento-text)]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[var(--accent-color)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-mono text-[var(--bento-muted)]">Loading public brand showcase...</p>
        </div>
      </div>
    );
  }

  if (error || !brandData) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-[var(--bento-bg)] text-[var(--bento-text)]">
        <div className="bento-card max-w-md w-full p-8 text-center space-y-4 rounded-3xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold">Brand Showcase Unavailable</h1>
          <p className="text-xs text-[var(--bento-muted)]">
            {error || "This brand showcase is either private, un-published, or does not exist."}
          </p>
          <a
            href="/"
            className="inline-flex items-center justify-center gap-2 w-full rounded-xl bg-theme-accent py-2.5 text-xs font-bold"
          >
            <span>Return to KeedoHub</span>
          </a>
        </div>
      </div>
    );
  }

  const primaryColor = brandData.primaryColor || "#DC2626";
  const secondaryColor = brandData.secondaryColor || "#18181B";

  return (
    <div className="min-h-screen bg-[var(--bento-bg)] text-[var(--bento-text)] py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Brand Header Stage */}
        <div
          className="relative overflow-hidden bento-card rounded-3xl p-6 sm:p-10 space-y-6"
          style={{ borderTop: `4px solid ${primaryColor}` }}
        >
          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
            <Building2 className="w-40 h-40" />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-[var(--bento-border)] overflow-hidden flex items-center justify-center text-white font-bold text-2xl shadow-lg shrink-0"
                style={{ backgroundColor: secondaryColor }}
              >
                {brandData.logoUrl ? (
                  <img
                    src={brandData.logoUrl}
                    alt={brandData.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span>{brandData.name.substring(0, 2).toUpperCase()}</span>
                )}
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-widest text-[var(--accent-pill-text)] uppercase">
                  <span>{brandData.industryLabel || "Verified Business"}</span>
                  {brandData.geographicMarket && (
                    <>
                      <span>·</span>
                      <span>{brandData.geographicMarket}</span>
                    </>
                  )}
                </div>
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight truncate">
                  {brandData.name}
                </h1>
                {brandData.tagline && (
                  <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                    {brandData.tagline}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </button>
              <button
                type="button"
                onClick={downloadQr}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download QR</span>
              </button>
            </div>
          </div>

          {brandData.description && (
            <div className="relative z-10 pt-4 border-t border-[var(--bento-border)]">
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                {brandData.description}
              </p>
            </div>
          )}

          {/* Design Tokens & Links Strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--bento-border)] text-xs">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] uppercase text-[var(--bento-subtle)]">Tokens:</span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                Primary {primaryColor}
              </span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white"
                style={{ backgroundColor: secondaryColor }}
              >
                Secondary {secondaryColor}
              </span>
              {brandData.headingFont && (
                <span className="font-mono text-[11px] text-[var(--bento-muted)]">
                  {brandData.headingFont}
                </span>
              )}
            </div>

            {brandData.website && (
              <a
                href={brandData.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-pill-text)] hover:underline"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{brandData.website.replace(/^https?:\/\//, "")}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Products & Services Grid */}
        {Array.isArray(brandData.products) && brandData.products.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
                <Package className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <span>Products &amp; Offerings</span>
              </h2>
              <span className="font-mono text-xs text-[var(--bento-muted)]">
                {brandData.products.length} featured
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {brandData.products.map((prod: any) => (
                <div key={prod.id} className="bento-card rounded-2xl p-4 space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">{prod.name}</h3>
                      {prod.priceLabel && (
                        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          {prod.priceLabel}
                        </span>
                      )}
                    </div>
                    {prod.description && (
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{prod.description}</p>
                    )}
                  </div>
                  {prod.category && (
                    <span className="inline-block font-mono text-[10px] text-[var(--bento-subtle)] uppercase">
                      {prod.category}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Showcase Assets Gallery */}
        {Array.isArray(brandData.showcaseAssets) && brandData.showcaseAssets.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <span>Brand Showcase Gallery</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {brandData.showcaseAssets.map((asset: any) => (
                <div
                  key={asset.id}
                  className="group relative rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden aspect-square flex items-center justify-center"
                >
                  {asset.url && !asset.url.endsWith(".svg") ? (
                    <img
                      src={asset.url}
                      alt={asset.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="p-4 text-center space-y-1">
                      <Sparkles className="w-6 h-6 text-[var(--accent-pill-text)] mx-auto" />
                      <p className="text-[11px] font-bold truncate">{asset.title}</p>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                    <p className="text-[11px] font-bold text-white truncate">{asset.title}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Footer Branding */}
        <footer className="pt-8 border-t border-[var(--bento-border)] text-center text-xs text-[var(--bento-subtle)] space-y-2">
          <p>
            Powered by <strong className="text-[var(--bento-text)]">KeedoHub Brand Creative OS</strong>
          </p>
          <p className="text-[10px]">Secure, verified business showcase page.</p>
        </footer>
      </div>
    </div>
  );
}
