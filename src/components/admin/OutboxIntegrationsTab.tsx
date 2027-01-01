import React, { useEffect, useState } from "react";
import {
  MailCheck,
  RefreshCw,
  CreditCard,
  Zap,
  Share2,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Boxes,
  ArrowUpRight,
  Radio,
  ShieldCheck,
  Activity,
  Lock,
} from "lucide-react";
import { api } from "../../services/api";
import {
  AiProviderGovernanceConfig,
  AiProvidersStatusSnapshot,
  ConnectedMusicAdminDiagnostics,
  MusicIntelligenceAdminOverview,
  MusicIntelligenceConfigView,
  PaymentProviderStatusItem,
  SystemAdminRole,
  SystemInventoryReport,
} from "../../types";
import { AdminPanelGridSkeleton } from "../skeletons/ModuleSkeletons";

interface OutboxIntegrationsTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
  onOpenInventory?: () => void;
  onOpenEmailStudio?: () => void;
}

export const OutboxIntegrationsTab: React.FC<OutboxIntegrationsTabProps> = ({
  currentUserRole,
  onRefreshStats,
  onOpenInventory,
  onOpenEmailStudio,
}) => {
  const canRetry = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [inventorySummary, setInventorySummary] = useState<SystemInventoryReport["totals"] | null>(null);
  const [musicIntelOverview, setMusicIntelOverview] = useState<MusicIntelligenceAdminOverview | null>(null);
  const [musicIntelDraft, setMusicIntelDraft] = useState<MusicIntelligenceConfigView | null>(null);
  const [savingIntelConfig, setSavingIntelConfig] = useState(false);
  const [reviewingIdentityId, setReviewingIdentityId] = useState<string | null>(null);
  const [overrideUrlByIdentity, setOverrideUrlByIdentity] = useState<Record<string, string>>({});
  const [aiStatus, setAiStatus] = useState<AiProvidersStatusSnapshot | null>(null);
  const [aiConfigDraft, setAiConfigDraft] = useState<Partial<AiProviderGovernanceConfig> | null>(null);
  const [savingAiConfig, setSavingAiConfig] = useState(false);
  const [testingAiConnectivity, setTestingAiConnectivity] = useState(false);
  const [showAllAiTasks, setShowAllAiTasks] = useState(false);
  const [summary, setSummary] = useState<{
    paymentProviders: PaymentProviderStatusItem[];
    aiProvider: { configured: boolean; activeTextModel: string };
    aiProviders?: AiProvidersStatusSnapshot;
    emailHealth: any;
    outboxRecords: any[];
    socialAutoPublishSupported: boolean;
    socialAutoPublishNote: string;
    connectedMusic?: ConnectedMusicAdminDiagnostics;
  } | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const [res, invRes, intelRes, aiRes] = await Promise.all([
        api.admin.getIntegrationsSummary(),
        api.admin.getConnectionsInventory().catch(() => null),
        api.admin.musicIntelligence.getOverview().catch(() => null),
        api.admin.aiProviders.getStatus().catch(() => null),
      ]);
      setSummary(res.summary);
      if (invRes?.inventory?.totals) {
        setInventorySummary(invRes.inventory.totals);
      }
      if (intelRes) {
        setMusicIntelOverview(intelRes);
        setMusicIntelDraft(intelRes.config);
      }
      const nextAi = aiRes || res.summary?.aiProviders || null;
      if (nextAi) {
        setAiStatus(nextAi);
        setAiConfigDraft({
          openAiFallbackEnabled:
            nextAi.config.openAiFallbackEnabled !== undefined
              ? nextAi.config.openAiFallbackEnabled
              : nextAi.config.effectiveOpenAiFallbackEnabled,
          allowFallbackOnQuotaExhausted: nextAi.config.allowFallbackOnQuotaExhausted,
          allowFallbackOnBillingErrors: nextAi.config.allowFallbackOnBillingErrors,
          disabledFallbackTaskIds: [...(nextAi.config.disabledFallbackTaskIds || [])],
          maxPrimaryRetries: nextAi.config.maxPrimaryRetries,
          cooldownSeconds: nextAi.config.cooldownSeconds,
          requestTimeoutMs: nextAi.config.requestTimeoutMs,
        });
      }
    } catch (err: any) {
      setNotice(err?.message || "Failed to load integration diagnostics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSummary();
  }, []);

  const handleRetryFailed = async () => {
    if (!canRetry) return;
    setRetrying(true);
    setNotice(null);
    try {
      const res = await api.admin.notifications.retryFailed();
      setNotice(
        `Retried ${res.retried} failed deliveries (${res.sent} sent, ${res.failed} remaining failed).`
      );
      await loadSummary();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice(err?.message || "Retry request failed.");
    } finally {
      setRetrying(false);
    }
  };

  const handleSaveMusicIntelConfig = async () => {
    if (!canRetry || !musicIntelDraft) return;
    setSavingIntelConfig(true);
    setNotice(null);
    try {
      const res = await api.admin.musicIntelligence.updateConfig({
        capabilities: musicIntelDraft.capabilities,
        providers: musicIntelDraft.providers,
        cacheTtlMinutes: musicIntelDraft.cacheTtlMinutes,
      });
      setMusicIntelDraft(res.config);
      setMusicIntelOverview((prev) => (prev ? { ...prev, config: res.config } : prev));
      setNotice("Central Music Intelligence settings saved.");
    } catch (err: any) {
      setNotice(err?.message || "Failed to update Music Intelligence settings.");
    } finally {
      setSavingIntelConfig(false);
    }
  };

  const handleReviewMusicIdentity = async (
    identityId: string,
    action: "verify" | "reject" | "override_url"
  ) => {
    if (!canRetry) return;
    const overrideUrl = (overrideUrlByIdentity[identityId] || "").trim();
    if (action === "override_url" && !overrideUrl) {
      setNotice("Enter a valid HTTPS provider URL before applying an override.");
      return;
    }
    setReviewingIdentityId(identityId);
    setNotice(null);
    try {
      await api.admin.musicIntelligence.reviewIdentity(identityId, {
        action,
        ...(action === "override_url" ? { overrideUrl } : {}),
      });
      setNotice(
        action === "verify"
          ? "Artist identity verified."
          : action === "reject"
          ? "Artist identity match rejected."
          : "Override profile URL applied and verified."
      );
      await loadSummary();
    } catch (err: any) {
      setNotice(err?.message || "Failed to update identity review.");
    } finally {
      setReviewingIdentityId(null);
    }
  };

  const handleSaveAiConfig = async () => {
    if (!canRetry || !aiConfigDraft) return;
    setSavingAiConfig(true);
    setNotice(null);
    try {
      const res = await api.admin.aiProviders.updateConfig({
        openAiFallbackEnabled: Boolean(aiConfigDraft.openAiFallbackEnabled),
        allowFallbackOnQuotaExhausted: Boolean(aiConfigDraft.allowFallbackOnQuotaExhausted),
        allowFallbackOnBillingErrors: Boolean(aiConfigDraft.allowFallbackOnBillingErrors),
        disabledFallbackTaskIds: aiConfigDraft.disabledFallbackTaskIds || [],
        maxPrimaryRetries: Math.max(0, Math.min(2, Number(aiConfigDraft.maxPrimaryRetries ?? 1))),
        cooldownSeconds: Math.max(15, Math.min(600, Number(aiConfigDraft.cooldownSeconds ?? 60))),
        requestTimeoutMs: Math.max(5000, Math.min(45000, Number(aiConfigDraft.requestTimeoutMs ?? 25000))),
      });
      setAiStatus(res);
      setAiConfigDraft({
        openAiFallbackEnabled:
          res.config.openAiFallbackEnabled !== undefined
            ? res.config.openAiFallbackEnabled
            : res.config.effectiveOpenAiFallbackEnabled,
        allowFallbackOnQuotaExhausted: res.config.allowFallbackOnQuotaExhausted,
        allowFallbackOnBillingErrors: res.config.allowFallbackOnBillingErrors,
        disabledFallbackTaskIds: [...(res.config.disabledFallbackTaskIds || [])],
        maxPrimaryRetries: res.config.maxPrimaryRetries,
        cooldownSeconds: res.config.cooldownSeconds,
        requestTimeoutMs: res.config.requestTimeoutMs,
      });
      setNotice("AI provider governance settings saved.");
    } catch (err: any) {
      setNotice(err?.message || "Failed to update AI provider governance settings.");
    } finally {
      setSavingAiConfig(false);
    }
  };

  const handleTestAiConnectivity = async (provider: "all" | "google_gemini" | "openai" = "all") => {
    if (!canRetry) return;
    setTestingAiConnectivity(true);
    setNotice(null);
    try {
      const res = await api.admin.aiProviders.testConnectivity(provider);
      setAiStatus(res);
      const parts: string[] = [];
      if (res.results.google_gemini) {
        parts.push(`Gemini: ${res.results.google_gemini.status}`);
      }
      if (res.results.openai) {
        parts.push(`OpenAI: ${res.results.openai.status}`);
      }
      setNotice(`Connectivity check completed (${parts.join(" · ") || "no providers tested"}).`);
    } catch (err: any) {
      setNotice(err?.message || "AI provider connectivity check failed.");
    } finally {
      setTestingAiConnectivity(false);
    }
  };

  const toggleAiTaskFallback = (taskId: string, currentlyAllowed: boolean) => {
    if (!canRetry || !aiConfigDraft) return;
    const currentDisabled = new Set(aiConfigDraft.disabledFallbackTaskIds || []);
    if (currentlyAllowed) {
      currentDisabled.add(taskId);
    } else {
      currentDisabled.delete(taskId);
    }
    setAiConfigDraft({
      ...aiConfigDraft,
      disabledFallbackTaskIds: Array.from(currentDisabled),
    });
  };

  if (loading && !summary) {
    return <AdminPanelGridSkeleton panels={4} />;
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {notice && (
        <div className="px-4 py-3 rounded-xl border border-blue-500/40 bg-blue-500/10 text-theme-main text-xs flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Full Platform Systems Inventory Banner */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
            <Boxes className="w-4 h-4 text-theme-accent" />
            <span>Complete Platform Systems Inventory</span>
          </div>
          <p className="text-xs text-theme-muted">
            {inventorySummary
              ? `${inventorySummary.total} repository subsystems discovered (${inventorySummary.operational} operational, ${inventorySummary.notConfigured} missing credentials, ${inventorySummary.metadataOnly} metadata descriptors).`
              : "Inspect Core Platform, Infrastructure, Payments, AI, Creative Studio, Discoverability & Connector readiness."}
          </p>
        </div>
        {onOpenInventory && (
          <button
            type="button"
            onClick={onOpenInventory}
            className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer hover:opacity-95"
          >
            <span>Open Systems Inventory</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Integration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Payment Gateways */}
        <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <span>Payment Providers</span>
            </h3>
          </div>
          <div className="space-y-2 text-xs">
            {(summary?.paymentProviders || []).map((p) => (
              <div
                key={p.provider}
                className="flex items-center justify-between py-1.5 border-b border-theme-main/60 last:border-0"
              >
                <div>
                  <div className="font-semibold text-theme-main capitalize">{p.provider}</div>
                  <div className="text-[10px] text-theme-muted">{p.mode}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                    p.configured && p.mode === "live"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : p.configured && p.mode === "test"
                      ? "bg-sky-500/15 text-sky-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  {p.configured ? (p.mode === "test" ? "TEST MODE" : "LIVE READY") : "NOT CONFIGURED"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Studio Connectivity */}
        <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Creative AI Providers</span>
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-theme-main/60">
              <span className="text-theme-muted">Gemini (Primary)</span>
              <span
                className={`font-mono font-bold text-[11px] ${
                  summary?.aiProvider?.configured ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {summary?.aiProvider?.configured ? "CONFIGURED" : "EDITORIAL FALLBACK"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-theme-main/60">
              <span className="text-theme-muted">OpenAI Fallback</span>
              <span
                className={`font-mono font-bold text-[11px] ${
                  aiStatus?.config?.effectiveOpenAiFallbackEnabled
                    ? "text-sky-400"
                    : aiStatus?.providers?.find((p) => p.provider === "openai")?.configured
                    ? "text-zinc-300"
                    : "text-theme-muted"
                }`}
              >
                {aiStatus?.config?.effectiveOpenAiFallbackEnabled
                  ? "ENABLED (OPT-IN)"
                  : aiStatus?.providers?.find((p) => p.provider === "openai")?.configured
                  ? "CONFIGURED · OFF"
                  : "UNCONFIGURED"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-theme-muted">Primary Text Model</span>
              <span className="font-mono text-theme-main text-[11px]">
                {summary?.aiProvider?.activeTextModel || "None"}
              </span>
            </div>
          </div>
        </div>

        {/* External Social OAuth Status */}
        <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-400" />
            <span>Social Auto-Publishing</span>
          </h3>
          <div className="space-y-2 text-xs">
            <span className="inline-block px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-zinc-500/15 text-zinc-300 border border-zinc-600/40">
              {summary?.socialAutoPublishSupported ? "OAUTH CONNECTED" : "MANUAL TRACKER ACTIVE"}
            </span>
            <p className="text-[11px] text-theme-muted leading-relaxed">
              {summary?.socialAutoPublishNote ||
                "External social APIs are not auto-posting. Use Campaign & Studio exports alongside manual posting confirmation."}
            </p>
          </div>
        </div>
      </div>

      {/* Provider-Independent AI Governance & Fallback */}
      {aiStatus && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Activity className="w-4 h-4 text-theme-accent" />
                <span>AI Provider Governance &amp; Fallback</span>
              </h3>
              <p className="text-xs text-theme-muted">
                Google Gemini remains primary for all AI tasks. OpenAI acts strictly as an optional opt-in fallback for compatible text and structured JSON tasks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canRetry && (
                <button
                  type="button"
                  disabled={testingAiConnectivity}
                  onClick={() => void handleTestAiConnectivity("all")}
                  className="px-3.5 py-1.5 rounded-xl border border-theme-main text-xs font-semibold text-theme-main hover:border-theme-accent flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className={`w-3.5 h-3.5 ${testingAiConnectivity ? "animate-pulse" : ""}`} />
                  <span>{testingAiConnectivity ? "Testing…" : "Test Connectivity"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadSummary()}
                className="px-3 py-1.5 rounded-xl border border-theme-main text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Runtime Provider Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {aiStatus.providers.map((p) => {
              const isCooldown = p.circuitState === "open";
              const badgeClass = !p.configured
                ? "bg-zinc-500/15 text-zinc-300"
                : isCooldown
                ? "bg-rose-500/15 text-rose-400"
                : p.enabled
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-amber-500/15 text-amber-400";
              const badgeText = !p.configured
                ? "UNCONFIGURED"
                : isCooldown
                ? `COOLDOWN (${p.cooldownRemainingSeconds}s)`
                : p.enabled
                ? p.role === "primary"
                  ? "ACTIVE PRIMARY"
                  : "FALLBACK ENABLED"
                : "DISABLED";
              return (
                <div
                  key={p.provider}
                  className="rounded-xl border border-theme-main/80 bg-theme-surface/40 p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-theme-main">{p.label}</div>
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${badgeClass}`}>
                      {badgeText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                    <div className="text-theme-muted">Circuit State</div>
                    <div className="font-mono text-theme-main text-right">{p.circuitState}</div>
                    <div className="text-theme-muted">Text Model</div>
                    <div className="font-mono text-theme-main text-right truncate" title={p.models.text}>
                      {p.models.text || "—"}
                    </div>
                    {p.models.image && (
                      <>
                        <div className="text-theme-muted">Image Model</div>
                        <div className="font-mono text-theme-main text-right truncate" title={p.models.image}>
                          {p.models.image}
                        </div>
                      </>
                    )}
                    <div className="text-theme-muted">Last Metadata Probe</div>
                    <div className="font-mono text-right">
                      <span
                        className={
                          p.lastTestStatus === "healthy"
                            ? "text-emerald-400"
                            : p.lastTestStatus === "error"
                            ? "text-rose-400"
                            : "text-theme-muted"
                        }
                      >
                        {p.lastTestStatus}
                        {p.lastTestLatencyMs !== null ? ` (${p.lastTestLatencyMs}ms)` : ""}
                      </span>
                    </div>
                    <div className="text-theme-muted">Last Error Category</div>
                    <div className="font-mono text-theme-main text-right">
                      {p.lastErrorCategory || "none"}
                    </div>
                    <div className="text-theme-muted">Last Success</div>
                    <div className="font-mono text-theme-muted text-right">
                      {p.lastSuccessAt ? new Date(p.lastSuccessAt).toLocaleTimeString() : "—"}
                    </div>
                  </div>
                  {p.lastTestMessage && (
                    <div className="text-[11px] text-theme-muted pt-1 border-t border-theme-main/50">
                      {p.lastTestMessage}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Telemetry Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-theme-main/60 p-3">
              <div className="text-[10px] uppercase text-theme-muted">Recorded Events</div>
              <div className="font-mono text-base font-bold text-theme-main tabular-nums">
                {aiStatus.summaryStats.totalEvents}
              </div>
            </div>
            <div className="rounded-xl border border-theme-main/60 p-3">
              <div className="text-[10px] uppercase text-theme-muted">Gemini Primary OK</div>
              <div className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                {aiStatus.summaryStats.geminiSuccessCount}
              </div>
            </div>
            <div className="rounded-xl border border-theme-main/60 p-3">
              <div className="text-[10px] uppercase text-theme-muted">OpenAI Fallbacks</div>
              <div className="font-mono text-base font-bold text-sky-400 tabular-nums">
                {aiStatus.summaryStats.openAiFallbackSuccessCount}
              </div>
            </div>
            <div className="rounded-xl border border-theme-main/60 p-3">
              <div className="text-[10px] uppercase text-theme-muted">Rate Limits / Fails</div>
              <div className="font-mono text-base font-bold text-amber-400 tabular-nums">
                {aiStatus.summaryStats.rateLimitCount} / {aiStatus.summaryStats.failureCount}
              </div>
            </div>
          </div>

          {/* Governance Controls */}
          {aiConfigDraft && (
            <div className="rounded-xl border border-theme-main/80 p-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-theme-main flex items-center gap-1.5">
                  {!canRetry && <Lock className="w-3.5 h-3.5 text-theme-muted" />}
                  <span>Fallback Policy Controls {!canRetry ? "(Read-only for support role)" : ""}</span>
                </div>
                {canRetry && (
                  <button
                    type="button"
                    disabled={savingAiConfig}
                    onClick={() => void handleSaveAiConfig()}
                    className="px-3.5 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingAiConfig ? "Saving…" : "Save AI Policy"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canRetry}
                    checked={Boolean(aiConfigDraft.openAiFallbackEnabled)}
                    onChange={(e) =>
                      setAiConfigDraft({ ...aiConfigDraft, openAiFallbackEnabled: e.target.checked })
                    }
                    className="mt-0.5 accent-blue-500"
                  />
                  <span>
                    <span className="font-semibold text-theme-main block">Enable OpenAI Fallback</span>
                    <span className="text-[11px] text-theme-muted">
                      Requires server-side OPENAI_API_KEY. Env flag: {aiStatus.config.envFallbackFlag ? "true" : "false"}.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canRetry}
                    checked={Boolean(aiConfigDraft.allowFallbackOnQuotaExhausted)}
                    onChange={(e) =>
                      setAiConfigDraft({
                        ...aiConfigDraft,
                        allowFallbackOnQuotaExhausted: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-blue-500"
                  />
                  <span>
                    <span className="font-semibold text-theme-main block">Fallback on Quota / 429</span>
                    <span className="text-[11px] text-theme-muted">
                      Allows eligible text tasks to fail over when Gemini rate-limits or hits quota.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canRetry}
                    checked={Boolean(aiConfigDraft.allowFallbackOnBillingErrors)}
                    onChange={(e) =>
                      setAiConfigDraft({
                        ...aiConfigDraft,
                        allowFallbackOnBillingErrors: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-blue-500"
                  />
                  <span>
                    <span className="font-semibold text-theme-main block">Fallback on Billing Exhaustion</span>
                    <span className="text-[11px] text-theme-muted">
                      Off by default. Turn on only if approved to spend on OpenAI during billing stops.
                    </span>
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="text-[11px] text-theme-muted block">Max Primary Retries (0–2)</span>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    disabled={!canRetry}
                    value={aiConfigDraft.maxPrimaryRetries ?? 1}
                    onChange={(e) =>
                      setAiConfigDraft({
                        ...aiConfigDraft,
                        maxPrimaryRetries: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-surface px-2.5 py-1.5 font-mono text-xs text-theme-main disabled:opacity-60"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-theme-muted block">Cooldown Seconds (15–600)</span>
                  <input
                    type="number"
                    min={15}
                    max={600}
                    disabled={!canRetry}
                    value={aiConfigDraft.cooldownSeconds ?? 60}
                    onChange={(e) =>
                      setAiConfigDraft({
                        ...aiConfigDraft,
                        cooldownSeconds: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-surface px-2.5 py-1.5 font-mono text-xs text-theme-main disabled:opacity-60"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-theme-muted block">Request Timeout ms (5000–45000)</span>
                  <input
                    type="number"
                    min={5000}
                    max={45000}
                    step={500}
                    disabled={!canRetry}
                    value={aiConfigDraft.requestTimeoutMs ?? 25000}
                    onChange={(e) =>
                      setAiConfigDraft({
                        ...aiConfigDraft,
                        requestTimeoutMs: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-surface px-2.5 py-1.5 font-mono text-xs text-theme-main disabled:opacity-60"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Task Compatibility Matrix */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-theme-main">
                Task Compatibility Matrix ({aiStatus.tasks.length} registered tasks)
              </div>
              <button
                type="button"
                onClick={() => setShowAllAiTasks((prev) => !prev)}
                className="text-[11px] font-semibold text-theme-accent hover:underline cursor-pointer"
              >
                {showAllAiTasks ? "Show Compact View" : "Show All Tasks"}
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-theme-main/70">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-theme-main text-[10px] uppercase text-theme-muted">
                    <th className="py-2 px-3">Task &amp; Surface</th>
                    <th className="py-2 px-2">Modality</th>
                    <th className="py-2 px-2">OpenAI Compatibility</th>
                    <th className="py-2 px-3 text-right">Fallback Allowed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme-main/40">
                  {(showAllAiTasks ? aiStatus.tasks : aiStatus.tasks.slice(0, 10)).map((task) => {
                    const isDisabledInDraft = (aiConfigDraft?.disabledFallbackTaskIds || []).includes(task.taskId);
                    const draftAllowed = task.openAiFallbackSupported && task.defaultAllowedForFallback && !isDisabledInDraft;
                    return (
                      <tr key={task.taskId}>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-theme-main">{task.label}</div>
                          <div className="text-[10px] text-theme-muted font-mono">
                            {task.taskId} · {task.surface}
                          </div>
                        </td>
                        <td className="py-2 px-2 font-mono text-theme-muted">{task.modality}</td>
                        <td className="py-2 px-2">
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                              task.openAiFallbackSupported
                                ? "bg-sky-500/15 text-sky-400"
                                : "bg-zinc-500/15 text-zinc-400"
                            }`}
                          >
                            {task.openAiFallbackSupported ? "COMPATIBLE" : "GEMINI ONLY"}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {task.openAiFallbackSupported ? (
                            <input
                              type="checkbox"
                              aria-label={`Allow OpenAI fallback for ${task.taskId}`}
                              disabled={!canRetry}
                              checked={draftAllowed}
                              onChange={() => toggleAiTaskFallback(task.taskId, draftAllowed)}
                              className="accent-blue-500"
                            />
                          ) : (
                            <span className="text-[10px] text-theme-muted" title={task.eligibilityReason}>
                              Locked
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Sanitized Execution Telemetry */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-theme-main">
              Recent Sanitized Execution Telemetry (no prompts, outputs, or secrets)
            </div>
            {aiStatus.telemetry.length === 0 ? (
              <div className="py-6 text-center text-xs text-theme-muted border border-theme-main/50 rounded-xl">
                No AI execution telemetry recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-theme-main/70">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-theme-main text-[10px] uppercase text-theme-muted">
                      <th className="py-2 px-3">Task</th>
                      <th className="py-2 px-2">Provider / Model</th>
                      <th className="py-2 px-2">Outcome</th>
                      <th className="py-2 px-2">Reason</th>
                      <th className="py-2 px-2 text-right">Duration</th>
                      <th className="py-2 px-2 text-right">Est. Cost</th>
                      <th className="py-2 px-3 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-theme-main/40">
                    {aiStatus.telemetry.slice(0, 20).map((evt) => (
                      <tr key={evt.id}>
                        <td className="py-2 px-3 font-mono text-theme-main">{evt.taskId}</td>
                        <td className="py-2 px-2">
                          <div className="font-mono text-theme-main">{evt.provider}</div>
                          <div className="text-[10px] font-mono text-theme-muted">{evt.model}</div>
                        </td>
                        <td className="py-2 px-2">
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                              evt.outcome === "success"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : evt.outcome === "fallback_success"
                                ? "bg-sky-500/15 text-sky-400"
                                : evt.outcome === "failed"
                                ? "bg-rose-500/15 text-rose-400"
                                : "bg-zinc-500/15 text-zinc-300"
                            }`}
                          >
                            {evt.outcome}
                          </span>
                        </td>
                        <td className="py-2 px-2 font-mono text-theme-muted">
                          {evt.fallbackReasonCategory || evt.failureCategory || "—"}
                        </td>
                        <td className="py-2 px-2 font-mono tabular-nums text-theme-muted text-right">
                          {evt.durationMs}ms ({evt.attempts}x)
                        </td>
                        <td className="py-2 px-2 font-mono tabular-nums text-theme-muted text-right" title={evt.costBasis}>
                          {evt.estimatedCostUsd !== null ? `$${evt.estimatedCostUsd.toFixed(5)}` : "n/a"}
                        </td>
                        <td className="py-2 px-3 font-mono text-theme-muted text-right">
                          {new Date(evt.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Connected Music Platform Readiness */}
      {summary?.connectedMusic && (() => {
        const cm = summary.connectedMusic;
        const enc = cm.encryption;
        const oauthStore = cm.oauthStateStore;
        const csp = cm.csp;
        return (
          <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-main pb-3">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                  <Radio className="w-4 h-4 text-theme-accent" />
                  <span>Connected Music Platform Readiness</span>
                </h3>
                <p className="text-xs text-theme-muted">
                  Canonical Origin:{" "}
                  <span
                    className={`font-mono ${
                      cm.appOriginConflict || cm.appOriginValid === false
                        ? "text-rose-400 font-semibold"
                        : "text-theme-main"
                    }`}
                  >
                    {cm.appOrigin}
                  </span>
                  {cm.appOriginSource && (
                    <span className="ml-1.5 font-mono text-[10px] text-theme-muted">
                      ({cm.appOriginSource})
                    </span>
                  )}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-theme-muted">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Zero secrets, keys, or tokens exposed
              </span>
            </div>

            {cm.appOriginIssue && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cm.appOriginIssue}</span>
              </div>
            )}

            {/* Security & Runtime Subsystem Status */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
              <div className="rounded-xl border border-theme-main bg-black/20 p-3 space-y-1">
                <div className="font-semibold text-theme-main">Token Encryption Key</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-theme-muted">Status</span>
                  <span
                    className={`font-mono font-bold ${
                      enc?.canEncryptNew && enc.state === "ready"
                        ? "text-emerald-400"
                        : enc?.state === "ephemeral_dev"
                        ? "text-sky-400"
                        : "text-amber-400"
                    }`}
                  >
                    {enc?.state || (cm.encryptionKeyConfigured ? "ready" : "missing_dedicated_key")}
                  </span>
                </div>
                {enc?.activeKeyId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-theme-muted">Active Key ID</span>
                    <span className="font-mono text-theme-main">{enc.activeKeyId}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-theme-muted">Legacy Decrypt Ring</span>
                  <span className="font-mono text-theme-main">
                    {enc?.legacyFallbackDecryptReady
                      ? `Ready (${enc.previousKeysCount} prev)`
                      : "None"}
                  </span>
                </div>
                {enc?.issue && <div className="text-[10px] text-amber-400 pt-0.5">{enc.issue}</div>}
              </div>

              <div className="rounded-xl border border-theme-main bg-black/20 p-3 space-y-1">
                <div className="font-semibold text-theme-main">OAuth State Store</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-theme-muted">Backend</span>
                  <span
                    className={`font-mono font-bold ${
                      oauthStore?.ready && oauthStore.durable
                        ? "text-emerald-400"
                        : oauthStore?.ready
                        ? "text-sky-400"
                        : "text-rose-400"
                    }`}
                  >
                    {oauthStore?.mode || "unknown"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-theme-muted">Serverless Safe</span>
                  <span className="font-mono text-theme-main">
                    {oauthStore?.durable ? "Durable SQL" : "Dev Local Only"}
                  </span>
                </div>
                {oauthStore?.issue && (
                  <div className="text-[10px] text-rose-400 pt-0.5">{oauthStore.issue}</div>
                )}
              </div>

              <div className="rounded-xl border border-theme-main bg-black/20 p-3 space-y-1">
                <div className="font-semibold text-theme-main">Apple MusicKit CSP</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-theme-muted">Script CDN</span>
                  <span
                    className={`font-mono font-bold ${
                      csp?.appleMusicKitScriptAllowed ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {csp?.appleMusicKitScriptAllowed ? "Allowed" : "Blocked"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-theme-muted">Auth Frame</span>
                  <span
                    className={`font-mono font-bold ${
                      csp?.appleMusicKitFrameAllowed ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {csp?.appleMusicKitFrameAllowed ? "Allowed" : "Blocked"}
                  </span>
                </div>
                <div className="text-[10px] text-theme-muted truncate" title={csp?.scriptOrigins?.join(", ")}>
                  Recent events logged: {cm.recentEvents.length}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {cm.providers.map((p) => (
                <div
                  key={p.provider}
                  className="rounded-xl border border-theme-main bg-black/20 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-theme-main">{p.displayName}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                        p.configured
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {p.configured ? "CONFIGURED" : "NEEDS ENV"}
                    </span>
                  </div>
                  <div className="text-[11px] text-theme-muted space-y-1">
                    <div>
                      Auth: <span className="font-mono text-theme-main">{p.authMethod}</span>
                      {p.tierMode ? ` (${p.tierMode})` : ""}
                    </div>
                    {p.credentialSource && (
                      <div>
                        Credentials: <span className="font-mono text-theme-main">{p.credentialSource}</span>
                      </div>
                    )}
                    {p.deprecatedFallbackActive && (
                      <div className="text-[10px] text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Using deprecated GOOGLE_CLIENT_* fallback — migrate to YOUTUBE_CLIENT_*</span>
                      </div>
                    )}
                    {p.approvalStatus && (
                      <div className="text-[10px] text-theme-muted">
                        Access: <span className="text-theme-main">{p.approvalStatus}</span>
                      </div>
                    )}
                    <div>
                      Workspaces: <span className="font-mono text-theme-main">{p.connectedWorkspacesCount}</span> connected ·{" "}
                      <span className="font-mono text-rose-400">{p.errorOrExpiredCount}</span> attention
                    </div>
                    {p.redirectUri && (
                      <div className="truncate font-mono text-[10px]" title={p.redirectUri}>
                        Callback: {p.redirectUri}
                      </div>
                    )}
                    {p.missingEnvVars.length > 0 && (
                      <div className="text-[10px] text-amber-400">
                        Missing: {p.missingEnvVars.join(", ")}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Centralized Music Intelligence Controls, Cache Metrics & Conflict Queue */}
      {musicIntelOverview && musicIntelDraft && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Radio className="w-4 h-4 text-theme-accent" />
                <span>Centralized Music Intelligence</span>
              </h3>
              <p className="text-xs text-theme-muted">
                Platform-level lookup controls, identity conflict queue, and public catalog cache health (artist OAuth not required).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!canRetry && (
                <span className="px-2.5 py-1 rounded-lg border border-theme-main text-[10px] font-mono uppercase text-theme-muted">
                  Read-Only ({currentUserRole})
                </span>
              )}
              {canRetry && (
                <button
                  type="button"
                  disabled={savingIntelConfig}
                  onClick={() => void handleSaveMusicIntelConfig()}
                  className="px-3.5 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${savingIntelConfig ? "animate-spin" : ""}`} />
                  <span>{savingIntelConfig ? "Saving…" : "Save Intelligence Settings"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Platform Lookup Readiness */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {musicIntelOverview.providerCapabilities.map((cap) => (
              <div
                key={cap.provider}
                className="rounded-xl border border-theme-main bg-black/20 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-theme-main">{cap.displayName}</span>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                      cap.publicLookupReady
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-amber-500/15 text-amber-400"
                    }`}
                  >
                    {cap.publicLookupReady ? "PUBLIC LOOKUP READY" : "LIMITED / FALLBACK"}
                  </span>
                </div>
                <div className="text-[11px] text-theme-muted">
                  Mode: <span className="font-mono text-theme-main">{cap.mode}</span>
                </div>
                {cap.restrictionNote && (
                  <div className="text-[10px] text-theme-muted leading-relaxed">
                    {cap.restrictionNote}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Capability & Provider Toggles + Cache TTL */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl border border-theme-main bg-black/20 p-4 space-y-2.5">
              <div className="font-semibold text-theme-main">Feature Modules</div>
              {(
                [
                  ["artistMatching", "Artist Identity Matching"],
                  ["releaseVerification", "Release Link Verification"],
                  ["playlistDiscovery", "Public Playlist Discovery"],
                  ["epkPromotionContext", "EPK & Promo Grounding"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 text-[11px] text-theme-muted cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    disabled={!canRetry}
                    checked={Boolean(musicIntelDraft.capabilities[key])}
                    onChange={(e) =>
                      setMusicIntelDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              capabilities: {
                                ...prev.capabilities,
                                [key]: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="accent-[var(--color-accent,#FF1E1E)]"
                  />
                </label>
              ))}
            </div>

            <div className="rounded-xl border border-theme-main bg-black/20 p-4 space-y-2.5">
              <div className="font-semibold text-theme-main">Enabled Intelligence Providers</div>
              {(
                [
                  ["spotify", "Spotify Public Catalog"],
                  ["apple_music", "Apple Music Catalog"],
                  ["youtube_music", "YouTube / YouTube Music"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 text-[11px] text-theme-muted cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    disabled={!canRetry}
                    checked={Boolean(musicIntelDraft.providers[key])}
                    onChange={(e) =>
                      setMusicIntelDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              providers: {
                                ...prev.providers,
                                [key]: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="accent-[var(--color-accent,#FF1E1E)]"
                  />
                </label>
              ))}

              <div className="pt-2 border-t border-theme-main/50 flex items-center justify-between gap-2">
                <label htmlFor="mi-cache-ttl" className="text-[11px] text-theme-muted">
                  Cache TTL (mins)
                </label>
                <input
                  id="mi-cache-ttl"
                  type="number"
                  min={5}
                  max={1440}
                  disabled={!canRetry}
                  value={musicIntelDraft.cacheTtlMinutes}
                  onChange={(e) => {
                    const nextVal = Math.max(5, Math.min(1440, Number(e.target.value) || 60));
                    setMusicIntelDraft((prev) =>
                      prev ? { ...prev, cacheTtlMinutes: nextVal } : prev
                    );
                  }}
                  className="w-20 px-2 py-1 rounded border border-theme-main bg-black/30 font-mono text-[11px] text-theme-main text-right"
                />
              </div>
            </div>

            <div className="rounded-xl border border-theme-main bg-black/20 p-4 space-y-2">
              <div className="font-semibold text-theme-main">Identity &amp; Cache Telemetry</div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-theme-main/60 p-2">
                  <div className="text-theme-muted">Identities</div>
                  <div className="font-mono font-bold text-theme-main text-sm">
                    {musicIntelOverview.metrics.totalIdentities}
                  </div>
                </div>
                <div className="rounded-lg border border-theme-main/60 p-2">
                  <div className="text-theme-muted">Verified</div>
                  <div className="font-mono font-bold text-emerald-400 text-sm">
                    {musicIntelOverview.metrics.confirmedOrVerified}
                  </div>
                </div>
                <div className="rounded-lg border border-theme-main/60 p-2">
                  <div className="text-theme-muted">Needs Review</div>
                  <div className="font-mono font-bold text-amber-400 text-sm">
                    {musicIntelOverview.metrics.needsReviewCount}
                  </div>
                </div>
                <div className="rounded-lg border border-theme-main/60 p-2">
                  <div className="text-theme-muted">Cache Hits / Misses</div>
                  <div className="font-mono font-bold text-theme-main text-sm">
                    {musicIntelOverview.metrics.cacheHits} / {musicIntelOverview.metrics.cacheMisses}
                  </div>
                </div>
              </div>
              <div className="text-[10px] text-theme-muted flex items-center justify-between pt-1">
                <span>Active cache entries: {musicIntelOverview.metrics.cacheEntries}</span>
                <span>Stale fallbacks: {musicIntelOverview.metrics.staleFallbacks}</span>
              </div>
            </div>
          </div>

          {/* Identity Conflict & Review Queue */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-theme-main">
                Artist Identity Review Queue ({musicIntelOverview.conflictQueue.length})
              </h4>
              <span className="text-[10px] text-theme-muted">
                Manual verification or provider URL override for ambiguous/flagged profiles
              </span>
            </div>

            {musicIntelOverview.conflictQueue.length === 0 ? (
              <div className="rounded-xl border border-theme-main/60 bg-black/20 p-4 text-xs text-theme-muted flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>No unresolved artist identity conflicts in queue.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {musicIntelOverview.conflictQueue.slice(0, 12).map((item) => {
                  const busy = reviewingIdentityId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-theme-main bg-black/20 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-theme-main">
                            {item.artistStageName || item.workspaceName || item.workspaceId}
                          </span>
                          <span className="px-2 py-0.5 rounded font-mono text-[10px] uppercase bg-zinc-500/20 text-zinc-200">
                            {item.provider}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                              item.status === "rejected"
                                ? "bg-rose-500/15 text-rose-400"
                                : "bg-amber-500/15 text-amber-400"
                            }`}
                          >
                            {item.status.replace("_", " ")} ({item.confidenceScore}%)
                          </span>
                        </div>
                        <div className="text-[11px] text-theme-muted truncate">
                          Matched: <span className="text-theme-main">{item.displayName}</span> ·{" "}
                          <a
                            href={item.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline hover:text-theme-main"
                          >
                            {item.externalUrl}
                          </a>
                        </div>
                        {item.mismatchReason && (
                          <div className="text-[10px] text-amber-300">
                            Note: {item.mismatchReason}
                          </div>
                        )}
                      </div>

                      {canRetry && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            type="url"
                            placeholder="Override HTTPS provider URL…"
                            value={overrideUrlByIdentity[item.id] || ""}
                            onChange={(e) =>
                              setOverrideUrlByIdentity((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="w-56 px-2.5 py-1 rounded-lg border border-theme-main bg-black/30 text-[11px] text-theme-main font-mono"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewMusicIdentity(item.id, "override_url")}
                            className="px-2.5 py-1 rounded-lg border border-theme-main text-[11px] font-semibold text-theme-main hover:border-theme-accent cursor-pointer disabled:opacity-50"
                          >
                            Override URL
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewMusicIdentity(item.id, "verify")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewMusicIdentity(item.id, "reject")}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Intelligence Events (No secrets / PII) */}
          {musicIntelOverview.recentEvents.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-theme-main/60">
              <div className="text-[11px] font-semibold text-theme-muted uppercase tracking-wider">
                Recent Intelligence Events
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                {musicIntelOverview.recentEvents.slice(0, 6).map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-lg border border-theme-main/50 bg-black/20 px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] text-theme-muted">
                        {evt.provider} · {evt.capability} ·{" "}
                        <span
                          className={
                            evt.status === "error"
                              ? "text-rose-400"
                              : evt.status === "stale"
                              ? "text-amber-400"
                              : "text-emerald-400"
                          }
                        >
                          {evt.status}
                        </span>
                      </div>
                      <div className="text-theme-main truncate" title={evt.message}>
                        {evt.message}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-theme-muted shrink-0">
                      {new Date(evt.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Email Notification Outbox Table */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
          <div>
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <MailCheck className="w-4 h-4 text-theme-accent" />
              <span>Notification &amp; Email Dispatch Outbox</span>
            </h3>
            <p className="text-xs text-theme-muted">
              Provider: <span className="font-mono text-theme-main">{summary?.emailHealth?.activeProvider || "none"}</span>{" "}
              (<span className="font-mono text-theme-main">{summary?.emailHealth?.mode || "disabled"}</span>) · Failed:{" "}
              <span className="font-mono tabular-nums text-rose-400">
                {(summary?.emailHealth?.stats?.failed || 0) + (summary?.emailHealth?.stats?.deadLetter || 0)}
              </span> · Pending:{" "}
              <span className="font-mono tabular-nums text-amber-400">{summary?.emailHealth?.stats?.pending || 0}</span> · Delivered:{" "}
              <span className="font-mono tabular-nums text-emerald-400">{summary?.emailHealth?.stats?.delivered || 0}</span>
              {(summary?.emailHealth?.stats?.testSent || 0) > 0 && (
                <>
                  {" "}· Test Sent:{" "}
                  <span className="font-mono tabular-nums text-sky-400">{summary?.emailHealth?.stats?.testSent}</span>
                </>
              )}
            </p>
            {summary?.emailHealth?.isTestMode && (
              <p className="text-[11px] text-amber-400 mt-1">
                Resend test mode active — outbound emails redirect to the configured test inbox until a custom domain is verified.
              </p>
            )}
            {Array.isArray(summary?.emailHealth?.issues) && summary.emailHealth.issues.length > 0 && (
              <p className="text-[11px] text-rose-400 mt-1">{summary.emailHealth.issues[0]}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenEmailStudio && (
              <button
                type="button"
                onClick={onOpenEmailStudio}
                className="px-3.5 py-1.5 rounded-xl border border-theme-main text-xs font-semibold text-theme-main hover:border-theme-accent flex items-center gap-1.5 cursor-pointer"
              >
                <span>Open Email Studio</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            {canRetry && (
              <button
                type="button"
                disabled={retrying}
                onClick={() => void handleRetryFailed()}
                className="px-3.5 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${retrying ? "animate-spin" : ""}`} />
                <span>{retrying ? "Retrying…" : "Retry Failed Deliveries"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadSummary()}
              className="px-3 py-1.5 rounded-xl border border-theme-main text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {(summary?.outboxRecords || []).length === 0 ? (
          <div className="py-10 text-center text-xs text-theme-muted space-y-1">
            <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-400" />
            <div>Outbox queue is clear — no queued or failed dispatches recorded.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-theme-main text-[11px] uppercase text-theme-muted">
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Recipient</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Attempts</th>
                  <th className="py-2">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-main/50">
                {summary?.outboxRecords.slice(0, 25).map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-theme-main">{rec.title || rec.eventType}</div>
                      {rec.lastError && (
                        <div className="text-[10px] text-rose-400 flex items-center gap-1 mt-0.5">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{rec.lastError}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-theme-muted">
                      {rec.recipientEmail || rec.channel}
                      {rec.isTestMode && rec.deliveredTo && (
                        <div className="text-[10px] text-sky-400">→ {rec.deliveredTo}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                          rec.status === "delivered"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : rec.status === "test_sent"
                            ? "bg-sky-500/15 text-sky-400"
                            : rec.status === "simulated"
                            ? "bg-zinc-500/15 text-zinc-300"
                            : rec.status === "failed" || rec.status === "dead_letter"
                            ? "bg-rose-500/15 text-rose-400"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-theme-muted">
                      {rec.attempts}/{rec.maxAttempts}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-theme-muted">
                      {rec.updatedAt ? new Date(rec.updatedAt).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
