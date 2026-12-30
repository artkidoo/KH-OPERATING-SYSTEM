import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  OpportunityDecisionStatus,
  OpportunityScoringRubric,
  ProductIntelligenceDomain,
  ProductOpportunityRecord,
  ProductResearchRecord,
  ProductRoadmapItemRecord,
  ResearchEvidenceType,
  RoadmapHorizon,
  SystemAdminRole,
} from "../../types";

type SectionTab = "opportunities" | "research" | "roadmap";

const EVIDENCE_STYLES: Record<ResearchEvidenceType, string> = {
  verified_research: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  observed_pattern: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  hypothesis: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  ai_suggestion: "bg-purple-500/15 text-purple-300 border-purple-500/30",
};

const DECISION_STYLES: Record<OpportunityDecisionStatus, string> = {
  approved: "text-emerald-400",
  existing_feature_improvement: "text-emerald-300",
  under_consideration: "text-sky-300",
  research_required: "text-amber-300",
  deferred: "text-white/50",
  rejected: "text-red-400",
};

const DEFAULT_SCORING: OpportunityScoringRubric = {
  artistValue: 7,
  marketDemand: 6,
  competitiveDifferentiation: 6,
  technicalFeasibility: 7,
  implementationCost: 4,
  operationalComplexity: 4,
  revenuePotential: 6,
  visionFit: 8,
};

const SCORE_FIELDS: Array<{ key: keyof OpportunityScoringRubric; label: string; inverted?: boolean }> = [
  { key: "artistValue", label: "Artist Value" },
  { key: "marketDemand", label: "Market Demand" },
  { key: "competitiveDifferentiation", label: "Differentiation" },
  { key: "technicalFeasibility", label: "Feasibility" },
  { key: "implementationCost", label: "Build Cost (lower better)", inverted: true },
  { key: "operationalComplexity", label: "Ops Complexity (lower better)", inverted: true },
  { key: "revenuePotential", label: "Revenue Potential" },
  { key: "visionFit", label: "Vision Fit" },
];

export function ProductIntelligencePanel({
  onNotify,
}: {
  currentUserRole: SystemAdminRole;
  onNotify?: (msg: string, tone?: "success" | "error" | "info") => void;
}) {
  const [section, setSection] = useState<SectionTab>("opportunities");
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof api.productIntelligence.getSummary>>["summary"] | null>(null);
  const [domains, setDomains] = useState<Array<{ id: ProductIntelligenceDomain; label: string; description: string }>>([]);
  const [evidenceLabels, setEvidenceLabels] = useState<Record<string, string>>({});
  const [decisionLabels, setDecisionLabels] = useState<Record<string, string>>({});
  const [research, setResearch] = useState<ProductResearchRecord[]>([]);
  const [opportunities, setOpportunities] = useState<ProductOpportunityRecord[]>([]);
  const [roadmap, setRoadmap] = useState<Record<RoadmapHorizon, ProductRoadmapItemRecord[]>>({
    immediate: [],
    medium_term: [],
    long_term: [],
  });
  const [error, setError] = useState<string | null>(null);

  // Research composer
  const [showResearchForm, setShowResearchForm] = useState(false);
  const [resDomain, setResDomain] = useState<ProductIntelligenceDomain>("artist_promotion_marketing");
  const [resTitle, setResTitle] = useState("");
  const [resSummary, setResSummary] = useState("");
  const [resType, setResType] = useState<ResearchEvidenceType>("observed_pattern");
  const [resSourceTitle, setResSourceTitle] = useState("");
  const [resSourceUrl, setResSourceUrl] = useState("");
  const [savingResearch, setSavingResearch] = useState(false);

  // Opportunity composer + AI synthesis
  const [showOppForm, setShowOppForm] = useState(false);
  const [oppDomain, setOppDomain] = useState<ProductIntelligenceDomain>("artist_promotion_marketing");
  const [oppTitle, setOppTitle] = useState("");
  const [oppProblem, setOppProblem] = useState("");
  const [oppAudience, setOppAudience] = useState("Independent and emerging artists");
  const [oppExisting, setOppExisting] = useState("");
  const [oppLimits, setOppLimits] = useState("");
  const [oppProposed, setOppProposed] = useState("");
  const [oppTargetFeature, setOppTargetFeature] = useState("");
  const [oppPrefersExisting, setOppPrefersExisting] = useState(true);
  const [oppEvidenceType, setOppEvidenceType] = useState<ResearchEvidenceType>("hypothesis");
  const [oppLinkedIds, setOppLinkedIds] = useState<string[]>([]);
  const [oppTech, setOppTech] = useState("");
  const [oppFinance, setOppFinance] = useState("");
  const [oppScoring, setOppScoring] = useState<OpportunityScoringRubric>(DEFAULT_SCORING);
  const [oppAiGenerated, setOppAiGenerated] = useState(false);
  const [oppAiModel, setOppAiModel] = useState<string | undefined>();
  const [aiQuestion, setAiQuestion] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthesisNotice, setSynthesisNotice] = useState<string | null>(null);
  const [savingOpp, setSavingOpp] = useState(false);

  // Decision modal state inline
  const [decisionNote, setDecisionNote] = useState<Record<string, string>>({});
  const [promotingOpp, setPromotingOpp] = useState<ProductOpportunityRecord | null>(null);
  const [roadmapHorizon, setRoadmapHorizon] = useState<RoadmapHorizon>("immediate");
  const [roadmapQuarter, setRoadmapQuarter] = useState("");
  const [roadmapDeps, setRoadmapDeps] = useState("");
  const [roadmapRisks, setRoadmapRisks] = useState("");
  const [savingRoadmap, setSavingRoadmap] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, resList, oppList, rmList] = await Promise.all([
        api.productIntelligence.getSummary(),
        api.productIntelligence.listResearch(),
        api.productIntelligence.listOpportunities(),
        api.productIntelligence.listRoadmap(),
      ]);
      setSummary(sumRes.summary);
      setDomains(sumRes.domains);
      setEvidenceLabels(sumRes.evidenceTypeLabels);
      setDecisionLabels(sumRes.decisionStatusLabels);
      setResearch(resList.records);
      setOpportunities(oppList.opportunities);
      setRoadmap(rmList.byHorizon);
    } catch (err: any) {
      setError(err?.message || "Failed to load Product Intelligence data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingResearch(true);
    try {
      const sources = resSourceTitle.trim()
        ? [{ title: resSourceTitle.trim(), url: resSourceUrl.trim() || undefined }]
        : [];
      await api.productIntelligence.createResearch({
        domain: resDomain,
        title: resTitle.trim(),
        summary: resSummary.trim(),
        evidenceType: resType,
        sources,
      });
      setResTitle("");
      setResSummary("");
      setResSourceTitle("");
      setResSourceUrl("");
      setShowResearchForm(false);
      onNotify?.("Research record logged.", "success");
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Could not save research record.", "error");
    } finally {
      setSavingResearch(false);
    }
  };

  const handleSynthesize = async () => {
    if (aiQuestion.trim().length < 8) return;
    setSynthesizing(true);
    setSynthesisNotice(null);
    try {
      const res = await api.productIntelligence.synthesizeOpportunity({
        domain: oppDomain,
        question: aiQuestion.trim(),
        linkedResearchIds: oppLinkedIds,
      });
      if (res.draft) {
        setOppProblem(res.draft.problemStatement || oppProblem);
        setOppAudience(res.draft.targetAudience || oppAudience);
        setOppExisting(res.draft.existingSolutions || oppExisting);
        setOppLimits(res.draft.limitationsOfExisting || oppLimits);
        setOppProposed(res.draft.proposedSolution || oppProposed);
        setOppTargetFeature(res.draft.existingFeatureTarget || oppTargetFeature);
        setOppPrefersExisting(res.draft.prefersExistingImprovement !== false);
        setOppTech(res.draft.technicalImplications || oppTech);
        setOppFinance(res.draft.financialImplications || oppFinance);
        if (res.draft.scoring) setOppScoring(res.draft.scoring);
        setOppEvidenceType("ai_suggestion");
        setOppAiGenerated(true);
        setOppAiModel(res.model);
        setSynthesisNotice(
          `AI Suggestion draft generated (${res.model || "Gemini"}). Verify every claim against cited research before approval. ${res.draft.caveat || ""}`
        );
      }
    } catch (err: any) {
      setSynthesisNotice(err?.message || "AI synthesis unavailable — log opportunities manually.");
    } finally {
      setSynthesizing(false);
    }
  };

  const handleCreateOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOpp(true);
    try {
      await api.productIntelligence.createOpportunity({
        title: oppTitle.trim(),
        domain: oppDomain,
        problemStatement: oppProblem.trim(),
        targetAudience: oppAudience.trim(),
        existingSolutions: oppExisting.trim(),
        limitationsOfExisting: oppLimits.trim(),
        proposedSolution: oppProposed.trim(),
        existingFeatureTarget: oppTargetFeature.trim() || undefined,
        prefersExistingImprovement: oppPrefersExisting,
        evidenceType: oppEvidenceType,
        linkedResearchIds: oppLinkedIds,
        technicalImplications: oppTech.trim(),
        financialImplications: oppFinance.trim(),
        scoring: oppScoring,
        aiGenerated: oppAiGenerated,
        aiModelUsed: oppAiModel,
      });
      setShowOppForm(false);
      setOppTitle("");
      setOppProblem("");
      setOppExisting("");
      setOppLimits("");
      setOppProposed("");
      setOppTech("");
      setOppFinance("");
      setOppLinkedIds([]);
      setOppAiGenerated(false);
      setOppAiModel(undefined);
      setSynthesisNotice(null);
      onNotify?.("Opportunity scored and added for leadership review.", "success");
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Could not create opportunity.", "error");
    } finally {
      setSavingOpp(false);
    }
  };

  const handleDecision = async (id: string, decisionStatus: OpportunityDecisionStatus) => {
    try {
      await api.productIntelligence.updateOpportunityDecision(id, {
        decisionStatus,
        reason: decisionNote[id]?.trim() || undefined,
      });
      onNotify?.(`Decision updated: ${decisionLabels[decisionStatus] || decisionStatus}.`, "success");
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Could not update decision.", "error");
    }
  };

  const handlePromoteToRoadmap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promotingOpp) return;
    setSavingRoadmap(true);
    try {
      await api.productIntelligence.createRoadmapItem({
        title: promotingOpp.title,
        description: promotingOpp.proposedSolution || promotingOpp.problemStatement,
        horizon: roadmapHorizon,
        linkedOpportunityId: promotingOpp.id,
        existingAreaTargeted: promotingOpp.existingFeatureTarget,
        prefersExistingImprovement: promotingOpp.prefersExistingImprovement,
        dependencies: roadmapDeps.split(",").map((s) => s.trim()).filter(Boolean),
        risks: roadmapRisks.split(",").map((s) => s.trim()).filter(Boolean),
        targetQuarter: roadmapQuarter.trim() || undefined,
      });
      setPromotingOpp(null);
      setRoadmapDeps("");
      setRoadmapRisks("");
      setRoadmapQuarter("");
      setSection("roadmap");
      onNotify?.("Approved opportunity added to the 1–3 year roadmap.", "success");
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Approval required before promoting to roadmap.", "error");
    } finally {
      setSavingRoadmap(false);
    }
  };

  return (
    <div className="space-y-5 text-white">
      {/* Header */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0F] p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#FF1E1E] uppercase tracking-wider">
            <Compass className="w-3.5 h-3.5" />
            Internal Strategy · Admin Only
          </div>
          <h2 className="text-xl font-semibold text-white">KeedoHub Product Intelligence</h2>
          <p className="text-xs text-white/55 max-w-2xl">
            Traceable market research, gap evaluations, weighted opportunity ranking, and rolling 1–3 year product strategy. No invented metrics or unverified claims.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs text-white/80 hover:text-white hover:bg-white/[0.05] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Honest research capability disclosure */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Verified Research", value: summary.verifiedResearchCount, tone: "text-emerald-400" },
            { label: "Observed Patterns", value: summary.observedPatternCount, tone: "text-sky-300" },
            { label: "Opportunities", value: summary.totalOpportunities, tone: "text-white" },
            { label: "Approved", value: summary.opportunitiesByDecision.approved, tone: "text-emerald-300" },
            { label: "Roadmap Items", value: summary.roadmapCount, tone: "text-amber-300" },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border border-white/[0.08] bg-[#111115] px-4 py-3">
              <div className="text-[11px] text-white/45">{m.label}</div>
              <div className={`text-xl font-semibold tabular-nums mt-0.5 ${m.tone}`}>{m.value}</div>
            </div>
          ))}
        </div>
      )}

      {summary && (
        <div className="rounded-lg border border-white/[0.08] bg-[#111115] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/60">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{summary.externalResearchCapability.note}</span>
          </div>
          <span className="font-mono text-[11px] text-white/45">
            AI Synthesis: {summary.providerSummary.configured ? summary.providerSummary.activeReasoningModel : "Unconfigured (manual mode active)"}
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-4">
          {(
            [
              { id: "opportunities", label: `Opportunities (${opportunities.length})` },
              { id: "research", label: `Research Log (${research.length})` },
              { id: "roadmap", label: "1–3 Year Roadmap" },
            ] as Array<{ id: SectionTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`text-xs font-medium pb-1.5 border-b-2 transition-colors cursor-pointer ${
                section === t.id
                  ? "text-white border-[#FF1E1E]"
                  : "text-white/50 border-transparent hover:text-white/80"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {section === "research" && (
            <button
              type="button"
              onClick={() => setShowResearchForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-medium hover:bg-[#e01b1b] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Research
            </button>
          )}
          {section === "opportunities" && (
            <button
              type="button"
              onClick={() => setShowOppForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-medium hover:bg-[#e01b1b] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Opportunity
            </button>
          )}
        </div>
      </div>

      {/* Research Section */}
      {section === "research" && (
        <div className="space-y-4">
          {showResearchForm && (
            <form onSubmit={handleCreateResearch} className="rounded-xl border border-white/[0.1] bg-[#111115] p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-white/60">Music Industry Domain</span>
                  <select
                    value={resDomain}
                    onChange={(e) => setResDomain(e.target.value as ProductIntelligenceDomain)}
                    className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                  >
                    {domains.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-white/60">Evidence Type</span>
                  <select
                    value={resType}
                    onChange={(e) => setResType(e.target.value as ResearchEvidenceType)}
                    className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                  >
                    <option value="verified_research">Verified Research (citation required)</option>
                    <option value="observed_pattern">Observed Pattern</option>
                    <option value="hypothesis">Hypothesis</option>
                    <option value="ai_suggestion">AI Suggestion</option>
                  </select>
                </label>
              </div>
              <input
                required
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="Finding or observation title"
                className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
              />
              <textarea
                required
                rows={3}
                value={resSummary}
                onChange={(e) => setResSummary(e.target.value)}
                placeholder="Objective summary without invented statistics..."
                className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={resSourceTitle}
                  onChange={(e) => setResSourceTitle(e.target.value)}
                  placeholder="Source title (required for Verified Research)"
                  className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                />
                <input
                  value={resSourceUrl}
                  onChange={(e) => setResSourceUrl(e.target.value)}
                  placeholder="https://source-url (optional)"
                  className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowResearchForm(false)} className="px-3 py-1.5 rounded-md border border-white/15 text-white/70 cursor-pointer">Cancel</button>
                <button disabled={savingResearch} type="submit" className="px-3 py-1.5 rounded-md bg-[#FF1E1E] text-white font-medium cursor-pointer disabled:opacity-50">
                  {savingResearch ? "Saving…" : "Save Research"}
                </button>
              </div>
            </form>
          )}

          {research.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-6 text-xs text-white/50">
              No research records logged yet. Add cited industry observations or patterns to ground opportunity decisions.
            </div>
          ) : (
            <div className="space-y-2.5">
              {research.map((r) => (
                <div key={r.id} className="rounded-lg border border-white/[0.08] bg-[#111115] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${EVIDENCE_STYLES[r.evidenceType]}`}>
                        {evidenceLabels[r.evidenceType] || r.evidenceType}
                      </span>
                      <span className="text-[11px] text-white/45">{r.domain.replace(/_/g, " ")}</span>
                    </div>
                    <span className="text-[11px] font-mono text-white/40">{r.createdAt.slice(0, 10)}</span>
                  </div>
                  <h4 className="text-sm font-medium text-white">{r.title}</h4>
                  <p className="text-xs text-white/70 leading-relaxed">{r.summary}</p>
                  {r.sources.length > 0 && (
                    <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                      {r.sources.map((s, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1 text-white/60">
                          {s.url ? (
                            <a href={s.url} target="_blank" rel="noreferrer" className="hover:text-white inline-flex items-center gap-1 underline">
                              {s.title}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            s.title
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Opportunities Section */}
      {section === "opportunities" && (
        <div className="space-y-4">
          {showOppForm && (
            <form onSubmit={handleCreateOpportunity} className="rounded-xl border border-white/[0.1] bg-[#111115] p-4 space-y-4 text-xs">
              {/* Optional AI Synthesis helper */}
              <div className="rounded-lg border border-purple-500/25 bg-purple-500/5 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-purple-200">
                  <Sparkles className="w-3.5 h-3.5" />
                  Optional AI Draft Synthesis (labeled strictly as AI Suggestion)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="Ask a strategic question (e.g., How can artists simplify split sheets inside Releases?)"
                    className="flex-1 min-w-[220px] rounded-md bg-black/40 border border-white/15 px-3 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    disabled={synthesizing || aiQuestion.trim().length < 8}
                    onClick={() => void handleSynthesize()}
                    className="px-3 py-1.5 rounded-md border border-purple-400/40 text-purple-200 hover:bg-purple-500/15 cursor-pointer disabled:opacity-50"
                  >
                    {synthesizing ? "Synthesizing…" : "Draft with AI"}
                  </button>
                </div>
                {synthesisNotice && <p className="text-[11px] text-purple-200/80">{synthesisNotice}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-white/60">Domain</span>
                  <select
                    value={oppDomain}
                    onChange={(e) => setOppDomain(e.target.value as ProductIntelligenceDomain)}
                    className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                  >
                    {domains.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-white/60">Evidence Basis</span>
                  <select
                    value={oppEvidenceType}
                    onChange={(e) => setOppEvidenceType(e.target.value as ResearchEvidenceType)}
                    className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                  >
                    <option value="hypothesis">Hypothesis</option>
                    <option value="observed_pattern">Observed Pattern</option>
                    <option value="verified_research">Verified Research (requires linked research)</option>
                    <option value="ai_suggestion">AI Suggestion</option>
                  </select>
                </label>
              </div>
              <input required value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} placeholder="Opportunity title" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
              <textarea required rows={2} value={oppProblem} onChange={(e) => setOppProblem(e.target.value)} placeholder="What problem exists and who experiences it?" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={oppExisting} onChange={(e) => setOppExisting(e.target.value)} placeholder="Existing solutions" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
                <input value={oppLimits} onChange={(e) => setOppLimits(e.target.value)} placeholder="Limitations of existing solutions" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
              </div>
              <textarea rows={2} value={oppProposed} onChange={(e) => setOppProposed(e.target.value)} placeholder="Proposed KeedoHub solution" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <input value={oppTargetFeature} onChange={(e) => setOppTargetFeature(e.target.value)} placeholder="Existing area to improve (e.g., Release Launch Room)" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
                <label className="inline-flex items-center gap-2 text-white/75">
                  <input type="checkbox" checked={oppPrefersExisting} onChange={(e) => setOppPrefersExisting(e.target.checked)} />
                  Improves existing KeedoHub feature (preferred)
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={oppTech} onChange={(e) => setOppTech(e.target.value)} placeholder="Technical implications" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
                <input value={oppFinance} onChange={(e) => setOppFinance(e.target.value)} placeholder="Financial implications" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
              </div>

              {/* 8-Criterion Scoring Rubric */}
              <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                <div className="text-white/60 font-medium">8-Criterion Strategic Rubric (1–10)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {SCORE_FIELDS.map((f) => (
                    <label key={f.key} className="space-y-1">
                      <div className="flex justify-between text-[11px] text-white/60">
                        <span>{f.label}</span>
                        <span className="font-mono text-white">{oppScoring[f.key]}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={oppScoring[f.key]}
                        onChange={(e) =>
                          setOppScoring((prev) => ({ ...prev, [f.key]: Number(e.target.value) }))
                        }
                        className="w-full accent-[#FF1E1E]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowOppForm(false)} className="px-3 py-1.5 rounded-md border border-white/15 text-white/70 cursor-pointer">Cancel</button>
                <button disabled={savingOpp} type="submit" className="px-3 py-1.5 rounded-md bg-[#FF1E1E] text-white font-medium cursor-pointer disabled:opacity-50">
                  {savingOpp ? "Scoring…" : "Save Opportunity"}
                </button>
              </div>
            </form>
          )}

          {opportunities.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-6 text-xs text-white/50">
              No opportunities evaluated yet. Create one to rank market gaps and record human approval decisions.
            </div>
          ) : (
            <div className="space-y-3">
              {opportunities.map((opp) => (
                <div key={opp.id} className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className={`px-2 py-0.5 rounded border font-medium ${EVIDENCE_STYLES[opp.evidenceType]}`}>
                          {evidenceLabels[opp.evidenceType] || opp.evidenceType}
                        </span>
                        <span className={`font-medium ${DECISION_STYLES[opp.decisionStatus]}`}>
                          {decisionLabels[opp.decisionStatus] || opp.decisionStatus}
                        </span>
                        {opp.prefersExistingImprovement && (
                          <span className="text-emerald-300/80">· Improves existing system</span>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-white">{opp.title}</h4>
                      <p className="text-xs text-white/70">{opp.problemStatement}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] uppercase text-white/45">Score</div>
                      <div className="text-2xl font-semibold tabular-nums text-white">{opp.weightedScore}</div>
                    </div>
                  </div>
                  <p className="text-[11px] text-white/55">{opp.rankingReasoning}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                    <input
                      value={decisionNote[opp.id] || ""}
                      onChange={(e) => setDecisionNote((p) => ({ ...p, [opp.id]: e.target.value }))}
                      placeholder="Decision rationale (required for reject/defer)"
                      className="flex-1 min-w-[200px] rounded-md bg-black/40 border border-white/15 px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDecision(opp.id, "approved")}
                      className="px-2.5 py-1.5 rounded-md bg-emerald-600/80 hover:bg-emerald-600 text-xs text-white font-medium cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision(opp.id, "research_required")}
                      className="px-2.5 py-1.5 rounded-md border border-amber-400/30 text-xs text-amber-200 hover:bg-amber-500/10 cursor-pointer"
                    >
                      Research
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision(opp.id, "deferred")}
                      className="px-2.5 py-1.5 rounded-md border border-white/15 text-xs text-white/70 hover:bg-white/[0.05] cursor-pointer"
                    >
                      Defer
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision(opp.id, "rejected")}
                      className="px-2.5 py-1.5 rounded-md border border-red-500/30 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
                    >
                      Reject
                    </button>
                    {(opp.decisionStatus === "approved" || opp.decisionStatus === "existing_feature_improvement") && (
                      <button
                        type="button"
                        onClick={() => setPromotingOpp(opp)}
                        className="px-2.5 py-1.5 rounded-md bg-[#FF1E1E] text-xs text-white font-medium cursor-pointer"
                      >
                        Add to Roadmap
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {promotingOpp && (
            <form onSubmit={handlePromoteToRoadmap} className="rounded-xl border border-[#FF1E1E]/40 bg-[#141114] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  Promote Approved Opportunity: {promotingOpp.title}
                </span>
                <button type="button" onClick={() => setPromotingOpp(null)} className="text-white/50 hover:text-white cursor-pointer">Close</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={roadmapHorizon}
                  onChange={(e) => setRoadmapHorizon(e.target.value as RoadmapHorizon)}
                  className="rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                >
                  <option value="immediate">Immediate (0–6 months)</option>
                  <option value="medium_term">Medium-Term (6–18 months)</option>
                  <option value="long_term">Long-Term (18–36 months)</option>
                </select>
                <input
                  value={roadmapQuarter}
                  onChange={(e) => setRoadmapQuarter(e.target.value)}
                  placeholder="Target quarter (e.g., 2027 Q2)"
                  className="rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                />
                <input
                  value={roadmapDeps}
                  onChange={(e) => setRoadmapDeps(e.target.value)}
                  placeholder="Dependencies (comma-separated)"
                  className="rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                />
                <input
                  value={roadmapRisks}
                  onChange={(e) => setRoadmapRisks(e.target.value)}
                  placeholder="Risks (comma-separated)"
                  className="rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white"
                />
              </div>
              <button disabled={savingRoadmap} type="submit" className="px-3 py-1.5 rounded-md bg-[#FF1E1E] text-white font-medium cursor-pointer disabled:opacity-50">
                {savingRoadmap ? "Adding…" : "Confirm Roadmap Entry"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Roadmap Section */}
      {section === "roadmap" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {(
            [
              { key: "immediate", label: "Immediate (0–6 Months)", hint: "Existing system improvements & high-leverage wins" },
              { key: "medium_term", label: "Medium-Term (6–18 Months)", hint: "Validated strategic opportunities" },
              { key: "long_term", label: "Long-Term (18–36 Months)", hint: "Platform innovation & ecosystem bets" },
            ] as Array<{ key: RoadmapHorizon; label: string; hint: string }>
          ).map((col) => (
            <div key={col.key} className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-white">{col.label}</h4>
                <p className="text-[11px] text-white/45">{col.hint}</p>
              </div>
              {roadmap[col.key].length === 0 ? (
                <p className="text-xs text-white/40 py-2">No approved items scheduled.</p>
              ) : (
                <div className="space-y-2.5">
                  {roadmap[col.key].map((item) => (
                    <div key={item.id} className="rounded-lg border border-white/[0.06] bg-black/30 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          {item.status.replace(/_/g, " ")}
                        </span>
                        {item.targetQuarter && <span className="font-mono text-white/45">{item.targetQuarter}</span>}
                      </div>
                      <div className="text-xs font-medium text-white">{item.title}</div>
                      <p className="text-[11px] text-white/60">{item.description}</p>
                      {item.risks.length > 0 && (
                        <div className="text-[10px] text-amber-300/80">Risks: {item.risks.join(" · ")}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
