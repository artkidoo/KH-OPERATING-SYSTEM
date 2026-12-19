import React, { useState, useRef, useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useMembership } from "../../hooks/useMembership";
import {
  Upload,
  Search,
  Star,
  Download,
  Filter,
  Layers,
  FolderKanban,
  CheckCircle,
  Clock,
  AlertCircle,
  FileCode,
  Image as ImageIcon,
  Film,
  Music,
  FileText,
  Share2,
  X,
  ExternalLink,
  Edit,
  Tag,
} from "lucide-react";
import { AssetGridSkeleton } from "../skeletons/ModuleSkeletons";

type ViewTab =
  | "all"
  | "by_release"
  | "by_project"
  | "by_category"
  | "by_request"
  | "approved"
  | "in_review"
  | "needs_revision"
  | "final_deliverables";

function isSafeAssetUrl(raw?: string): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^blob:/i.test(trimmed)) return true;
  if (/^data:(image\/(png|jpeg|jpg|webp|gif|svg\+xml)|audio\/|video\/|application\/pdf);/i.test(trimmed)) {
    return true;
  }
  return false;
}

function resolveLibraryMediaKind(asset: any): "image" | "video" | "audio" | "document" | "other" {
  const url = typeof asset?.url === "string" ? asset.url.trim().toLowerCase() : "";
  const mime = typeof asset?.mimeType === "string" ? asset.mimeType.trim().toLowerCase() : "";
  const cat = String(asset?.category || asset?.type || "").toLowerCase();

  if (url.startsWith("data:image/")) return "image";
  if (url.startsWith("data:video/")) return "video";
  if (url.startsWith("data:audio/")) return "audio";
  if (url.startsWith("data:application/pdf")) return "document";

  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.includes("pdf") || mime.includes("document")) return "document";
  if (mime.startsWith("image/")) return "image";

  const cleanPath = url.split("#")[0].split("?")[0];
  if (/\.(mp4|webm|mov|m4v)$/.test(cleanPath)) return "video";
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/.test(cleanPath)) return "audio";
  if (/\.pdf$/.test(cleanPath)) return "document";
  if (/\.(png|jpe?g|webp|gif|svg|avif)$/.test(cleanPath)) return "image";

  if (cat === "motion" || cat === "video") return "video";
  if (cat === "audio") return "audio";
  if (cat === "document" || cat === "epk" || cat === "presentation") return "document";
  if (["artwork", "cover", "photo", "image", "brand", "social", "marketing"].includes(cat)) {
    return "image";
  }
  return "other";
}

function inferDownloadFilename(asset: any): string {
  const base = (asset?.name || asset?.title || "keedohub-master-asset")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-");
  if (/\.[a-zA-Z0-9]{2,5}$/.test(base)) return base;

  const url = typeof asset?.url === "string" ? asset.url.trim().split("#")[0].split("?")[0] : "";
  const urlExtMatch = url.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (urlExtMatch) return `${base}.${urlExtMatch[1].toLowerCase()}`;

  const mime = String(asset?.mimeType || "").toLowerCase();
  if (mime.includes("png")) return `${base}.png`;
  if (mime.includes("jpeg") || mime.includes("jpg")) return `${base}.jpg`;
  if (mime.includes("webp")) return `${base}.webp`;
  if (mime.includes("mp4")) return `${base}.mp4`;
  if (mime.includes("mpeg")) return `${base}.mp3`;
  if (mime.includes("wav")) return `${base}.wav`;
  if (mime.includes("pdf")) return `${base}.pdf`;
  return base;
}

export function LibraryView({
  onNotify,
  onOpenVault,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onOpenVault?: () => void;
}) {
  const { assets, projects, releases, creativeRequests, saveAsset, updateAsset, isLoading = false } = useWorkspace();
  const { identity } = useMembership();

  const handleDownloadAsset = async (asset: any) => {
    const rawUrl = asset?.url;
    if (!isSafeAssetUrl(rawUrl)) {
      onNotify("This deliverable does not have a valid downloadable master URL.", "error");
      return;
    }
    const filename = inferDownloadFilename(asset);
    try {
      if (rawUrl.startsWith("data:") || rawUrl.startsWith("blob:")) {
        const resp = await fetch(rawUrl);
        const blob = await resp.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        return;
      }
      const anchor = document.createElement("a");
      anchor.href = rawUrl;
      anchor.download = filename;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      onNotify("Could not start download for this deliverable.", "error");
    }
  };
  const [activeTab, setActiveTab] = useState<ViewTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [selectedFormat, setSelectedFormat] = useState<string>("all");
  const [selectedReleaseFilter, setSelectedReleaseFilter] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [busy, setBusy] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null);
  const [editingAssetName, setEditingAssetName] = useState(false);
  const [assetNameDraft, setAssetNameDraft] = useState("");
  const [savingAssetRename, setSavingAssetRename] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditingAssetName(false);
    setAssetNameDraft(selectedAsset ? String(selectedAsset.title || selectedAsset.name || "") : "");
  }, [selectedAsset?.id]);

  useEffect(() => {
    if (!selectedAsset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedAsset(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAsset]);

  const handleSaveAssetRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !assetNameDraft.trim()) return;
    setSavingAssetRename(true);
    try {
      const cleanName = assetNameDraft.trim();
      const updated = await updateAsset(selectedAsset.id, { name: cleanName, title: cleanName });
      setSelectedAsset({ ...selectedAsset, ...updated, name: cleanName, title: cleanName });
      setEditingAssetName(false);
      onNotify("Asset name updated.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to rename asset", "error");
    } finally {
      setSavingAssetRename(false);
    }
  };

  const resolveOriginatingRequest = (asset: any) => {
    const reqId = asset?.metadata?.requestId || asset?.requestId;
    if (reqId) {
      const found = creativeRequests.find((r: any) => r.id === reqId);
      if (found) return found;
    }
    return creativeRequests.find(
      (r: any) =>
        (Array.isArray(r.deliverableIds) && r.deliverableIds.includes(asset.id)) ||
        (Array.isArray(r.deliveries) && r.deliveries.some((d: any) => Array.isArray(d.assetIds) && d.assetIds.includes(asset.id)))
    );
  };

  // Filter logic
  const releaseById = new Map(releases.map((r) => [r.id, r]));
  const filteredAssets = assets
    .filter((a: any) => {
      if (a.archived === true || Boolean(a.supersededByAssetId)) return false;
      if (a.releaseId && a.category === "cover") {
        const rel = releaseById.get(a.releaseId);
        if (rel?.coverAssetId && a.id !== rel.coverAssetId) return false;
      }
      // Tab filter
      if (activeTab === "approved" && a.status !== "approved") return false;
      if (activeTab === "in_review" && a.status !== "in_review" && a.status !== "review") return false;
      if (activeTab === "needs_revision" && a.status !== "needs_revision") return false;
      if (activeTab === "final_deliverables" && a.status !== "approved" && a.status !== "final") return false;

      // Type filter
      if (selectedType !== "all") {
        const cat = (a.category || a.type || "").toLowerCase();
        if (!cat.includes(selectedType.toLowerCase())) return false;
      }

      // Format filter
      if (selectedFormat !== "all") {
        if (resolveLibraryMediaKind(a) !== selectedFormat) return false;
      }

      // Release filter
      if (selectedReleaseFilter !== "all") {
        if (selectedReleaseFilter === "unassigned") {
          if (a.releaseId) return false;
        } else if (a.releaseId !== selectedReleaseFilter) {
          return false;
        }
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameMatch = (a.name || a.title || "").toLowerCase().includes(q);
        const tagMatch = (a.tags || []).some((t: string) => t.toLowerCase().includes(q));
        const projMatch = projects.find((p) => p.id === a.projectId)?.title.toLowerCase().includes(q);
        const relMatch = releases.find((r) => r.id === a.releaseId)?.title.toLowerCase().includes(q);
        const reqMatch = resolveOriginatingRequest(a)?.title?.toLowerCase().includes(q);
        if (!nameMatch && !tagMatch && !projMatch && !relMatch && !reqMatch) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const da = String(a.metadata?.deliveredAt || a.createdAt || "");
      const db = String(b.metadata?.deliveredAt || b.createdAt || "");
      return sortOrder === "newest" ? db.localeCompare(da) : da.localeCompare(db);
    });

  const handleUpload = async (f: File) => {
    setBusy(true);
    try {
      const url = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(f);
      });

      const category = f.type.startsWith("video")
        ? "motion"
        : f.type.startsWith("audio")
        ? "audio"
        : f.type.includes("pdf") || f.type.includes("document")
        ? "document"
        : "artwork";

      await saveAsset({
        name: f.name,
        title: f.name.replace(/\.[^/.]+$/, ""),
        category,
        url,
        size: f.size,
        mimeType: f.type,
        status: "approved",
        tags: ["Upload", category.toUpperCase()],
      } as never);

      onNotify(`Uploaded ${f.name} to Library`, "success");
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : "Upload failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "approved":
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/85 px-2 py-0.5 text-[9px] font-mono font-bold text-emerald-300 border border-emerald-500/40">
            <CheckCircle className="w-2.5 h-2.5" /> Approved
          </span>
        );
      case "in_review":
      case "review":
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-950/85 px-2 py-0.5 text-[9px] font-mono font-bold text-amber-300 border border-amber-500/40">
            <Clock className="w-2.5 h-2.5" /> In Review
          </span>
        );
      case "needs_revision":
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-red-950/85 px-2 py-0.5 text-[9px] font-mono font-bold text-red-300 border border-red-500/40">
            <AlertCircle className="w-2.5 h-2.5" /> Needs Revision
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900/90 px-2 py-0.5 text-[9px] font-mono font-bold text-zinc-200 border border-white/15">
            Final Deliverable
          </span>
        );
    }
  };

  const tabs: { key: ViewTab; label: string }[] = [
    { key: "all", label: "All Files" },
    { key: "by_release", label: "By Release" },
    { key: "final_deliverables", label: "Final / Approved" },
    { key: "in_review", label: "In Review" },
    { key: "by_category", label: "By Category" },
  ];

  const groupedSections = (() => {
    if (!["by_release", "by_project", "by_category", "by_request"].includes(activeTab)) {
      return null;
    }
    const buckets: Record<string, any[]> = {};
    filteredAssets.forEach((asset) => {
      let label = "General Workspace";
      if (activeTab === "by_release") {
        const rel = releases.find((r) => r.id === asset.releaseId);
        label = rel ? `${rel.title} (${rel.releaseType || "Release"})` : asset.metadata?.releaseTitle || "General Artist Assets";
      } else if (activeTab === "by_project") {
        const proj = projects.find((p) => p.id === asset.projectId);
        label = proj ? proj.title : "Standalone Studio Deliverables";
      } else if (activeTab === "by_category") {
        label = String(asset.category || "Studio Deliverable").replace(/_/g, " ");
      } else if (activeTab === "by_request") {
        const req = resolveOriginatingRequest(asset);
        label = req ? req.title || req.serviceName : asset.metadata?.requestTitle || "Direct Uploads & Library Masters";
      }
      if (!buckets[label]) buckets[label] = [];
      buckets[label].push(asset);
    });
    return Object.entries(buckets);
  })();

  return (
    <div className="workspace-page space-y-6">
      {/* Library Banner */}
      <div className="bento-card-highlight p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-mono font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              Source Uploads &amp; Master Files
            </span>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
              File Library
            </h1>
            <p className="mt-1 text-xs text-[var(--bento-muted)]">
              Working source uploads (audio masters, cover files) alongside delivered studio files. Visit Asset Vault for approved campaign packs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenVault && (
              <button
                type="button"
                onClick={onOpenVault}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <span>Asset Vault (Finals)</span>
              </button>
            )}
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer shadow-sm whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {busy ? "Uploading..." : "Upload File"}
            </button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept="image/*,video/*,audio/*,.pdf,.zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 border-t border-[var(--bento-border)] pt-4">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--bento-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assets, projects, format, tags..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-9 pr-4 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
            >
              <option value="all">All Categories</option>
              <option value="artwork">Artwork & Covers</option>
              <option value="photo">Photography</option>
              <option value="social">Social Graphics</option>
              <option value="motion">Motion & Video</option>
              <option value="audio">Audio & Masters</option>
              <option value="document">Documents & EPK</option>
            </select>

            <select
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value)}
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
            >
              <option value="all">All Formats</option>
              <option value="image">Image (PNG/JPG)</option>
              <option value="video">Video (MP4/MOV)</option>
              <option value="audio">Audio (WAV/MP3)</option>
              <option value="document">PDF / Document</option>
            </select>

            {releases.length > 0 && (
              <select
                value={selectedReleaseFilter}
                onChange={(e) => setSelectedReleaseFilter(e.target.value)}
                className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
              >
                <option value="all">All Releases</option>
                {releases.map((rel) => (
                  <option key={rel.id} value={rel.id}>
                    {rel.title} ({rel.releaseType})
                  </option>
                ))}
                <option value="unassigned">General Workspace</option>
              </select>
            )}

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest")}
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
            >
              <option value="newest">Newest Delivered</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        {/* View Tabs */}
        <div className="mt-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer truncate ${
                  active
                    ? "bg-theme-accent shadow-sm"
                    : "bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Assets Grid / Grouped Organization */}
      {isLoading && filteredAssets.length === 0 ? (
        <AssetGridSkeleton count={5} />
      ) : groupedSections ? (
        groupedSections.length > 0 ? (
          <div className="space-y-6">
            {groupedSections.map(([groupTitle, groupItems]) => (
              <div key={groupTitle} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-1.5">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                    {groupTitle}
                  </h3>
                  <span className="text-[11px] font-mono text-[var(--bento-subtle)]">
                    {groupItems.length} deliverable{groupItems.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="grid gap-2.5 sm:gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {groupItems.map((asset) => {
                    const project = projects.find((p) => p.id === asset.projectId);
                    const linkedRelease = releases.find((r) => r.id === asset.releaseId);
                    const mediaKind = resolveLibraryMediaKind(asset);
                    const deliveredAt = asset.metadata?.deliveredAt || asset.createdAt;
                    return (
                      <div
                        key={asset.id}
                        onClick={() => setSelectedAsset(asset)}
                        className="group bento-card flex flex-col justify-between overflow-hidden transition-all duration-200 cursor-pointer shadow-sm"
                      >
                        <div className="relative aspect-square w-full bg-[#23232A] overflow-hidden flex items-center justify-center">
                          {mediaKind === "image" && isSafeAssetUrl(asset.url) ? (
                            <img
                              src={asset.url}
                              alt={asset.name || asset.title}
                              loading="lazy"
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : mediaKind === "video" ? (
                            <div className="flex flex-col items-center gap-1.5 text-zinc-300">
                              <Film className="w-8 h-8 text-amber-400" />
                              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Video</span>
                            </div>
                          ) : mediaKind === "audio" ? (
                            <div className="flex flex-col items-center gap-1.5 text-zinc-300">
                              <Music className="w-8 h-8 text-emerald-400" />
                              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Audio Master</span>
                            </div>
                          ) : mediaKind === "document" ? (
                            <div className="flex flex-col items-center gap-1.5 text-zinc-300">
                              <FileText className="w-8 h-8 text-sky-400" />
                              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Document</span>
                            </div>
                          ) : (
                            <FileCode className="w-8 h-8 text-zinc-400" />
                          )}
                          <div className="absolute top-2 left-2">{getStatusBadge(asset.status)}</div>
                        </div>
                        <div className="p-2.5 sm:p-3">
                          <h4 className="text-xs font-bold text-[var(--bento-text)] truncate group-hover:text-[var(--accent-pill-text)] transition-colors">
                            {asset.title || asset.name}
                          </h4>
                          <p className="text-[10px] text-[var(--bento-subtle)] truncate mt-0.5">
                            {linkedRelease ? linkedRelease.title : project ? project.title : asset.category || "Master"}
                            {deliveredAt ? ` · ${new Date(deliveredAt).toLocaleDateString()}` : ""}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bento-card p-12 text-center space-y-3">
            <Layers className="mx-auto w-10 h-10 text-[var(--bento-subtle)]" />
            <h3 className="text-base font-bold text-[var(--bento-text)]">No assets match your criteria</h3>
            <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
              Upload files directly or switch your view filter to locate delivered assets.
            </p>
          </div>
        )
      ) : filteredAssets.length > 0 ? (
        <div className="grid gap-2.5 sm:gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredAssets.map((asset) => {
            const project = projects.find((p) => p.id === asset.projectId);
            const linkedRelease = releases.find((r) => r.id === asset.releaseId);
            const origReq = resolveOriginatingRequest(asset);
            const mediaKind = resolveLibraryMediaKind(asset);
            const deliveredAt = asset.metadata?.deliveredAt || asset.createdAt;

            return (
              <div
                key={asset.id}
                onClick={() => setSelectedAsset(asset)}
                className="group bento-card flex flex-col justify-between overflow-hidden transition-all duration-200 cursor-pointer shadow-sm"
              >
                <div className="relative aspect-square w-full bg-[#23232A] overflow-hidden flex items-center justify-center">
                  {mediaKind === "image" && isSafeAssetUrl(asset.url) ? (
                    <img
                      src={asset.url}
                      alt={asset.name || asset.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : mediaKind === "video" ? (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-300">
                      <Film className="w-8 h-8 text-amber-400" />
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Video</span>
                    </div>
                  ) : mediaKind === "audio" ? (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-300">
                      <Music className="w-8 h-8 text-emerald-400" />
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Audio Master</span>
                    </div>
                  ) : mediaKind === "document" ? (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-300">
                      <FileText className="w-8 h-8 text-sky-400" />
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Document</span>
                    </div>
                  ) : (
                    <FileCode className="w-8 h-8 text-zinc-400" />
                  )}

                  <div className="absolute top-2 left-2">
                    {getStatusBadge(asset.status)}
                  </div>
                </div>

                <div className="p-2.5 sm:p-3">
                  <h4 className="text-xs font-bold text-[var(--bento-text)] truncate group-hover:text-[var(--accent-pill-text)] transition-colors">
                    {asset.title || asset.name}
                  </h4>
                  <p className="text-[10px] text-[var(--bento-subtle)] truncate mt-0.5">
                    {linkedRelease
                      ? `Release: ${linkedRelease.title}`
                      : origReq
                      ? `Request: ${origReq.title || origReq.serviceName}`
                      : project
                      ? project.title
                      : "Studio Master"}
                  </p>
                  {deliveredAt && (
                    <p className="text-[10px] font-mono text-[var(--bento-subtle)] mt-0.5">
                      {new Date(deliveredAt).toLocaleDateString()} · {mediaKind.toUpperCase()}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bento-card p-12 text-center space-y-3">
          <Layers className="mx-auto w-10 h-10 text-[var(--bento-subtle)]" />
          <h3 className="text-base font-bold text-[var(--bento-text)]">No assets match your criteria</h3>
          <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
            Upload files directly or switch your view filter to locate archived deliverables.
          </p>
        </div>
      )}

      {/* Asset Detail Modal */}
      {selectedAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Asset Detail and Specifications"
        >
          <div className="relative w-full max-w-2xl rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-widest">
                  Asset Detail &amp; Specs
                </span>
                {editingAssetName ? (
                  <form onSubmit={(e) => void handleSaveAssetRename(e)} className="mt-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={assetNameDraft}
                      onChange={(e) => setAssetNameDraft(e.target.value)}
                      maxLength={140}
                      autoFocus
                      className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1 text-sm font-bold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                    />
                    <button
                      type="submit"
                      disabled={savingAssetRename || !assetNameDraft.trim()}
                      className="rounded-lg bg-theme-accent px-2.5 py-1 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {savingAssetRename ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAssetName(false);
                        setAssetNameDraft(String(selectedAsset.title || selectedAsset.name || ""));
                      }}
                      className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-xs text-[var(--bento-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-[var(--bento-text)] truncate">
                      {selectedAsset.title || selectedAsset.name}
                    </h3>
                    <button
                      type="button"
                      aria-label="Rename asset"
                      onClick={() => setEditingAssetName(true)}
                      className="rounded-lg border border-[var(--bento-border)] p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSelectedAsset(null)}
                className="rounded-xl border border-[var(--bento-border)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Preview Box */}
            <div className="relative aspect-video w-full rounded-2xl bg-[var(--bento-bg)] border border-[var(--bento-border)] overflow-hidden flex items-center justify-center">
              {(() => {
                if (!isSafeAssetUrl(selectedAsset.url)) {
                  return <FileCode className="w-12 h-12 text-[var(--bento-subtle)]" />;
                }
                const detailKind = resolveLibraryMediaKind(selectedAsset);
                if (detailKind === "video") {
                  return (
                    <video
                      src={selectedAsset.url}
                      controls
                      playsInline
                      className="h-full w-full object-contain bg-black"
                    />
                  );
                }
                if (detailKind === "audio") {
                  return (
                    <div className="p-6 flex flex-col items-center justify-center gap-3 w-full">
                      <Music className="w-10 h-10 text-emerald-500" />
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate max-w-md">
                        {selectedAsset.title || selectedAsset.name}
                      </p>
                      <audio src={selectedAsset.url} controls className="w-full max-w-md" />
                    </div>
                  );
                }
                if (detailKind === "document") {
                  return (
                    <div className="p-6 flex flex-col items-center justify-center gap-3 text-center">
                      <FileText className="w-12 h-12 text-[var(--accent-pill-text)]" />
                      <p className="text-xs font-bold text-[var(--bento-text)] max-w-md truncate">
                        {selectedAsset.title || selectedAsset.name}
                      </p>
                      <a
                        href={selectedAsset.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open Document
                      </a>
                    </div>
                  );
                }
                if (detailKind === "image") {
                  return (
                    <img
                      src={selectedAsset.url}
                      alt={selectedAsset.name || selectedAsset.title}
                      className="h-full w-full object-contain"
                    />
                  );
                }
                return <FileCode className="w-12 h-12 text-[var(--bento-subtle)]" />;
              })()}
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3">
                <span className="text-[10px] text-[var(--bento-subtle)] uppercase font-bold block">Status</span>
                <span className="text-[var(--bento-text)] font-semibold capitalize mt-0.5 block">
                  {selectedAsset.status || "Approved"}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3">
                <span className="text-[10px] text-[var(--bento-subtle)] uppercase font-bold block">Category</span>
                <span className="text-[var(--bento-text)] font-semibold capitalize mt-0.5 block">
                  {selectedAsset.category || "Artwork"}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3">
                <span className="text-[10px] text-[var(--bento-subtle)] uppercase font-bold block">
                  {selectedAsset.releaseId ? "Release" : "Project"}
                </span>
                <span className="text-[var(--bento-text)] font-semibold truncate mt-0.5 block">
                  {releases.find((r) => r.id === selectedAsset.releaseId)?.title ||
                    projects.find((p) => p.id === selectedAsset.projectId)?.title ||
                    "Independent"}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3">
                <span className="text-[10px] text-[var(--bento-subtle)] uppercase font-bold block">File Format</span>
                <span className="text-[var(--bento-text)] font-semibold uppercase mt-0.5 block">
                  {selectedAsset.mimeType || inferDownloadFilename(selectedAsset).split(".").pop() || "Delivered Master"}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3">
                <span className="text-[10px] text-[var(--bento-subtle)] uppercase font-bold block">Delivery Date</span>
                <span className="text-[var(--bento-text)] font-semibold mt-0.5 block">
                  {selectedAsset.metadata?.deliveredAt || selectedAsset.createdAt
                    ? new Date(selectedAsset.metadata?.deliveredAt || selectedAsset.createdAt).toLocaleDateString()
                    : "Recorded"}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3">
                <span className="text-[10px] text-[var(--bento-subtle)] uppercase font-bold block">Originating Request</span>
                <span className="text-[var(--bento-text)] font-semibold truncate mt-0.5 block">
                  {resolveOriginatingRequest(selectedAsset)?.title ||
                    selectedAsset.metadata?.requestTitle ||
                    "Direct Upload / Studio Delivery"}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between border-t border-[var(--bento-border)] pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!isSafeAssetUrl(selectedAsset.url)) {
                      onNotify("No shareable URL is available for this deliverable.", "info");
                      return;
                    }
                    const shareUrl = selectedAsset.url.startsWith("/")
                      ? `${window.location.origin}${selectedAsset.url}`
                      : selectedAsset.url;
                    navigator.clipboard.writeText(shareUrl);
                    onNotify("Share link copied to clipboard", "success");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:opacity-85 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share Link
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadAsset(selectedAsset)}
                  className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" /> Download Master File
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
