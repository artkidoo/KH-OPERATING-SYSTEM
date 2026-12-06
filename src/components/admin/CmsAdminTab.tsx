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
} from "lucide-react";
import { api } from "../../services/api";
import { CmsBlogPost, SystemAdminRole } from "../../types";

interface CmsAdminTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

export const CmsAdminTab: React.FC<CmsAdminTabProps> = ({ currentUserRole, onRefreshStats }) => {
  const canMutateBlog = currentUserRole === "super_admin" || currentUserRole === "admin";
  const isSuperAdmin = currentUserRole === "super_admin";

  const [posts, setPosts] = useState<CmsBlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Selected / New Blog Post Editor State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [pillar, setPillar] = useState<"artist" | "brand" | "creative_intelligence">("artist");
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

  // Public Site Banner State (persisted via platform settings)
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerType, setBannerType] = useState<"info" | "warning" | "critical">("info");
  const [bannerText, setBannerText] = useState("");
  const [savingBanner, setSavingBanner] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [blogRes, settingsRes] = await Promise.all([
        api.admin.cms.listBlog(),
        api.admin.getSettings(),
      ]);
      setPosts(blogRes.posts || []);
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
  };

  const loadPostForEdit = (post: CmsBlogPost) => {
    setEditingId(post.id);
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
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutateBlog) return;
    setSaving(true);
    setNotice(null);
    try {
      const initials = authorName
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
      };

      if (editingId) {
        const res = await api.admin.cms.updateBlog(editingId, payload);
        setPosts((prev) => prev.map((p) => (p.id === res.post.id ? res.post : p)));
        setNotice({ type: "success", text: `Updated article "${res.post.title}".` });
      } else {
        const res = await api.admin.cms.createBlog(payload);
        setPosts((prev) => [res.post, ...prev]);
        setEditingId(res.post.id);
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
    if (!canMutateBlog) return;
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
    if (!canMutateBlog) return;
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

  return (
    <div className="space-y-6 animate-fadeIn">
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between ${
            notice.type === "error"
              ? "bg-rose-950/30 border-rose-500/40 text-rose-200"
              : "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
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

      {/* Public Announcement Banner Control */}
      <form
        onSubmit={handleSaveBanner}
        className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-theme-accent" />
              <span>Public Platform Announcement Banner</span>
            </h3>
            <p className="text-xs text-theme-muted">
              Controls the top public announcement banner fetched alongside `/api/public/blog`.
            </p>
          </div>
          {!isSuperAdmin && (
            <span className="text-[11px] font-mono text-amber-400 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Super Admin required to modify global banner</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <label className="md:col-span-2 flex items-center gap-2 text-xs text-theme-main cursor-pointer">
            <input
              type="checkbox"
              checked={bannerEnabled}
              disabled={!isSuperAdmin}
              onChange={(e) => setBannerEnabled(e.target.checked)}
              className="rounded border-theme-main"
            />
            <span>Enabled</span>
          </label>

          <select
            value={bannerType}
            disabled={!isSuperAdmin}
            onChange={(e) => setBannerType(e.target.value as "info" | "warning" | "critical")}
            className="md:col-span-2 px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
          >
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>

          <input
            type="text"
            value={bannerText}
            disabled={!isSuperAdmin}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder="Optional public announcement copy..."
            className="md:col-span-6 px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
          />

          {isSuperAdmin && (
            <button
              type="submit"
              disabled={savingBanner}
              className="md:col-span-2 py-2 px-3 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingBanner ? "Saving…" : "Update Banner"}
            </button>
          )}
        </div>
      </form>

      {/* Blog Articles CMS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Article List */}
        <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-theme-main">Blog Articles ({posts.length})</h3>
              <p className="text-[11px] text-theme-muted">Synced directly to `/blog`</p>
            </div>
            <div className="flex items-center gap-2">
              {canMutateBlog && (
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

          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
            {posts.map((post) => (
              <div
                key={post.id}
                className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                  editingId === post.id
                    ? "border-theme-accent bg-theme-accent/10"
                    : "border-theme-main bg-theme-main/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase text-theme-muted">{post.pillarLabel}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      post.status === "published"
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-amber-500/15 text-amber-400"
                    }`}
                  >
                    {post.status}
                  </span>
                </div>
                <div className="text-xs font-bold text-theme-main line-clamp-2">{post.title}</div>
                <div className="text-[11px] text-theme-muted flex items-center justify-between">
                  <span>{post.author.name} · {post.readTime}</span>
                  <span>{post.publishedAt}</span>
                </div>
                <div className="pt-2 border-t border-theme-main/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => loadPostForEdit(post)}
                    className="px-2.5 py-1 rounded-lg bg-theme-elevated text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer"
                  >
                    <FileEdit className="w-3 h-3" />
                    <span>{canMutateBlog ? "Edit" : "Inspect"}</span>
                  </button>
                  {canMutateBlog && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(post)}
                        title={post.status === "published" ? "Unpublish to Draft" : "Publish"}
                        className="px-2 py-1 rounded-lg border border-theme-main text-[11px] text-theme-main flex items-center gap-1 cursor-pointer"
                      >
                        {post.status === "published" ? (
                          <Clock className="w-3 h-3 text-amber-400" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        )}
                        <span>{post.status === "published" ? "Unpublish" : "Publish"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post)}
                        title="Delete article"
                        className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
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
            {!canMutateBlog && (
              <span className="text-[11px] text-amber-400 font-mono">Support Tier: Read Only</span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Headline
              </label>
              <input
                type="text"
                required
                disabled={!canMutateBlog}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Article title shown on /blog cards"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Subtitle
              </label>
              <input
                type="text"
                disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
                  onChange={(e) =>
                    setPillar(e.target.value as "artist" | "brand" | "creative_intelligence")
                  }
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="artist">Artist OS</option>
                  <option value="brand">Brand OS</option>
                  <option value="creative_intelligence">Creative Intelligence</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Card Label
                </label>
                <input
                  type="text"
                  disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
                  onChange={(e) => setThumbnailSvg(e.target.value as "release" | "dsp" | "brand" | "ai")}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="release">Release Engine</option>
                  <option value="dsp">DSP Analytics</option>
                  <option value="brand">Brand Architecture</option>
                  <option value="ai">Creative Intelligence</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Article Body Paragraphs (Separate paragraphs with a blank line)
              </label>
              <textarea
                rows={5}
                required
                disabled={!canMutateBlog}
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
                disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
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
                  disabled={!canMutateBlog}
                  onChange={(e) => setCtaAction(e.target.value as "artist_signup" | "brand_signup")}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="artist_signup">Artist Workspace Signup</option>
                  <option value="brand_signup">Business / Brand Signup</option>
                </select>
              </div>
            </div>

            {canMutateBlog && (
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
    </div>
  );
};
