import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  History,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { SystemAdminRole } from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { api } from "../../services/api";

interface FamilyMeta {
  id: string;
  name: string;
  targetCount: number;
  summary: string;
}

interface MasterItem {
  id: string;
  name: string;
  family: string;
  version: string;
  status: "active" | "draft" | "deprecated";
  deprecatedById?: string;
  description: string;
  supportedDimensions: Array<{ aspectRatio: string; width: number; height: number; label: string }>;
  supportedPlatforms: string[];
  supportedProductionTypes: string[];
  composition: { archetype: string; gridColumns: number; negativeSpacePct: number };
  typography: { displayFont: string; bodyFont: string; scaleRatio: number; alignment: string };
  colorRules: { modePreference: string; backgroundTreatment: string; contrastFloor: number };
  fallbackBehavior: string;
}

interface UsageEntry {
  id: string;
  templateId: string;
  templateVersion: string;
  family: string;
  workspaceId: string;
  releaseId?: string;
  productionType: string;
  selectionMode: string;
  usedAt: string;
}

interface CostSummary {
  config: {
    maxDailyAiCallsGlobal: number;
    maxDailyAiCallsPerWorkspace: number;
    maxDailyTokensGlobal: number;
    maxDailyCostUsdGlobal: number;
    maxDailyRenderJobsPerWorkspace: number;
    maxRetriesPerJob: number;
    allowAiDirectionRecommendations: boolean;
  };
  usage: {
    dateKey: string;
    aiCallsGlobal: number;
    tokensGlobal: number;
    estimatedCostUsdGlobal: number;
    renderJobsGlobal: number;
    blockedCount: number;
  };
}

interface SelectionDecision {
  decisionId: string;
  selectedFamily: string;
  selectedFamilyName: string;
  leadMasterId: string;
  leadMasterName: string;
  leadMasterVersion: string;
  selectionMode: string;
  identityStatus: "approved" | "fallback_no_approved_identity";
  identityNotice: string;
  avoidedFamilies: string[];
  avoidedTemplateIds: string[];
  rationale: string[];
  deliverableAssignments: Array<{
    key: string;
    stage: string;
    templateId: string;
    templateName: string;
    templateVersion: string;
  }>;
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("keedohub_session_token") : null;
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

async function adminJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: getAuthHeaders(
      init?.body ? { "Content-Type": "application/json", ...(init.headers as Record<string, string> | undefined) } : (init?.headers as Record<string, string> | undefined)
    ),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface TemplateIntelligencePanelProps {
  currentUserRole: SystemAdminRole;
  initialWorkspaceId?: string | null;
  onNotify?: (message: string, type?: "success" | "error" | "info") => void;
}

export const TemplateIntelligencePanel: React.FC<TemplateIntelligencePanelProps> = ({
  currentUserRole,
  initialWorkspaceId,
  onNotify,
}) => {
  const canEdit = hasFullAdminAccess(currentUserRole);
  const [section, setSection] = useState<"library" | "selector" | "usage" | "governance">("library");
  const [loading, setLoading] = useState(true);
  const [families, setFamilies] = useState<FamilyMeta[]>([]);
  const [masters, setMasters] = useState<MasterItem[]>([]);
  const [totalMasters, setTotalMasters] = useState(0);
  const [countsByStatus, setCountsByStatus] = useState({ active: 0, draft: 0, deprecated: 0 });
  const [cacheStats, setCacheStats] = useState<{ entries: number; hitRatePct: number; avgRenderMs: number }>({
    entries: 0,
    hitRatePct: 0,
    avgRenderMs: 0,
  });

  const [familyFilter, setFamilyFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [aspectFilter, setAspectFilter] = useState("");
  const [search, setSearch] = useState("");

  const [selectedMaster, setSelectedMaster] = useState<MasterItem | null>(null);
  const [previewRatio, setPreviewRatio] = useState("4:5");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewQc, setPreviewQc] = useState<{ passed: string; score: string; renderMs: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [usageItems, setUsageItems] = useState<UsageEntry[]>([]);
  const [costSummary, setCostSummary] = useState<CostSummary | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);

  const [simWorkspaceId, setSimWorkspaceId] = useState(initialWorkspaceId || "");
  const [simObjective, setSimObjective] = useState("launch_single");
  const [simGenre, setSimGenre] = useState("Afrobeats");
  const [simOverrideFamily, setSimOverrideFamily] = useState("");
  const [simDecision, setSimDecision] = useState<SelectionDecision | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simIdentityReport, setSimIdentityReport] = useState<any>(null);
  const [simDirectionRec, setSimDirectionRec] = useState<any>(null);
  const [simAiLoading, setSimAiLoading] = useState(false);

  const [deprecateTarget, setDeprecateTarget] = useState("");

  const loadSummaryAndMasters = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ pageSize: "60" });
      if (familyFilter !== "all") qs.set("family", familyFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (aspectFilter) qs.set("aspectRatio", aspectFilter);
      if (search.trim()) qs.set("search", search.trim());

      const [sumRes, listRes, analyticsRes] = await Promise.all([
        adminJson<any>("/api/admin/creative-production/summary"),
        adminJson<any>(`/api/admin/creative-production/masters?${qs.toString()}`),
        api.phase3Intelligence.adminGetAnalytics().catch(() => null),
      ]);
      setFamilies(listRes.families || sumRes.registry?.families || []);
      setMasters(listRes.items || []);
      setTotalMasters(sumRes.registry?.totalMasters || listRes.total || 0);
      setCountsByStatus(sumRes.registry?.countsByStatus || { active: 0, draft: 0, deprecated: 0 });
      setCacheStats({
        entries: sumRes.cache?.entries || 0,
        hitRatePct: sumRes.cache?.hitRatePct || 0,
        avgRenderMs: sumRes.cache?.avgRenderMs || 0,
      });
      if (sumRes.costGovernance) setCostSummary(sumRes.costGovernance);
      if (analyticsRes?.analytics) setAnalytics(analyticsRes.analytics);
      else if (sumRes.analytics) setAnalytics(sumRes.analytics);
      setSelectedMaster((prev) => {
        if (prev && (listRes.items || []).some((m: MasterItem) => m.id === prev.id)) return prev;
        return (listRes.items || [])[0] || null;
      });
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to load Template Intelligence library", "error");
    } finally {
      setLoading(false);
    }
  }, [familyFilter, statusFilter, aspectFilter, search, onNotify]);

  useEffect(() => {
    void loadSummaryAndMasters();
  }, [loadSummaryAndMasters]);

  useEffect(() => {
    if (section === "usage") {
      adminJson<{ items: UsageEntry[] }>("/api/admin/creative-production/usage-history?limit=50")
        .then((res) => setUsageItems(res.items || []))
        .catch(() => setUsageItems([]));
    }
  }, [section]);

  useEffect(() => {
    if (!selectedMaster) return;
    const supported = selectedMaster.supportedDimensions.map((d) => d.aspectRatio);
    const activeRatio = supported.includes(previewRatio) ? previewRatio : supported[0] || "4:5";
    if (activeRatio !== previewRatio) setPreviewRatio(activeRatio);

    let revoked = false;
    let objectUrl: string | null = null;
    setPreviewLoading(true);
    setPreviewQc(null);
    const qs = new URLSearchParams({
      aspectRatio: activeRatio,
      artistName: "STUDIO PREVIEW",
      headline: selectedMaster.name,
      subline: selectedMaster.description.slice(0, 96),
      ctaText: "Listen Now",
    });
    fetch(`/api/admin/creative-production/masters/${encodeURIComponent(selectedMaster.id)}/preview?${qs.toString()}`, {
      headers: getAuthHeaders(),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Preview unavailable");
        const qc = {
          passed: res.headers.get("X-KH-QC-Passed") || "true",
          score: res.headers.get("X-KH-QC-Score") || "—",
          renderMs: res.headers.get("X-KH-Render-Ms") || "0",
        };
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!revoked) {
          setPreviewUrl(objectUrl);
          setPreviewQc(qc);
        }
      })
      .catch(() => {
        if (!revoked) setPreviewUrl(null);
      })
      .finally(() => {
        if (!revoked) setPreviewLoading(false);
      });

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedMaster, previewRatio]);

  const handleStatusChange = async (status: "active" | "draft" | "deprecated") => {
    if (!selectedMaster || !canEdit) return;
    try {
      await adminJson(`/api/admin/creative-production/masters/${encodeURIComponent(selectedMaster.id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          ...(status === "deprecated" && deprecateTarget ? { deprecatedById: deprecateTarget } : {}),
          bumpVersion: "patch",
        }),
      });
      onNotify?.(`${selectedMaster.name} marked ${status}.`, "success");
      setDeprecateTarget("");
      void loadSummaryAndMasters();
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to update template status", "error");
    }
  };

  const handleRunSelectionPreview = async () => {
    if (!simWorkspaceId.trim()) {
      onNotify?.("Enter an artist workspace ID to test campaign selection.", "info");
      return;
    }
    setSimLoading(true);
    try {
      const res = await adminJson<{ decision: SelectionDecision }>("/api/admin/creative-production/select-preview", {
        method: "POST",
        body: JSON.stringify({
          workspaceId: simWorkspaceId.trim(),
          objective: simObjective,
          genre: simGenre,
          overrideFamily: simOverrideFamily || undefined,
          hasReleaseArtwork: true,
        }),
      });
      setSimDecision(res.decision);
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to run selection intelligence", "error");
    } finally {
      setSimLoading(false);
    }
  };

  const handleRunAdminAiDirection = async () => {
    if (!simWorkspaceId.trim()) {
      onNotify?.("Enter an artist workspace ID first.", "info");
      return;
    }
    setSimAiLoading(true);
    try {
      const [idRes, dirRes] = await Promise.all([
        api.phase3Intelligence.adminRunIdentityAnalysis(simWorkspaceId.trim(), { useAi: true }),
        api.phase3Intelligence.adminRecommendDirection(simWorkspaceId.trim(), {
          objective: simObjective,
          overrideFamily: simOverrideFamily || undefined,
          useAi: true,
        }),
      ]);
      setSimIdentityReport(idRes.report);
      setSimDirectionRec(dirRes.recommendation);
      void loadSummaryAndMasters();
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to evaluate AI creative direction", "error");
    } finally {
      setSimAiLoading(false);
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header summary */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/50">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>Creative Production &amp; Template Intelligence</span>
          </div>
          <h2 className="text-xl font-semibold text-white">{totalMasters} Design Masters across {families.length} Families</h2>
          <p className="text-xs text-white/55">
            Shared versioned template library powering Release Campaigns and non-release Artist Content Studio workflows with deterministic QC and repetition prevention.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
            <div className="text-white font-semibold">{countsByStatus.active}</div>
            <div className="text-white/45 text-[10px] uppercase">Active</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
            <div className="text-white font-semibold">{countsByStatus.deprecated}</div>
            <div className="text-white/45 text-[10px] uppercase">Deprecated</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
            <div className="text-white font-semibold">{cacheStats.hitRatePct}%</div>
            <div className="text-white/45 text-[10px] uppercase">Cache Hit</div>
          </div>
          <button
            type="button"
            onClick={() => void loadSummaryAndMasters()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Section selector */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
        {[
          { id: "library", label: "Design Masters", icon: <Layers className="w-3.5 h-3.5" /> },
          { id: "selector", label: "Selection Intelligence", icon: <Sparkles className="w-3.5 h-3.5" /> },
          { id: "usage", label: "Usage History", icon: <History className="w-3.5 h-3.5" /> },
          { id: "governance", label: "AI & Render Limits", icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id as any)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              section === tab.id
                ? "bg-white text-black"
                : "border border-white/10 bg-white/[0.03] text-white/70 hover:text-white hover:bg-white/[0.06]"
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* 1. Library & live preview */}
      {section === "library" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search masters, archetypes, moods..."
                  className="w-full rounded-lg border border-white/10 bg-[#111115] pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
                />
              </div>
              <select
                value={familyFilter}
                onChange={(e) => setFamilyFilter(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#111115] px-2.5 py-2 text-xs text-white"
              >
                <option value="all">All Families</option>
                {families.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#111115] px-2.5 py-2 text-xs text-white"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="deprecated">Deprecated</option>
              </select>
              <select
                value={aspectFilter}
                onChange={(e) => setAspectFilter(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#111115] px-2.5 py-2 text-xs text-white"
              >
                <option value="">All Formats</option>
                <option value="1:1">1:1 Square</option>
                <option value="4:5">4:5 Portrait</option>
                <option value="9:16">9:16 Story</option>
                <option value="16:9">16:9 Landscape</option>
              </select>
            </div>

            {loading ? (
              <div className="rounded-xl border border-white/10 bg-[#111115] p-8 text-center text-xs text-white/50">
                Loading design masters...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[620px] overflow-y-auto pr-1">
                {masters.map((m) => {
                  const selected = selectedMaster?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMaster(m)}
                      className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                        selected
                          ? "border-emerald-400/60 bg-emerald-500/[0.08]"
                          : "border-white/[0.08] bg-[#111115] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">{m.name}</span>
                        <span
                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                            m.status === "active"
                              ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10"
                              : m.status === "deprecated"
                              ? "border-red-500/30 text-red-300 bg-red-500/10"
                              : "border-amber-500/30 text-amber-200 bg-amber-500/10"
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] font-mono text-white/45">
                        {m.id} · v{m.version} · {m.family.replace(/_/g, " ")}
                      </div>
                      <p className="mt-1.5 text-[11px] text-white/60 line-clamp-2">{m.description}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.supportedDimensions.map((d) => (
                          <span key={d.aspectRatio} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.05] text-white/60">
                            {d.aspectRatio}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right detail & live preview */}
          <div className="xl:col-span-5">
            {selectedMaster ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{selectedMaster.name}</h3>
                    <div className="text-[11px] font-mono text-white/50">
                      {selectedMaster.id} · v{selectedMaster.version} · {selectedMaster.composition.archetype}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {selectedMaster.supportedDimensions.map((d) => (
                      <button
                        key={d.aspectRatio}
                        type="button"
                        onClick={() => setPreviewRatio(d.aspectRatio)}
                        className={`px-2 py-1 text-[10px] font-mono rounded cursor-pointer ${
                          previewRatio === d.aspectRatio
                            ? "bg-white text-black"
                            : "bg-white/[0.06] text-white/70 hover:text-white"
                        }`}
                      >
                        {d.aspectRatio}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0A0A0D] min-h-[280px] flex items-center justify-center p-3">
                  {previewLoading ? (
                    <div className="text-xs text-white/50 flex items-center gap-2">
                      <Eye className="w-4 h-4 animate-pulse" /> Rendering server preview...
                    </div>
                  ) : previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={`${selectedMaster.name} preview`}
                      className="max-h-[360px] w-auto rounded-lg border border-white/10"
                    />
                  ) : (
                    <div className="text-xs text-white/40">Preview unavailable for selected format</div>
                  )}
                </div>

                {previewQc && (
                  <div className="flex items-center justify-between text-xs rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Deterministic QC {previewQc.passed === "true" ? "Passed" : "Flagged"} ({previewQc.score}/100)
                    </span>
                    <span className="text-white/45 font-mono text-[10px]">{previewQc.renderMs}ms</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-[11px] text-white/70">
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <div className="text-[10px] uppercase text-white/40">Typography</div>
                    <div className="mt-0.5 text-white">{selectedMaster.typography.displayFont}</div>
                    <div className="text-white/50">Scale {selectedMaster.typography.scaleRatio}:1 · {selectedMaster.typography.alignment}</div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <div className="text-[10px] uppercase text-white/40">Composition</div>
                    <div className="mt-0.5 text-white">{selectedMaster.composition.gridColumns}-col · {selectedMaster.composition.negativeSpacePct}% air</div>
                    <div className="text-white/50">{selectedMaster.colorRules.backgroundTreatment.replace(/_/g, " ")}</div>
                  </div>
                </div>

                {canEdit && (
                  <div className="border-t border-white/10 pt-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider text-white/45">Lifecycle Controls</div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleStatusChange("active")}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleStatusChange("draft")}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                      >
                        Move to Draft
                      </button>
                      <input
                        type="text"
                        value={deprecateTarget}
                        onChange={(e) => setDeprecateTarget(e.target.value)}
                        placeholder="Replacement ID (optional)"
                        className="flex-1 min-w-[140px] rounded-lg border border-white/10 bg-[#0A0A0D] px-2.5 py-1 text-[11px] text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleStatusChange("deprecated")}
                        className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:bg-red-500/20 cursor-pointer"
                      >
                        Deprecate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* 2. Campaign-level selection intelligence simulator */}
      {section === "selector" && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              value={simWorkspaceId}
              onChange={(e) => setSimWorkspaceId(e.target.value)}
              placeholder="Workspace ID (e.g. ws_...)"
              className="rounded-lg border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={simGenre}
              onChange={(e) => setSimGenre(e.target.value)}
              placeholder="Genre hint"
              className="rounded-lg border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
            />
            <select
              value={simObjective}
              onChange={(e) => setSimObjective(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
            >
              <option value="launch_single">Launch Single</option>
              <option value="album_rollout">Album Rollout</option>
              <option value="audience_growth">Audience Growth</option>
              <option value="visual_storytelling">Visual Storytelling</option>
              <option value="cultural_moment">Cultural Moment</option>
              <option value="press_editorial">Press Editorial</option>
            </select>
            <select
              value={simOverrideFamily}
              onChange={(e) => setSimOverrideFamily(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0A0A0D] px-3 py-2 text-xs text-white"
            >
              <option value="">Auto Select Family</option>
              {families.map((f) => (
                <option key={f.id} value={f.id}>Override: {f.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={simLoading}
              onClick={() => void handleRunSelectionPreview()}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-white/90 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" /> {simLoading ? "Evaluating..." : "Run Campaign Selection"}
            </button>
            <button
              type="button"
              disabled={simAiLoading}
              onClick={() => void handleRunAdminAiDirection()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.08] cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              {simAiLoading ? "Analyzing Identity & Direction..." : "Run AI Direction & Identity Audit"}
            </button>
          </div>

          {(simIdentityReport || simDirectionRec) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs">
              {simIdentityReport && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-emerald-400">
                    Identity Intelligence · {simIdentityReport.approvalGate?.lifecycleLabel}
                  </div>
                  <div className="font-semibold text-white">
                    DNA Completeness: {simIdentityReport.dnaCompleteness?.score ?? 0}% · Mood: {simIdentityReport.visualCharacteristics?.mood}
                  </div>
                  <div className="text-white/65">
                    Themes: {(simIdentityReport.themes || []).join(", ") || "—"}
                  </div>
                  <div className="text-white/55">
                    Drift checks: {(simIdentityReport.driftFindings || []).length} finding(s) · Auto-approved: No
                  </div>
                </div>
              )}
              {simDirectionRec && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-sky-400">
                    AI Direction Brief · {simDirectionRec.source}
                  </div>
                  <div className="font-semibold text-white">
                    {simDirectionRec.creativeDirection?.conceptTitle} — &ldquo;{simDirectionRec.creativeDirection?.headline}&rdquo;
                  </div>
                  <div className="text-white/65">
                    {simDirectionRec.creativeDirection?.artDirectionBrief}
                  </div>
                  <div className="text-white/55">
                    QC Preview: {simDirectionRec.qcPreview?.passed ? "Passed" : "Flagged"} ({simDirectionRec.qcPreview?.score ?? 0}/100)
                  </div>
                </div>
              )}
            </div>
          )}

          {simDecision && (
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div
                className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                  simDecision.identityStatus === "approved"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                }`}
              >
                {simDecision.identityStatus === "approved" ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                <span>{simDecision.identityNotice}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-white/[0.03] p-3 border border-white/10">
                  <div className="text-[10px] uppercase text-white/45">Selected Family</div>
                  <div className="text-white font-semibold mt-0.5">{simDecision.selectedFamilyName}</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] p-3 border border-white/10">
                  <div className="text-[10px] uppercase text-white/45">Lead Design Master</div>
                  <div className="text-white font-semibold mt-0.5">{simDecision.leadMasterName} (v{simDecision.leadMasterVersion})</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] p-3 border border-white/10">
                  <div className="text-[10px] uppercase text-white/45">Selection Mode</div>
                  <div className="text-white font-semibold mt-0.5 uppercase">{simDecision.selectionMode.replace(/_/g, " ")}</div>
                </div>
              </div>

              <div className="space-y-1 text-xs text-white/70">
                <div className="text-[10px] uppercase text-white/45">Rationale</div>
                {simDecision.rationale.map((r, i) => (
                  <div key={i}>• {r}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Usage History */}
      {section === "usage" && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#111115] overflow-hidden">
          {usageItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/50">No template usage recorded yet.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-white/45 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Template</th>
                  <th className="px-4 py-2.5">Family</th>
                  <th className="px-4 py-2.5">Workspace</th>
                  <th className="px-4 py-2.5">Workflow</th>
                  <th className="px-4 py-2.5">Mode</th>
                  <th className="px-4 py-2.5">Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-white/75">
                {usageItems.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2 font-mono">{u.templateId}@{u.templateVersion}</td>
                    <td className="px-4 py-2">{u.family.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2 font-mono text-white/50">{u.workspaceId}</td>
                    <td className="px-4 py-2">{u.productionType.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2">{u.selectionMode.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2 text-white/50">{new Date(u.usedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 4. AI & Render Cost Governance + Phase 3 Analytics */}
      {section === "governance" && costSummary && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] uppercase text-white/45">AI Calls Today</div>
              <div className="text-lg font-semibold text-white mt-1 tabular-nums">
                {costSummary.usage.aiCallsGlobal} / {costSummary.config.maxDailyAiCallsGlobal}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] uppercase text-white/45">Estimated AI Spend</div>
              <div className="text-lg font-semibold text-white mt-1 tabular-nums">
                ${costSummary.usage.estimatedCostUsdGlobal.toFixed(4)} / ${costSummary.config.maxDailyCostUsdGlobal.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] uppercase text-white/45">Failures / Retries</div>
              <div className="text-lg font-semibold text-white mt-1 tabular-nums">
                {analytics?.totals?.failuresToday ?? 0} / {analytics?.totals?.retriesToday ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] uppercase text-white/45">Render Jobs Today</div>
              <div className="text-lg font-semibold text-white mt-1 tabular-nums">{costSummary.usage.renderJobsGlobal}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] uppercase text-white/45">Cache Performance</div>
              <div className="text-lg font-semibold text-white mt-1 tabular-nums">{cacheStats.hitRatePct}% · {cacheStats.avgRenderMs}ms</div>
            </div>
          </div>

          {analytics && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white">AI Provider &amp; Product Usage Breakdown</div>
                <div className="font-mono text-[11px] text-white/55">
                  Provider: {analytics.providerSummary?.configured ? `Active (${analytics.providerSummary?.textModel})` : "Deterministic Fallback"} · Remaining Budget: ${(analytics.totals?.remainingBudgetUsd ?? 0).toFixed(2)}
                </div>
              </div>
              {Array.isArray(analytics.byProduct) && analytics.byProduct.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {analytics.byProduct.map((p: any) => (
                    <div key={p.productId} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="font-mono text-[11px] text-white font-semibold truncate">{p.productId}</div>
                      <div className="mt-1 text-white/65 tabular-nums">
                        Calls: {p.calls} · Retries: {p.retries} · Failures: {p.failures}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-white/50">No product-level AI calls logged yet today.</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
