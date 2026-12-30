import React, { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { AssetGridSkeleton } from "../skeletons/ModuleSkeletons";
import {
  classifyLibraryMediaType,
  extractFileExtension,
  formatFileSize,
  formatShortDate,
  formatStatusLabel,
  inferDownloadFilename,
  isNonReleaseLibraryAsset,
  isSafeAssetUrl,
  mediaTypeDisplayLabel,
  originKindLabel,
  resolveAssetOriginKind,
  resolveAssetVersionLabel,
  resolveLibraryMediaKind,
  type LibraryMediaType,
} from "./myWorkHelpers";
import {
  ArrowUpRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileCode,
  FileText,
  Film,
  Grid2x2,
  Layers,
  List,
  Music,
  Search,
  Upload,
  X,
} from "lucide-react";

type GroupMode = "none" | "by_category" | "by_project" | "by_request";
type StatusFilter = "all" | "approved" | "in_review" | "needs_revision";
type SortMode = "newest" | "oldest" | "name";
type ViewLayout = "grid" | "list";

function statusToneClass(status?: string): string {
  switch (String(status || "").toLowerCase()) {
    case "approved":
    case "final":
      return "text-emerald-600 dark:text-emerald-400";
    case "in_review":
    case "review":
      return "text-amber-600 dark:text-amber-400";
    case "needs_revision":
      return "text-red-600 dark:text-red-400";
    default:
      return "text-[var(--bento-muted)]";
  }
}

function displayAssetStatus(status?: string): string {
  const s = String(status || "").toLowerCase();
  if (s === "approved") return "Approved";
  if (s === "final") return "Final";
  if (s === "in_review" || s === "review") return "In review";
  if (s === "needs_revision") return "Needs revision";
  if (!s) return "Recorded";
  return formatStatusLabel(s);
}

function LibraryThumbnail({
  asset,
  compact = false,
}: {
  asset: any;
  compact?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const mediaKind = resolveLibraryMediaKind(asset);
  const ext = extractFileExtension(asset);
  const safe = isSafeAssetUrl(asset?.url);

  useEffect(() => {
    setImgFailed(false);
  }, [asset?.url, asset?.id]);

  if (mediaKind === "image" && safe && !imgFailed) {
    return (
      <img
        src={asset.url}
        alt={asset.title || asset.name || "Library asset"}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    );
  }

  if (mediaKind === "audio") {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-[var(--bento-elevated)] text-[var(--bento-text)] p-3">
        <div className="flex items-end gap-[3px]" aria-hidden="true">
          {(compact ? [10, 18, 12, 16] : [14, 28, 18, 34, 22, 16, 26, 12]).map((h, i) => (
            <span
              key={i}
              className="w-[3px] rounded-full bg-emerald-500/80"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
        {!compact && (
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
            <Music className="w-3 h-3 text-emerald-500" />
            <span>{ext || "AUDIO"}</span>
          </div>
        )}
      </div>
    );
  }

  if (mediaKind === "video") {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-1.5 bg-[var(--bento-elevated)] text-[var(--bento-text)] p-3">
        <Film className={compact ? "w-5 h-5 text-amber-500" : "w-7 h-7 text-amber-500"} />
        {!compact && (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
            {ext || "VIDEO"}
          </span>
        )}
      </div>
    );
  }

  if (mediaKind === "document") {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-1.5 bg-[var(--bento-elevated)] text-[var(--bento-text)] p-3">
        <FileText className={compact ? "w-5 h-5 text-sky-500" : "w-7 h-7 text-sky-500"} />
        {!compact && (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
            {ext || "DOC"}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col items-center justify-center gap-1.5 bg-[var(--bento-elevated)] text-[var(--bento-muted)] p-3">
      <FileCode className={compact ? "w-5 h-5" : "w-7 h-7"} />
      {!compact && (
        <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
          {ext || "FILE"}
        </span>
      )}
    </div>
  );
}

export function LibraryView({
  onNotify,
  onNavigateSection,
  onOpenRequests,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
  onOpenRequests?: () => void;
}) {
  const {
    assets,
    projects,
    creativeRequests,
    saveAsset,
    updateAsset,
    isLoading = false,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();
  const canEdit = activeWorkspace?.role !== "viewer";

  const [searchQuery, setSearchQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<"all" | LibraryMediaType>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [groupMode, setGroupMode] = useState<GroupMode>("none");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [layout, setLayout] = useState<ViewLayout>("grid");

  const [busy, setBusy] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null);
  const [detailImgFailed, setDetailImgFailed] = useState(false);
  const [editingAssetName, setEditingAssetName] = useState(false);
  const [assetNameDraft, setAssetNameDraft] = useState("");
  const [savingAssetRename, setSavingAssetRename] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditingAssetName(false);
    setDetailImgFailed(false);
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

  const resolveOriginatingRequest = (asset: any) => {
    const reqId = asset?.metadata?.requestId || asset?.requestId;
    if (reqId) {
      const found = creativeRequests.find((r: any) => r.id === reqId);
      if (found) return found;
    }
    return creativeRequests.find(
      (r: any) =>
        (Array.isArray(r.deliverableIds) && r.deliverableIds.includes(asset.id)) ||
        (Array.isArray(r.deliveries) &&
          r.deliveries.some((d: any) => Array.isArray(d.assetIds) && d.assetIds.includes(asset.id)))
    );
  };

  // Strict base archive: exclude archived, superseded, and ALL release-owned assets
  const libraryBaseAssets = useMemo(
    () => assets.filter((a: any) => isNonReleaseLibraryAsset(a)),
    [assets]
  );

  const totalRecordedBytes = useMemo(() => {
    let sum = 0;
    for (const a of libraryBaseAssets) {
      if (typeof a.size === "number" && Number.isFinite(a.size) && a.size > 0) {
        sum += a.size;
      }
    }
    return sum;
  }, [libraryBaseAssets]);

  const mediaTypeCounts = useMemo(() => {
    const counts: Partial<Record<LibraryMediaType, number>> = {};
    for (const asset of libraryBaseAssets) {
      const t = classifyLibraryMediaType(asset);
      counts[t] = (counts[t] || 0) + 1;
    }
    return counts;
  }, [libraryBaseAssets]);

  const availableTypeFilters = useMemo(() => {
    const ordered: LibraryMediaType[] = [
      "artwork",
      "social",
      "motion",
      "photo",
      "audio",
      "document",
      "other",
    ];
    return ordered.filter((t) => (mediaTypeCounts[t] || 0) > 0 || mediaFilter === t);
  }, [mediaTypeCounts, mediaFilter]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return libraryBaseAssets
      .filter((a: any) => {
        if (mediaFilter !== "all" && classifyLibraryMediaType(a) !== mediaFilter) {
          return false;
        }
        const st = String(a.status || "").toLowerCase();
        if (statusFilter === "approved" && st !== "approved" && st !== "final") return false;
        if (statusFilter === "in_review" && st !== "in_review" && st !== "review") return false;
        if (statusFilter === "needs_revision" && st !== "needs_revision") return false;

        if (q) {
          const project = projects.find((p) => p.id === a.projectId);
          const origReq = resolveOriginatingRequest(a);
          const haystack = [
            a.title,
            a.name,
            a.category,
            a.mimeType,
            Array.isArray(a.tags) ? a.tags.join(" ") : "",
            project?.title,
            origReq?.title,
            origReq?.serviceName,
            a.metadata?.requestTitle,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "name") {
          return String(a.title || a.name || "").localeCompare(
            String(b.title || b.name || "")
          );
        }
        const da = String(a.metadata?.deliveredAt || a.createdAt || "");
        const db = String(b.metadata?.deliveredAt || b.createdAt || "");
        return sortMode === "oldest" ? da.localeCompare(db) : db.localeCompare(da);
      });
  }, [libraryBaseAssets, mediaFilter, statusFilter, searchQuery, sortMode, projects, creativeRequests]);

  const groupedSections = useMemo(() => {
    if (groupMode === "none") return null;
    const buckets: Record<string, any[]> = {};
    for (const asset of filteredAssets) {
      let heading = "General Archive";
      if (groupMode === "by_project") {
        const proj = projects.find((p) => p.id === asset.projectId);
        heading = proj ? proj.title : "Standalone Files";
      } else if (groupMode === "by_category") {
        heading = mediaTypeDisplayLabel(classifyLibraryMediaType(asset));
      } else if (groupMode === "by_request") {
        const req = resolveOriginatingRequest(asset);
        heading = req
          ? req.title || req.serviceName
          : asset.metadata?.requestTitle || "Direct Uploads";
      }
      if (!buckets[heading]) buckets[heading] = [];
      buckets[heading].push(asset);
    }
    return Object.entries(buckets);
  }, [groupMode, filteredAssets, projects, creativeRequests]);

  const handleDownloadAsset = async (asset: any, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const rawUrl = asset?.url;
    if (!isSafeAssetUrl(rawUrl)) {
      onNotify("This file does not have a valid downloadable URL.", "error");
      return;
    }
    const filename = inferDownloadFilename(asset);
    try {
      if (rawUrl.startsWith("data:") || rawUrl.startsWith("blob:")) {
        const resp = await fetch(rawUrl);
        if (!resp.ok) throw new Error("Download failed");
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
      onNotify("Could not download this file.", "error");
    }
  };

  const handleUpload = async (f: File) => {
    if (!canEdit) return;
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

  const handleSaveAssetRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !selectedAsset || !assetNameDraft.trim()) return;
    setSavingAssetRename(true);
    try {
      const cleanName = assetNameDraft.trim();
      const updated = await updateAsset(selectedAsset.id, {
        name: cleanName,
        title: cleanName,
      });
      setSelectedAsset({ ...selectedAsset, ...updated, name: cleanName, title: cleanName });
      setEditingAssetName(false);
      onNotify("Asset name updated.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to rename asset", "error");
    } finally {
      setSavingAssetRename(false);
    }
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || mediaFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setMediaFilter("all");
    setStatusFilter("all");
  };

  const renderGridItems = (items: any[]) => (
    <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {items.map((asset) => {
        const origReq = resolveOriginatingRequest(asset);
        const mediaType = classifyLibraryMediaType(asset);
        const origin = resolveAssetOriginKind(asset, Boolean(origReq));
        const version = resolveAssetVersionLabel(asset);
        const dateLabel = formatShortDate(asset.metadata?.deliveredAt || asset.createdAt);

        return (
          <article
            key={asset.id}
            onClick={() => setSelectedAsset(asset)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelectedAsset(asset);
              }
            }}
            className="group flex flex-col text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] rounded-xl"
          >
            <div className="relative aspect-square w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden group-hover:border-[var(--accent-border)] transition-colors">
              <LibraryThumbnail asset={asset} />
            </div>

            <div className="pt-2.5 space-y-0.5 min-w-0">
              <h3 className="text-xs font-bold text-[var(--bento-text)] truncate group-hover:text-[var(--accent-signal,#FF1E1E)] transition-colors">
                {asset.title || asset.name}
              </h3>
              <p className="font-mono text-[10px] text-[var(--bento-subtle)] truncate tabular-nums">
                {mediaTypeDisplayLabel(mediaType)}
                {version ? ` · ${version}` : ""}
                {" · "}
                {originKindLabel(origin)}
              </p>
              <p className="font-mono text-[10px] truncate tabular-nums">
                <span className={statusToneClass(asset.status)}>
                  {displayAssetStatus(asset.status)}
                </span>
                {dateLabel ? (
                  <span className="text-[var(--bento-subtle)]"> · {dateLabel}</span>
                ) : null}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );

  const renderListItems = (items: any[]) => (
    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] divide-y divide-[var(--bento-border)] overflow-hidden">
      {items.map((asset) => {
        const project = projects.find((p) => p.id === asset.projectId);
        const origReq = resolveOriginatingRequest(asset);
        const mediaType = classifyLibraryMediaType(asset);
        const origin = resolveAssetOriginKind(asset, Boolean(origReq));
        const version = resolveAssetVersionLabel(asset);
        const sizeLabel = formatFileSize(asset.size);
        const dateLabel = formatShortDate(asset.metadata?.deliveredAt || asset.createdAt);

        return (
          <div
            key={asset.id}
            onClick={() => setSelectedAsset(asset)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelectedAsset(asset);
              }
            }}
            className="group px-3.5 sm:px-4 py-3 flex items-center gap-3.5 hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer"
          >
            <div className="w-11 h-11 rounded-lg border border-[var(--bento-border)] overflow-hidden shrink-0 bg-[var(--bento-elevated)]">
              <LibraryThumbnail asset={asset} compact />
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate group-hover:text-[var(--accent-signal,#FF1E1E)] transition-colors">
                {asset.title || asset.name}
              </p>
              <p className="font-mono text-[10px] text-[var(--bento-subtle)] truncate tabular-nums">
                {mediaTypeDisplayLabel(mediaType)} · {originKindLabel(origin)}
                {project ? ` · ${project.title}` : origReq ? ` · ${origReq.title || origReq.serviceName}` : ""}
              </p>
            </div>

            <div className="hidden md:flex items-center gap-4 shrink-0 font-mono text-[11px] tabular-nums">
              <span className="text-[var(--bento-subtle)] w-10 text-right">
                {version || "—"}
              </span>
              <span className="text-[var(--bento-subtle)] w-16 text-right">
                {sizeLabel || "—"}
              </span>
              <span className={`w-24 ${statusToneClass(asset.status)}`}>
                {displayAssetStatus(asset.status)}
              </span>
              <span className="text-[var(--bento-subtle)] w-24 text-right">
                {dateLabel || "—"}
              </span>
            </div>

            <button
              type="button"
              aria-label={`Download ${asset.title || asset.name}`}
              onClick={(e) => void handleDownloadAsset(asset, e)}
              className="inline-flex items-center justify-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] p-2 min-w-[36px] min-h-[36px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
            Non-Release Creative Archive
          </p>
          <h2 className="text-xl font-bold tracking-tight text-[var(--bento-text)]">
            Library
          </h2>
          <p className="text-xs text-[var(--bento-muted)] tabular-nums">
            {libraryBaseAssets.length} accessible file{libraryBaseAssets.length === 1 ? "" : "s"}
            {totalRecordedBytes > 0 ? ` · ${formatFileSize(totalRecordedBytes)} recorded` : ""}
            {!canEdit ? " · Read-only viewer access" : ""}
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[var(--bento-text)] disabled:opacity-50 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent-signal,#FF1E1E)]" />
              <span>{busy ? "Uploading…" : "Upload file"}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept="image/*,video/*,audio/*,.pdf,.zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="space-y-3 border-y border-[var(--bento-border)] py-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Live Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, tags, projects, requests…"
              aria-label="Search library"
              className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] pl-9 pr-8 py-2 min-h-[38px] text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status / Group / Sort / View Layout */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[var(--bento-text)] cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
            >
              <option value="all">All statuses</option>
              <option value="approved">Approved / Final</option>
              <option value="in_review">In review</option>
              <option value="needs_revision">Needs revision</option>
            </select>

            <select
              aria-label="Group assets"
              value={groupMode}
              onChange={(e) => setGroupMode(e.target.value as GroupMode)}
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[var(--bento-text)] cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
            >
              <option value="none">No grouping</option>
              <option value="by_category">By type</option>
              <option value="by_project">By project</option>
              <option value="by_request">By request</option>
            </select>

            <select
              aria-label="Sort assets"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[var(--bento-text)] cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
            </select>

            <div className="inline-flex items-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-0.5">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={layout === "grid"}
                onClick={() => setLayout("grid")}
                className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                  layout === "grid"
                    ? "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                    : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={layout === "list"}
                onClick={() => setLayout("list")}
                className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                  layout === "list"
                    ? "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                    : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Media Type Filter Row */}
        {availableTypeFilters.length > 0 && (
          <div className="flex items-center gap-4 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setMediaFilter("all")}
              className={`text-xs font-semibold pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mediaFilter === "all"
                  ? "border-[var(--accent-signal,#FF1E1E)] text-[var(--bento-text)]"
                  : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              All{" "}
              <span className="font-mono text-[10px] tabular-nums text-[var(--bento-subtle)] ml-0.5">
                {libraryBaseAssets.length}
              </span>
            </button>
            {availableTypeFilters.map((typeKey) => {
              const active = mediaFilter === typeKey;
              return (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => setMediaFilter(typeKey)}
                  className={`text-xs font-semibold pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? "border-[var(--accent-signal,#FF1E1E)] text-[var(--bento-text)]"
                      : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {mediaTypeDisplayLabel(typeKey)}{" "}
                  <span className="font-mono text-[10px] tabular-nums text-[var(--bento-subtle)] ml-0.5">
                    {mediaTypeCounts[typeKey] || 0}
                  </span>
                </button>
              );
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto text-[11px] font-semibold text-[var(--accent-signal,#FF1E1E)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results */}
      {isLoading && filteredAssets.length === 0 ? (
        <AssetGridSkeleton count={5} />
      ) : filteredAssets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] px-6 py-12 text-center space-y-2.5">
          <Layers className="mx-auto w-8 h-8 text-[var(--bento-subtle)]" />
          <h3 className="text-sm font-bold text-[var(--bento-text)]">
            {hasActiveFilters ? "No files match your filters" : "Your non-release archive is empty"}
          </h3>
          <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
            {hasActiveFilters
              ? "Adjust your search or clear filters to browse all accessible files."
              : "Approved studio deliverables and direct uploads appear here. Release covers, master audio, and campaign kits stay inside Releases."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-1 inline-flex items-center rounded-lg border border-[var(--bento-border)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
            >
              Reset filters
            </button>
          ) : (
            onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("releases")}
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <span>Open Releases for release-owned assets</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      ) : groupedSections ? (
        <div className="space-y-8">
          {groupedSections.map(([heading, groupItems]) => (
            <section key={heading} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-1.5">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--bento-text)]">
                  {heading}
                </h3>
                <span className="font-mono text-[11px] text-[var(--bento-subtle)] tabular-nums">
                  {groupItems.length} file{groupItems.length === 1 ? "" : "s"}
                </span>
              </div>
              {layout === "grid" ? renderGridItems(groupItems) : renderListItems(groupItems)}
            </section>
          ))}
        </div>
      ) : layout === "grid" ? (
        renderGridItems(filteredAssets)
      ) : (
        renderListItems(filteredAssets)
      )}

      {/* Boundary note */}
      {onNavigateSection && libraryBaseAssets.length > 0 && (
        <p className="text-[11px] text-[var(--bento-subtle)] pt-2 border-t border-[var(--bento-border)]">
          Release covers, master audio, and campaign kits are managed inside{" "}
          <button
            type="button"
            onClick={() => onNavigateSection("releases")}
            className="underline hover:text-[var(--bento-text)] cursor-pointer"
          >
            Releases
          </button>
          . Ongoing social drafts and posting history live in{" "}
          <button
            type="button"
            onClick={() => onNavigateSection("content-studio")}
            className="underline hover:text-[var(--bento-text)] cursor-pointer"
          >
            Artist Presence Studio
          </button>
          .
        </p>
      )}

      {/* Asset Detail Modal */}
      {selectedAsset && (() => {
        const origReq = resolveOriginatingRequest(selectedAsset);
        const linkedProject = projects.find((p) => p.id === selectedAsset.projectId);
        const mediaType = classifyLibraryMediaType(selectedAsset);
        const detailKind = resolveLibraryMediaKind(selectedAsset);
        const origin = resolveAssetOriginKind(selectedAsset, Boolean(origReq));
        const version = resolveAssetVersionLabel(selectedAsset);
        const sizeLabel = formatFileSize(selectedAsset.size);
        const ext = extractFileExtension(selectedAsset);
        const dateLabel = formatShortDate(
          selectedAsset.metadata?.deliveredAt || selectedAsset.createdAt
        );
        const safeUrl = isSafeAssetUrl(selectedAsset.url);

        const metadataRows: Array<{ heading: string; value: string }> = [
          { heading: "Status", value: displayAssetStatus(selectedAsset.status) },
          { heading: "Type", value: mediaTypeDisplayLabel(mediaType) },
          { heading: "Origin", value: originKindLabel(origin) },
          { heading: "Format", value: ext || selectedAsset.mimeType || "File" },
          ...(version ? [{ heading: "Version", value: version }] : []),
          ...(sizeLabel ? [{ heading: "Size", value: sizeLabel }] : []),
          { heading: "Project", value: linkedProject?.title || "Standalone" },
          {
            heading: "Request",
            value:
              origReq?.title ||
              origReq?.serviceName ||
              selectedAsset.metadata?.requestTitle ||
              "Direct upload",
          },
          ...(dateLabel ? [{ heading: "Date", value: dateLabel }] : []),
        ];

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Asset detail"
            onClick={() => setSelectedAsset(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
                    {mediaTypeDisplayLabel(mediaType)} · {originKindLabel(origin)}
                    {version ? ` · ${version}` : ""}
                  </p>
                  {editingAssetName && canEdit ? (
                    <form
                      onSubmit={(e) => void handleSaveAssetRename(e)}
                      className="mt-1.5 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={assetNameDraft}
                        onChange={(e) => setAssetNameDraft(e.target.value)}
                        maxLength={140}
                        autoFocus
                        className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-sm font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                      />
                      <button
                        type="submit"
                        disabled={savingAssetRename || !assetNameDraft.trim()}
                        className="bg-theme-accent rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {savingAssetRename ? "Saving…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAssetName(false);
                          setAssetNameDraft(
                            String(selectedAsset.title || selectedAsset.name || "")
                          );
                        }}
                        className="rounded-lg border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="mt-1 flex items-center gap-2 min-w-0">
                      <h3 className="text-lg font-bold text-[var(--bento-text)] truncate">
                        {selectedAsset.title || selectedAsset.name}
                      </h3>
                      {canEdit && (
                        <button
                          type="button"
                          aria-label="Rename asset"
                          onClick={() => setEditingAssetName(true)}
                          className="rounded-md p-1 text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Close detail"
                  onClick={() => setSelectedAsset(null)}
                  className="rounded-lg border border-[var(--bento-border)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Safe Preview Stage */}
              <div className="relative aspect-video w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] overflow-hidden flex items-center justify-center">
                {!safeUrl ? (
                  <div className="flex flex-col items-center gap-2 text-[var(--bento-subtle)] p-6 text-center">
                    <FileCode className="w-10 h-10" />
                    <p className="text-xs">No safe preview URL available for this file.</p>
                  </div>
                ) : detailKind === "video" ? (
                  <video
                    src={selectedAsset.url}
                    controls
                    playsInline
                    className="h-full w-full object-contain bg-black"
                  />
                ) : detailKind === "audio" ? (
                  <div className="p-6 flex flex-col items-center justify-center gap-3 w-full">
                    <Music className="w-9 h-9 text-emerald-500" />
                    <p className="text-xs font-semibold text-[var(--bento-text)] truncate max-w-md">
                      {selectedAsset.title || selectedAsset.name}
                    </p>
                    <audio src={selectedAsset.url} controls className="w-full max-w-md" />
                  </div>
                ) : detailKind === "document" ? (
                  <div className="p-6 flex flex-col items-center justify-center gap-3 text-center">
                    <FileText className="w-10 h-10 text-sky-500" />
                    <p className="text-xs font-semibold text-[var(--bento-text)] max-w-md truncate">
                      {selectedAsset.title || selectedAsset.name}
                    </p>
                    <a
                      href={selectedAsset.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open document</span>
                    </a>
                  </div>
                ) : detailKind === "image" && !detailImgFailed ? (
                  <img
                    src={selectedAsset.url}
                    alt={selectedAsset.title || selectedAsset.name}
                    referrerPolicy="no-referrer"
                    onError={() => setDetailImgFailed(true)}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <LibraryThumbnail asset={selectedAsset} />
                )}
              </div>

              {/* Flat hairline-divided metadata rows (zero nested boxes) */}
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 border-t border-[var(--bento-border)] pt-4 text-xs">
                {metadataRows.map((row) => (
                  <div key={row.heading} className="min-w-0">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--bento-subtle)]">
                      {row.heading}
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold truncate tabular-nums ${
                        row.heading === "Status"
                          ? statusToneClass(selectedAsset.status)
                          : "text-[var(--bento-text)]"
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--bento-border)] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {safeUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const shareUrl = selectedAsset.url.startsWith("/")
                          ? `${window.location.origin}${selectedAsset.url}`
                          : selectedAsset.url;
                        navigator.clipboard?.writeText(shareUrl).then(
                          () => onNotify("Link copied to clipboard.", "success"),
                          () => onNotify("Could not copy link.", "error")
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 min-h-[38px] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy link</span>
                    </button>
                  )}

                  {origReq && onOpenRequests && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAsset(null);
                        onOpenRequests();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] px-3 py-2 min-h-[38px] text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer transition-colors"
                    >
                      <span>Open requests</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleDownloadAsset(selectedAsset)}
                  className="bg-theme-accent inline-flex items-center gap-1.5 rounded-lg px-4 py-2 min-h-[38px] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download file</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
