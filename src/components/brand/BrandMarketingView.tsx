import React, { useMemo, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  BrandCreativeOpportunityItem,
  BrandMomentCategory,
  BrandOpportunityStatus,
} from "../../types";
import { BrandKitsView } from "./BrandKitsView";
import { ProductServiceSystem } from "./ProductServiceSystem";
import {
  Sparkles,
  Send,
  Download,
  CheckCircle2,
  Clock,
  Calendar,
  Layers,
  Presentation,
  Image as ImageIcon,
  Package,
  Plus,
  Trash2,
  XCircle,
  RotateCcw,
  BookmarkCheck,
  Wand2,
  AlertCircle,
} from "lucide-react";

type MarketingTab = "opportunities" | "moments" | "kits" | "products" | "collateral";

const MOMENT_CATEGORY_OPTIONS: Array<{ id: BrandMomentCategory; label: string }> = [
  { id: "product_launch", label: "Product / Service Launch" },
  { id: "promotion", label: "Promotional Offer" },
  { id: "seasonal", label: "Seasonal Push" },
  { id: "holiday", label: "Holiday Campaign" },
  { id: "menu_collection", label: "Menu / Collection Drop" },
  { id: "event", label: "Event / Pop-Up / Webinar" },
  { id: "anniversary", label: "Brand Anniversary" },
  { id: "customer_appreciation", label: "Customer Appreciation" },
  { id: "recurring", label: "Recurring Monthly/Quarterly" },
  { id: "business_milestone", label: "Business Milestone" },
];

function oppStatusBadge(status: BrandOpportunityStatus): { label: string; cls: string } {
  switch (status) {
    case "delivered":
      return { label: "Delivered", cls: "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" };
    case "approved":
      return { label: "Approved", cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" };
    case "awaiting_review":
      return { label: "Client Review", cls: "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300" };
    case "revision_requested":
      return { label: "Revision Requested", cls: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300" };
    case "in_production":
      return { label: "In Production", cls: "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300" };
    case "requested":
      return { label: "Requested", cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" };
    case "planned":
      return { label: "Planned", cls: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300" };
    case "deferred":
      return { label: "Deferred", cls: "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]" };
    case "dismissed":
      return { label: "Dismissed", cls: "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-subtle)]" };
    default:
      return { label: "Suggested", cls: "border-red-500/30 bg-red-500/10 text-[var(--accent-pill-text)]" };
  }
}

export function BrandMarketingView({
  onNotify,
  onRequest,
  onNavigateSection,
  initialTab = "opportunities",
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onRequest: (reqType: string, title: string, metadata?: Record<string, any>) => void;
  onNavigateSection?: (s: string) => void;
  initialTab?: MarketingTab;
}) {
  const { activeWorkspace } = useAuth();
  const w = useWorkspace();
  const wsId = (w.workspace || activeWorkspace)?.id || "";
  const plan = w.brandPlan;

  const [activeTab, setActiveTab] = useState<MarketingTab>(initialTab);
  const [busyOppKey, setBusyOppKey] = useState<string | null>(null);
  const [showArchivedOpps, setShowArchivedOpps] = useState(false);

  // On-demand AI Strategy Brief state
  const [aiFocus, setAiFocus] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRec, setAiRec] = useState<any | null>(null);

  // Business Moment creator state
  const [showMomentForm, setShowMomentForm] = useState(false);
  const [momentBusy, setMomentBusy] = useState(false);
  const [momentForm, setMomentForm] = useState({
    title: "",
    momentCategory: "product_launch" as BrandMomentCategory,
    targetDate: "",
    recurrence: "one_time",
    linkedProductId: "",
    notes: "",
  });

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const opportunities = plan?.creativeOpportunities || [];
  const activeOpportunities = useMemo(
    () => opportunities.filter((o) => o.status !== "deferred" && o.status !== "dismissed"),
    [opportunities]
  );
  const archivedOpportunities = useMemo(
    () => opportunities.filter((o) => o.status === "deferred" || o.status === "dismissed"),
    [opportunities]
  );

  const moments = plan?.moments || [];
  const products = w.products || [];

  // Genuine delivered brand/marketing assets
  const marketingAssets = useMemo(
    () =>
      (w.assets || []).filter((a) =>
        ["marketing", "social", "presentation", "banner", "motion", "brand", "image", "print", "digital"].includes(
          String(a.category || "").toLowerCase()
        ) ||
        Boolean(a.metadata?.brandOpportunityKey || a.metadata?.momentId || a.metadata?.productId || a.metadata?.kitId) ||
        (a.tags || []).some((t) => ["marketing", "social", "presentation", "promo", "brand"].includes(t.toLowerCase()))
      ),
    [w.assets]
  );

  const presentationDocs = useMemo(
    () =>
      (w.businessDocuments || []).filter((d: any) =>
        ["presentation", "pitch-deck", "company-presentation", "investor-deck", "sales-deck", "deck"].includes(
          String(d.documentType || d.type || "").toLowerCase()
        )
      ),
    [w.businessDocuments]
  );

  const handleOppDecision = async (
    opp: BrandCreativeOpportunityItem,
    action: "pursue" | "plan" | "defer" | "dismiss" | "restore"
  ) => {
    setBusyOppKey(opp.key);
    try {
      await w.decideBrandOpportunity(opp.key, { action });
      if (action === "pursue") {
        onNotify(`Commissioned "${opp.title}" — Brand DNA tokens attached automatically.`, "success");
        onNavigateSection?.("requests");
      } else if (action === "plan") {
        onNotify(`Added "${opp.title}" to your planned creative schedule.`, "success");
      } else if (action === "defer") {
        onNotify(`Deferred "${opp.title}" for later.`, "info");
      } else if (action === "dismiss") {
        onNotify(`Dismissed suggestion "${opp.title}". You can restore it anytime.`, "info");
      } else {
        onNotify(`Restored "${opp.title}" to suggested opportunities.`, "info");
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not update opportunity", "error");
    } finally {
      setBusyOppKey(null);
    }
  };

  const handleGenerateAiStrategy = async () => {
    if (!wsId) return;
    setAiLoading(true);
    try {
      const res = await api.brandOS.getAiRecommendations(wsId, aiFocus.trim() || undefined);
      setAiRec(res.recommendation || null);
      onNotify("Generated grounded Brand Strategy recommendations.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to generate strategy brief", "error");
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!momentForm.title.trim() || !momentForm.targetDate.trim()) {
      onNotify("Provide both a Business Moment title and target date.", "error");
      return;
    }
    setMomentBusy(true);
    try {
      await w.createBrandMoment({
        title: momentForm.title.trim(),
        momentCategory: momentForm.momentCategory,
        targetDate: momentForm.targetDate,
        recurrence: momentForm.recurrence,
        linkedProductId: momentForm.linkedProductId || undefined,
        notes: momentForm.notes.trim() || undefined,
      });
      setMomentForm({
        title: "",
        momentCategory: "product_launch",
        targetDate: "",
        recurrence: "one_time",
        linkedProductId: "",
        notes: "",
      });
      setShowMomentForm(false);
      onNotify("Business Moment added to your Brand calendar.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not create Business Moment", "error");
    } finally {
      setMomentBusy(false);
    }
  };

  const handleMomentStatus = async (momentId: string, status: "achieved" | "cancelled") => {
    try {
      await w.updateBrandMoment(momentId, { status });
      onNotify(
        status === "achieved" ? "Moment marked as achieved." : "Moment cancelled (new commissions disabled).",
        status === "achieved" ? "success" : "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not update moment status", "error");
    }
  };

  const handleDeleteMoment = async (momentId: string) => {
    try {
      await w.deleteBrandMoment(momentId);
      onNotify("Business Moment removed.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Could not delete Business Moment", "error");
    }
  };

  return (
    <div className="workspace-page space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bento-card-highlight rounded-3xl p-4 sm:p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
              <span>{plan?.industryProfile?.label || "BRAND CREATIVE DEPARTMENT"}</span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-2xl md:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
              My Marketing &amp; Creative Planning
            </h1>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-xl">
              Industry-aware opportunities, seasonal Business Moments, turnkey Brand Kits, and product offers — all wired directly into KeedoHub Studio with your Brand DNA.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              onClick={() => onRequest("social_content_pack", "Social Media Content Kit", { kitId: "social-media-kit" })}
              className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-3 sm:px-3.5 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
              <span className="sm:hidden">Social Kit</span>
              <span className="hidden sm:inline">Request Social Kit</span>
            </button>
            <button
              onClick={() => onRequest("presentation", "Company / Pitch Deck", { kitId: "presentation-kit" })}
              className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-theme-accent px-3 sm:px-3.5 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Presentation className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Pitch Deck</span>
              <span className="hidden sm:inline">Request Presentation</span>
            </button>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="mt-6 pt-4 border-t border-[var(--bento-border)] flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: "opportunities", label: "Opportunities & Strategy", count: activeOpportunities.length },
            { id: "moments", label: "Business Moments", count: moments.length },
            { id: "kits", label: "Brand Kits", count: plan?.kits?.length || 6 },
            { id: "products", label: "Products & Offers", count: products.length },
            { id: "collateral", label: "Delivered Collateral", count: marketingAssets.length + presentationDocs.length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as MarketingTab)}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-theme-accent shadow-sm"
                  : "bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md tabular-nums ${
                  activeTab === tab.id ? "bg-black/20 text-white" : "bg-[var(--bento-elevated)] text-[var(--bento-subtle)]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: OPPORTUNITIES & AI STRATEGY */}
      {activeTab === "opportunities" && (
        <div className="space-y-6">
          {/* Status Summary Strip */}
          {plan?.stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bento-card rounded-2xl p-4">
                <p className="text-[11px] text-[var(--bento-muted)]">Suggested</p>
                <p className="text-xl font-bold text-[var(--bento-text)] mt-0.5 tabular-nums">{plan.stats.suggested}</p>
              </div>
              <div className="bento-card rounded-2xl p-4">
                <p className="text-[11px] text-[var(--bento-muted)]">Planned by You</p>
                <p className="text-xl font-bold text-blue-600 dark:text-blue-300 mt-0.5 tabular-nums">{plan.stats.planned}</p>
              </div>
              <div className="bento-card rounded-2xl p-4">
                <p className="text-[11px] text-[var(--bento-muted)]">In Production / Review</p>
                <p className="text-xl font-bold text-amber-600 dark:text-amber-300 mt-0.5 tabular-nums">
                  {plan.stats.requested + plan.stats.inProduction + plan.stats.awaitingReview + plan.stats.revisionRequested}
                </p>
              </div>
              <div className="bento-card rounded-2xl p-4">
                <p className="text-[11px] text-[var(--bento-muted)]">Approved &amp; Delivered</p>
                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                  {plan.stats.approved + plan.stats.delivered}
                </p>
              </div>
            </div>
          )}

          {/* Grounded AI Strategy Brief (Advisory Only) */}
          <div className="bento-card rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Wand2 className="w-4 h-4 text-[var(--accent-pill-text)]" />
                  <h2 className="text-sm font-bold text-[var(--bento-text)]">AI Brand Creative Strategy Brief</h2>
                  <span className="font-mono text-[10px] font-semibold text-[var(--bento-muted)]">
                    · Advisory Only · Grounded in Brand DNA
                  </span>
                </div>
                <p className="text-xs text-[var(--bento-muted)] mt-1">
                  Generates concrete creative priorities from your Brand DNA, offers, and scheduled moments. Nothing is commissioned without your click.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
                <input
                  value={aiFocus}
                  onChange={(e) => setAiFocus(e.target.value)}
                  placeholder="Optional focus (e.g. Q3 launch, retail footfall)..."
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)] w-full sm:w-auto min-w-0 sm:min-w-[220px]"
                />
                <button
                  onClick={handleGenerateAiStrategy}
                  disabled={aiLoading}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent disabled:opacity-50 px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiLoading ? "Analyzing Brand..." : "Generate Strategy Brief"}</span>
                </button>
              </div>
            </div>

            {aiRec && (
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
                {aiRec.statusSummary && (
                  <p className="text-xs font-semibold text-[var(--bento-text)]">{aiRec.statusSummary}</p>
                )}
                {aiRec.positioningStatement && (
                  <p className="text-xs text-[var(--bento-muted)]">{aiRec.positioningStatement}</p>
                )}
                {Array.isArray(aiRec.topOpportunities) && aiRec.topOpportunities.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {aiRec.topOpportunities.slice(0, 4).map((item: any, idx: number) => (
                      <div key={item.opportunityKey || item.title || idx} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-1">
                        <p className="text-xs font-bold text-[var(--bento-text)]">{item.title}</p>
                        <p className="text-[11px] text-[var(--bento-muted)]">{item.rationale}</p>
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(aiRec.recommendations) && aiRec.recommendations.length > 0 && !aiRec.topOpportunities?.length && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {aiRec.recommendations.map((item: any, idx: number) => (
                      <div key={item.title || idx} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-1">
                        <p className="text-xs font-bold text-[var(--bento-text)]">{item.title}</p>
                        <p className="text-[11px] text-[var(--bento-muted)]">{item.rationale}</p>
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(aiRec.productionGuidelines) && aiRec.productionGuidelines.length > 0 && (
                  <div className="text-[11px] text-[var(--bento-muted)] pt-1">
                    <span className="font-bold text-[var(--bento-text)]">Studio Guardrails: </span>
                    {aiRec.productionGuidelines.join(" · ")}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Opportunity Cards */}
          <div className="bento-card rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--bento-text)]">Industry, Offer &amp; Moment Opportunities</h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Suggested work stays distinct from planned, commissioned, in-review, and delivered production.
                </p>
              </div>
              {archivedOpportunities.length > 0 && (
                <button
                  onClick={() => setShowArchivedOpps((prev) => !prev)}
                  className="text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  {showArchivedOpps ? "Hide Deferred / Dismissed" : `Show Deferred / Dismissed (${archivedOpportunities.length})`}
                </button>
              )}
            </div>

            {activeOpportunities.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-8 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-bold text-[var(--bento-text)]">All current creative opportunities are handled</p>
                <p className="text-xs text-[var(--bento-subtle)]">
                  Add a new Business Moment or Product/Offer to surface new tailored recommendations.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                {activeOpportunities.map((opp) => {
                  const badge = oppStatusBadge(opp.status);
                  const isBusy = busyOppKey === opp.key;
                  const canPlan = opp.status === "suggested_opportunity";
                  const canCommission = opp.status === "suggested_opportunity" || opp.status === "planned";
                  return (
                    <div
                      key={opp.key}
                      className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 sm:p-5 flex flex-col justify-between space-y-3 sm:space-y-4 hover:border-[var(--accent-border)] transition-colors"
                    >
                      <div className="space-y-1.5 sm:space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] block truncate">
                              {opp.category}
                            </span>
                            <h3 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] mt-0.5 leading-snug">{opp.title}</h3>
                          </div>
                          <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold w-fit ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-3 sm:line-clamp-none">{opp.rationale}</p>
                        <p className="text-[10px] sm:text-[11px] text-[var(--bento-subtle)] line-clamp-1">Format: {opp.format}</p>
                        {opp.linkedProductName && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">Offer: {opp.linkedProductName}</p>
                        )}
                        {opp.linkedMomentTitle && (
                          <p className="text-[11px] text-[var(--accent-pill-text)]">
                            Moment: {opp.linkedMomentTitle} ({opp.targetDate})
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {canCommission && (
                            <button
                              disabled={isBusy}
                              onClick={() => void handleOppDecision(opp, "pursue")}
                              className="flex items-center gap-1 rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>{isBusy ? "Submitting..." : "Commission"}</span>
                            </button>
                          )}
                          {canPlan && (
                            <button
                              disabled={isBusy}
                              onClick={() => void handleOppDecision(opp, "plan")}
                              className="flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-2.5 py-1.5 text-xs font-bold text-[var(--bento-text)] disabled:opacity-50 cursor-pointer"
                            >
                              <BookmarkCheck className="w-3 h-3 text-blue-500" />
                              <span>Plan</span>
                            </button>
                          )}
                        </div>
                        {(canPlan || opp.status === "planned") && (
                          <div className="flex items-center gap-2">
                            <button
                              disabled={isBusy}
                              onClick={() => void handleOppDecision(opp, "defer")}
                              className="text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                            >
                              Defer
                            </button>
                            <button
                              disabled={isBusy}
                              onClick={() => void handleOppDecision(opp, "dismiss")}
                              className="text-[11px] font-semibold text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                        {!canCommission && (
                          <button
                            onClick={() => onNavigateSection?.("requests")}
                            className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                          >
                            View Status in Requests →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {showArchivedOpps && archivedOpportunities.length > 0 && (
              <div className="pt-4 border-t border-[var(--bento-border)] space-y-3">
                <h3 className="text-xs font-bold text-[var(--bento-muted)] uppercase tracking-wider">Deferred &amp; Dismissed Opportunities</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {archivedOpportunities.map((opp) => (
                    <div key={opp.key} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">{opp.title}</p>
                        <p className="text-[11px] text-[var(--bento-subtle)] capitalize">{opp.status}</p>
                      </div>
                      <button
                        disabled={busyOppKey === opp.key}
                        onClick={() => void handleOppDecision(opp, "restore")}
                        className="flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BUSINESS MOMENTS CALENDAR */}
      {activeTab === "moments" && (
        <div className="bento-card rounded-3xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">Business Moments &amp; Launch Calendar</h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Schedule product launches, seasonal promotions, events, and anniversaries so KeedoHub prepares collateral on time.
              </p>
            </div>
            <button
              onClick={() => setShowMomentForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showMomentForm ? "Close Form" : "Schedule Moment"}</span>
            </button>
          </div>

          {showMomentForm && (
            <form onSubmit={handleCreateMoment} className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Moment Title</label>
                <input
                  value={momentForm.title}
                  onChange={(e) => setMomentForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Autumn Capsule Launch or Annual Customer Appreciation Week"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Category</label>
                <select
                  value={momentForm.momentCategory}
                  onChange={(e) => setMomentForm((p) => ({ ...p, momentCategory: e.target.value as BrandMomentCategory }))}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                >
                  {MOMENT_CATEGORY_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Target Date</label>
                <input
                  type="date"
                  value={momentForm.targetDate}
                  onChange={(e) => setMomentForm((p) => ({ ...p, targetDate: e.target.value }))}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Recurrence</label>
                <select
                  value={momentForm.recurrence}
                  onChange={(e) => setMomentForm((p) => ({ ...p, recurrence: e.target.value }))}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                >
                  <option value="one_time">One-time</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="seasonal">Seasonal</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Linked Product / Offer (optional)</label>
                <select
                  value={momentForm.linkedProductId}
                  onChange={(e) => setMomentForm((p) => ({ ...p, linkedProductId: e.target.value }))}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                >
                  <option value="">No linked product</option>
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Creative Notes (optional)</label>
                <input
                  value={momentForm.notes}
                  onChange={(e) => setMomentForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Key offer details, headline angle, or target channels"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={momentBusy}
                  className="rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {momentBusy ? "Saving..." : "Save Business Moment"}
                </button>
              </div>
            </form>
          )}

          {moments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-8 text-center space-y-2">
              <Calendar className="w-7 h-7 mx-auto text-[var(--bento-subtle)]" />
              <p className="text-sm font-bold text-[var(--bento-text)]">No Business Moments scheduled yet</p>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Add your next launch, seasonal menu drop, or sales promotion above to connect it directly to Studio deliverables.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {moments.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">{m.title}</h3>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold ${
                          m.creativeCoverageStatus === "covered" || m.creativeCoverageStatus === "completed"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : m.creativeCoverageStatus === "in_progress"
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : m.creativeCoverageStatus === "cancelled"
                            ? "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)]"
                            : "border-red-500/30 bg-red-500/10 text-[var(--accent-pill-text)]"
                        }`}
                      >
                        {m.creativeCoverageStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--bento-muted)]">
                      {m.targetDate} · {m.momentCategory.replace(/_/g, " ")} · {m.recurrence}
                      {typeof m.daysUntilTarget === "number" && m.daysUntilTarget >= 0 ? ` (${m.daysUntilTarget}d away)` : ""}
                    </p>
                    {m.linkedProductName && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">Linked offer: {m.linkedProductName}</p>
                    )}
                    <p className="text-[11px] text-[var(--bento-subtle)]">
                      Requests: {m.linkedRequestsCount} · Delivered assets: {m.linkedAssetsCount}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {m.status !== "cancelled" && m.status !== "achieved" && (
                      <>
                        <button
                          onClick={() =>
                            onRequest("marketing_materials", m.title, {
                              momentId: m.id,
                              ...(m.linkedProductId ? { productId: m.linkedProductId } : {}),
                              brandOpportunityKey: `moment-promo-${m.id}`,
                            })
                          }
                          className="flex items-center gap-1 rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          <Send className="w-3 h-3" /> Commission Creative
                        </button>
                        <button
                          onClick={() => void handleMomentStatus(m.id, "achieved")}
                          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          Mark Achieved
                        </button>
                        <button
                          onClick={() => void handleMomentStatus(m.id, "cancelled")}
                          className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => void handleDeleteMoment(m.id)}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-[var(--bento-subtle)] hover:text-red-500 cursor-pointer"
                      title="Delete Business Moment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BRAND KITS */}
      {activeTab === "kits" && (
        <BrandKitsView
          onNotify={onNotify}
          onRequest={onRequest}
          onNavigateSection={onNavigateSection}
        />
      )}

      {/* TAB 4: PRODUCTS & SERVICES */}
      {activeTab === "products" && (
        <div className="bento-card rounded-3xl p-4 sm:p-6">
          <ProductServiceSystem onNotify={onNotify} />
        </div>
      )}

      {/* TAB 5: DELIVERED COLLATERAL & DECKS */}
      {activeTab === "collateral" && (
        <div className="space-y-6">
          <div className="bento-card rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--bento-text)]">Delivered Marketing Collateral ({marketingAssets.length})</h2>
              <button
                onClick={() => onRequest("marketing_materials", "Promotional Collateral Suite", { kitId: "marketing-kit" })}
                className="flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Request Collateral
              </button>
            </div>
            {marketingAssets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-8 text-center space-y-2">
                <Layers className="w-8 h-8 mx-auto text-[var(--bento-subtle)]" />
                <p className="text-sm font-bold text-[var(--bento-text)]">No delivered Brand collateral yet</p>
                <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                  Delivered Studio kits, social graphics, packaging proofs, and promotional packs appear here once approved and finalized.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                {marketingAssets.map((asset) => (
                  <div key={asset.id} className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5 sm:p-4 space-y-2 sm:space-y-3">
                    <div className="aspect-video w-full rounded-xl bg-zinc-950 overflow-hidden relative flex items-center justify-center border border-[var(--bento-border)]">
                      {asset.url &&
                      (asset.category === "image" ||
                        asset.category === "cover" ||
                        asset.category === "social" ||
                        String(asset.category) === "artwork" ||
                        String(asset.category) === "marketing" ||
                        asset.url.endsWith(".png") ||
                        asset.url.endsWith(".jpg") ||
                        asset.url.startsWith("data:image")) ? (
                        <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-zinc-500" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">{asset.name || asset.title}</h4>
                      <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] capitalize">{asset.category || "Brand deliverable"}</p>
                    </div>
                    {asset.url && (
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[var(--accent-pill-text)] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" /> Open Deliverable
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bento-card rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--bento-text)]">Presentations &amp; Pitch Decks ({presentationDocs.length})</h2>
              <button
                onClick={() => onRequest("presentation", "Pitch & Company Deck", { kitId: "presentation-kit" })}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
              >
                <Presentation className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" /> Request Deck
              </button>
            </div>
            {presentationDocs.length === 0 ? (
              <p className="text-xs text-[var(--bento-muted)]">No presentation decks commissioned or delivered yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {presentationDocs.map((doc: any) => (
                  <div key={doc.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[var(--bento-text)] block truncate">{doc.title}</span>
                      <span className="text-[10px] text-[var(--bento-subtle)] capitalize">{doc.status || "ready"}</span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md w-fit">
                      {doc.status || "Ready"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default BrandMarketingView;
