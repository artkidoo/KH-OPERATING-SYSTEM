import React, { useEffect, useState } from "react";
import {
  Bot,
  Calendar,
  Compass,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingAiAgentRole,
  MarketingBrandGovernanceRecord,
  MarketingCampaignRecord,
  MarketingContentItemRecord,
} from "../../../types";
import { formatShortDate } from "./marketingHelpers";

interface MarketingStrategyViewProps {
  campaigns: MarketingCampaignRecord[];
  items: MarketingContentItemRecord[];
  canMutate: boolean;
  onRefreshAll: () => Promise<void>;
  onOpenWorkshop: (itemId: string) => void;
  onFlash: (msg: string) => void;
}

const AI_ROLES: Array<{
  id: MarketingAiAgentRole;
  label: string;
  desc: string;
}> = [
  { id: "strategist", label: "Strategist", desc: "Positioning, audience angle & key messages" },
  { id: "content_planner", label: "Content Planner", desc: "Weekly cadence & balanced franchise slots" },
  { id: "creative_director", label: "Creative Director", desc: "Visual family, typography & format notes" },
  { id: "copywriter", label: "Copywriter", desc: "Hook, headline, caption & approved CTA" },
  { id: "quality_control", label: "Quality Control", desc: "Brand governance & prohibited-claim audit" },
];

export const MarketingStrategyView: React.FC<MarketingStrategyViewProps> = ({
  campaigns,
  items,
  canMutate,
  onRefreshAll,
  onOpenWorkshop,
  onFlash,
}) => {
  const [subTab, setSubTab] = useState<"planner" | "team" | "brand">("planner");

  // Campaign Planner state
  const [brief, setBrief] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [weeks, setWeeks] = useState(1);
  const [postsPerWeek, setPostsPerWeek] = useState(5);
  const [planning, setPlanning] = useState(false);
  const [planResult, setPlanResult] = useState<{
    source: "ai" | "deterministic_fallback";
    plan: Awaited<ReturnType<typeof api.khMarketing.planCampaign>>["plan"];
    persisted?: boolean;
  } | null>(null);

  // AI Team state
  const [selectedRole, setSelectedRole] = useState<MarketingAiAgentRole>("strategist");
  const [teamBrief, setTeamBrief] = useState("");
  const [linkedItemId, setLinkedItemId] = useState("");
  const [runningRole, setRunningRole] = useState(false);
  const [teamOutput, setTeamOutput] = useState<{
    role: MarketingAiAgentRole;
    source: "ai" | "deterministic_fallback";
    output: Record<string, any>;
  } | null>(null);

  // Brand Governance state
  const [gov, setGov] = useState<MarketingBrandGovernanceRecord | null>(null);
  const [loadingGov, setLoadingGov] = useState(false);
  const [savingGov, setSavingGov] = useState(false);
  const [prohibitedText, setProhibitedText] = useState("");
  const [approvedClaimsText, setApprovedClaimsText] = useState("");
  const [approvedCtasText, setApprovedCtasText] = useState("");
  const [visualRulesText, setVisualRulesText] = useState("");
  const [voiceRulesText, setVoiceRulesText] = useState("");

  useEffect(() => {
    if (subTab !== "brand" || gov) return;
    setLoadingGov(true);
    api.khMarketing
      .getBrandGovernance()
      .then((res) => {
        setGov(res.governance);
        setProhibitedText((res.governance.prohibitedClaims || []).join("\n"));
        setApprovedClaimsText((res.governance.approvedClaims || []).join("\n"));
        setApprovedCtasText((res.governance.approvedCtas || []).join("\n"));
        setVisualRulesText((res.governance.visualIdentityRules || []).join("\n"));
        setVoiceRulesText((res.governance.voiceAndTone || []).join("\n"));
      })
      .catch((err) => onFlash(err?.message || "Failed to load Brand Governance"))
      .finally(() => setLoadingGov(false));
  }, [subTab, gov, onFlash]);

  const handlePlan = async (persist: boolean) => {
    if (!brief.trim()) {
      onFlash("Enter a campaign brief first.");
      return;
    }
    setPlanning(true);
    try {
      const res = await api.khMarketing.planCampaign({
        brief: brief.trim(),
        startDate,
        weeks,
        postsPerWeek,
        persist,
      });
      const resolvedSource = res.plan?.source || res.source || "deterministic_fallback";
      const resolvedName = res.plan?.campaign?.name || res.plan?.name || "Planned Campaign";
      const resolvedPosts = Array.isArray(res.plan?.posts) ? res.plan.posts : [];
      setPlanResult({ source: resolvedSource, plan: res.plan, persisted: persist });
      if (persist) {
        await onRefreshAll();
        onFlash(`Saved campaign "${resolvedName}" with ${resolvedPosts.length} draft posts.`);
      } else {
        onFlash(`Generated campaign preview (${resolvedSource === "ai" ? "AI" : "deterministic planner"}).`);
      }
    } catch (err: any) {
      onFlash(err?.message || "Campaign planner failed.");
    } finally {
      setPlanning(false);
    }
  };

  const handleRunAiTeam = async () => {
    if (!teamBrief.trim() && !linkedItemId) {
      onFlash("Enter a brief or select a post first.");
      return;
    }
    setRunningRole(true);
    try {
      const res = await api.khMarketing.runAiTeam({
        role: selectedRole,
        brief: teamBrief.trim() || "Review and sharpen this KeedoHub marketing post.",
        itemId: linkedItemId || undefined,
      });
      setTeamOutput({
        role: res.role,
        source: res.source,
        output: res.output && typeof res.output === "object" ? res.output : {},
      });
    } catch (err: any) {
      onFlash(err?.message || "AI Marketing Team request failed.");
    } finally {
      setRunningRole(false);
    }
  };

  const handleSaveGov = async () => {
    if (!gov || !canMutate) return;
    setSavingGov(true);
    try {
      const splitLines = (s: string) =>
        s
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
      const res = await api.khMarketing.saveBrandGovernance({
        ...gov,
        prohibitedClaims: splitLines(prohibitedText),
        approvedClaims: splitLines(approvedClaimsText),
        approvedCtas: splitLines(approvedCtasText),
        visualIdentityRules: splitLines(visualRulesText),
        voiceAndTone: splitLines(voiceRulesText),
      });
      setGov(res.governance);
      onFlash("Saved KeedoHub Brand Governance.");
    } catch (err: any) {
      onFlash(err?.message || "Could not save Brand Governance.");
    } finally {
      setSavingGov(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
        <div className="inline-flex rounded-lg border border-theme-main overflow-hidden">
          {[
            { id: "planner" as const, label: "Campaign Planner", icon: Compass },
            { id: "team" as const, label: "AI Marketing Team", icon: Bot },
            { id: "brand" as const, label: "Brand Governance", icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  subTab === tab.id
                    ? "bg-[#FF1E1E] text-white"
                    : "text-theme-muted hover:text-theme-main bg-theme-card"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-theme-muted tabular-nums">
          {campaigns.length} campaigns · {items.filter((i) => i.status !== "archived").length} active posts
        </span>
      </div>

      {/* 1. CAMPAIGN PLANNER */}
      {subTab === "planner" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5 bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold tracking-tight text-theme-main">
                Natural-Language Campaign Planner
              </h3>
              <p className="text-xs text-theme-muted mt-0.5">
                Describe your goal, audience, and theme. Generates ~5 balanced primary posts per week across KeedoHub visual families.
              </p>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-theme-main">Campaign Brief</span>
              <textarea
                rows={4}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="e.g. Run a 2-week campaign helping emerging Afrobeats artists organize release artwork, credits, and EPKs before their next drop."
                className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main leading-relaxed"
              />
            </label>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Start Date</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Weeks</span>
                <select
                  value={weeks}
                  onChange={(e) => setWeeks(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                >
                  {[1, 2, 3, 4].map((w) => (
                    <option key={w} value={w}>{w} wk{w > 1 ? "s" : ""}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Posts / Wk</span>
                <select
                  value={postsPerWeek}
                  onChange={(e) => setPostsPerWeek(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                >
                  {[3, 4, 5, 6, 7].map((p) => (
                    <option key={p} value={p}>{p}/wk</option>
                  ))}
                </select>
              </label>
            </div>

            {canMutate && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={planning}
                  onClick={() => handlePlan(false)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>{planning ? "Planning…" : "Preview Plan"}</span>
                </button>
                <button
                  type="button"
                  disabled={planning}
                  onClick={() => handlePlan(true)}
                  className="px-4 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Campaign &amp; Drafts</span>
                </button>
              </div>
            )}

            {/* Existing Campaigns List */}
            <div className="pt-4 border-t border-theme-main space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                Saved Campaigns ({campaigns.length})
              </p>
              <div className="divide-y divide-theme-main/60 max-h-64 overflow-y-auto">
                {campaigns.map((c) => {
                  const cnt = items.filter((i) => i.campaignId === c.id).length;
                  return (
                    <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-theme-main truncate">{c.name}</p>
                        <p className="text-[10px] font-mono text-theme-muted tabular-nums">
                          {formatShortDate(c.startDate)} – {formatShortDate(c.endDate)} · {c.status}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-theme-muted tabular-nums shrink-0">
                        {cnt} posts
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Preview Output */}
          <div className="xl:col-span-7 bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            {!planResult ? (
              <div className="py-16 text-center space-y-2">
                <Calendar className="w-6 h-6 text-theme-muted mx-auto" />
                <p className="text-sm font-bold text-theme-main">No campaign preview yet</p>
                <p className="text-xs text-theme-muted max-w-md mx-auto">
                  Enter a brief on the left and click Preview Plan to inspect proposed posts before adding them to your calendar.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-theme-main pb-3">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E]">
                      {planResult.source === "ai" ? "Gemini AI Planner" : "Deterministic Fallback Planner"}
                      {planResult.persisted ? " · Saved to Calendar" : " · Preview Only"}
                    </p>
                    <h4 className="text-lg font-extrabold text-theme-main mt-0.5">
                      {planResult.plan?.campaign?.name || planResult.plan?.name || "Planned Campaign"}
                    </h4>
                    <p className="text-xs text-theme-muted mt-0.5">
                      {planResult.plan?.campaign?.startDate || planResult.plan?.startDate || ""} →{" "}
                      {planResult.plan?.campaign?.endDate || planResult.plan?.endDate || ""} ·{" "}
                      {(planResult.plan?.posts || []).length} posts · Objective:{" "}
                      {planResult.plan?.campaign?.objective || planResult.plan?.objective || "product_discovery"}
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {(planResult.plan?.posts || []).map((p, idx) => (
                    <div
                      key={`${p.plannedDate}-${idx}`}
                      className="border border-theme-main rounded-lg p-3.5 bg-theme-elevated/30 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-theme-muted tabular-nums">
                        <span className="text-[#FF1E1E] font-bold">
                          POST {String(idx + 1).padStart(2, "0")} · {p.plannedDate}
                        </span>
                        <span>{(p.designFamily || "").replace(/_/g, " ")} · {p.preferredFormat}</span>
                      </div>
                      <h5 className="text-sm font-bold text-theme-main">{p.headline}</h5>
                      <p className="text-xs text-theme-muted">{p.hook}</p>
                      <p className="text-xs text-theme-main/90 whitespace-pre-line leading-relaxed pt-1">
                        {p.caption}
                      </p>
                      <p className="text-[11px] font-mono text-theme-muted pt-1">
                        CTA: {p.cta}{p.suggestedDestination ? ` → ${p.suggestedDestination}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. COORDINATED AI MARKETING TEAM */}
      {subTab === "team" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5 bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold tracking-tight text-theme-main">
                Coordinated AI Marketing Team
              </h3>
              <p className="text-xs text-theme-muted mt-0.5">
                Five specialist desks feeding into Human Approval. Outputs clearly disclose when deterministic fallback runs without Gemini credentials.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {AI_ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRole(r.id)}
                  className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    selectedRole === r.id
                      ? "border-[#FF1E1E] bg-[#FF1E1E]/10"
                      : "border-theme-main bg-theme-elevated/40 hover:border-theme-main/80"
                  }`}
                >
                  <div className="text-xs font-bold text-theme-main">{r.label}</div>
                  <div className="text-[11px] text-theme-muted">{r.desc}</div>
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-theme-main">Attach Existing Post (optional)</span>
              <select
                value={linkedItemId}
                onChange={(e) => setLinkedItemId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
              >
                <option value="">None — brief only</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>{it.title}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-theme-main">Direction / Prompt</span>
              <textarea
                rows={3}
                value={teamBrief}
                onChange={(e) => setTeamBrief(e.target.value)}
                placeholder="Tell this specialist desk what to evaluate, plan, or sharpen…"
                className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
              />
            </label>

            {canMutate && (
              <button
                type="button"
                disabled={runningRole}
                onClick={handleRunAiTeam}
                className="w-full px-4 py-2.5 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {runningRole ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                <span>{runningRole ? "Running Desk…" : `Run ${AI_ROLES.find((r) => r.id === selectedRole)?.label}`}</span>
              </button>
            )}
          </div>

          <div className="xl:col-span-7 bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            {!teamOutput ? (
              <div className="py-16 text-center space-y-2">
                <Bot className="w-6 h-6 text-theme-muted mx-auto" />
                <p className="text-sm font-bold text-theme-main">Select a specialist desk</p>
                <p className="text-xs text-theme-muted max-w-md mx-auto">
                  Every recommendation requires human review before updating a post or moving to the Publishing Desk.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-theme-main pb-3">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E]">
                      {teamOutput.role.replace(/_/g, " ")} ·{" "}
                      {teamOutput.source === "ai" ? "Gemini AI" : "Deterministic Fallback"}
                    </p>
                    <h4 className="text-base font-extrabold text-theme-main mt-0.5">
                      Desk Briefing
                    </h4>
                  </div>
                  {linkedItemId && (
                    <button
                      type="button"
                      onClick={() => onOpenWorkshop(linkedItemId)}
                      className="text-xs font-semibold text-[#FF1E1E] hover:underline cursor-pointer"
                    >
                      Open Post in Workshop →
                    </button>
                  )}
                </div>

                {typeof teamOutput.output?.summary === "string" && teamOutput.output.summary.trim() && (
                  <p className="text-xs text-theme-main leading-relaxed whitespace-pre-line bg-theme-elevated/40 border border-theme-main rounded-lg p-3.5">
                    {teamOutput.output.summary}
                  </p>
                )}

                {Array.isArray(teamOutput.output?.recommendations) && teamOutput.output.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                      Actionable Recommendations
                    </p>
                    <ul className="space-y-1.5 text-xs text-theme-main">
                      {teamOutput.output.recommendations.map((rec: any, i: number) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-[#FF1E1E] shrink-0">{String(i + 1).padStart(2, "0")}</span>
                          <span>{typeof rec === "string" ? rec : JSON.stringify(rec)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(teamOutput.output?.checks) && teamOutput.output.checks.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                      Quality Control Checks ({teamOutput.output.passedCount ?? 0}/{teamOutput.output.totalCount ?? teamOutput.output.checks.length})
                    </p>
                    <div className="space-y-1.5">
                      {teamOutput.output.checks.map((ck: any) => (
                        <div
                          key={ck.id || ck.label}
                          className="border border-theme-main rounded-lg px-3 py-2 flex items-start justify-between gap-2 text-xs bg-theme-elevated/30"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-theme-main">{ck.label}</p>
                            <p className="text-theme-muted text-[11px]">{ck.detail}</p>
                          </div>
                          <span
                            className={`text-[10px] font-mono uppercase shrink-0 px-1.5 py-0.5 rounded ${
                              ck.status === "pass"
                                ? "text-emerald-400 bg-emerald-500/10"
                                : ck.status === "fail"
                                ? "text-[#FF1E1E] bg-[#FF1E1E]/10"
                                : "text-amber-400 bg-amber-500/10"
                            }`}
                          >
                            {ck.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 pt-2">
                  <div className="grid grid-cols-1 gap-2 text-xs">
                    {Object.entries(teamOutput.output || {})
                      .filter(([k]) => !["summary", "recommendations", "checks", "draft", "itemId", "checkedAt"].includes(k))
                      .map(([k, v]) => (
                        <div key={k} className="bg-theme-elevated/30 border border-theme-main rounded-lg px-3 py-2.5">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-theme-muted block mb-1">
                            {k.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}
                          </span>
                          {Array.isArray(v) ? (
                            <ul className="space-y-1 text-theme-main">
                              {v.map((entry, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="font-mono text-[#FF1E1E] shrink-0">
                                    {String(idx + 1).padStart(2, "0")}
                                  </span>
                                  <span>{typeof entry === "string" ? entry : JSON.stringify(entry)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : v && typeof v === "object" ? (
                            <div className="space-y-1.5 pl-2 border-l border-theme-main">
                              {Object.entries(v).map(([sk, sv]) => (
                                <div key={sk}>
                                  <span className="font-mono text-[10px] uppercase text-theme-muted mr-1.5">
                                    {sk}:
                                  </span>
                                  <span className="text-theme-main whitespace-pre-line">
                                    {Array.isArray(sv) ? sv.join(", ") : String(sv ?? "")}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-theme-main whitespace-pre-line leading-relaxed">
                              {String(v ?? "")}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>

                {teamOutput.output?.draft && typeof teamOutput.output.draft === "object" && Object.keys(teamOutput.output.draft).length > 0 && (
                  <div className="space-y-1.5 pt-3 border-t border-theme-main">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                      Suggested Draft Fields
                    </p>
                    <div className="grid grid-cols-1 gap-2 text-xs">
                      {Object.entries(teamOutput.output.draft).map(([k, v]) => (
                        <div key={k} className="bg-theme-elevated/30 border border-theme-main rounded-lg px-3 py-2">
                          <span className="font-mono text-[10px] uppercase text-theme-muted block">{k}</span>
                          <span className="text-theme-main whitespace-pre-line">
                            {Array.isArray(v) ? v.join(", ") : String(v ?? "")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. KEEDOHUB BRAND GOVERNANCE */}
      {subTab === "brand" && (
        <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
            <div>
              <h3 className="text-base font-extrabold tracking-tight text-theme-main">
                KeedoHub Brand Governance
              </h3>
              <p className="text-xs text-theme-muted mt-0.5">
                Single source of truth enforced across Quality Control, Campaign Planning, and AI copywriting.
              </p>
            </div>
            {canMutate && gov && (
              <button
                type="button"
                disabled={savingGov}
                onClick={handleSaveGov}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingGov ? "Saving…" : "Save Governance"}</span>
              </button>
            )}
          </div>

          {loadingGov || !gov ? (
            <div className="py-12 text-center text-xs text-theme-muted">Loading Brand Governance…</div>
          ) : (
            <div className="space-y-5 text-xs">
              {/* Official Brand Palette */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {(gov.brandColors || []).map((sw) => (
                  <div key={sw.name} className="border border-theme-main rounded-lg p-2.5 flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded border border-white/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-theme-main truncate">{sw.name}</p>
                      <p className="font-mono text-[10px] text-theme-muted uppercase">{sw.hex}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Brand Name</span>
                  <input
                    value={gov.brandName}
                    onChange={(e) => setGov({ ...gov, brandName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Official Tagline</span>
                  <input
                    value={gov.tagline}
                    onChange={(e) => setGov({ ...gov, tagline: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Voice &amp; Tone Rules (one per line)</span>
                  <textarea
                    rows={4}
                    value={voiceRulesText}
                    onChange={(e) => setVoiceRulesText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Visual Rules (one per line)</span>
                  <textarea
                    rows={4}
                    value={visualRulesText}
                    onChange={(e) => setVisualRulesText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Approved Claims (one per line)</span>
                  <textarea
                    rows={4}
                    value={approvedClaimsText}
                    onChange={(e) => setApprovedClaimsText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[#FF1E1E]">Prohibited Claims — Blocked in QC (one per line)</span>
                  <textarea
                    rows={4}
                    value={prohibitedText}
                    onChange={(e) => setProhibitedText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#FF1E1E]/40 bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1 md:col-span-2">
                  <span className="font-semibold text-theme-main">Approved CTAs (one per line)</span>
                  <textarea
                    rows={2}
                    value={approvedCtasText}
                    onChange={(e) => setApprovedCtasText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-theme-main text-[11px] text-theme-muted flex flex-wrap justify-between gap-2">
                <span>
                  Typography: {gov.typography.displayFont} / {gov.typography.bodyFont} / {gov.typography.monoFont}
                </span>
                <span>
                  Official KH monogram &amp; text are rendered exclusively by KeedoHub&apos;s vector engine — never AI image models.
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
