import React, { useState, useEffect } from "react";
import {
  Globe,
  ExternalLink,
  Copy,
  Check,
  Download,
  Building2,
  Package,
  Sparkles,
  Palette,
  ArrowLeft,
  Mail,
  Phone,
} from "lucide-react";
import { buildQrSvgString } from "../../utils/qrSvg";
import { api } from "../../services/api";

function sanitizeSafeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function sanitizeSafeMediaUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.startsWith("/api/")) {
    return trimmed;
  }
  return null;
}

function extractBrandSlug(): string {
  if (typeof window === "undefined") return "";
  const match = window.location.pathname.match(/^\/brand\/([^/]+)\/?$/i);
  return match ? decodeURIComponent(match[1]) : "";
}

export function PublicBrandPage({
  slug: propSlug,
  onNavigatePath,
  onNavigateTab,
  onNotify,
}: {
  slug?: string;
  onNavigatePath?: (path: string) => void;
  onNavigateTab?: (tab: string) => void;
  onNotify?: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const [slug, setSlug] = useState<string>(() => propSlug || extractBrandSlug());
  const [loading, setLoading] = useState(true);
  const [brandData, setBrandData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (propSlug) {
      setSlug(propSlug);
      return;
    }
    const syncSlug = () => setSlug(extractBrandSlug());
    window.addEventListener("popstate", syncSlug);
    return () => window.removeEventListener("popstate", syncSlug);
  }, [propSlug]);

  useEffect(() => {
    let mounted = true;
    const fetchPublicBrand = async () => {
      if (!slug) {
        setBrandData(null);
        setError("Public brand profile not found or not published.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await api.publicContent.getPublicBrandBySlug(slug);
        if (mounted && data?.brand) {
          setBrandData(data.brand);
        } else if (mounted) {
          setBrandData(null);
          setError("Public brand profile not found or not published.");
        }
      } catch (err: any) {
        if (mounted) {
          setBrandData(null);
          setError(err?.message || "Failed to load public brand profile.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void fetchPublicBrand();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const notifyUser = (msg: string, type: "success" | "info" | "error" = "success") => {
    if (onNotify) {
      onNotify(msg, type);
    } else {
      setStatusNotice(msg);
      setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 2500);
    }
  };

  const publicUrl =
    typeof window !== "undefined"
      ? window.location.href
      : `https://keedohub.com.ng/brand/${encodeURIComponent(slug)}`;

  const copyUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
      notifyUser("Public Brand link copied to clipboard.", "success");
    }
  };

  const downloadQr = () => {
    try {
      const svgStr = buildQrSvgString(publicUrl, { size: 320 });
      const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slug || "brand"}-showcase-qr.svg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notifyUser("QR code downloaded successfully.", "success");
    } catch {
      notifyUser("Could not generate QR code.", "error");
    }
  };

  const goHome = () => {
    if (onNavigatePath) {
      onNavigatePath("/home");
    } else if (onNavigateTab) {
      onNavigateTab("overview");
    } else if (typeof window !== "undefined") {
      window.location.href = "/home";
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
            {error || "This brand showcase is either private, unpublished, or does not exist."}
          </p>
          <button
            type="button"
            onClick={goHome}
            className="inline-flex items-center justify-center gap-2 w-full rounded-xl bg-theme-accent py-2.5 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to KeedoHub</span>
          </button>
        </div>
      </div>
    );
  }

  const primaryColor = brandData.primaryColor || "#DC2626";
  const secondaryColor = brandData.secondaryColor || "#18181B";
  const safeWebsiteUrl = sanitizeSafeExternalUrl(brandData.website);
  const safeLogoUrl = sanitizeSafeMediaUrl(brandData.logoUrl);

  return (
    <div className="min-h-screen bg-[var(--bento-bg)] text-[var(--bento-text)] py-10 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>KeedoHub Showcase</span>
          </button>
          {statusNotice && (
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              {statusNotice}
            </span>
          )}
        </div>

        {/* Brand Header Stage */}
        <div
          className="relative overflow-hidden bento-card rounded-3xl p-6 sm:p-10 space-y-6"
          style={{ borderTop: `4px solid ${primaryColor}` }}
        >
          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
            <Building2 className="w-40 h-40" />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5 min-w-0">
              <div
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-[var(--bento-border)] overflow-hidden flex items-center justify-center text-white font-bold text-2xl shadow-lg shrink-0"
                style={{ backgroundColor: secondaryColor }}
              >
                {safeLogoUrl ? (
                  <img
                    src={safeLogoUrl}
                    alt={brandData.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span>{String(brandData.name || "BR").substring(0, 2).toUpperCase()}</span>
                )}
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-widest text-[var(--accent-pill-text)] uppercase">
                  <span>{brandData.industryLabel || brandData.businessCategory || "Verified Business"}</span>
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
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? "Copied" : "Copy Link"}</span>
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

          {(brandData.description || brandData.mission) && (
            <div className="relative z-10 pt-4 border-t border-[var(--bento-border)] space-y-2">
              {brandData.description && (
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                  {brandData.description}
                </p>
              )}
              {brandData.mission && brandData.mission !== brandData.description && (
                <p className="text-xs text-[var(--bento-subtle)] leading-relaxed max-w-2xl">
                  {brandData.mission}
                </p>
              )}
            </div>
          )}

          {/* Design Tokens, Opt-In Contact & Links Strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--bento-border)] text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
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

            <div className="flex flex-wrap items-center gap-4">
              {brandData.email && (
                <a
                  href={`mailto:${brandData.email}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{brandData.email}</span>
                </a>
              )}
              {brandData.phone && (
                <a
                  href={`tel:${brandData.phone}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{brandData.phone}</span>
                </a>
              )}
              {safeWebsiteUrl && (
                <a
                  href={safeWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-pill-text)] hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{safeWebsiteUrl.replace(/^https?:\/\//i, "")}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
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
              {brandData.products.map((prod: any) => {
                const displayPrice = prod.priceLabel || prod.priceRange;
                return (
                  <div key={prod.id} className="bento-card rounded-2xl p-4 space-y-2 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[var(--bento-text)]">{prod.name}</h3>
                        {displayPrice && (
                          <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {displayPrice}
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
                );
              })}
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
              {brandData.showcaseAssets.map((asset: any) => {
                const mediaUrl = sanitizeSafeMediaUrl(asset.previewUrl || asset.url);
                return (
                  <div
                    key={asset.id}
                    className="group relative rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden aspect-square flex items-center justify-center"
                  >
                    {mediaUrl && !mediaUrl.toLowerCase().endsWith(".svg") ? (
                      <img
                        src={mediaUrl}
                        alt={asset.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="p-4 text-center space-y-1.5">
                        <Sparkles className="w-6 h-6 text-[var(--accent-pill-text)] mx-auto" />
                        <p className="text-[11px] font-bold truncate max-w-[140px]">{asset.title}</p>
                        {asset.format && (
                          <p className="text-[9px] font-mono uppercase text-[var(--bento-subtle)]">
                            {asset.format}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                      <p className="text-[11px] font-bold text-white truncate">{asset.title}</p>
                    </div>
                  </div>
                );
              })}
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
