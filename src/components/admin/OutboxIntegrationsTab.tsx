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
} from "lucide-react";
import { api } from "../../services/api";
import {
  ConnectedMusicAdminDiagnostics,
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
  const [summary, setSummary] = useState<{
    paymentProviders: PaymentProviderStatusItem[];
    aiProvider: { configured: boolean; activeTextModel: string };
    emailHealth: any;
    outboxRecords: any[];
    socialAutoPublishSupported: boolean;
    socialAutoPublishNote: string;
    connectedMusic?: ConnectedMusicAdminDiagnostics;
  } | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const [res, invRes] = await Promise.all([
        api.admin.getIntegrationsSummary(),
        api.admin.getConnectionsInventory().catch(() => null),
      ]);
      setSummary(res.summary);
      if (invRes?.inventory?.totals) {
        setInventorySummary(invRes.inventory.totals);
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
            <span>Creative AI Provider</span>
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-theme-main/60">
              <span className="text-theme-muted">Status</span>
              <span
                className={`font-mono font-bold text-[11px] ${
                  summary?.aiProvider?.configured ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {summary?.aiProvider?.configured ? "CONFIGURED" : "EDITORIAL ENGINE FALLBACK"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-theme-muted">Configured Model</span>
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
