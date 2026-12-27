import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Flame,
  Layers,
  Mail,
  Megaphone,
  Plus,
  Radar,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  CmsBlogPost,
  CultureChallengeBrief,
  CultureEditorialStage,
  CultureFranchiseMeta,
  CultureRadarCategory,
  CultureRadarItem,
  CultureResourceDrop,
  CultureSubmission,
  NativePromotionAnalyticsItem,
  NativePromotionAudience,
  NativePromotionCampaign,
  NativePromotionPlacement,
  NewsletterSubscriber,
  SystemAdminRole,
} from "../../types";

interface CultureGrowthStudioProps {
  currentUserRole: SystemAdminRole;
  posts: CmsBlogPost[];
  onPostsUpdated: (nextPosts: CmsBlogPost[]) => void;
  onRefreshStats?: () => void;
  initialTab?: StudioSubTab;
  hideTabStrip?: boolean;
}

type StudioSubTab =
  | "pipeline"
  | "radar"
  | "submissions"
  | "challenges_drops"
  | "promotions";

export const CultureGrowthStudio: React.FC<CultureGrowthStudioProps> = ({
  currentUserRole,
  posts,
  onPostsUpdated,
  onRefreshStats,
  initialTab,
  hideTabStrip = false,
}) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";

  const [subTab, setSubTab] = useState<StudioSubTab>(initialTab || "pipeline");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (initialTab) {
      setSubTab(initialTab);
    }
  }, [initialTab]);

  const [franchises, setFranchises] = useState<CultureFranchiseMeta[]>([]);
  const [editorialStages, setEditorialStages] = useState<CultureEditorialStage[]>([]);
  const [radarItems, setRadarItems] = useState<CultureRadarItem[]>([]);
  const [submissions, setSubmissions] = useState<CultureSubmission[]>([]);
  const [challenges, setChallenges] = useState<CultureChallengeBrief[]>([]);
  const [drops, setDrops] = useState<CultureResourceDrop[]>([]);
  const [promotions, setPromotions] = useState<NativePromotionCampaign[]>([]);
  const [promoAnalytics, setPromoAnalytics] = useState<NativePromotionAnalyticsItem[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);

  // Editorial AI & Repurpose state
  const [selectedPostId, setSelectedPostId] = useState<string>("");
  const [stageInput, setStageInput] = useState<CultureEditorialStage>("editorial_review");
  const [stageSchedule, setStageSchedule] = useState<string>("");
  const [aiTopic, setAiTopic] = useState("");
  const [aiMode, setAiMode] = useState<
    | "draft_outline"
    | "brief"
    | "headline_options"
    | "seo_summary"
    | "qc_check"
    | "industry_ideas"
    | "milestone_spotlight"
    | "fact_check"
  >("draft_outline");
  const [aiResult, setAiResult] = useState<{
    mode: string;
    source: string;
    reviewRequired: true;
    autoPublishBlocked: true;
    output: {
      headlines: string[];
      seoTitle: string;
      seoDescription: string;
      outline: string[];
      draftParagraphs: string[];
      takeaways: string[];
      socialExcerpts?: {
        instagram: string;
        xPost: string;
        newsletterLead: string;
      };
      evidenceLedger?: {
        verifiedFacts: string[];
        editorialInterpretation: string[];
        verificationChecksNeeded: string[];
      };
      qcNotes: string[];
    };
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Radar Form
  const [rTitle, setRTitle] = useState("");
  const [rCategory, setRCategory] = useState<CultureRadarCategory>("opportunity");
  const [rTrack, setRTrack] = useState<"artist" | "brand" | "all">("all");
  const [rSummary, setRSummary] = useState("");
  const [rSourceName, setRSourceName] = useState("");
  const [rSourceUrl, setRSourceUrl] = useState("");
  const [rExpiresAt, setRExpiresAt] = useState("");

  // Challenge & Drop Forms
  const [cTitle, setCTitle] = useState("");
  const [cPrompt, setCPrompt] = useState("");
  const [cTrack, setCTrack] = useState<"artist" | "brand" | "all">("all");
  const [dTitle, setDTitle] = useState("");
  const [dSummary, setDSummary] = useState("");
  const [dMarkdown, setDMarkdown] = useState("");

  // Native Promotion Form
  const [pName, setPName] = useState("");
  const [pPlacement, setPPlacement] = useState<NativePromotionPlacement>("editorial_native");
  const [pAudience, setPAudience] = useState<NativePromotionAudience>("all");
  const [pDisclosure, setPDisclosure] = useState("KeedoHub Feature");
  const [pEyebrow, setPEyebrow] = useState("KEEDOHUB STUDIO");
  const [pHeadline, setPHeadline] = useState("");
  const [pDescription, setPDescription] = useState("");
  const [pCtaLabel, setPCtaLabel] = useState("Launch Workspace");
  const [pTargetType, setPTargetType] =
    useState<NativePromotionCampaign["ctaTargetType"]>("signup_artist");
  const [pTargetValue, setPTargetValue] = useState("artist");
  const [pMaxCap, setPMaxCap] = useState(5);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.admin.culture.getOverview();
      setFranchises(res.franchises || []);
      setEditorialStages(res.editorialStages || []);
      setRadarItems(res.radar || []);
      setSubmissions(res.submissions || []);
      setChallenges(res.challenges || []);
      setDrops(res.drops || []);
      setPromotions(res.promotions || []);
      setPromoAnalytics(res.promotionAnalytics || []);
      setSubscribers(res.subscribers || []);
      if (Array.isArray(res.posts) && res.posts.length > 0) {
        onPostsUpdated(res.posts);
        if (!selectedPostId) setSelectedPostId(res.posts[0].id);
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load Culture & Growth studio." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const selectedPost = posts.find((p) => p.id === selectedPostId) || posts[0] || null;

  const handleTransitionStage = async () => {
    if (!canMutate || !selectedPost) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await api.admin.culture.transitionBlogStage(selectedPost.id, {
        stage: stageInput,
        scheduledFor: stageInput === "scheduled" ? stageSchedule : undefined,
      });
      onPostsUpdated(posts.map((p) => (p.id === res.post.id ? res.post : p)));
      setNotice({
        type: "success",
        text: `Moved "${res.post.title}" to editorial stage "${stageInput}".`,
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Could not transition stage." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleRepurpose = async () => {
    if (!canMutate || !selectedPost) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await api.admin.culture.repurposeBlog(selectedPost.id);
      onPostsUpdated(posts.map((p) => (p.id === res.post.id ? res.post : p)));
      setNotice({
        type: "success",
        text: `Generated Repurpose Kit (carousel, short script, newsletter summary, quote cards) for "${res.post.title}".`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to repurpose article." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAiAssist = async () => {
    if (!canMutate) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await api.admin.culture.editorialAssist({
        mode: aiMode,
        topic: aiTopic.trim() || selectedPost?.title || "Independent Creative Operations",
        franchise: selectedPost?.franchise,
        track: (selectedPost?.pillar as any) || "artist",
        existingBody: selectedPost?.content.join("\n\n"),
      });
      setAiResult(res.assist);
      setNotice({
        type: "success",
        text: "Editorial AI Assist generated draft suggestions (Human review required — nothing auto-published).",
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Editorial assist failed." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateRadar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setBusyAction(true);
    try {
      const res = await api.admin.culture.createRadar({
        title: rTitle.trim(),
        category: rCategory,
        track: rTrack,
        summary: rSummary.trim(),
        sourceName: rSourceName.trim(),
        sourceUrl: rSourceUrl.trim(),
        expiresAt: rExpiresAt ? new Date(rExpiresAt).toISOString() : undefined,
      });
      setRadarItems((prev) => [res.item, ...prev]);
      setRTitle("");
      setRSummary("");
      setRSourceName("");
      setRSourceUrl("");
      setRExpiresAt("");
      setNotice({ type: "success", text: `Added "${res.item.title}" to Creative Radar.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to add radar item." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleExpireSweep = async () => {
    if (!canMutate) return;
    setBusyAction(true);
    try {
      const res = await api.admin.culture.expireStaleRadar();
      setRadarItems(res.items || []);
      setNotice({ type: "success", text: `Marked ${res.expiredCount} past-deadline radar signal(s) expired.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Expiration check failed." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleModerateSubmission = async (
    id: string,
    status: CultureSubmission["status"],
    promoteToPortfolio = false
  ) => {
    if (!canMutate) return;
    setBusyAction(true);
    try {
      const res = await api.admin.culture.moderateSubmission(id, {
        status,
        promoteToPortfolio,
      });
      setSubmissions((prev) => prev.map((s) => (s.id === res.submission.id ? res.submission : s)));
      setNotice({
        type: "success",
        text: promoteToPortfolio
          ? `Featured submission and created Portfolio draft "${res.promotedPortfolio?.title || ""}".`
          : `Updated submission status to ${res.submission.status}.`,
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Moderation action failed." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setBusyAction(true);
    try {
      const res = await api.admin.culture.createChallenge({
        title: cTitle.trim(),
        prompt: cPrompt.trim(),
        summary: cPrompt.trim().slice(0, 220),
        track: cTrack,
      });
      setChallenges((prev) => [res.challenge, ...prev]);
      setCTitle("");
      setCPrompt("");
      setNotice({ type: "success", text: `Published challenge brief "${res.challenge.title}".` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to publish challenge." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setBusyAction(true);
    try {
      const res = await api.admin.culture.createDrop({
        title: dTitle.trim(),
        summary: dSummary.trim(),
        contentMarkdown: dMarkdown.trim(),
      });
      setDrops((prev) => [res.drop, ...prev]);
      setDTitle("");
      setDSummary("");
      setDMarkdown("");
      setNotice({ type: "success", text: `Created Creative Drop "${res.drop.title}".` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create resource drop." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreatePromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setBusyAction(true);
    try {
      const res = await api.admin.culture.createPromotion({
        name: pName.trim(),
        placement: pPlacement,
        targetAudience: pAudience,
        disclosureLabel: pDisclosure.trim() || "KeedoHub Feature",
        eyebrow: pEyebrow.trim() || "KEEDOHUB STUDIO",
        headline: pHeadline.trim(),
        description: pDescription.trim(),
        ctaLabel: pCtaLabel.trim() || "Explore",
        ctaTargetType: pTargetType,
        ctaTargetValue: pTargetValue.trim() || "artist",
        maxImpressionsPerVisitor: Number(pMaxCap) || 5,
        suppressOnConversion: true,
        status: "active",
      });
      setPromotions((prev) => [res.promotion, ...prev]);
      const freshAnalytics = await api.admin.culture.getPromotionAnalytics();
      setPromoAnalytics(freshAnalytics.analytics || []);
      setPName("");
      setPHeadline("");
      setPDescription("");
      setNotice({ type: "success", text: `Activated native campaign "${res.promotion.name}".` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create promotion campaign." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleTogglePromoStatus = async (promo: NativePromotionCampaign) => {
    if (!canMutate) return;
    const nextStatus = promo.status === "active" ? "paused" : "active";
    try {
      const res = await api.admin.culture.updatePromotion(promo.id, { status: nextStatus });
      setPromotions((prev) => prev.map((p) => (p.id === res.promotion.id ? res.promotion : p)));
      const freshAnalytics = await api.admin.culture.getPromotionAnalytics();
      setPromoAnalytics(freshAnalytics.analytics || []);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update promotion status." });
    }
  };

  const handleDeletePromo = async (id: string) => {
    if (!canMutate) return;
    try {
      await api.admin.culture.deletePromotion(id);
      setPromotions((prev) => prev.filter((p) => p.id !== id));
      setPromoAnalytics((prev) => prev.filter((a) => a.campaignId !== id));
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to delete promotion." });
    }
  };

  return (
    <div className="space-y-5 text-left">
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between ${
            notice.type === "error"
              ? "bg-rose-500/15 border-rose-500/40 text-rose-500"
              : "bg-emerald-500/15 border-emerald-500/40 text-emerald-500"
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

      {/* Sub-navigation */}
      {!hideTabStrip && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-theme-main bg-theme-card p-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "pipeline", label: "Editorial Lifecycle & Repurpose", icon: Layers },
                { id: "radar", label: `Creative Radar (${radarItems.length})`, icon: Radar },
                { id: "submissions", label: `Submissions (${submissions.length})`, icon: Flame },
                { id: "challenges_drops", label: "Challenges & Drops", icon: Sparkles },
                { id: "promotions", label: `Promotions & Analytics (${promotions.length})`, icon: Megaphone },
              ] as Array<{ id: StudioSubTab; label: string; icon: any }>
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    subTab === t.id
                      ? "bg-theme-accent text-white"
                      : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            className="p-2 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
            title="Refresh Culture & Promotions data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      )}

      {/* 1. EDITORIAL WORKFLOW, AI ASSIST & REPURPOSE KIT */}
      {subTab === "pipeline" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-theme-main">Editorial Stage &amp; Repurpose Controls</h3>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Select Essay / Post
              </label>
              <select
                value={selectedPost?.id || ""}
                onChange={(e) => setSelectedPostId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                {posts.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.editorialStage || p.status}] {p.title}
                  </option>
                ))}
              </select>
            </div>

            {selectedPost && (
              <div className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className="text-theme-accent font-bold">
                    {franchises.find((f) => f.id === selectedPost.franchise)?.name || selectedPost.pillarLabel}
                  </span>
                  <span>{selectedPost.editorialStage || selectedPost.status}</span>
                </div>
                <div className="font-bold text-theme-main">{selectedPost.title}</div>
                <div className="text-[11px] text-theme-muted flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Slug: /journal/{selectedPost.slug} · Origin: {selectedPost.sourceOrigin || "editorial"}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">
                    {(selectedPost.viewCount || 0).toLocaleString()} reads · {(selectedPost.uniqueViewCount || 0).toLocaleString()} unique
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Target Stage
                </label>
                <select
                  value={stageInput}
                  disabled={!canMutate}
                  onChange={(e) => setStageInput(e.target.value as CultureEditorialStage)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  {(editorialStages.length > 0
                    ? editorialStages
                    : ["idea", "research", "brief", "draft", "editorial_review", "fact_check", "design", "approved", "scheduled", "published", "archived"]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {st.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Scheduled At (If Scheduled)
                </label>
                <input
                  type="datetime-local"
                  value={stageSchedule}
                  onChange={(e) => setStageSchedule(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
            </div>

            {canMutate && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction || !selectedPost}
                  onClick={() => void handleTransitionStage()}
                  className="px-3.5 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Apply Editorial Stage
                </button>
                <button
                  type="button"
                  disabled={busyAction || !selectedPost}
                  onClick={() => void handleRepurpose()}
                  className="px-3.5 py-2 rounded-xl border border-theme-main bg-theme-elevated text-xs font-bold text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Generate Repurpose Kit</span>
                </button>
              </div>
            )}

            {/* AI Draft & QC Assist */}
            <div className="pt-4 border-t border-theme-main space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-theme-accent">
                  Editorial AI Assist (Draft Only · Never Auto-Publishes)
                </div>
                <select
                  aria-label="Editorial assist mode"
                  value={aiMode}
                  onChange={(e) => setAiMode(e.target.value as any)}
                  className="px-2.5 py-1 rounded-lg bg-theme-input border border-theme-main text-[11px] text-theme-main"
                >
                  <option value="draft_outline">Draft Outline</option>
                  <option value="brief">Editorial Brief</option>
                  <option value="headline_options">Headline Options</option>
                  <option value="seo_summary">SEO Summary</option>
                  <option value="industry_ideas">Industry Article Ideas</option>
                  <option value="milestone_spotlight">Milestone Spotlight</option>
                  <option value="fact_check">Fact &amp; Claim Check</option>
                  <option value="qc_check">Editorial QC Check</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Topic, release milestone, or headline prompt..."
                  className="flex-1 px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
                <button
                  type="button"
                  disabled={busyAction || !canMutate}
                  onClick={() => void handleAiAssist()}
                  className="px-3 py-2 rounded-xl border border-theme-main text-xs font-bold text-theme-main cursor-pointer disabled:opacity-50"
                >
                  Generate Assist
                </button>
              </div>

              {aiResult && (
                <div className="rounded-xl border border-theme-main bg-theme-main/40 p-3 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-theme-main">
                      Mode: {aiResult.mode.replace(/_/g, " ")} · Source: {aiResult.source}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-amber-400">
                      Human Review Required · Auto-Publish Blocked
                    </span>
                  </div>
                  {aiResult.output?.headlines?.length > 0 && (
                    <div>
                      <strong>Headlines:</strong> {aiResult.output.headlines.join(" | ")}
                    </div>
                  )}
                  {aiResult.output?.outline?.length > 0 && (
                    <div>
                      <strong>Outline:</strong> {aiResult.output.outline.join(" → ")}
                    </div>
                  )}
                  {aiResult.output?.seoTitle && (
                    <div>
                      <strong>SEO:</strong> {aiResult.output.seoTitle} — {aiResult.output.seoDescription}
                    </div>
                  )}
                  {aiResult.output?.socialExcerpts && (
                    <div className="rounded-lg border border-theme-main/60 bg-theme-card/60 p-2 space-y-1">
                      <div className="font-mono text-[10px] uppercase text-theme-accent font-bold">
                        Social Excerpts
                      </div>
                      <div><strong>IG:</strong> {aiResult.output.socialExcerpts.instagram}</div>
                      <div><strong>X:</strong> {aiResult.output.socialExcerpts.xPost}</div>
                      <div><strong>Newsletter:</strong> {aiResult.output.socialExcerpts.newsletterLead}</div>
                    </div>
                  )}
                  {aiResult.output?.evidenceLedger && (
                    <div className="rounded-lg border border-theme-main/60 bg-theme-card/60 p-2 space-y-1">
                      <div className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
                        Fact-Check &amp; Evidence Ledger
                      </div>
                      {aiResult.output.evidenceLedger.verifiedFacts.length > 0 && (
                        <div><strong>Verified:</strong> {aiResult.output.evidenceLedger.verifiedFacts.join(" · ")}</div>
                      )}
                      {aiResult.output.evidenceLedger.verificationChecksNeeded.length > 0 && (
                        <div className="text-amber-300">
                          <strong>Verify Before Publish:</strong> {aiResult.output.evidenceLedger.verificationChecksNeeded.join(" · ")}
                        </div>
                      )}
                    </div>
                  )}
                  {aiResult.output?.qcNotes?.length > 0 && (
                    <div>
                      <strong>QC Notes:</strong> {aiResult.output.qcNotes.join(" · ")}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-theme-main">
              Generated Repurposing Kit Preview
            </h3>
            {!selectedPost?.repurposedAssets ? (
              <p className="text-xs text-theme-muted py-6">
                Select an essay on the left and click &ldquo;Generate Repurpose Kit&rdquo; to produce social carousel slides, a short-form reel script, newsletter summary, quote cards, and discussion prompts.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-theme-accent font-bold">
                    Social Carousel Slides ({selectedPost.repurposedAssets.carouselSlides.length})
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-theme-muted">
                    {selectedPost.repurposedAssets.carouselSlides.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-theme-accent font-bold">
                      Short-Form Video Script
                    </div>
                    <p className="text-theme-muted whitespace-pre-line">
                      {selectedPost.repurposedAssets.shortFormScript}
                    </p>
                  </div>
                  <div className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-theme-accent font-bold">
                      Newsletter Summary
                    </div>
                    <p className="text-theme-muted">
                      {selectedPost.repurposedAssets.newsletterSummary}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. CREATIVE RADAR MANAGEMENT */}
      {subTab === "radar" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateRadar}
            className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-theme-main">Add Verified Creative Radar Signal</h3>
            <input
              type="text"
              required
              minLength={4}
              value={rTitle}
              onChange={(e) => setRTitle(e.target.value)}
              placeholder="Opportunity or signal headline"
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={rCategory}
                onChange={(e) => setRCategory(e.target.value as CultureRadarCategory)}
                className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="opportunity">Opportunity</option>
                <option value="artist_spotlight">Artist Spotlight</option>
                <option value="tool_resource">Tool / Resource</option>
                <option value="culture_trend">Culture Trend</option>
                <option value="industry_shift">Industry Shift</option>
              </select>
              <select
                value={rTrack}
                onChange={(e) => setRTrack(e.target.value as "artist" | "brand" | "all")}
                className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="all">All Tracks</option>
                <option value="artist">Artist</option>
                {rTrack === "brand" && <option value="brand">Brand (Historical)</option>}
              </select>
            </div>
            <textarea
              rows={3}
              required
              minLength={10}
              value={rSummary}
              onChange={(e) => setRSummary(e.target.value)}
              placeholder="Clear verified summary & eligibility"
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={rSourceName}
                onChange={(e) => setRSourceName(e.target.value)}
                placeholder="Primary Source Name"
                className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
              <input
                type="url"
                required
                value={rSourceUrl}
                onChange={(e) => setRSourceUrl(e.target.value)}
                placeholder="https://primary-source..."
                className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Deadline / Expiration Date (Optional)
              </label>
              <input
                type="date"
                value={rExpiresAt}
                onChange={(e) => setRExpiresAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            {canMutate && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Publish Signal</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleExpireSweep()}
                  className="px-3 py-2 rounded-xl border border-theme-main text-xs font-semibold text-theme-main cursor-pointer"
                >
                  Expire Stale Signals
                </button>
              </div>
            )}
          </form>

          <div className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-theme-main">Radar Watchlist ({radarItems.length})</h3>
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {radarItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-theme-accent font-bold">
                      {item.category} · {item.status} ({item.freshness || "verified_fresh"})
                    </span>
                    <div className="flex items-center gap-2">
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-theme-muted hover:text-theme-main"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      {canMutate && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.admin.culture.deleteRadar(item.id);
                            setRadarItems((prev) => prev.filter((x) => x.id !== item.id));
                          }}
                          className="text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="font-bold text-theme-main">{item.title}</div>
                  <div className="text-theme-muted">{item.summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. COMMUNITY SUBMISSIONS MODERATION */}
      {subTab === "submissions" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main">
              Community Submissions Queue ({submissions.length})
            </h3>
          </div>
          {submissions.length === 0 ? (
            <p className="text-xs text-theme-muted py-6">
              No community submissions yet. Entries from Challenges, Identity &amp; Visual Audits, Pitches, and Nominations appear here.
            </p>
          ) : (
            <div className="space-y-3">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-theme-main bg-theme-main/40 p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-theme-accent font-bold">
                      {sub.submissionType.replace(/_/g, " ")} · {sub.identityTrack} · Status: {sub.status}
                    </span>
                    <span className="text-[11px] text-theme-muted">
                      By {sub.submitterName} ({sub.submitterEmail})
                    </span>
                  </div>
                  <div className="text-sm font-bold text-theme-main">{sub.title}</div>
                  <p className="text-theme-muted">{sub.summary}</p>
                  <div className="text-[11px] text-theme-muted">
                    Publish Consent: {sub.consentPublishFeature ? "Granted" : "Not granted (Cannot promote to Portfolio)"}
                  </div>
                  {canMutate && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-theme-main/60">
                      <button
                        type="button"
                        onClick={() => void handleModerateSubmission(sub.id, "approved", false)}
                        className="px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={!sub.consentPublishFeature}
                        onClick={() => void handleModerateSubmission(sub.id, "featured", true)}
                        className="px-3 py-1 rounded-lg bg-theme-accent text-white font-bold cursor-pointer disabled:opacity-40"
                      >
                        Promote to Portfolio Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateSubmission(sub.id, "rejected", false)}
                        className="px-3 py-1 rounded-lg border border-rose-500/30 text-rose-500 font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. CHALLENGES & CREATIVE DROPS */}
      {subTab === "challenges_drops" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={handleCreateChallenge}
            className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-theme-main">
              Publish Creative Challenge ({challenges.length})
            </h3>
            <input
              type="text"
              required
              minLength={4}
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Challenge brief headline"
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <select
              value={cTrack}
              onChange={(e) => setCTrack(e.target.value as "artist" | "brand" | "all")}
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">All Tracks</option>
              <option value="artist">Artist Track</option>
              {cTrack === "brand" && <option value="brand">Brand Track (Historical)</option>}
            </select>
            <textarea
              rows={3}
              required
              value={cPrompt}
              onChange={(e) => setCPrompt(e.target.value)}
              placeholder="Brief prompt and submission deliverable"
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            {canMutate && (
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer"
              >
                Create Challenge Brief
              </button>
            )}
          </form>

          <form
            onSubmit={handleCreateDrop}
            className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-theme-main">
              Publish Creative Drop ({drops.length})
            </h3>
            <input
              type="text"
              required
              minLength={4}
              value={dTitle}
              onChange={(e) => setDTitle(e.target.value)}
              placeholder="Playbook / Drop title"
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <input
              type="text"
              required
              value={dSummary}
              onChange={(e) => setDSummary(e.target.value)}
              placeholder="Summary shown on Resource Drops cards"
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <textarea
              rows={3}
              required
              value={dMarkdown}
              onChange={(e) => setDMarkdown(e.target.value)}
              placeholder="# Markdown Checklist / Playbook Body..."
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main font-mono"
            />
            {canMutate && (
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer"
              >
                Publish Creative Drop
              </button>
            )}
          </form>
        </div>
      )}

      {/* 5. NATIVE PROMOTIONS, HONEST ANALYTICS & NEWSLETTER SUBSCRIBERS */}
      {subTab === "promotions" && (
        <div className="space-y-5">
          {/* Analytics Summary Table */}
          <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-theme-accent" />
                <h3 className="text-sm font-bold text-theme-main">
                  First-Party Native Promotion Performance (Deduplicated Daily Impressions)
                </h3>
              </div>
              <span className="font-mono text-xs text-theme-muted">
                <Mail className="w-3.5 h-3.5 inline mr-1" />
                {subscribers.filter((s) => s.status === "active").length} Active Digest Subscribers
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-theme-main font-mono text-[10px] uppercase text-theme-muted">
                    <th className="py-2 pr-3">Campaign</th>
                    <th className="py-2 px-3">Placement</th>
                    <th className="py-2 px-3">Audience</th>
                    <th className="py-2 px-3">Impr.</th>
                    <th className="py-2 px-3">Clicks</th>
                    <th className="py-2 px-3">CTR%</th>
                    <th className="py-2 px-3">Conv.</th>
                    <th className="py-2 px-3">Dismiss</th>
                    <th className="py-2 pl-3">State &amp; Alerts</th>
                  </tr>
                </thead>
                <tbody>
                  {promoAnalytics.map((a) => {
                    const promo = promotions.find((p) => p.id === a.campaignId);
                    return (
                      <tr key={a.campaignId} className="border-b border-theme-main/50">
                        <td className="py-2.5 pr-3 font-semibold text-theme-main">{a.campaignName}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{a.placement}</td>
                        <td className="py-2.5 px-3 uppercase">{a.targetAudience}</td>
                        <td className="py-2.5 px-3 font-mono">{a.impressions}</td>
                        <td className="py-2.5 px-3 font-mono">{a.clicks}</td>
                        <td className="py-2.5 px-3 font-mono font-bold">{a.ctrPercent}%</td>
                        <td className="py-2.5 px-3 font-mono text-emerald-500">
                          {a.conversions + a.signups + a.workspaceActions}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-theme-muted">{a.dismissals}</td>
                        <td className="py-2.5 pl-3 space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono text-[10px] uppercase font-bold ${
                                a.status === "active" ? "text-emerald-500" : "text-amber-500"
                              }`}
                            >
                              {a.status}
                            </span>
                            {canMutate && promo && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleTogglePromoStatus(promo)}
                                  className="px-2 py-0.5 rounded border border-theme-main text-[10px] cursor-pointer"
                                >
                                  {promo.status === "active" ? "Pause" : "Activate"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePromo(promo.id)}
                                  className="text-rose-500 cursor-pointer"
                                  title="Delete campaign"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                          {a.alerts.map((al, i) => (
                            <div key={i} className="text-[10px] text-amber-500 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{al}</span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Create Native Promotion Form */}
          {canMutate && (
            <form
              onSubmit={handleCreatePromotion}
              className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-theme-main">Create First-Party Native Promotion</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Internal Campaign Name"
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
                <select
                  value={pPlacement}
                  onChange={(e) => setPPlacement(e.target.value as NativePromotionPlacement)}
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="editorial_native">Editorial Native (KH Culture)</option>
                  <option value="homepage_featured">Homepage Featured</option>
                  <option value="resource_drop">Resources Page</option>
                  <option value="workspace_contextual">Workspace Home</option>
                  <option value="creative_dept">Creative Department</option>
                  <option value="membership_upgrade">Membership Upgrade</option>
                </select>
                <select
                  value={pAudience}
                  onChange={(e) => setPAudience(e.target.value as NativePromotionAudience)}
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="all">All Audiences</option>
                  <option value="artist">Artist Only</option>
                  {pAudience === "brand" && <option value="brand">Brand Only (Historical)</option>}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={pDisclosure}
                  onChange={(e) => setPDisclosure(e.target.value)}
                  placeholder="Disclosure label (e.g. KeedoHub Feature)"
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
                <input
                  type="text"
                  value={pEyebrow}
                  onChange={(e) => setPEyebrow(e.target.value)}
                  placeholder="Eyebrow label"
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={pMaxCap}
                  onChange={(e) => setPMaxCap(Number(e.target.value))}
                  placeholder="Max views / visitor"
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>

              <input
                type="text"
                required
                value={pHeadline}
                onChange={(e) => setPHeadline(e.target.value)}
                placeholder="Promotion headline"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
              <textarea
                rows={2}
                value={pDescription}
                onChange={(e) => setPDescription(e.target.value)}
                placeholder="Value-driven summary explaining what the KeedoHub service/plan helps accomplish"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={pCtaLabel}
                  onChange={(e) => setPCtaLabel(e.target.value)}
                  placeholder="CTA Button Label"
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
                <select
                  value={pTargetType}
                  onChange={(e) =>
                    setPTargetType(e.target.value as NativePromotionCampaign["ctaTargetType"])
                  }
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="signup_artist">Signup Artist Workspace</option>
                  {pTargetType === ("signup_brand" as any) && (
                    <option value="signup_brand">Legacy Artist Redirect</option>
                  )}
                  <option value="workspace_tab">Open Workspace Section</option>
                  <option value="membership">Membership Upgrade</option>
                  <option value="external_safe">Safe Internal/HTTPS Path</option>
                </select>
                <input
                  type="text"
                  value={pTargetValue}
                  onChange={(e) => setPTargetValue(e.target.value)}
                  placeholder="Target value (e.g. artist, creative-department)"
                  className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Launch Native Promotion</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
