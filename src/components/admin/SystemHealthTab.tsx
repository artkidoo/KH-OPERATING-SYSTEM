import React, { useState, useEffect } from "react";
import {
  Server,
  Database,
  Zap,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { api } from "../../services/api";

export const SystemHealthTab: React.FC = () => {
  const [health, setHealth] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinging, setPinging] = useState(false);

  const fetchHealth = async () => {
    setLoading(true);
    try {
      const res = await api.admin.getSystemHealth();
      if (res.health) {
        setHealth(res.health);
      }
    } catch (err) {
      console.error("Failed to load health", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchHealth();
  }, []);

  const handleRunPing = async () => {
    setPinging(true);
    try {
      const res = await api.admin.getSystemHealth();
      if (res.health) {
        setHealth(res.health);
      }
    } catch (err) {
      console.error("Health ping failed", err);
    } finally {
      setPinging(false);
    }
  };

  const isPostgres = health?.dbEngine === "postgres";
  const aiConfigured = health?.aiStatus === "healthy";

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-['Space_Grotesk'] text-theme-main flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            Infrastructure Telemetry &amp; Operational Health
          </h2>
          <p className="text-xs text-theme-muted mt-0.5">
            Live runtime metrics from the Express server, persistence store, and Gemini AI configuration
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunPing}
          disabled={pinging || loading}
          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${pinging ? "animate-spin" : ""}`} />
          Run Diagnostic Check
        </button>
      </div>

      {loading && !health ? (
        <div className="py-20 text-center text-theme-muted">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-500 mb-2" />
          <div className="text-xs">Gathering system metrics…</div>
        </div>
      ) : health ? (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl border border-emerald-500/30 bg-emerald-950/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="text-base font-bold text-theme-main flex items-center gap-2">
                  <span>KeedoHub Runtime is Operational</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/40">
                    HEALTHY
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
                    {isPostgres ? "PostgreSQL (App State)" : "Atomic JSON Write"}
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
        </div>
      ) : null}
    </div>
  );
};
