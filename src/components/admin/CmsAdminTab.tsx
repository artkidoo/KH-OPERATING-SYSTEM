import React, { useEffect, useState } from "react";
import {
  FileEdit,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  RefreshCw,
  Megaphone,
  ShieldAlert,
  Briefcase,
  Music2,
  Building2,
  Lock,
  ExternalLink,
  Star,
  Eye,
  Image as ImageIcon,
  Upload,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  CmsBlogPost,
  CultureContentType,
  CultureCoverImageKey,
  CultureFranchiseId,
  CultureThumbnailStyle,
  PortfolioCaseStudy,
  PortfolioStatus,
  PortfolioTrack,
  PortfolioVisibility,
  SystemAdminRole,
} from "../../types";
import { AdminTableSkeleton } from "../skeletons/ModuleSkeletons";
import { EditorialThumbnail, isSafeClientCoverUrl } from "../culture/EditorialThumbnail";
import { CultureGrowthStudio } from "./CultureGrowthStudio";

interface CmsAdminTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
  onOpenPlatformSettings?: () => void;
  initialMode?: "portfolio" | "blog" | "culture";
  hideModeSwitcher?: boolean;
}

export const CmsAdminTab: React.FC<CmsAdminTabProps> = ({
  currentUserRole,
  onRefreshStats,
  onOpenPlatformSettings,
  initialMode,
  hideModeSwitcher = false,
}) => {
  const canMutateCms = currentUserRole === "super_admin" || currentUserRole === "admin";
  const isSuperAdmin = currentUserRole === "super_admin";

  const [cmsMode, setCmsMode] = useState<"portfolio" | "blog" | "culture">(
    initialMode || "blog"
  );
  const [blogFilter, setBlogFilter] = useState<"all" | "drafts" | "spotlights" | "published">("all");
  const [posts, setPosts] = useState<CmsBlogPost[]>([]);
  const [portfolioItems, setPortfolioItems] = useState<PortfolioCaseStudy[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (initialMode) {
      setCmsMode(initialMode);
    }
  }, [initialMode]);

  // Portfolio Filter & Editor State
  const [portfolioTrackFilter, setPortfolioTrackFilter] = useState<"all" | PortfolioTrack>("all");
  const [pEditingId, setPEditingId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState("");
  const [pSlug, setPSlug] = useState("");
  const [pTrack, setPTrack] = useState<PortfolioTrack>("artist");
  const [pCategory, setPCategory] = useState("Release Artwork Direction");
  const [pClientLabel, setPClientLabel] = useState("");
  const [pVisibility, setPVisibility] = useState<PortfolioVisibility>("public");
  const [pClientApproval, setPClientApproval] = useState(false);
  const [pFeatured, setPFeatured] = useState(false);
  const [pDisplayOrder, setPDisplayOrder] = useState(0);
  const [pStatus, setPStatus] = useState<PortfolioStatus>("draft");
  const [pSummary, setPSummary] = useState("");
  const [pChallenge, setPChallenge] = useState("");
  const [pApproach, setPApproach] = useState("");
  const [pDeliverablesText, setPDeliverablesText] = useState("");
  const [pOutcomeSummary, setPOutcomeSummary] = useState("");
  const [pTagsText, setPTagsText] = useState("");
  const [pImageUrl, setPImageUrl] = useState("");

  // Selected / New Blog Post Editor State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [pillar, setPillar] = useState<string>("artist_releases");
  const [pillarLabel, setPillarLabel] = useState("Artist Operating System");
  const [readTime, setReadTime] = useState("5 min read");
  const [publishedAt, setPublishedAt] = useState("September 2026");
  const [thumbnailSvg, setThumbnailSvg] = useState<"release" | "dsp" | "brand" | "ai">("release");
  const [authorName, setAuthorName] = useState("KeedoHub Editorial");
  const [authorRole, setAuthorRole] = useState("Strategy Desk");
  const [excerpt, setExcerpt] = useState("");
  const [bodyParagraphs, setBodyParagraphs] = useState("");
  const [takeawaysText, setTakeawaysText] = useState("");
  const [ctaText, setCtaText] = useState("Open KeedoHub Workspace");
  const [ctaAction, setCtaAction] = useState<"artist_signup" | "brand_signup">("artist_signup");
  const [status, setStatus] = useState<"published" | "draft">("published");
  const [franchise, setFranchise] = useState<CultureFranchiseId>("next_up");
  const [contentType, setContentType] = useState<CultureContentType>("education");
  const [coverImageKey, setCoverImageKey] = useState<CultureCoverImageKey>("lead_release");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [coverCaption, setCoverCaption] = useState("");
  const [thumbnailStyle, setThumbnailStyle] = useState<CultureThumbnailStyle>("auto");
  const [editingSlug, setEditingSlug] = useState("");
  const [featured, setFeatured] = useState(false);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [editingSourceReleaseId, setEditingSourceReleaseId] = useState("");
  const [editingSources, setEditingSources] = useState<Array<{ label: string; url: string }>>([]);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Public Site Banner State (persisted via platform settings)
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerType, setBannerType] = useState<"info" | "warning" | "critical">("info");
  const [bannerText, setBannerText] = useState("");
  const [savingBanner, setSavingBanner] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [blogRes, portfolioRes, settingsRes] = await Promise.all([
        api.admin.cms.listBlog(),
        api.admin.cms.listPortfolio(),
        api.admin.getSettings(),
      ]);
      setPosts(blogRes.posts || []);
      setPortfolioItems(portfolioRes.items || []);
      const b = settingsRes.settings?.systemNoticeBanner;
      if (b) {
        setBannerEnabled(Boolean(b.enabled));
        setBannerType(b.type || "info");
        setBannerText(b.text || "");
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load CMS content." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  // =========================================================================
  // PORTFOLIO CASE STUDIES HANDLERS
  // =========================================================================
  const resetPortfolioForm = () => {
    setPEditingId(null);
    setPTitle("");
    setPSlug("");
    setPTrack("artist");
    setPCategory("Release Artwork Direction");
    setPClientLabel("");
    setPVisibility("public");
    setPClientApproval(false);
    setPFeatured(false);
    setPDisplayOrder(0);
    setPStatus("draft");
    setPSummary("");
    setPChallenge("");
    setPApproach("");
    setPDeliverablesText("");
    setPOutcomeSummary("");
    setPTagsText("");
    setPImageUrl("");
  };

  const loadPortfolioForEdit = (item: PortfolioCaseStudy) => {
    setPEditingId(item.id);
    setPTitle(item.title);
    setPSlug(item.slug);
    setPTrack(item.track);
    setPCategory(item.category);
    setPClientLabel(item.clientLabel);
    setPVisibility(item.visibility);
    setPClientApproval(Boolean(item.clientApproval));
    setPFeatured(Boolean(item.featured));
    setPDisplayOrder(item.displayOrder || 0);
    setPStatus(item.status);
    setPSummary(item.summary || "");
    setPChallenge(item.challenge || "");
    setPApproach(item.approach || "");
    setPDeliverablesText((item.deliverables || []).join("\n"));
    setPOutcomeSummary(item.outcomeSummary || "");
    setPTagsText((item.tags || []).join(", "));
    setPImageUrl(item.imageUrl || "");
  };

  const portfolioPublishBlocked =
    pStatus === "published" && (pVisibility === "confidential" || !pClientApproval);

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutateCms) return;
    if (portfolioPublishBlocked) {
      setNotice({
        type: "error",
        text: "Confidential or unapproved projects cannot be published to the public showcase.",
      });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload: Partial<PortfolioCaseStudy> = {
        title: pTitle.trim(),
        slug: pSlug.trim() || undefined,
        track: pTrack,
        category: pCategory.trim() || "General Direction",
        clientLabel: pClientLabel.trim() || (pVisibility === "anonymized" ? "Confidential Client (Anonymized)" : "Client Project"),
        visibility: pVisibility,
        clientApproval: pClientApproval,
        featured: pFeatured,
        displayOrder: Number(pDisplayOrder) || 0,
        status: pStatus,
        summary: pSummary.trim(),
        challenge: pChallenge.trim(),
        approach: pApproach.trim(),
        deliverables: pDeliverablesText
          .split("\n")
          .map((d) => d.trim())
          .filter(Boolean),
        outcomeSummary: pOutcomeSummary.trim() || undefined,
        tags: pTagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        imageUrl: pImageUrl.trim() || undefined,
      };

      if (pEditingId) {
        const res = await api.admin.cms.updatePortfolio(pEditingId, payload);
        setPortfolioItems((prev) => prev.map((it) => (it.id === res.item.id ? res.item : it)));
        setNotice({ type: "success", text: `Updated portfolio case study "${res.item.title}".` });
      } else {
        const res = await api.admin.cms.createPortfolio(payload);
        setPortfolioItems((prev) => [res.item, ...prev]);
        setPEditingId(res.item.id);
        setPSlug(res.item.slug);
        setNotice({ type: "success", text: `Created portfolio case study "${res.item.title}".` });
      }
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save portfolio case study." });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePortfolioStatus = async (item: PortfolioCaseStudy) => {
    if (!canMutateCms) return;
    const nextStatus: PortfolioStatus = item.status === "published" ? "draft" : "published";
    try {
      const res = await api.admin.cms.updatePortfolio(item.id, { status: nextStatus });
      setPortfolioItems((prev) => prev.map((it) => (it.id === res.item.id ? res.item : it)));
      setNotice({
        type: "success",
        text: `"${res.item.title}" is now ${nextStatus}.`,
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Cannot publish case study." });
    }
  };

  const handleDeletePortfolio = async (item: PortfolioCaseStudy) => {
    if (!canMutateCms) return;
    try {
      await api.admin.cms.deletePortfolio(item.id);
      setPortfolioItems((prev) => prev.filter((it) => it.id !== item.id));
      if (pEditingId === item.id) resetPortfolioForm();
      setNotice({ type: "success", text: `Deleted case study "${item.title}".` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to delete case study." });
    }
  };

  const filteredPortfolio = portfolioItems.filter(
    (item) => portfolioTrackFilter === "all" || item.track === portfolioTrackFilter
  );

  // =========================================================================
  // BLOG HANDLERS
  // =========================================================================
  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setSubtitle("");
    setPillar("artist");
    setPillarLabel("Artist Operating System");
    setReadTime("5 min read");
    setPublishedAt("October 2026");
    setThumbnailSvg("release");
    setAuthorName("KeedoHub Editorial");
    setAuthorRole("Strategy Desk");
    setExcerpt("");
    setBodyParagraphs("");
    setTakeawaysText("");
    setCtaText("Open KeedoHub Workspace");
    setCtaAction("artist_signup");
    setStatus("published");
    setFranchise("next_up");
    setContentType("education");
    setCoverImageKey("lead_release");
    setCoverImageUrl("");
    setCoverCaption("");
    setThumbnailStyle("auto");
    setEditingSlug("");
    setFeatured(false);
    setSeoTitle("");
    setSeoDescription("");
    setEditingSourceReleaseId("");
    setEditingSources([]);
  };

  const loadPostForEdit = (post: CmsBlogPost) => {
    setEditingId(post.id);
    setEditingSlug(post.slug);
    setTitle(post.title);
    setSubtitle(post.subtitle);
    setPillar(post.pillar);
    setPillarLabel(post.pillarLabel);
    setReadTime(post.readTime);
    setPublishedAt(post.publishedAt);
    setThumbnailSvg(post.thumbnailSvg);
    setAuthorName(post.author.name);
    setAuthorRole(post.author.role);
    setExcerpt(post.excerpt);
    setBodyParagraphs(post.content.join("\n\n"));
    setTakeawaysText(post.takeaways.join("\n"));
    setCtaText(post.ctaText);
    setCtaAction(post.ctaAction);
    setStatus(post.status);
    setFranchise(post.franchise || "next_up");
    setContentType(post.contentType || "education");
    setCoverImageKey(post.coverImageKey || "lead_release");
    setCoverImageUrl(post.coverImageUrl || "");
    setCoverCaption(post.coverCaption || "");
    setThumbnailStyle(post.thumbnailStyle || "auto");
    setFeatured(Boolean(post.featured));
    setSeoTitle(post.seoTitle || "");
    setSeoDescription(post.seoDescription || "");
    setEditingSourceReleaseId(post.sourceReleaseId || "");
    setEditingSources(Array.isArray(post.sources) ? post.sources : []);
  };

  const handleCoverFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      setNotice({ type: "error", text: "Please select a PNG, JPEG, or WebP image file (SVG files are blocked for security)." });
      return;
    }
    setUploadingCover(true);
    setNotice(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        try {
          const maxWidth = 1200;
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas context unavailable");
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
          if (dataUrl.length > 600_000) {
            setNotice({ type: "error", text: "Compressed cover still exceeds 600KB limit. Use a smaller image or external HTTPS URL." });
          } else {
            setCoverImageUrl(dataUrl);
            setNotice({ type: "success", text: `Processed custom cover "${file.name}" for live preview. Save article to publish.` });
          }
        } catch {
          setNotice({ type: "error", text: "Could not process the selected image file." });
        } finally {
          setUploadingCover(false);
        }
      };
      img.onerror = () => {
        setUploadingCover(false);
        setNotice({ type: "error", text: "Invalid image file." });
      };
      img.src = String(reader.result || "");
    };
    reader.onerror = () => {
      setUploadingCover(false);
      setNotice({ type: "error", text: "Failed to read image file." });
    };
    reader.readAsDataURL(file);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutateCms) return;
    setSaving(true);
    setNotice(null);
    try {
      const initials =
        authorName
          .split(/\s+/)
          .map((w) => w[0]?.toUpperCase() || "")
          .join("")
          .slice(0, 2) || "KH";
      const payload: Partial<CmsBlogPost> = {
        title: title.trim(),
        subtitle: subtitle.trim(),
        pillar,
        pillarLabel: pillarLabel.trim(),
        readTime: readTime.trim() || "5 min read",
        publishedAt: publishedAt.trim() || "October 2026",
        thumbnailSvg,
        author: { name: authorName.trim(), role: authorRole.trim(), initials },
        excerpt: excerpt.trim(),
        content: bodyParagraphs
          .split(/\n{2,}/)
          .map((s) => s.trim())
          .filter(Boolean),
        takeaways: takeawaysText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        ctaText: ctaText.trim() || "Open KeedoHub Workspace",
        ctaAction,
        status,
        franchise,
        contentType,
        coverImageKey,
        coverImageUrl: coverImageUrl.trim(),
        coverCaption: coverCaption.trim() || undefined,
        thumbnailStyle,
        featured,
        seoTitle: seoTitle.trim() || undefined,
        seoDescription: seoDescription.trim() || undefined,
      };

      if (editingId) {
        const res = await api.admin.cms.updateBlog(editingId, payload);
        setPosts((prev) => prev.map((p) => (p.id === res.post.id ? res.post : p)));
        setEditingSlug(res.post.slug);
        setNotice({ type: "success", text: `Updated article "${res.post.title}".` });
      } else {
        const res = await api.admin.cms.createBlog(payload);
        setPosts((prev) => [res.post, ...prev]);
        setEditingId(res.post.id);
        setEditingSlug(res.post.slug);
        setNotice({ type: "success", text: `Created article "${res.post.title}".` });
      }
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save article." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (post: CmsBlogPost) => {
    if (!canMutateCms) return;
    const nextStatus = post.status === "published" ? "draft" : "published";
    try {
      const res = await api.admin.cms.updateBlog(post.id, { status: nextStatus });
      setPosts((prev) => prev.map((p) => (p.id === res.post.id ? res.post : p)));
      setNotice({
        type: "success",
        text: `"${res.post.title}" is now ${nextStatus}.`,
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update publish status." });
    }
  };

  const handleDeletePost = async (post: CmsBlogPost) => {
    if (!canMutateCms) return;
    try {
      await api.admin.cms.deleteBlog(post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      if (editingId === post.id) resetForm();
      setNotice({ type: "success", text: `Deleted "${post.title}".` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to delete article." });
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSavingBanner(true);
    try {
      await api.admin.updateSettings({
        systemNoticeBanner: {
          enabled: bannerEnabled,
          type: bannerType,
          text: bannerText.trim(),
        },
      });
      setNotice({ type: "success", text: "Public site announcement banner saved." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save site banner." });
    } finally {
      setSavingBanner(false);
    }
  };

  const publicPortfolioCount = portfolioItems.filter(
    (p) => p.status === "published" && p.clientApproval && p.visibility !== "confidential"
  ).length;
  const isReleaseSpotlightPost = (post: CmsBlogPost) =>
    Boolean(
      post.slug?.startsWith("release-spotlight-") ||
        post.author?.role === "Editorial Draft" ||
        post.author?.role === "Artist Workspace"
    );
  const pendingSpotlightCount = posts.filter(
    (p) => p.status === "draft" && isReleaseSpotlightPost(p)
  ).length;
  const filteredBlogPosts = posts.filter((post) => {
    if (blogFilter === "drafts") return post.status === "draft";
    if (blogFilter === "spotlights") return isReleaseSpotlightPost(post);
    if (blogFilter === "published") return post.status === "published";
    return true;
  });

  return (
    <div className="space-y-6 animate-fadeIn">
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

      {/* Dual CMS Workspace Switcher */}
      {!hideModeSwitcher ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-theme-main bg-theme-card p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmsMode("portfolio")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                cmsMode === "portfolio"
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>
                Portfolio Case Studies ({portfolioItems.length} · {publicPortfolioCount} live)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCmsMode("blog")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                cmsMode === "blog"
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
              }`}
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Blog &amp; Journal Articles ({posts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCmsMode("culture")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                cmsMode === "culture"
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>KH / CULTURE, Radar &amp; Promotions</span>
            </button>
          </div>

          <a
            href={cmsMode === "portfolio" ? "/portfolio" : "/journal"}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-xl border border-theme-main text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5"
          >
            <span>Open Public {cmsMode === "portfolio" ? "/portfolio" : "/journal"}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      ) : (
        <div className="flex items-center justify-end">
          <a
            href={cmsMode === "portfolio" ? "/portfolio" : "/journal"}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-xl border border-theme-main bg-theme-card text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5"
          >
            <span>Open Public {cmsMode === "portfolio" ? "/portfolio" : "/journal"}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {cmsMode === "culture" ? (
        <CultureGrowthStudio
          currentUserRole={currentUserRole}
          posts={posts}
          onPostsUpdated={setPosts}
          onRefreshStats={onRefreshStats}
        />
      ) : cmsMode === "portfolio" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Portfolio Case Studies Roster */}
          <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-theme-main">
                  Case Studies ({filteredPortfolio.length})
                </h3>
                <p className="text-[11px] text-theme-muted">
                  Only approved &amp; non-confidential items appear on /portfolio &amp; sitemap
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {canMutateCms && (
                  <button
                    type="button"
                    onClick={resetPortfolioForm}
                    className="px-2.5 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>New Case Study</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="p-1.5 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
                  title="Refresh portfolio"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {(["all", "artist", "brand"] as const).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setPortfolioTrackFilter(tr)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    portfolioTrackFilter === tr
                      ? "bg-theme-accent text-white"
                      : "bg-theme-main/40 border border-theme-main text-theme-muted hover:text-theme-main"
                  }`}
                >
                  {tr === "all" ? "All Tracks" : tr === "artist" ? "Artist Track" : "Business Track"}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {loading && portfolioItems.length === 0 ? (
                <AdminTableSkeleton rows={3} />
              ) : filteredPortfolio.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-theme-main text-center text-xs text-theme-muted space-y-1">
                  <div>No case studies created in this track yet.</div>
                  <div className="text-[11px]">
                    Public homepage and /portfolio hide portfolio sections until approved client work is published.
                  </div>
                </div>
              ) : (
                filteredPortfolio.map((item) => {
                  const isLivePublic =
                    item.status === "published" &&
                    item.clientApproval &&
                    item.visibility !== "confidential";
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                        pEditingId === item.id
                          ? "border-theme-accent bg-theme-accent/10"
                          : "border-theme-main bg-theme-main/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase text-theme-muted">
                          {item.track === "artist" ? (
                            <Music2 className="w-3 h-3 text-rose-500" />
                          ) : (
                            <Building2 className="w-3 h-3 text-blue-500" />
                          )}
                          <span>
                            {item.track} · {item.category}
                          </span>
                        </span>
                        <div className="flex items-center gap-1">
                          {item.featured && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-amber-500/15 text-amber-500">
                              Featured
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                              isLivePublic
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-theme-elevated text-theme-muted"
                            }`}
                          >
                            {isLivePublic ? "Public Live" : item.status}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs font-bold text-theme-main line-clamp-2">{item.title}</div>

                      <div className="text-[11px] text-theme-muted flex flex-wrap items-center justify-between gap-2">
                        <span>Client: {item.clientLabel}</span>
                        <span className="font-mono text-[10px]">
                          {item.visibility} · {item.clientApproval ? "Approved" : "Unapproved"}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-theme-main/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => loadPortfolioForEdit(item)}
                            className="px-2.5 py-1 rounded-lg bg-theme-elevated text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer"
                          >
                            <FileEdit className="w-3 h-3" />
                            <span>{canMutateCms ? "Edit" : "Inspect"}</span>
                          </button>
                          {isLivePublic && (
                            <a
                              href={`/portfolio/${encodeURIComponent(item.slug)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-1 rounded-lg border border-theme-main text-[11px] text-theme-muted hover:text-theme-main flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        {canMutateCms && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleTogglePortfolioStatus(item)}
                              className="px-2 py-1 rounded-lg border border-theme-main text-[11px] text-theme-main flex items-center gap-1 cursor-pointer"
                            >
                              {item.status === "published" ? (
                                <Clock className="w-3 h-3 text-amber-500" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              )}
                              <span>{item.status === "published" ? "Unpublish" : "Publish"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePortfolio(item)}
                              title="Delete case study"
                              className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Portfolio Case Study Editor */}
          <form
            onSubmit={handleSavePortfolio}
            className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-theme-main pb-3">
              <h3 className="text-sm font-bold text-theme-main">
                {pEditingId ? "Edit Portfolio Case Study" : "Create Portfolio Case Study"}
              </h3>
              {!canMutateCms && (
                <span className="text-[11px] text-amber-500 font-mono">Support Tier: Read Only</span>
              )}
            </div>

            {portfolioPublishBlocked && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  Confidentiality Guard: Public showcase items must have{" "}
                  <strong>Client Approval checked</strong> and visibility set to{" "}
                  <strong>Public</strong> or <strong>Anonymized</strong>.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Case Study Title
                </label>
                <input
                  type="text"
                  required
                  disabled={!canMutateCms}
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="e.g.Midnight Lagos Single Artwork & Rollout Kit"
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  URL Slug (Optional auto-generated)
                </label>
                <input
                  type="text"
                  disabled={!canMutateCms}
                  value={pSlug}
                  onChange={(e) => setPSlug(e.target.value)}
                  placeholder="midnight-lagos-rollout"
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Track
                </label>
                <select
                  value={pTrack}
                  disabled={!canMutateCms}
                  onChange={(e) => setPTrack(e.target.value as PortfolioTrack)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="artist">Artist Track</option>
                  {Boolean(pEditingId) && pTrack === "brand" && (
                    <option value="brand">Legacy Archive Track</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Category
                </label>
                <input
                  type="text"
                  disabled={!canMutateCms}
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Client / Anonymized Label
                </label>
                <input
                  type="text"
                  disabled={!canMutateCms}
                  value={pClientLabel}
                  onChange={(e) => setPClientLabel(e.target.value)}
                  placeholder="Client Name or Emerging Fintech Studio"
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Confidentiality Visibility
                </label>
                <select
                  value={pVisibility}
                  disabled={!canMutateCms}
                  onChange={(e) => setPVisibility(e.target.value as PortfolioVisibility)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="public">Public (Named Client)</option>
                  <option value="anonymized">Anonymized Client</option>
                  <option value="confidential">Confidential (Blocked)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Publication Status
                </label>
                <select
                  value={pStatus}
                  disabled={!canMutateCms}
                  onChange={(e) => setPStatus(e.target.value as PortfolioStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="draft">Draft (Internal Only)</option>
                  <option value="published">Published (Live Showcase)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  disabled={!canMutateCms}
                  value={pDisplayOrder}
                  onChange={(e) => setPDisplayOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 py-1">
              <label className="flex items-center gap-2 text-xs text-theme-main cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canMutateCms}
                  checked={pClientApproval}
                  onChange={(e) => setPClientApproval(e.target.checked)}
                  className="rounded border-theme-main"
                />
                <span>Client explicitly approved public showcase</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-theme-main cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canMutateCms}
                  checked={pFeatured}
                  onChange={(e) => setPFeatured(e.target.checked)}
                  className="rounded border-theme-main"
                />
                <span className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-500" /> Feature on homepage / sitemap priority
                </span>
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Executive Summary
              </label>
              <textarea
                rows={2}
                required
                disabled={!canMutateCms}
                value={pSummary}
                onChange={(e) => setPSummary(e.target.value)}
                placeholder="Clear 1-2 sentence overview shown on Portfolio cards..."
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Context &amp; Challenge
                </label>
                <textarea
                  rows={3}
                  disabled={!canMutateCms}
                  value={pChallenge}
                  onChange={(e) => setPChallenge(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Studio Approach
                </label>
                <textarea
                  rows={3}
                  disabled={!canMutateCms}
                  value={pApproach}
                  onChange={(e) => setPApproach(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Deliverables Included (One per line)
                </label>
                <textarea
                  rows={3}
                  disabled={!canMutateCms}
                  value={pDeliverablesText}
                  onChange={(e) => setPDeliverablesText(e.target.value)}
                  placeholder="3000x3000 Master Cover&#10;Rollout Story Suite"
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Outcome / Benchmark Summary
                  </label>
                  <input
                    type="text"
                    disabled={!canMutateCms}
                    value={pOutcomeSummary}
                    onChange={(e) => setPOutcomeSummary(e.target.value)}
                    placeholder="Delivered 14 days ahead of launch window"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Artwork / Case Image URL (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!canMutateCms}
                    value={pImageUrl}
                    onChange={(e) => setPImageUrl(e.target.value)}
                    placeholder="https://... or /assets/..."
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Tags (Comma-separated)
              </label>
              <input
                type="text"
                disabled={!canMutateCms}
                value={pTagsText}
                onChange={(e) => setPTagsText(e.target.value)}
                placeholder="Cover Art, DSP Press Kit, Brand System"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>

            {canMutateCms && (
              <div className="pt-2 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving || portfolioPublishBlocked}
                  className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving…" : pEditingId ? "Save Case Study Changes" : "Create Case Study"}
                </button>
                {pEditingId && (
                  <button
                    type="button"
                    onClick={resetPortfolioForm}
                    className="px-3 py-2 rounded-xl border border-theme-main text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            )}
          </form>
        </div>
      ) : (
        <>
          {/* Public Announcement Banner Summary & Link */}
          <div className="rounded-2xl border border-theme-main bg-theme-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-theme-accent" />
                <span>Public Platform Announcement Banner</span>
              </h3>
              <p className="text-xs text-theme-muted mt-0.5">
                Global announcement banners are managed centrally in Platform Guardrails & Settings.
              </p>
            </div>
            {onOpenPlatformSettings && (
              <button
                type="button"
                onClick={onOpenPlatformSettings}
                className="rounded-xl border border-theme-main bg-theme-elevated px-3.5 py-2 text-xs font-bold text-theme-main hover:border-theme-accent cursor-pointer"
              >
                Manage Banner in Platform Settings →
              </button>
            )}
          </div>

          {/* Blog Articles CMS */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Article List */}
            <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-theme-main">Blog Articles ({posts.length})</h3>
                  <p className="text-[11px] text-theme-muted">Synced directly to `/journal` &amp; `/blog`</p>
                </div>
                <div className="flex items-center gap-2">
                  {canMutateCms && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-2.5 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Article</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    className="p-1.5 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
                    title="Refresh articles"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-theme-main">
                {(
                  [
                    { id: "all", label: `All (${posts.length})` },
                    { id: "drafts", label: `Drafts (${posts.filter((p) => p.status === "draft").length})` },
                    { id: "spotlights", label: `Release Spotlights (${pendingSpotlightCount} pending)` },
                    { id: "published", label: `Published (${posts.filter((p) => p.status === "published").length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBlogFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                      blogFilter === f.id
                        ? "bg-theme-accent text-white"
                        : "bg-theme-elevated text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                {loading && posts.length === 0 ? (
                  <AdminTableSkeleton rows={3} />
                ) : filteredBlogPosts.length === 0 ? (
                  <p className="text-xs text-theme-muted py-4 text-center">
                    No articles match this editorial queue filter.
                  </p>
                ) : filteredBlogPosts.map((post) => (
                  <div
                    key={post.id}
                    className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                      editingId === post.id
                        ? "border-theme-accent bg-theme-accent/10"
                        : "border-theme-main bg-theme-main/40"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-20 shrink-0 rounded-lg overflow-hidden border border-theme-main">
                        <EditorialThumbnail article={post} aspectClassName="aspect-[16/10]" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase text-theme-muted truncate">
                            {isReleaseSpotlightPost(post) ? "Release Spotlight · " : ""}
                            {post.pillarLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase shrink-0 ${
                              post.status === "published"
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-amber-500/15 text-amber-500"
                            }`}
                          >
                            {post.status}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-theme-main line-clamp-2">{post.title}</div>
                        <div className="text-[11px] text-theme-muted flex flex-wrap items-center justify-between gap-2 tabular-nums">
                          <span>
                            {post.author.name} · {post.readTime}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                            <Eye className="w-3 h-3" />
                            {(post.viewCount || 0).toLocaleString()} ({post.uniqueViewCount || 0} uniq)
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-theme-main/60 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => loadPostForEdit(post)}
                        className="px-2.5 py-1 rounded-lg bg-theme-elevated text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer"
                      >
                        <FileEdit className="w-3 h-3" />
                        <span>{canMutateCms ? "Edit" : "Inspect"}</span>
                      </button>
                      {canMutateCms && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(post)}
                            title={post.status === "published" ? "Unpublish to Draft" : "Publish"}
                            className="px-2 py-1 rounded-lg border border-theme-main text-[11px] text-theme-main flex items-center gap-1 cursor-pointer"
                          >
                            {post.status === "published" ? (
                              <Clock className="w-3 h-3 text-amber-500" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            )}
                            <span>{post.status === "published" ? "Unpublish" : "Publish"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post)}
                            title="Delete article"
                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Article Composer / Editor */}
            <form
              onSubmit={handleSavePost}
              className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-theme-main pb-3">
                <h3 className="text-sm font-bold text-theme-main">
                  {editingId ? "Edit Blog Article" : "Publish New Blog Article"}
                </h3>
                {!canMutateCms && (
                  <span className="text-[11px] text-amber-500 font-mono">Support Tier: Read Only</span>
                )}
              </div>

              {editingSourceReleaseId && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs space-y-1">
                  <div className="font-semibold text-emerald-500">
                    Synced from Release Dispatch ({editingSourceReleaseId})
                  </div>
                  <p className="text-[11px] text-theme-muted">
                    Genre, location, collaborator credits, and verified DSP links automatically sync when the release is updated or verified.
                  </p>
                  {editingSources.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {editingSources.map((src, idx) => (
                        <a
                          key={`${src.label}-${idx}`}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-0.5 rounded border border-theme-main bg-theme-elevated text-[10px] font-mono text-theme-main hover:text-theme-accent"
                        >
                          {src.label}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Headline
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canMutateCms}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Article title shown on /journal cards"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    disabled={!canMutateCms}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Concise summary shown beneath the card title"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Pillar
                    </label>
                    <select
                      value={pillar}
                      disabled={!canMutateCms}
                      onChange={(e) =>
                        setPillar(e.target.value as any)
                      }
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="artist_releases">Artist Releases</option>
                      <option value="nigeria_radar">Nigeria Music Radar</option>
                      <option value="global_radar">Global Music Radar</option>
                      <option value="craft">The Craft</option>
                      <option value="opportunities">Opportunities</option>
                      <option value="artist">Artist OS (Legacy)</option>
                      {pillar === ("brand" as any) && <option value="brand">Legacy Archive</option>}
                      <option value="creative_intelligence">Creative Intelligence (Legacy)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Card Label
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={pillarLabel}
                      onChange={(e) => setPillarLabel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Status
                    </label>
                    <select
                      value={status}
                      disabled={!canMutateCms}
                      onChange={(e) => setStatus(e.target.value as "published" | "draft")}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="published">Published (Live)</option>
                      <option value="draft">Draft (Hidden)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Author Name
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Read Time
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={readTime}
                      onChange={(e) => setReadTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Thumbnail Motif
                    </label>
                    <select
                      value={thumbnailSvg}
                      disabled={!canMutateCms}
                      onChange={(e) =>
                        setThumbnailSvg(e.target.value as "release" | "dsp" | "brand" | "ai")
                      }
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="release">Release Engine</option>
                      <option value="dsp">DSP Analytics</option>
                      <option value="brand">Visual Identity Architecture</option>
                      <option value="ai">Creative Intelligence</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Culture Franchise
                    </label>
                    <select
                      value={franchise}
                      disabled={!canMutateCms}
                      onChange={(e) => setFranchise(e.target.value as CultureFranchiseId)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="the_creative_autopsy">The Creative Autopsy</option>
                      <option value="next_up">Next Up</option>
                      <option value="fix_this_brand">Identity &amp; Visual Audit</option>
                      <option value="kh_creative_challenge">KH Creative Challenge</option>
                      <option value="opportunity_radar">Opportunity Radar</option>
                      <option value="creative_drop">Creative Drop</option>
                      <option value="creative_futures">Creative Futures</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Content Type
                    </label>
                    <select
                      value={contentType}
                      disabled={!canMutateCms}
                      onChange={(e) => setContentType(e.target.value as CultureContentType)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="original_reporting">Original Reporting</option>
                      <option value="opinion">Editorial Opinion</option>
                      <option value="education">Operational Education</option>
                      <option value="opportunity">Opportunity Brief</option>
                      <option value="community">Community Spotlight</option>
                      <option value="resource_drop">Resource Drop</option>
                      <option value="case_study">Case Study</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Editorial Cover Art
                    </label>
                    <select
                      value={coverImageKey}
                      disabled={!canMutateCms}
                      onChange={(e) => setCoverImageKey(e.target.value as CultureCoverImageKey)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="lead_release">Release Studio Monograph</option>
                      <option value="creative_autopsy">The Creative Autopsy</option>
                      <option value="next_up">Next Up Portrait</option>
                      <option value="creative_futures">Creative Futures</option>
                      <option value="brand_architecture">Visual Architecture</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Editorial Excerpt / Standfirst
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canMutateCms}
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Concise standfirst displayed on the Lead Dossier card and top of essay..."
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>

                {/* Featured Image Upload, Style & Live Dual Preview */}
                <div className="rounded-2xl border border-theme-main bg-theme-main/30 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-theme-main">
                      <ImageIcon className="w-4 h-4 text-theme-accent" />
                      <span>Featured Cover Artwork &amp; Social Preview</span>
                    </div>
                    {editingSlug && status === "published" && (
                      <a
                        href={`/journal/${encodeURIComponent(editingSlug)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-theme-accent hover:underline"
                      >
                        <span>View Live Essay</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                        Custom Cover URL (Optional — overrides fallback)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          disabled={!canMutateCms}
                          value={coverImageUrl}
                          onChange={(e) => setCoverImageUrl(e.target.value)}
                          placeholder="https://... or upload PNG/JPG/WebP"
                          className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                        />
                        {coverImageUrl && canMutateCms && (
                          <button
                            type="button"
                            onClick={() => setCoverImageUrl("")}
                            title="Remove uploaded cover and revert to automatic artwork"
                            className="p-2 rounded-xl border border-theme-main text-theme-muted hover:text-rose-500 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                        Thumbnail Mode &amp; Upload
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Thumbnail Mode"
                          value={thumbnailStyle}
                          disabled={!canMutateCms}
                          onChange={(e) => setThumbnailStyle(e.target.value as CultureThumbnailStyle)}
                          className="flex-1 px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                        >
                          <option value="auto">Auto (Upload or Generated Artwork)</option>
                          <option value="generated">Always Generated Artwork</option>
                          <option value="editorial_photo">Curated Studio Photo Fallback</option>
                        </select>
                        {canMutateCms && (
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated text-xs font-semibold text-theme-main hover:border-theme-accent cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingCover ? "..." : "Upload"}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handleCoverFileUpload}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Cover Image Caption (Optional)
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={coverCaption}
                      onChange={(e) => setCoverCaption(e.target.value)}
                      placeholder="Credit or contextual caption beneath cover..."
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>

                  {coverImageUrl && !isSafeClientCoverUrl(coverImageUrl) && (
                    <div className="text-[11px] text-rose-500 font-semibold">
                      Invalid cover URL: only https://, http://, relative / paths, or PNG/JPEG/WebP uploads are allowed.
                    </div>
                  )}

                  {/* Live Dual Preview */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-theme-muted">
                        Active Card &amp; Article Cover
                      </div>
                      <div className="rounded-xl overflow-hidden border border-theme-main">
                        <EditorialThumbnail
                          article={{
                            slug: editingSlug || "draft-preview",
                            title: title || "Draft Editorial Headline Preview",
                            pillar,
                            pillarLabel: pillarLabel || "KH / CULTURE",
                            franchise,
                            readTime: readTime || "5 min read",
                            author: { name: authorName || "KeedoHub Editorial", role: authorRole, initials: "KH" },
                            coverImageUrl: coverImageUrl.trim() || undefined,
                            coverImageKey,
                            thumbnailSvg,
                            thumbnailStyle,
                            coverCaption,
                          }}
                          aspectClassName="aspect-[16/10]"
                          lazy={false}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-theme-muted">
                        Automatic Deterministic Fallback
                      </div>
                      <div className="rounded-xl overflow-hidden border border-theme-main">
                        <EditorialThumbnail
                          article={{
                            slug: editingSlug || "draft-preview",
                            title: title || "Draft Editorial Headline Preview",
                            pillar,
                            pillarLabel: pillarLabel || "KH / CULTURE",
                            franchise,
                            readTime: readTime || "5 min read",
                            author: { name: authorName || "KeedoHub Editorial", role: authorRole, initials: "KH" },
                            coverImageKey,
                            thumbnailSvg,
                          }}
                          aspectClassName="aspect-[16/10]"
                          lazy={false}
                          forceGenerated
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      SEO Title Override (Optional)
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={seoTitle}
                      onChange={(e) => setSeoTitle(e.target.value)}
                      placeholder="Custom search engine headline..."
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      SEO Meta Description (Optional)
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={seoDescription}
                      onChange={(e) => setSeoDescription(e.target.value)}
                      placeholder="Search result summary (120-160 chars)..."
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-theme-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    disabled={!canMutateCms}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="rounded border-theme-main"
                  />
                  <span>Feature as Lead Editorial Dossier on KH / CULTURE</span>
                </label>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Article Body Paragraphs (Separate paragraphs with a blank line)
                  </label>
                  <textarea
                    rows={5}
                    required
                    disabled={!canMutateCms}
                    value={bodyParagraphs}
                    onChange={(e) => setBodyParagraphs(e.target.value)}
                    placeholder="Write clear editorial paragraphs..."
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                    Operational Takeaways (One per line)
                  </label>
                  <textarea
                    rows={3}
                    disabled={!canMutateCms}
                    value={takeawaysText}
                    onChange={(e) => setTakeawaysText(e.target.value)}
                    placeholder="First takeaway&#10;Second takeaway"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      CTA Button Text
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateCms}
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      CTA Signup Track
                    </label>
                    <select
                      value={ctaAction}
                      disabled={!canMutateCms}
                      onChange={(e) => setCtaAction(e.target.value as "artist_signup" | "brand_signup")}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="artist_signup">Artist Workspace Signup</option>
                      {ctaAction === "brand_signup" && (
                        <option value="brand_signup">Artist Workspace (Legacy Redirect)</option>
                      )}
                    </select>
                  </div>
                </div>

                {canMutateCms && (
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {saving ? "Saving…" : editingId ? "Save Article Changes" : "Create Article"}
                    </button>
                    {editingId && (
                      <button
                        type="button"
                        onClick={resetForm}
                        className="px-3 py-2 rounded-xl border border-theme-main text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                )}
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
};
