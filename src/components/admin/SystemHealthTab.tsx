import React, { useState, useEffect } from "react";
import {
  Server,
  Database,
  Zap,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  Lock,
} from "lucide-react";
import { api } from "../../services/api";
import { AdminPanelGridSkeleton } from "../skeletons/ModuleSkeletons";

export const SystemHealthTab: React.FC = () => {
  const [health, setHealth] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinging, setPinging] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const activeAbortRef = React.useRef<AbortController | null>(null);

  const fetchHealth = async () => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.admin.getSystemHealth({ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (res.health) {
        setHealth(res.health);
      }
    } catch (err: any) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      setLoadError(
        err instanceof TypeError
          ? "Connection interrupted while loading system health. Please retry."
          : err?.message || "Unable to load system health right now."
      );
    } finally {
      if (activeAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void fetchHealth();
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  const handleRunPing = async () => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setPinging(true);
    setLoadError(null);
    try {
      const res = await api.admin.getSystemHealth({ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (res.health) {
        setHealth(res.health);
      }
    } catch (err: any) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      setLoadError(
        err instanceof TypeError
          ? "Connection interrupted during diagnostic check. Please retry."
          : err?.message || "Health check failed. Please retry."
      );
    } finally {
      if (activeAbortRef.current === controller) {
        setPinging(false);
      }
    }
  };

  const isPostgres = health?.dbEngine === "postgres";
  const aiConfigured = health?.aiStatus === "healthy";
  const readiness = health?.productionReadiness;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-['Space_Grotesk'] text-theme-main flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            Infrastructure Telemetry &amp; Production Readiness
          </h2>
          <p className="text-xs text-theme-muted mt-0.5">
            Separates verified codebase controls from owner infrastructure &amp; environment prerequisites
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunPing}
          disabled={pinging || loading}
          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${pinging ? "animate-spin" : ""}`} />
          <span>Run Diagnostic Check</span>
        </button>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchHealth()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading && !health ? (
        <AdminPanelGridSkeleton panels={4} />
      ) : health ? (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl border border-emerald-500/30 bg-emerald-950/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="text-base font-bold text-theme-main flex flex-wrap items-center gap-2">
                  <span>KeedoHub Runtime is Operational</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/40">
                    {readiness?.runtimeMode ? readiness.runtimeMode.toUpperCase() : "SANDBOX"} · HEALTHY
                  </span>
                </div>
                <div className="text-xs text-theme-muted mt-0.5">
                  Last checked: {health.lastPingAt ? new Date(health.lastPingAt).toLocaleTimeString() : "Just now"}
                </div>
              </div>
            </div>

            <div className="text-right font-mono tabular-nums text-xs text-theme-muted">
              <div>Node: {health.nodeVersion || "v20.x"}</div>
              <div>Memory RSS: {health.memoryUsageMb} MB</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl border border-theme-main bg-theme-card space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-theme-main flex items-center gap-2">
                  <Server className="w-4 h-4 text-theme-accent" />
                  Express Application Server
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>

              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-theme-main/60">
                  <span className="text-theme-muted">Status</span>
                  <span className="text-emerald-400 font-bold">ONLINE (Port 3000)</span>
                </div>
                <div className="flex justify-between py-1 border-b border-theme-main/60">
                  <span className="text-theme-muted">Process Uptime</span>
                  <span className="text-theme-main tabular-nums">
                    {Math.floor((health.uptimeSeconds || 0) / 3600)}h{" "}
                    {Math.floor(((health.uptimeSeconds || 0) % 3600) / 60)}m
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-theme-muted">Memory Footprint</span>
                  <span className="text-theme-main tabular-nums">{health.memoryUsageMb} MB</span>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl border border-theme-main bg-theme-card space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-theme-main flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-400" />
                  {health.dbLabel || (isPostgres ? "PostgreSQL Store" : "File-Backed JSON Store")}
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>

              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-theme-main/60">
                  <span className="text-theme-muted">Entity Records</span>
                  <span className="text-theme-main font-bold tabular-nums">{health.dbRecordsCount} records</span>
                </div>
                <div className="flex justify-between py-1 border-b border-theme-main/60">
                  <span className="text-theme-muted">Payload Size</span>
                  <span className="text-blue-400 font-bold tabular-nums">{health.databaseSizeKb} KB</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-theme-muted">Persistence Mode</span>
                  <span className="text-theme-main">
                    {isPostgres ? "PostgreSQL (App State)" : "Atomic JSON Fallback"}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl border border-theme-main bg-theme-card space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-theme-main flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  Gemini Creative AI
                </span>
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    aiConfigured ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </div>

              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-theme-main/60">
                  <span className="text-theme-muted">Configured Model</span>
                  <span className="text-theme-main font-bold truncate max-w-[160px]">
                    {health.activeTextModel || "Server Default"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-theme-main/60">
                  <span className="text-theme-muted">Measured Latency</span>
                  <span className="text-theme-main font-bold tabular-nums">
                    {health.aiLatencyMs !== null && health.aiLatencyMs !== undefined
                      ? `${health.aiLatencyMs} ms`
                      : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-theme-muted">Connection State</span>
                  <span className={`font-bold ${aiConfigured ? "text-emerald-400" : "text-amber-400"}`}>
                    {aiConfigured ? "KEY CONFIGURED" : "EDITORIAL ENGINE FALLBACK"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Phase 13.2 Production Deployment Readiness Separation */}
          {readiness && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-6 p-5 rounded-2xl border border-theme-main bg-theme-card space-y-3">
                <div className="flex items-center justify-between border-b border-theme-main pb-2.5">
                  <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <span>Environment &amp; Owner Deployment Blockers</span>
                  </h3>
                  <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold">
                    {readiness.deploymentBlockers?.length ?? 0} Pending
                  </span>
                </div>

                {readiness.deploymentBlockers?.length ? (
                  <div className="space-y-2">
                    {readiness.deploymentBlockers.map((item: any) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-theme-main/80 bg-theme-main/30 space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-theme-main">{item.label}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase font-bold ${
                              item.severity === "blocker"
                                ? "bg-rose-500/15 text-rose-500"
                                : "bg-amber-500/15 text-amber-500"
                            }`}
                          >
                            {item.severity}
                          </span>
                        </div>
                        <p className="text-[11px] text-theme-muted leading-relaxed">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-400 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>All production deployment prerequisites verified cleanly.</span>
                  </div>
                )}
              </div>

              <div className="xl:col-span-6 p-5 rounded-2xl border border-theme-main bg-theme-card space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between border-b border-theme-main pb-2.5">
                    <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                      <Lock className="w-4 h-4 text-emerald-500" />
                      <span>Verified Codebase &amp; Runtime Controls</span>
                    </h3>
                    <span className="font-mono text-[10px] uppercase text-emerald-500 font-bold">
                      Code Complete
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-theme-muted">
                    {(readiness.codeVerifiedControls || []).map((ctrl: string) => (
                      <li key={ctrl} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{ctrl}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-theme-main/70 space-y-2">
                  <div className="text-[10px] font-mono uppercase text-theme-muted flex items-center gap-1.5">
                    <KeyRound className="w-3 h-3" />
                    <span>Optional Owner Service Integrations</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(readiness.optionalOwnerIntegrations || []).map((svc: any) => (
                      <div
                        key={svc.id}
                        className="p-2.5 rounded-xl border border-theme-main/70 bg-theme-main/25 text-[11px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-theme-main truncate">{svc.label}</span>
                          <span
                            className={`font-mono text-[9px] uppercase font-bold ${
                              svc.configured ? "text-emerald-500" : "text-theme-muted"
                            }`}
                          >
                            {svc.configured ? "Set" : "Unset"}
                          </span>
                        </div>
                        <div className="text-[10px] text-theme-muted truncate" title={svc.detail}>
                          {svc.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
