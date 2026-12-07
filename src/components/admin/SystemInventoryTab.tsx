import React, { useEffect, useMemo, useState } from "react";
import {
  Boxes,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Play,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Layers,
  ShieldCheck,
  Database,
  Server,
  Wrench,
  FileCode2,
  Activity,
} from "lucide-react";
import { api } from "../../services/api";
import {
  SystemAdminRole,
  SystemConnectionCategory,
  SystemConnectionItem,
  SystemInventoryReport,
  SystemOperationalState,
} from "../../types";

interface SystemInventoryTabProps {
  currentUserRole: SystemAdminRole;
}

const CATEGORY_ORDER: SystemConnectionCategory[] = [
  "Core Platform",
  "Infrastructure",
  "Payments",
  "AI",
  "Creative Studio",
  "Discoverability",
  "Messaging",
  "External Workspace Connectors",
];

function statusBadgeClass(
  status: SystemConnectionItem["status"],
  operationalState?: SystemOperationalState
): string {
  if (operationalState === "Configured, Unverified") {
    return "bg-blue-500/15 text-blue-400 border-blue-500/35";
  }
  if (operationalState === "Degraded" || operationalState === "Failed Health Check") {
    return "bg-rose-500/15 text-rose-500 border-rose-500/35";
  }
  switch (status) {
    case "Active":
    case "Configured":
      return "bg-emerald-500/15 text-emerald-500 border-emerald-500/35";
    case "Ready":
    case "Fallback Active":
      return "bg-blue-500/15 text-blue-500 border-blue-500/35";
    case "Manual Mode":
    case "Metadata Only":
      return "bg-theme-elevated text-theme-muted border-theme-main";
    case "Missing Key":
    case "Disabled":
      return "bg-amber-500/15 text-amber-500 border-amber-500/35";
    case "Error":
      return "bg-rose-500/15 text-rose-500 border-rose-500/35";
    default:
      return "bg-theme-elevated text-theme-muted border-theme-main";
  }
}

function checkMethodLabel(method?: SystemConnectionItem["healthCheckMethod"]): string {
  switch (method) {
    case "runtime_probe":
      return "Live Runtime Probe";
    case "db_query":
      return "DB Telemetry Query";
    case "env_presence":
      return "Environment Presence";
    case "static_declaration":
      return "Static Catalog Declaration";
    default:
      return "Passive Inspection";
  }
}

export const SystemInventoryTab: React.FC<SystemInventoryTabProps> = ({ currentUserRole }) => {
  const canRunTests = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [inventory, setInventory] = useState<SystemInventoryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "operational" | "attention" | "metadata">(
    "all"
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showDocumentedModules, setShowDocumentedModules] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; status: string; detail: string; checkedAt: string }>
  >({});

  const loadInventory = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.getConnectionsInventory();
      setInventory(res.inventory);
    } catch (err: any) {
      setError(err?.message || "Failed to load platform systems inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInventory();
  }, []);

  const handleSafeTest = async (serviceId: string) => {
    if (!canRunTests) return;
    setTestingId(serviceId);
    try {
      const res = await api.admin.testConnection(serviceId);
      setTestResults((prev) => ({
        ...prev,
        [serviceId]: {
          ok: res.result.ok,
          status: res.result.status,
          detail: res.result.detail,
          checkedAt: res.result.checkedAt,
        },
      }));
    } catch (err: any) {
      setTestResults((prev) => ({
        ...prev,
        [serviceId]: {
          ok: false,
          status: "Error",
          detail: err?.message || "Safe verification check failed.",
          checkedAt: new Date().toISOString(),
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredItems = useMemo(() => {
    const items = inventory?.items || [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (statusFilter === "operational") {
        if (!["Active", "Configured", "Ready", "Fallback Active", "Manual Mode"].includes(item.status)) {
          return false;
        }
      } else if (statusFilter === "attention") {
        if (!["Missing Key", "Disabled", "Error"].includes(item.status)) return false;
      } else if (statusFilter === "metadata") {
        if (item.status !== "Metadata Only") return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.purpose.toLowerCase().includes(q) ||
        item.backendModule.toLowerCase().includes(q) ||
        item.configSource.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.provider || "").toLowerCase().includes(q) ||
        (item.operationalState || "").toLowerCase().includes(q)
      );
    });
  }, [inventory, searchQuery, categoryFilter, statusFilter]);

  const groupedSections = useMemo(() => {
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: filteredItems.filter((i) => i.category === category),
    })).filter((g) => g.items.length > 0);
  }, [filteredItems]);

  if (loading && !inventory) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-theme-muted">
        <RefreshCw className="w-4 h-4 animate-spin text-theme-accent" />
        <span>Discovering Core Platform, Infrastructure, Payments, AI &amp; Connector Systems…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {error && (
        <div className="px-4 py-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-500 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => void loadInventory()} className="underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Totals Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Total Discovered Systems</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">
            {inventory?.totals.total ?? 0}
          </div>
          <div className="text-[11px] text-theme-muted">
            {Object.keys(inventory?.categoryCounts || {}).length} domains ·{" "}
            {inventory?.totals.documentedSupportModules ?? inventory?.documentedModules?.length ?? 0} support modules
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Operational / Active</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-500">
            {inventory?.totals.operational ?? 0}
          </div>
          <div className="text-[11px] text-theme-muted">
            Core runtime, fallback engines &amp; CMS active
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Missing Keys / Disabled</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-500">
            {inventory?.totals.notConfigured ?? 0}
          </div>
          <div className="text-[11px] text-theme-muted">
            Env secrets unset ({inventory?.totals.configuredUnverified ?? 0} configured unverified)
          </div>
        </div>
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase text-theme-muted">Metadata Connectors</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">
            {inventory?.totals.metadataOnly ?? 0}
          </div>
          <div className="text-[11px] text-theme-muted">Static catalog descriptors (no OAuth tokens)</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-theme-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subsystems, modules, env vars, or providers..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">All Statuses</option>
              <option value="operational">Operational &amp; Fallback Only</option>
              <option value="attention">Missing Credentials / Attention</option>
              <option value="metadata">Metadata-Only Connectors</option>
            </select>

            <button
              type="button"
              onClick={() => void loadInventory()}
              className="px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Rescan Repository</span>
            </button>
          </div>
        </div>

        {/* Domain Category Selector (wraps cleanly across desktop & mobile with 0 clipping) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              categoryFilter === "all"
                ? "bg-theme-accent text-white"
                : "bg-theme-main/40 border border-theme-main text-theme-muted hover:text-theme-main"
            }`}
          >
            All Domains ({inventory?.totals.total ?? 0})
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const count = inventory?.categoryCounts?.[cat] ?? 0;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  categoryFilter === cat
                    ? "bg-theme-accent text-white"
                    : "bg-theme-main/40 border border-theme-main text-theme-muted hover:text-theme-main"
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Documented Support & Meta Modules Audit Disclosure */}
      {inventory?.documentedModules && inventory.documentedModules.length > 0 && (
        <div className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDocumentedModules((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-theme-elevated/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2 className="w-4 h-4 text-theme-accent shrink-0" />
              <span className="text-xs font-bold text-theme-main truncate">
                Documented Support &amp; Schema Modules ({inventory.documentedModules.length})
              </span>
              <span className="hidden sm:inline text-[11px] text-theme-muted">
                Non-subsystem files accounted for cleanly without duplicate entries
              </span>
            </div>
            {showDocumentedModules ? (
              <ChevronDown className="w-4 h-4 text-theme-muted shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-theme-muted shrink-0" />
            )}
          </button>

          {showDocumentedModules && (
            <div className="px-4 pb-4 pt-2 border-t border-theme-main/70 grid grid-cols-1 md:grid-cols-3 gap-3 bg-theme-main/20">
              {inventory.documentedModules.map((mod) => (
                <div
                  key={mod.module}
                  className="p-3 rounded-xl border border-theme-main bg-theme-card space-y-1.5 text-xs"
                >
                  <div className="font-mono text-[11px] font-bold text-theme-main break-all">
                    {mod.module}
                  </div>
                  <div className="text-[10px] font-mono uppercase text-theme-accent">
                    {mod.classification.replace(/_/g, " ")} — {mod.role}
                  </div>
                  <p className="text-[11px] text-theme-muted leading-relaxed">{mod.note}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grouped Explainable System Cards */}
      {groupedSections.length === 0 ? (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-10 text-center text-xs text-theme-muted">
          No platform systems matched your search or filter.
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((group) => (
            <section key={group.category} className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted flex items-center gap-2">
                  <Boxes className="w-3.5 h-3.5 text-theme-accent" />
                  <span>{group.category}</span>
                  <span className="text-theme-main">({group.items.length})</span>
                </h3>
              </div>

              <div className="space-y-2.5">
                {group.items.map((item) => {
                  const isOpen = Boolean(expandedIds[item.id]);
                  const testResult = testResults[item.id];
                  const effectiveStatus = (testResult?.status as SystemConnectionItem["status"]) || item.status;
                  const stateLabel = item.operationalState || effectiveStatus;

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden transition-colors hover:border-theme-accent/40"
                    >
                      <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(item.id)}
                              className="flex items-center gap-1.5 text-left font-bold text-xs sm:text-sm text-theme-main hover:text-theme-accent cursor-pointer"
                            >
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4 shrink-0 text-theme-muted" />
                              ) : (
                                <ChevronRight className="w-4 h-4 shrink-0 text-theme-muted" />
                              )}
                              <span>{item.name}</span>
                            </button>
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border ${statusBadgeClass(
                                effectiveStatus,
                                item.operationalState
                              )}`}
                            >
                              {stateLabel}
                            </span>
                            {item.credentialPresence && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-theme-main/50 border border-theme-main text-[10px] font-mono text-theme-muted">
                                <KeyRound className="w-2.5 h-2.5" />
                                <span>Creds: {item.credentialPresence}</span>
                              </span>
                            )}
                            {item.healthCheckMethod && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-theme-main/40 border border-theme-main text-[10px] font-mono text-theme-muted">
                                <Activity className="w-2.5 h-2.5" />
                                <span>{checkMethodLabel(item.healthCheckMethod)}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-theme-muted pl-5.5 leading-relaxed">
                            {item.purpose}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pl-5.5 md:pl-0 shrink-0">
                          {item.canTestSafe && canRunTests && (
                            <button
                              type="button"
                              disabled={testingId === item.id}
                              onClick={() => void handleSafeTest(item.id)}
                              className="px-3 py-1.5 rounded-xl bg-theme-elevated hover:bg-theme-accent hover:text-white border border-theme-main text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              {testingId === item.id ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              <span>Run Safe Check</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="px-3 py-1.5 rounded-xl border border-theme-main text-xs text-theme-muted hover:text-theme-main cursor-pointer whitespace-nowrap"
                          >
                            {isOpen ? "Hide Architecture" : "Inspect"}
                          </button>
                        </div>
                      </div>

                      {testResult && (
                        <div
                          className={`mx-4 mb-3 px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                            testResult.ok
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            {testResult.ok ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{testResult.detail}</span>
                          </span>
                          <span className="font-mono text-[10px] opacity-80 shrink-0">
                            {new Date(testResult.checkedAt).toLocaleTimeString()}
                          </span>
                        </div>
                      )}

                      {isOpen && (
                        <div className="px-5 pb-4 pt-3 border-t border-theme-main/70 bg-theme-main/20 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                          <div className="space-y-1">
                            <div className="text-[10px] font-mono uppercase text-theme-muted flex items-center gap-1">
                              <Server className="w-3 h-3" /> Backend Module &amp; Config
                            </div>
                            <div className="font-mono text-[11px] text-theme-main break-all">
                              {item.backendModule}
                            </div>
                            <div className="text-[11px] text-theme-muted">
                              Config: <span className="font-mono break-all">{item.configSource}</span>
                            </div>
                            <div className="text-[10px] font-mono text-theme-muted">
                              Status badge: {effectiveStatus} · Verified via {checkMethodLabel(item.healthCheckMethod)}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="text-[10px] font-mono uppercase text-theme-muted flex items-center gap-1">
                              <Database className="w-3 h-3" /> Persistence, UI &amp; Capabilities
                            </div>
                            <div className="text-[11px] text-theme-main">{item.persistence}</div>
                            <div className="text-[11px] text-theme-muted">UI: {item.frontendSurface}</div>
                            {item.capabilities?.length ? (
                              <ul className="pt-1 space-y-0.5 text-[11px] text-theme-muted list-disc list-inside">
                                {item.capabilities.map((cap) => (
                                  <li key={cap}>{cap}</li>
                                ))}
                              </ul>
                            ) : null}
                          </div>

                          <div className="space-y-1">
                            <div className="text-[10px] font-mono uppercase text-theme-muted flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> Limitations &amp; Dependencies
                            </div>
                            <div className="text-[11px] text-theme-main leading-relaxed">
                              {item.operationalLimitations || item.honestNote}
                            </div>
                            {item.remediationGuidance && (
                              <div className="mt-1.5 p-2 rounded-lg border border-theme-main/80 bg-theme-card text-[11px] text-theme-muted flex items-start gap-1.5">
                                <Wrench className="w-3 h-3 text-theme-accent shrink-0 mt-0.5" />
                                <span>{item.remediationGuidance}</span>
                              </div>
                            )}
                            {item.dependencies?.length ? (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {item.dependencies.map((dep) => (
                                  <span
                                    key={dep}
                                    className="px-1.5 py-0.5 rounded bg-theme-elevated border border-theme-main font-mono text-[10px] text-theme-muted"
                                  >
                                    {dep}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          {item.apiRoutes.length > 0 && (
                            <div className="md:col-span-2 lg:col-span-3 pt-2 border-t border-theme-main/50 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono uppercase text-theme-muted flex items-center gap-1 mr-1">
                                <Layers className="w-3 h-3" /> Endpoints:
                              </span>
                              {item.apiRoutes.map((route) => (
                                <code
                                  key={route}
                                  className="px-2 py-0.5 rounded bg-theme-main/60 border border-theme-main font-mono text-[10px] text-theme-main"
                                >
                                  {route}
                                </code>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
