import React, { useEffect, useState } from "react";
import {
  Globe,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  ShieldAlert,
  Search,
  Save,
} from "lucide-react";
import { api } from "../../services/api";
import { SeoAuditReport, SeoPlatformConfig, SystemAdminRole } from "../../types";

interface SeoDiscoverabilityTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

export const SeoDiscoverabilityTab: React.FC<SeoDiscoverabilityTabProps> = ({
  currentUserRole,
  onRefreshStats,
}) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [audit, setAudit] = useState<SeoAuditReport | null>(null);
  const [robotsPreview, setRobotsPreview] = useState("");
  const [sitemapPreview, setSitemapPreview] = useState("");
  const [previewTab, setPreviewTab] = useState<"robots" | "sitemap">("robots");
  const [copiedPreview, setCopiedPreview] = useState(false);

  // Form fields
  const [siteUrl, setSiteUrl] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationLocation, setOrganizationLocation] = useState("");
  const [defaultTitle, setDefaultTitle] = useState("");
  const [defaultDescription, setDefaultDescription] = useState("");
  const [ogImageUrl, setOgImageUrl] = useState("");
  const [googleSiteVerification, setGoogleSiteVerification] = useState("");
  const [bingSiteVerification, setBingSiteVerification] = useState("");
  const [ga4MeasurementId, setGa4MeasurementId] = useState("");

  const hydrateConfig = (cfg: SeoPlatformConfig) => {
    setSiteUrl(cfg.siteUrl || "");
    setOrganizationName(cfg.organizationName || "KeedoHub");
    setOrganizationLocation(cfg.organizationLocation || "Lagos, Nigeria");
    setDefaultTitle(cfg.defaultTitle || "");
    setDefaultDescription(cfg.defaultDescription || "");
    setOgImageUrl(cfg.ogImageUrl || "");
    setGoogleSiteVerification(cfg.googleSiteVerification || "");
    setBingSiteVerification(cfg.bingSiteVerification || "");
    setGa4MeasurementId(cfg.ga4MeasurementId || "");
  };

  const loadSeoAudit = async () => {
    setLoading(true);
    try {
      const res = await api.admin.getSeoAudit();
      setAudit(res.audit);
      setRobotsPreview(res.robotsPreview || "");
      setSitemapPreview(res.sitemapPreview || "");
      if (res.config) hydrateConfig(res.config);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load SEO audit telemetry." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSeoAudit();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await api.admin.updateSeoConfig({
        siteUrl: siteUrl.trim(),
        organizationName: organizationName.trim(),
        organizationLocation: organizationLocation.trim(),
        defaultTitle: defaultTitle.trim(),
        defaultDescription: defaultDescription.trim(),
        ogImageUrl: ogImageUrl.trim(),
        googleSiteVerification: googleSiteVerification.trim(),
        bingSiteVerification: bingSiteVerification.trim(),
        ga4MeasurementId: ga4MeasurementId.trim(),
      });
      if (res.config) hydrateConfig(res.config);
      if (res.audit) setAudit(res.audit);
      await loadSeoAudit();
      setNotice({ type: "success", text: "SEO & GEO platform configuration saved." });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update SEO configuration." });
    } finally {
      setSaving(false);
    }
  };

  const copyActivePreview = async () => {
    const content = previewTab === "robots" ? robotsPreview : sitemapPreview;
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPreview(true);
      window.setTimeout(() => setCopiedPreview(false), 1800);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  if (loading && !audit) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-theme-muted">
        <RefreshCw className="w-4 h-4 animate-spin text-theme-accent" />
        <span>Inspecting SEO, GEO, robots.txt, and sitemap.xml…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between ${
            notice.type === "error"
              ? "border-rose-500/40 bg-rose-950/30 text-rose-200"
              : "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Telemetry Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Public Routes</div>
          <div className="text-xl font-bold font-mono tabular-nums text-theme-main">
            {audit?.publicRoutesCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Published Journal</div>
          <div className="text-xl font-bold font-mono tabular-nums text-theme-main">
            {audit?.publishedBlogPostsCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Public Portfolio</div>
          <div className="text-xl font-bold font-mono tabular-nums text-theme-main">
            {audit?.publishedPortfolioCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Sitemap URLs</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-400">
            {audit?.sitemapUrlCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1 col-span-2 lg:col-span-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Excluded Private/Draft</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-400">
            {audit?.excludedDraftOrConfidentialCount ?? 0}
          </div>
        </div>
      </div>

      {/* Verification & Guardrail Audit */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-theme-main pb-3">
            <div>
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Search className="w-4 h-4 text-theme-accent" />
                <span>Crawl &amp; Discoverability Audit</span>
              </h3>
              <p className="text-[11px] text-theme-muted">
                Live server checks on canonical routing, JSON-LD, and privacy isolation
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadSeoAudit()}
              className="p-1.5 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
              title="Re-run SEO audit"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="space-y-2.5">
            {(audit?.checks || []).map((chk) => (
              <div
                key={chk.id}
                className="p-3 rounded-xl border border-theme-main/70 bg-theme-main/30 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-theme-main flex items-center gap-1.5">
                    {chk.status === "pass" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <span>{chk.label}</span>
                  </span>
                  <span
                    className={`font-mono text-[10px] uppercase font-bold ${
                      chk.status === "pass" ? "text-emerald-400" : "text-amber-400"
                    }`}
                  >
                    {chk.status.replace("_", " ")}
                  </span>
                </div>
                <p className="text-[11px] text-theme-muted leading-relaxed">{chk.detail}</p>
              </div>
            ))}
          </div>

          {audit?.structuredDataTypes?.length ? (
            <div className="pt-2 border-t border-theme-main/70 space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                Active JSON-LD Schema Types
              </div>
              <div className="text-[11px] font-mono text-theme-main leading-relaxed">
                {audit.structuredDataTypes.join(" · ")}
              </div>
            </div>
          ) : null}
        </div>

        {/* SEO / GEO Config Form */}
        <form
          onSubmit={handleSaveConfig}
          className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-theme-main pb-3">
            <div>
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Globe className="w-4 h-4 text-theme-accent" />
                <span>Canonical, Meta &amp; Verification Settings</span>
              </h3>
              <p className="text-[11px] text-theme-muted">
                Served via `/api/public/seo` to &lt;SeoHead&gt; and `/sitemap.xml`
              </p>
            </div>
            {!canMutate && (
              <span className="text-[11px] font-mono text-amber-400 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Support Tier: Read Only</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Canonical Base URL
              </label>
              <input
                type="url"
                required
                disabled={!canMutate}
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="https://keedohub.com.ng"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Organization Location (GEO)
              </label>
              <input
                type="text"
                disabled={!canMutate}
                value={organizationLocation}
                onChange={(e) => setOrganizationLocation(e.target.value)}
                placeholder="Lagos, Nigeria"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Organization Name
              </label>
              <input
                type="text"
                disabled={!canMutate}
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Default OpenGraph Image URL
              </label>
              <input
                type="text"
                disabled={!canMutate}
                value={ogImageUrl}
                onChange={(e) => setOgImageUrl(e.target.value)}
                placeholder="/og-keedohub.png or https://..."
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
              Default Public Title
            </label>
            <input
              type="text"
              disabled={!canMutate}
              value={defaultTitle}
              onChange={(e) => setDefaultTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
              Default Meta Description
            </label>
            <textarea
              rows={2}
              disabled={!canMutate}
              value={defaultDescription}
              onChange={(e) => setDefaultDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Google Site Verification
              </label>
              <input
                type="text"
                disabled={!canMutate}
                value={googleSiteVerification}
                onChange={(e) => setGoogleSiteVerification(e.target.value)}
                placeholder="Optional meta token"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Bing Webmaster Token
              </label>
              <input
                type="text"
                disabled={!canMutate}
                value={bingSiteVerification}
                onChange={(e) => setBingSiteVerification(e.target.value)}
                placeholder="Optional meta token"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                GA4 Measurement ID
              </label>
              <input
                type="text"
                disabled={!canMutate}
                value={ga4MeasurementId}
                onChange={(e) => setGa4MeasurementId(e.target.value)}
                placeholder="G-XXXXXXXXXX"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
          </div>

          {canMutate && (
            <div className="pt-2 flex items-center justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "Saving…" : "Save SEO Settings"}</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Live robots.txt & sitemap.xml Inspector */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewTab("robots")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                previewTab === "robots"
                  ? "bg-theme-accent text-white"
                  : "border border-theme-main text-theme-muted hover:text-theme-main"
              }`}
            >
              /robots.txt
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab("sitemap")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                previewTab === "sitemap"
                  ? "bg-theme-accent text-white"
                  : "border border-theme-main text-theme-muted hover:text-theme-main"
              }`}
            >
              /sitemap.xml
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyActivePreview()}
              className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs text-theme-muted hover:text-theme-main flex items-center gap-1 cursor-pointer"
            >
              {copiedPreview ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPreview ? "Copied" : "Copy"}</span>
            </button>
            <a
              href={previewTab === "robots" ? "/robots.txt" : "/sitemap.xml"}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs text-theme-muted hover:text-theme-main flex items-center gap-1"
            >
              <span>Open Live</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <pre className="p-4 rounded-xl bg-theme-main/60 border border-theme-main text-[11px] font-mono text-theme-main overflow-x-auto max-h-72">
          {previewTab === "robots" ? robotsPreview : sitemapPreview}
        </pre>
      </div>
    </div>
  );
};
