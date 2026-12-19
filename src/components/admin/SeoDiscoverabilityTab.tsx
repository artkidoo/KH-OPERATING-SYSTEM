import React, { useEffect, useMemo, useState } from "react";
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
  Code2,
  Link2,
  Lock,
  Sparkles,
  Wrench,
} from "lucide-react";
import { api } from "../../services/api";
import {
  SeoAuditReport,
  SeoPlatformConfig,
  SeoRouteOverride,
  SystemAdminRole,
} from "../../types";
import { AdminPanelGridSkeleton } from "../skeletons/ModuleSkeletons";

interface SeoDiscoverabilityTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

const GA4_ID_RE = /^G-[A-Z0-9]{6,15}$/i;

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
  const [previewTab, setPreviewTab] = useState<"robots" | "sitemap" | "jsonld">("robots");
  const [copiedPreview, setCopiedPreview] = useState(false);

  // Global Config fields
  const [siteUrl, setSiteUrl] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationLocation, setOrganizationLocation] = useState("");
  const [defaultTitle, setDefaultTitle] = useState("");
  const [defaultDescription, setDefaultDescription] = useState("");
  const [ogImageUrl, setOgImageUrl] = useState("");
  const [googleSiteVerification, setGoogleSiteVerification] = useState("");
  const [bingSiteVerification, setBingSiteVerification] = useState("");
  const [ga4MeasurementId, setGa4MeasurementId] = useState("");

  // Per-route inspector & overrides
  const [routeOverrides, setRouteOverrides] = useState<Record<string, SeoRouteOverride>>({});
  const [selectedRoutePath, setSelectedRoutePath] = useState<string>("/");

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
    setRouteOverrides(cfg.routeOverrides || {});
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

  const persistConfig = async (nextOverrides?: Record<string, SeoRouteOverride>, successMsg?: string) => {
    if (!canMutate) return;
    const trimmedGa4 = ga4MeasurementId.trim();
    if (trimmedGa4 && !GA4_ID_RE.test(trimmedGa4)) {
      setNotice({
        type: "error",
        text: "GA4 Measurement ID must use the G-XXXXXXXXXX format (6–15 alphanumeric characters after G-).",
      });
      return;
    }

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
        ga4MeasurementId: trimmedGa4 ? trimmedGa4.toUpperCase() : "",
        routeOverrides: nextOverrides !== undefined ? nextOverrides : routeOverrides,
      });
      if (res.config) hydrateConfig(res.config);
      if (res.audit) setAudit(res.audit);
      await loadSeoAudit();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("keedohub:seo-updated"));
      }
      setNotice({
        type: "success",
        text: successMsg || "SEO, GEO & Route Metadata configuration saved.",
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update SEO configuration." });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistConfig();
  };

  const activeRouteEntry = useMemo(() => {
    return (audit?.routeEntries || []).find((r) => r.path === selectedRoutePath) || audit?.routeEntries?.[0];
  }, [audit, selectedRoutePath]);

  const activeOverride = routeOverrides[selectedRoutePath] || {};

  const updateSelectedRouteField = (patch: Partial<SeoRouteOverride>) => {
    setRouteOverrides((prev) => ({
      ...prev,
      [selectedRoutePath]: {
        ...(prev[selectedRoutePath] || {}),
        ...patch,
      },
    }));
  };

  const jsonLdPreview = useMemo(() => {
    const cleanBase = (siteUrl || "https://keedohub.com.ng").replace(/\/+$/, "");
    const route = activeRouteEntry;
    const payload = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          name: organizationName || "KeedoHub",
          url: `${cleanBase}/`,
          areaServed: organizationLocation || "Lagos, Nigeria",
        },
        {
          "@type": "WebSite",
          name: organizationName || "KeedoHub",
          url: `${cleanBase}/`,
        },
        {
          "@type": route?.schemaType || "WebPage",
          url: `${cleanBase}${route?.path || "/"}`,
          name: activeOverride.title || route?.title || defaultTitle,
          description: activeOverride.description || route?.description || defaultDescription,
        },
      ],
    };
    return JSON.stringify(payload, null, 2);
  }, [siteUrl, organizationName, organizationLocation, activeRouteEntry, activeOverride, defaultTitle, defaultDescription]);

  const copyActivePreview = async () => {
    const content =
      previewTab === "robots"
        ? robotsPreview
        : previewTab === "sitemap"
          ? sitemapPreview
          : jsonLdPreview;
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
    return <AdminPanelGridSkeleton panels={4} />;
  }

  const completeRoutes = (audit?.routeEntries || []).filter((r) => r.status === "complete").length;
  const totalRoutes = audit?.routeEntries?.length ?? audit?.publicRoutesCount ?? 0;
  const operationalHealthy = audit?.operationalStatus === "healthy";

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

      {/* Operational SEO Telemetry Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
            Crawl Status
          </div>
          <div className="text-sm font-bold text-theme-main">
            {operationalHealthy ? "Operational" : "Needs Attention"}
          </div>
          <div className="text-[10px] font-mono text-theme-muted">
            {audit?.actionableIssues?.filter((i) => i.severity !== "info").length ?? 0} action items
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Route Metadata</div>
          <div className="text-xl font-bold font-mono tabular-nums text-theme-main">
            {completeRoutes}/{totalRoutes}
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Published Blog</div>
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
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-500">
            {audit?.sitemapUrlCount ?? 0}
          </div>
          <div className="text-[10px] font-mono text-theme-muted tabular-nums">
            {audit?.publishedArtistsCount ?? 0} artists · {audit?.publishedReleasesCount ?? 0} releases
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Excluded Private</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-500">
            {audit?.excludedDraftOrConfidentialCount ?? 0}
          </div>
        </div>
      </div>

      {/* Verification & Analytics States + Actionable Issue Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-theme-main pb-3">
            <div>
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Search className="w-4 h-4 text-theme-accent" />
                <span>Crawl &amp; Verification State</span>
              </h3>
              <p className="text-[11px] text-theme-muted">
                Last verified {audit?.checkedAt ? new Date(audit.checkedAt).toLocaleTimeString() : "just now"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadSeoAudit()}
              className="px-2.5 py-1.5 rounded-lg border border-theme-main text-[11px] text-theme-muted hover:text-theme-main flex items-center gap-1 cursor-pointer"
              title="Re-run SEO audit"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Re-Audit</span>
            </button>
          </div>

          {audit?.verificationStates && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl border border-theme-main bg-theme-main/30">
                <div className="font-mono text-[10px] uppercase text-theme-muted">Google Console</div>
                <div className="font-bold text-theme-main mt-0.5">
                  {audit.verificationStates.googleSearchConsole === "configured_meta_tag"
                    ? "Meta Tag Active"
                    : "Not Configured"}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-theme-main bg-theme-main/30">
                <div className="font-mono text-[10px] uppercase text-theme-muted">Bing Webmaster</div>
                <div className="font-bold text-theme-main mt-0.5">
                  {audit.verificationStates.bingWebmaster === "configured_meta_tag"
                    ? "Meta Tag Active"
                    : "Not Configured"}
                </div>
              </div>
              <div className="p-2.5 rounded-xl border border-theme-main bg-theme-main/30">
                <div className="font-mono text-[10px] uppercase text-theme-muted">GA4 Runtime</div>
                <div className="font-bold text-theme-main mt-0.5">
                  {audit.verificationStates.ga4Analytics === "configured_public_consent_gated"
                    ? "Public Consent-Gated"
                    : audit.verificationStates.ga4Analytics === "invalid_id"
                      ? "Invalid ID"
                      : "Not Configured"}
                </div>
              </div>
            </div>
          )}

          {/* Actionable Issues & Remediation Queue */}
          {audit?.actionableIssues && audit.actionableIssues.length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted font-bold">
                Actionable SEO Issues &amp; Recommendations
              </div>
              {audit.actionableIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-3 rounded-xl border border-theme-main/80 bg-theme-main/25 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-theme-main">{issue.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase font-bold ${
                        issue.severity === "critical"
                          ? "bg-rose-500/15 text-rose-500"
                          : issue.severity === "warning"
                            ? "bg-amber-500/15 text-amber-500"
                            : "bg-blue-500/15 text-blue-400"
                      }`}
                    >
                      {issue.severity}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-theme-muted">
                    Routes: {issue.affectedRoutes.join(", ")}
                  </div>
                  <div className="text-[11px] text-theme-muted flex items-start gap-1.5 pt-0.5">
                    <Wrench className="w-3 h-3 text-theme-accent shrink-0 mt-0.5" />
                    <span>{issue.remediation}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            {(audit?.checks || []).map((chk) => (
              <div
                key={chk.id}
                className="p-3 rounded-xl border border-theme-main/70 bg-theme-main/30 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-theme-main flex items-center gap-1.5">
                    {chk.status === "pass" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                    <span>{chk.label}</span>
                  </span>
                  <span
                    className={`font-mono text-[10px] uppercase font-bold ${
                      chk.status === "pass" ? "text-emerald-500" : "text-amber-500"
                    }`}
                  >
                    {chk.status.replace("_", " ")}
                  </span>
                </div>
                <p className="text-[11px] text-theme-muted leading-relaxed">{chk.detail}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-theme-main/70 bg-theme-main/20 p-3 space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-amber-500" />
              <span>Privacy &amp; External Telemetry Disclosure</span>
            </div>
            <p className="text-[11px] text-theme-muted leading-relaxed">
              {audit?.verificationStates?.note ||
                "GA4 scripts inject solely on indexable public pages after analytics consent when DNT is disabled. Admin HQ and workspaces strictly emit noindex, nofollow and strip analytics tags. Search Console impression metrics require external property inspection."}
            </p>
          </div>
        </div>

        {/* Global SEO / GEO Config Form */}
        <form
          onSubmit={handleSaveConfig}
          className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-theme-main pb-3">
            <div>
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Globe className="w-4 h-4 text-theme-accent" />
                <span>Canonical, GEO &amp; Webmaster Verification</span>
              </h3>
              <p className="text-[11px] text-theme-muted">
                Served live to &lt;SeoHead&gt;, Schema.org JSON-LD, /robots.txt, and /sitemap.xml
              </p>
            </div>
            {!canMutate && (
              <span className="text-[11px] font-mono text-amber-500 flex items-center gap-1">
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
                placeholder="/keedohub-card.png or https://..."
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
                placeholder="Meta content token"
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
                placeholder="Meta content token"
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
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "Saving…" : "Save Global SEO Settings"}</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Per-Route Metadata Inspector & Editor + Content Completeness Audit */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-main pb-3">
            <div>
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-theme-accent" />
                <span>Per-Route Metadata &amp; Indexability Editor</span>
              </h3>
              <p className="text-[11px] text-theme-muted">
                Inspect defaults or save route-level Title, Description, Keywords &amp; NoIndex rules
              </p>
            </div>
            <select
              value={selectedRoutePath}
              onChange={(e) => setSelectedRoutePath(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
            >
              {(audit?.routeEntries || []).map((route) => (
                <option key={route.path} value={route.path}>
                  {route.path} — {route.label}
                </option>
              ))}
            </select>
          </div>

          {activeRouteEntry && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-theme-muted bg-theme-main/30 px-3 py-2 rounded-xl border border-theme-main/70">
                <span>Schema: {activeRouteEntry.schemaType}</span>
                <span>
                  Status:{" "}
                  <strong className={activeRouteEntry.status === "complete" ? "text-emerald-500" : "text-amber-500"}>
                    {activeRouteEntry.status === "complete" ? "Complete" : activeRouteEntry.issues.join("; ")}
                  </strong>
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Route Title Override (Default: {activeRouteEntry.title.slice(0, 48)}…)
                </label>
                <input
                  type="text"
                  disabled={!canMutate}
                  value={activeOverride.title || ""}
                  onChange={(e) => updateSelectedRouteField({ title: e.target.value })}
                  placeholder={activeRouteEntry.title}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Route Meta Description Override
                </label>
                <textarea
                  rows={2}
                  disabled={!canMutate}
                  value={activeOverride.description || ""}
                  onChange={(e) => updateSelectedRouteField({ description: e.target.value })}
                  placeholder={activeRouteEntry.description}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Target Keywords (AEO / GEO)
                  </label>
                  <input
                    type="text"
                    disabled={!canMutate}
                    value={activeOverride.keywords || ""}
                    onChange={(e) => updateSelectedRouteField({ keywords: e.target.value })}
                    placeholder="music cover art lagos, brand identity studio"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>
                <label className="flex items-center gap-2 pt-4 text-xs text-theme-main cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canMutate}
                    checked={Boolean(activeOverride.noindex)}
                    onChange={(e) => updateSelectedRouteField({ noindex: e.target.checked })}
                    className="rounded border-theme-main"
                  />
                  <span>Exclude route from index &amp; sitemap (noindex)</span>
                </label>
              </div>

              {canMutate && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistConfig(routeOverrides, `Saved metadata for ${selectedRoutePath}.`)}
                    className="px-3.5 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Route Metadata</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Content Completeness + Internal Link Integrity */}
        <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
          <div className="border-b border-theme-main pb-3">
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <Link2 className="w-4 h-4 text-theme-accent" />
              <span>Content Completeness &amp; Link Integrity</span>
            </h3>
            <p className="text-[11px] text-theme-muted">
              Audits Blog/Portfolio CMS slugs, summaries, confidentiality guards, and internal links
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl border border-theme-main/70 bg-theme-main/30">
              <div className="text-[10px] font-mono uppercase text-theme-muted">Blog Metadata</div>
              <div className="font-bold text-theme-main mt-0.5">
                {audit?.contentAudit?.blogMissingMetadataCount === 0
                  ? "All published complete"
                  : `${audit?.contentAudit?.blogMissingMetadataCount} missing fields`}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-theme-main/70 bg-theme-main/30">
              <div className="text-[10px] font-mono uppercase text-theme-muted">Portfolio Metadata</div>
              <div className="font-bold text-theme-main mt-0.5">
                {audit?.contentAudit?.portfolioMissingMetadataCount === 0
                  ? "All public complete"
                  : `${audit?.contentAudit?.portfolioMissingMetadataCount} missing fields`}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-theme-main/70 bg-theme-main/20 space-y-1">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Internal Navigation &amp; Slug Verification</div>
            {audit?.brokenLinks?.length ? (
              <ul className="space-y-1 text-[11px] text-amber-500">
                {audit.brokenLinks.map((b, i) => (
                  <li key={i}>
                    {b.source} → {b.target}: {b.issue}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-emerald-500 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {audit?.verifiedNavigationPaths?.length ?? 13} public routes &amp; CMS slugs verified with 0 broken internal links.
                </span>
              </p>
            )}
          </div>

          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            <div className="text-[10px] font-mono uppercase text-theme-muted">
              Private Prefixes Blocked From Search ({audit?.disallowedCrawlPrefixes?.length ?? 0})
            </div>
            <div className="flex flex-wrap gap-1">
              {(audit?.disallowedCrawlPrefixes || []).map((prefix) => (
                <span
                  key={prefix}
                  className="px-2 py-0.5 rounded-md bg-theme-main/50 border border-theme-main text-[10px] font-mono text-theme-muted"
                >
                  {prefix}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live robots.txt, sitemap.xml & Schema JSON-LD Inspector */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => setPreviewTab("jsonld")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
                previewTab === "jsonld"
                  ? "bg-theme-accent text-white"
                  : "border border-theme-main text-theme-muted hover:text-theme-main"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Schema JSON-LD ({selectedRoutePath})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyActivePreview()}
              className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs text-theme-muted hover:text-theme-main flex items-center gap-1 cursor-pointer"
            >
              {copiedPreview ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPreview ? "Copied" : "Copy"}</span>
            </button>
            {previewTab !== "jsonld" && (
              <a
                href={previewTab === "robots" ? "/robots.txt" : "/sitemap.xml"}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs text-theme-muted hover:text-theme-main flex items-center gap-1"
              >
                <span>Open Live</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        <pre className="p-4 rounded-xl bg-theme-main/60 border border-theme-main text-[11px] font-mono text-theme-main overflow-x-auto max-h-72">
          {previewTab === "robots"
            ? robotsPreview
            : previewTab === "sitemap"
              ? sitemapPreview
              : jsonLdPreview}
        </pre>
      </div>
    </div>
  );
};
