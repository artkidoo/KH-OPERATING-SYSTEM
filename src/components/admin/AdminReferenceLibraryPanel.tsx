import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Eye,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  ARTWORK_REFERENCE_CATEGORIES,
  CANONICAL_VISUAL_FAMILIES,
  type ArtworkReferenceCategory,
  type CanonicalVisualFamilyId,
} from "../../data/canonicalArtworkRegistry";
import { UNIFIED_CREATIVE_IDENTITY_STYLES } from "../../utils/creativeIdentityScale";
import { type ImageVariant } from "../../utils/smartImage";

export interface AdminReferenceRecord {
  id: string;
  title: string;
  category: ArtworkReferenceCategory;
  imageRef: string;
  visualFamily: string;
  directionId: string;
  illustrationTechnique: string;
  lineworkCharacteristics: string;
  compositionCharacteristics: string;
  colorLanguage: string;
  textureAndRendering: string;
  characterTreatment: string;
  moodAndAtmosphere: string;
  suitableApplications: string[];
  tags: string[];
  approvalStatus: "pending" | "approved" | "archived";
  visibility: "admin_only" | "workspace_private" | "platform_shared";
  workspaceId: string | null;
  projectId: string | null;
  releaseId: string | null;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReferenceLibraryPanelProps {
  onNotify?: (message: string, type?: "success" | "error" | "info") => void;
}

const CATEGORY_META_MAP = ARTWORK_REFERENCE_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ArtworkReferenceCategory, (typeof ARTWORK_REFERENCE_CATEGORIES)[number]>
);

const CATEGORY_TONES: Record<ArtworkReferenceCategory, string> = {
  style_example: "border-sky-500/35 bg-sky-500/10 text-sky-300",
  approved_identity_artwork: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
  final_production_artwork: "border-amber-500/35 bg-amber-500/10 text-amber-200",
  reference_image: "border-white/20 bg-white/[0.06] text-white/80",
  generated_concept: "border-red-500/35 bg-red-500/10 text-red-300",
};

const VISIBILITY_LABELS: Record<AdminReferenceRecord["visibility"], string> = {
  platform_shared: "Platform Shared",
  workspace_private: "Workspace Private",
  admin_only: "Admin Only",
};

function getBrainEligibility(ref: AdminReferenceRecord): { eligible: boolean; reason: string } {
  if (ref.approvalStatus === "archived") {
    return { eligible: false, reason: "Archived — excluded from Brain retrieval" };
  }
  if (ref.approvalStatus !== "approved") {
    return { eligible: false, reason: "Pending review — requires approval before Brain use" };
  }
  if (ref.category === "generated_concept") {
    return { eligible: false, reason: "Unapproved concept draft category — excluded from Brain" };
  }
  if (ref.visibility === "admin_only") {
    return { eligible: false, reason: "Admin-only — not retrieved for artist workspaces" };
  }
  if (ref.visibility === "workspace_private") {
    return { eligible: true, reason: "Active for owning workspace only" };
  }
  return { eligible: true, reason: "Active for Brain retrieval (anti-copying enforced)" };
}

const AuthenticatedReferenceImage: React.FC<{
  imageRef: string;
  alt: string;
  className?: string;
  variant?: ImageVariant;
}> = ({ imageRef, alt, className = "w-full h-full object-cover", variant = "thumb" }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(variant === "full");
  const [src, setSrc] = useState<string>("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (variant === "full" || inView) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [variant, inView]);

  useEffect(() => {
    if (!inView) return;
    let active = true;
    setFailed(false);

    if (!imageRef) {
      setSrc("");
      return;
    }

    if (imageRef.startsWith("/api/admin/artwork-brain/references/media/")) {
      api.artistArtwork
        .fetchAuthorizedImageBlobUrl(imageRef, variant)
        .then((url) => {
          if (!active) return;
          setSrc(url);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    } else {
      setSrc(imageRef);
    }

    return () => {
      active = false;
    };
  }, [imageRef, variant, inView]);

  if (!imageRef || failed || !src) {
    return (
      <div
        ref={containerRef}
        className="w-full h-full flex flex-col items-center justify-center bg-[#08080B] text-white/35 gap-1.5 p-3 text-center"
      >
        <ImagePlus className="w-5 h-5" />
        <span className="text-[10px] font-mono uppercase tracking-wider">
          {failed ? "Preview Unavailable" : !inView && imageRef ? "Loading Preview" : imageRef ? "Loading Preview" : "No Image Attached"}
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full h-full">
      <img
        src={src}
        alt={alt}
        loading={variant === "full" ? "eager" : "lazy"}
        decoding="async"
        className={className}
        onError={() => setFailed(true)}
      />
    </div>
  );
};

interface DraftFormState {
  title: string;
  category: ArtworkReferenceCategory;
  visualFamily: CanonicalVisualFamilyId;
  directionId: string;
  imageRef: string;
  illustrationTechnique: string;
  lineworkCharacteristics: string;
  compositionCharacteristics: string;
  colorLanguage: string;
  textureAndRendering: string;
  characterTreatment: string;
  moodAndAtmosphere: string;
  suitableApplicationsText: string;
  tagsText: string;
  approvalStatus: "pending" | "approved" | "archived";
  visibility: "admin_only" | "workspace_private" | "platform_shared";
}

const EMPTY_DRAFT: DraftFormState = {
  title: "",
  category: "style_example",
  visualFamily: "graphic-novel",
  directionId: UNIFIED_CREATIVE_IDENTITY_STYLES[0]?.id || "narrative-hip-hop-comic",
  imageRef: "",
  illustrationTechnique: "",
  lineworkCharacteristics: "",
  compositionCharacteristics: "",
  colorLanguage: "",
  textureAndRendering: "",
  characterTreatment: "",
  moodAndAtmosphere: "",
  suitableApplicationsText: "Single Cover, Visual Identity",
  tagsText: "",
  approvalStatus: "pending",
  visibility: "platform_shared",
};

export const AdminReferenceLibraryPanel: React.FC<AdminReferenceLibraryPanelProps> = ({
  onNotify,
}) => {
  const [references, setReferences] = useState<AdminReferenceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageInfo, setStorageInfo] = useState<{
    mode: string;
    objectStorageConfigured: boolean;
    provider: string;
    prefix: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ArtworkReferenceCategory>("all");
  const [familyFilter, setFamilyFilter] = useState<"all" | CanonicalVisualFamilyId>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "archived">("all");
  const [eligibilityFilter, setEligibilityFilter] = useState<"all" | "eligible" | "excluded">("all");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftFormState>(EMPTY_DRAFT);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewRef, setPreviewRef] = useState<AdminReferenceRecord | null>(null);
  const [confirmDeleteRef, setConfirmDeleteRef] = useState<AdminReferenceRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadReferences = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminArtworkBrain.listReferences();
      setReferences(Array.isArray(res.references) ? (res.references as AdminReferenceRecord[]) : []);
      setStorageInfo(res.storage || null);
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to load artwork reference library", "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadReferences();
  }, [loadReferences]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return references.filter((ref) => {
      if (categoryFilter !== "all" && ref.category !== categoryFilter) return false;
      if (familyFilter !== "all" && ref.visualFamily !== familyFilter) return false;
      if (statusFilter !== "all" && ref.approvalStatus !== statusFilter) return false;
      const elig = getBrainEligibility(ref).eligible;
      if (eligibilityFilter === "eligible" && !elig) return false;
      if (eligibilityFilter === "excluded" && elig) return false;
      if (!q) return true;
      return [
        ref.title,
        ref.visualFamily,
        ref.directionId,
        ref.illustrationTechnique,
        ref.lineworkCharacteristics,
        ref.colorLanguage,
        ref.moodAndAtmosphere,
        ...(ref.tags || []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [references, search, categoryFilter, familyFilter, statusFilter, eligibilityFilter]);

  const summary = useMemo(() => {
    const eligible = references.filter((r) => getBrainEligibility(r).eligible).length;
    const pending = references.filter((r) => r.approvalStatus === "pending").length;
    const archived = references.filter((r) => r.approvalStatus === "archived").length;
    return { total: references.length, eligible, pending, archived };
  }, [references]);

  const openCreateModal = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setEditorOpen(true);
  };

  const openEditModal = (ref: AdminReferenceRecord) => {
    setEditingId(ref.id);
    setDraft({
      title: ref.title,
      category: ref.category,
      visualFamily: (ref.visualFamily as CanonicalVisualFamilyId) || "graphic-novel",
      directionId: ref.directionId || "narrative-hip-hop-comic",
      imageRef: ref.imageRef || "",
      illustrationTechnique: ref.illustrationTechnique || "",
      lineworkCharacteristics: ref.lineworkCharacteristics || "",
      compositionCharacteristics: ref.compositionCharacteristics || "",
      colorLanguage: ref.colorLanguage || "",
      textureAndRendering: ref.textureAndRendering || "",
      characterTreatment: ref.characterTreatment || "",
      moodAndAtmosphere: ref.moodAndAtmosphere || "",
      suitableApplicationsText: (ref.suitableApplications || []).join(", "),
      tagsText: (ref.tags || []).join(", "),
      approvalStatus: ref.approvalStatus,
      visibility: ref.visibility,
    });
    setEditorOpen(true);
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      onNotify?.("Only PNG, JPG, or WEBP reference images are supported (SVG blocked).", "error");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      onNotify?.("Reference image must be 8 MB or smaller.", "error");
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read selected file"));
        reader.readAsDataURL(file);
      });
      const res = await api.adminArtworkBrain.uploadReferenceImage({
        dataUrl,
        fileName: file.name,
      });
      setDraft((prev) => ({ ...prev, imageRef: res.imageRef }));
      onNotify?.(
        `Uploaded reference image via ${res.driver === "s3_compatible" ? "R2 object storage" : "private local fallback"}.`,
        "success"
      );
    } catch (err: any) {
      onNotify?.(err?.message || "Reference image upload failed", "error");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.title.trim().length < 2) {
      onNotify?.("Reference title must be at least 2 characters.", "error");
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      category: draft.category,
      visualFamily: draft.visualFamily,
      directionId: draft.directionId,
      imageRef: draft.imageRef.trim(),
      illustrationTechnique: draft.illustrationTechnique.trim(),
      lineworkCharacteristics: draft.lineworkCharacteristics.trim(),
      compositionCharacteristics: draft.compositionCharacteristics.trim(),
      colorLanguage: draft.colorLanguage.trim(),
      textureAndRendering: draft.textureAndRendering.trim(),
      characterTreatment: draft.characterTreatment.trim(),
      moodAndAtmosphere: draft.moodAndAtmosphere.trim(),
      suitableApplications: draft.suitableApplicationsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      tags: draft.tagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      approvalStatus: draft.approvalStatus,
      visibility: draft.visibility,
    };
    try {
      if (editingId) {
        await api.adminArtworkBrain.updateReference(editingId, payload);
        onNotify?.("Reference metadata updated.", "success");
      } else {
        await api.adminArtworkBrain.createReference(payload);
        onNotify?.("Reference added to Cover Art Brain library.", "success");
      }
      setEditorOpen(false);
      setEditingId(null);
      await loadReferences();
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to save reference", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (
    ref: AdminReferenceRecord,
    nextStatus: "approved" | "archived" | "pending"
  ) => {
    setBusyId(ref.id);
    try {
      await api.adminArtworkBrain.updateReference(ref.id, { approvalStatus: nextStatus });
      onNotify?.(
        nextStatus === "approved"
          ? `Approved "${ref.title}".`
          : nextStatus === "archived"
            ? `Archived "${ref.title}" (excluded from Brain retrieval).`
            : `Restored "${ref.title}" to pending review.`,
        "success"
      );
      await loadReferences();
      if (previewRef?.id === ref.id) {
        setPreviewRef({ ...previewRef, approvalStatus: nextStatus });
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to update reference status", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteRef) return;
    const ref = confirmDeleteRef;
    setBusyId(ref.id);
    try {
      await api.adminArtworkBrain.deleteReference(ref.id);
      onNotify?.(
        `Removed reference metadata "${ref.title}". Stored media objects are never deleted.`,
        "info"
      );
      if (previewRef?.id === ref.id) setPreviewRef(null);
      setConfirmDeleteRef(null);
      await loadReferences();
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to remove reference", "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Storage Summary */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              Structured Artwork Reference Knowledge · Anti-Copying Enforced
            </span>
          </div>
          <h3 className="text-lg font-semibold text-white">
            Cover Art Brain Reference Library
          </h3>
          <p className="text-xs text-white/55 max-w-2xl">
            Curate style examples, approved identity anchors, reference images, generated concepts, and final masters across the 5 canonical visual families. Uploads reuse the existing private {storageInfo?.objectStorageConfigured ? "R2 object storage" : "secure media storage"} pipeline ({storageInfo?.prefix || "artist_artwork_private/"}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadReferences()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Reference</span>
          </button>
        </div>
      </div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Records", value: summary.total, tone: "text-white" },
          { label: "Available to Brain", value: summary.eligible, tone: "text-emerald-300" },
          { label: "Pending Approval", value: summary.pending, tone: "text-amber-200" },
          { label: "Archived", value: summary.archived, tone: "text-white/60" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-white/[0.08] bg-[#111115] px-4 py-3"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-white/45">
              {stat.label}
            </div>
            <div className={`text-xl font-semibold tabular-nums mt-0.5 ${stat.tone}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-3.5 flex flex-col xl:flex-row xl:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, technique, linework, mood, or tag..."
            className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as any)}
            aria-label="Filter by reference category"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">All Categories</option>
            {ARTWORK_REFERENCE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={familyFilter}
            onChange={(e) => setFamilyFilter(e.target.value as any)}
            aria-label="Filter by visual family"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">All Visual Families</option>
            {CANONICAL_VISUAL_FAMILIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter by approval status"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={eligibilityFilter}
            onChange={(e) => setEligibilityFilter(e.target.value as any)}
            aria-label="Filter by Brain availability"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">Brain: All</option>
            <option value="eligible">Available to Brain</option>
            <option value="excluded">Excluded from Brain</option>
          </select>
        </div>
      </div>

      {/* Reference Grid */}
      {loading ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-12 text-center text-xs text-white/50 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
          <span>Loading structured reference library…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#111115] p-10 text-center space-y-2">
          <ImagePlus className="w-6 h-6 text-white/35 mx-auto" />
          <div className="text-sm font-semibold text-white">No artwork references match this filter</div>
          <p className="text-xs text-white/50 max-w-md mx-auto">
            Add curated style examples or approved identity anchors so the central Cover Art Brain can match technique and atmosphere deterministically without copying compositions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((ref) => {
            const elig = getBrainEligibility(ref);
            const family = CANONICAL_VISUAL_FAMILIES.find((f) => f.id === ref.visualFamily);
            const catMeta = CATEGORY_META_MAP[ref.category];
            const isBusy = busyId === ref.id;
            return (
              <div
                key={ref.id}
                className="rounded-2xl border border-white/[0.08] bg-[#111115] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setPreviewRef(ref)}
                    className="group relative block w-full aspect-square bg-[#08080B] overflow-hidden cursor-pointer border-b border-white/[0.07]"
                  >
                    <AuthenticatedReferenceImage imageRef={ref.imageRef} alt={ref.title} />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/45 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </span>
                    </div>
                  </button>

                  <div className="p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono uppercase">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-semibold ${
                          CATEGORY_TONES[ref.category] || CATEGORY_TONES.reference_image
                        }`}
                      >
                        {catMeta?.label || ref.category}
                      </span>
                      <span className="text-white/45">{family?.shortLabel || ref.visualFamily}</span>
                    </div>

                    <div className="space-y-0.5">
                      <h4 className="text-sm font-semibold text-white leading-snug line-clamp-1">
                        {ref.title}
                      </h4>
                      <div className="text-[11px] text-white/50 truncate">
                        {ref.illustrationTechnique || ref.lineworkCharacteristics || ref.directionId}
                      </div>
                    </div>

                    <div
                      className={`rounded-lg border px-2.5 py-1.5 text-[10px] leading-snug ${
                        elig.eligible
                          ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300"
                          : "border-white/10 bg-white/[0.03] text-white/55"
                      }`}
                    >
                      <div className="font-mono font-bold uppercase tracking-wide">
                        {elig.eligible ? "Available to Brain" : "Not Used by Brain"} ·{" "}
                        {ref.approvalStatus}
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        {elig.reason} · {VISIBILITY_LABELS[ref.visibility]}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    {ref.approvalStatus !== "approved" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStatus(ref, "approved")}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                        title="Approve reference"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Approve</span>
                      </button>
                    )}
                    {ref.approvalStatus !== "archived" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStatus(ref, "archived")}
                        className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-white/70 hover:text-white disabled:opacity-50 cursor-pointer"
                        title="Archive reference"
                      >
                        <Archive className="w-3 h-3" />
                        <span>Archive</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStatus(ref, "pending")}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                        title="Restore archived reference"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(ref)}
                      className="rounded-md border border-white/10 p-1.5 text-white/65 hover:text-white hover:border-white/25 cursor-pointer"
                      aria-label={`Edit ${ref.title}`}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteRef(ref)}
                      className="rounded-md border border-white/10 p-1.5 text-white/50 hover:text-red-300 hover:border-red-500/35 cursor-pointer"
                      aria-label={`Remove ${ref.title} metadata`}
                      title="Delete metadata record (archive recommended)"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Reference Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Edit artwork reference" : "Add artwork reference"}
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#111115] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                  Cover Art Brain · Reference Curation
                </div>
                <h3 className="text-base font-semibold text-white">
                  {editingId ? "Edit Artwork Reference" : "Add Artwork Reference"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-white/10 p-1.5 text-white/65 hover:text-white cursor-pointer"
                aria-label="Close reference editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Image Upload via Existing Private Pipeline */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-4 space-y-2">
                <div className="aspect-square rounded-xl border border-white/10 bg-[#08080B] overflow-hidden">
                  <AuthenticatedReferenceImage imageRef={draft.imageRef} alt={draft.title || "Reference preview"} />
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] px-3 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {uploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingImage ? "Uploading…" : "Upload PNG / JPG / WEBP"}</span>
                </button>
              </div>

              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Title *</span>
                  <input
                    required
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="e.g., Lagos Night Dip-Pen Crosshatch Benchmark"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none focus:border-white/30"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Category</span>
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value as ArtworkReferenceCategory })}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none"
                  >
                    {ARTWORK_REFERENCE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Visual Family</span>
                  <select
                    value={draft.visualFamily}
                    onChange={(e) => setDraft({ ...draft, visualFamily: e.target.value as CanonicalVisualFamilyId })}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none"
                  >
                    {CANONICAL_VISUAL_FAMILIES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Canonical Direction</span>
                  <select
                    value={draft.directionId}
                    onChange={(e) => setDraft({ ...draft, directionId: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none"
                  >
                    {UNIFIED_CREATIVE_IDENTITY_STYLES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Visibility</span>
                  <select
                    value={draft.visibility}
                    onChange={(e) => setDraft({ ...draft, visibility: e.target.value as any })}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="platform_shared">Platform Shared (Brain Eligible)</option>
                    <option value="admin_only">Admin Only (Excluded from Artists)</option>
                    <option value="workspace_private">Workspace Private</option>
                  </select>
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Approval Status</span>
                  <select
                    value={draft.approvalStatus}
                    onChange={(e) => setDraft({ ...draft, approvalStatus: e.target.value as any })}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="pending">Pending Review</option>
                    <option value="approved">Approved</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">Image URL / Internal Asset Path</span>
                  <input
                    type="text"
                    value={draft.imageRef}
                    onChange={(e) => setDraft({ ...draft, imageRef: e.target.value })}
                    placeholder="Upload above or paste an approved HTTPS / internal path"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white font-mono text-[11px] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-white/[0.07]">
              {(
                [
                  ["illustrationTechnique", "Illustration Technique", "e.g., Dip-pen crowquill + watercolor wash"],
                  ["lineworkCharacteristics", "Linework Characteristics", "e.g., Weighted black contours, tight hatching"],
                  ["compositionCharacteristics", "Composition Notes", "e.g., Low-angle hero, open upper title space"],
                  ["colorLanguage", "Color Language", "e.g., Obsidian night + sodium amber rim light"],
                  ["textureAndRendering", "Texture & Rendering", "e.g., Cold-press cotton tooth, matte ink bleed"],
                  ["characterTreatment", "Character Treatment", "e.g., Expressive posture, grounded proportions"],
                  ["moodAndAtmosphere", "Mood & Atmosphere", "e.g., Nocturnal, reflective, defiant"],
                  ["suitableApplicationsText", "Suitable Applications (comma-separated)", "Single Cover, Visual Identity"],
                ] as const
              ).map(([field, label, placeholder]) => (
                <label key={field} className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50">{label}</span>
                  <input
                    type="text"
                    value={draft[field]}
                    onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                    placeholder={placeholder}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none focus:border-white/30"
                  />
                </label>
              ))}

              <label className="sm:col-span-2 space-y-1">
                <span className="text-[10px] font-mono uppercase text-white/50">Tags (comma-separated)</span>
                <input
                  type="text"
                  value={draft.tagsText}
                  onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
                  placeholder="lagos, nocturnal, afrobeats, bristol, comic"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-white focus:outline-none focus:border-white/30"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/10">
              <p className="text-[11px] text-white/45">
                References guide artistic craft only; the Cover Art Brain never copies reference compositions.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/75 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingId ? "Save Changes" : "Create Reference"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Full Image & Metadata Preview Modal */}
      {previewRef && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewRef.title}
          onClick={() => setPreviewRef(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#111115] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                  {CATEGORY_META_MAP[previewRef.category]?.label || previewRef.category} · {previewRef.visualFamily}
                </div>
                <h3 className="text-lg font-semibold text-white">{previewRef.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRef(null)}
                className="rounded-lg border border-white/10 p-1.5 text-white/65 hover:text-white cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-6 rounded-xl border border-white/10 bg-[#08080B] overflow-hidden aspect-square">
                <AuthenticatedReferenceImage imageRef={previewRef.imageRef} alt={previewRef.title} variant="full" />
              </div>

              <div className="md:col-span-6 space-y-2.5 text-xs">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3">
                  <div className="font-mono text-[10px] uppercase font-bold text-emerald-300">
                    {getBrainEligibility(previewRef).eligible ? "Available to Cover Art Brain" : "Excluded from Cover Art Brain"}
                  </div>
                  <p className="text-white/75 mt-1">{getBrainEligibility(previewRef).reason}</p>
                  <p className="text-[10px] text-white/50 mt-1">
                    Anti-copying guardrail active: references inform technique, linework, color, and texture only.
                  </p>
                </div>

                {[
                  ["Canonical Direction", previewRef.directionId],
                  ["Illustration Technique", previewRef.illustrationTechnique],
                  ["Linework", previewRef.lineworkCharacteristics],
                  ["Composition", previewRef.compositionCharacteristics],
                  ["Color Language", previewRef.colorLanguage],
                  ["Texture & Rendering", previewRef.textureAndRendering],
                  ["Character Treatment", previewRef.characterTreatment],
                  ["Mood & Atmosphere", previewRef.moodAndAtmosphere],
                  ["Tags", (previewRef.tags || []).join(", ")],
                ]
                  .filter(([, val]) => Boolean(val))
                  .map(([label, val]) => (
                    <div key={label} className="rounded-lg border border-white/[0.07] bg-[#0B0B0E] px-3 py-2">
                      <div className="text-[10px] font-mono uppercase text-white/45">{label}</div>
                      <div className="text-white/85 mt-0.5">{val}</div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Metadata Deletion Confirmation Modal */}
      {confirmDeleteRef && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm removal of ${confirmDeleteRef.title}`}
          onClick={() => setConfirmDeleteRef(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-red-500/30 bg-[#111115] p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-red-300 font-bold">
                Permanent Metadata Removal
              </div>
              <h3 className="text-base font-semibold text-white">
                Remove &ldquo;{confirmDeleteRef.title}&rdquo;?
              </h3>
              <p className="text-xs text-white/65 leading-relaxed">
                Archiving is the recommended removal action because it keeps history intact while excluding this reference from Cover Art Brain retrieval. Removing permanently deletes only the metadata record; stored R2/private media objects are <strong className="text-white">never deleted</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setConfirmDeleteRef(null)}
                className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              {confirmDeleteRef.approvalStatus !== "archived" && (
                <button
                  type="button"
                  disabled={busyId === confirmDeleteRef.id}
                  onClick={() => {
                    const target = confirmDeleteRef;
                    setConfirmDeleteRef(null);
                    void handleQuickStatus(target, "archived");
                  }}
                  className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer disabled:opacity-50"
                >
                  Archive Instead
                </button>
              )}
              <button
                type="button"
                disabled={busyId === confirmDeleteRef.id}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {busyId === confirmDeleteRef.id ? "Removing…" : "Delete Metadata"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
