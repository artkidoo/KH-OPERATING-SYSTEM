import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Disc3,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Palette,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { api } from "../../services/api";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  ACTIVE_RELEASE_COVER_DIRECTIONS_META,
  DirectionSampleCover,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  type ArtworkTexturePreset,
} from "./artworkCatalog";

const ALL_ACTIVE_DIRECTION_META = [
  ...ILLUSTRATED_IDENTITY_DIRECTIONS,
  ...ACTIVE_RELEASE_COVER_DIRECTIONS_META,
];
const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;

const TEXTURE_OPTIONS: Array<{ id: ArtworkTexturePreset; label: string; spec: string }> = [
  { id: "bristol", label: "Bristol Tooth", spec: "Cold-press cotton board + nib crosshatch depth" },
  { id: "halftone", label: "Halftone Press", spec: "Offset Ben-Day ink dot screen" },
  { id: "risograph", label: "Risograph Press", spec: "Soy-ink plate offset + grainy poster dots" },
  { id: "vinyl_sleeve", label: "Vinyl Sleeve", spec: "Matte 12-inch jacket wear + spine crease" },
  { id: "film", label: "35mm Grain", spec: "Subtle analog silver halide grain" },
  { id: "clean", label: "Raw Line Ink", spec: "Clean unmasked vector contours" },
];

type IntelligenceOverview = Awaited<ReturnType<typeof api.creativeIntelligence.getOverview>>;
type IntelligenceJob = IntelligenceOverview["recentJobs"][number];

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  pending_approval: {
    label: "Awaiting Your Review",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  approved: {
    label: "Approved",
    className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  revision_requested: {
    label: "Revision Requested",
    className: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  },
  rejected: {
    label: "Rejected",
    className: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
};

export function CoverArtBrainPanel({
  workspaceId,
  onNotify,
}: {
  workspaceId: string;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const [overview, setOverview] = useState<IntelligenceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Artist Creative Brief Request form state
  const [releaseId, setReleaseId] = useState<string>("");
  const [releaseTitle, setReleaseTitle] = useState<string>("");
  const [moodOrTheme, setMoodOrTheme] = useState<string>("");
  const [directionId, setDirectionId] = useState<string>("");
  const [directionScopeFilter, setDirectionScopeFilter] = useState<"all" | "identity" | "release">("all");
  const [visualFamilyFilter, setVisualFamilyFilter] = useState<string>("all");
  const [texturePreset, setTexturePreset] = useState<ArtworkTexturePreset>("bristol");
  const [previewWithType, setPreviewWithType] = useState<boolean>(true);

  const { artistDNA } = useWorkspace();
  const savedDnaLikenessConsent = Boolean(artistDNA?.likenessConsentApproved);
  const [referenceDataUrl, setReferenceDataUrl] = useState<string | null>(null);
  const [referenceFileName, setReferenceFileName] = useState<string>("");
  const [useLikenessReference, setUseLikenessReference] = useState(false);
  // Never silently pre-approve likeness consent from general Artist DNA settings for a new cover art upload
  const [likenessConsentGranted, setLikenessConsentGranted] = useState(false);

  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [revisionNoteByJob, setRevisionNoteByJob] = useState<Record<string, string>>({});
  const [openRevisionJobId, setOpenRevisionJobId] = useState<string | null>(null);
  const [targetReleaseByJob, setTargetReleaseByJob] = useState<Record<string, string>>({});

  const [privatePreviewUrls, setPrivatePreviewUrls] = useState<Record<string, string>>({});
  const previewUrlsRef = useRef<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await api.creativeIntelligence.getOverview(workspaceId);
      setOverview(data);
      const firstDirId = data.directions?.[0]?.id;
      if (firstDirId) {
        setDirectionId((prev) => {
          if (prev && data.directions?.some((d) => d.id === prev)) return prev;
          return firstDirId;
        });
      }
      const firstRelease = data.releases?.[0];
      if (firstRelease) {
        setReleaseId((prev) => prev || firstRelease.id);
        setReleaseTitle((prev) => prev || firstRelease.title);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || "Unable to load Cover Art Studio right now.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      previewUrlsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!overview) return;
    let cancelled = false;
    const jobsWithAssets = overview.recentJobs.filter(
      (j) => j.privateAsset?.previewUrl || j.referenceAsset?.previewUrl
    );
    for (const job of jobsWithAssets) {
      const urlsToLoad: Array<{ cacheKey: string; url: string }> = [];
      if (job.privateAsset?.previewUrl) {
        urlsToLoad.push({ cacheKey: job.id, url: job.privateAsset.previewUrl });
      }
      if (job.referenceAsset?.previewUrl) {
        urlsToLoad.push({ cacheKey: `${job.id}::ref`, url: job.referenceAsset.previewUrl });
      }
      for (const item of urlsToLoad) {
        if (previewUrlsRef.current[item.cacheKey]) continue;
        api.creativeIntelligence
          .fetchPrivateAssetBlobUrl(item.url)
          .then((blobUrl) => {
            if (cancelled) {
              URL.revokeObjectURL(blobUrl);
              return;
            }
            previewUrlsRef.current[item.cacheKey] = blobUrl;
            setPrivatePreviewUrls((prev) => ({ ...prev, [item.cacheKey]: blobUrl }));
          })
          .catch(() => {
            // Keep honest fallback if asset preview cannot be decoded
          });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [overview]);

  const handleReleaseChange = (id: string) => {
    setReleaseId(id);
    const match = overview?.releases.find((r) => r.id === id);
    if (match) {
      setReleaseTitle(match.title);
    }
  };

  const handleReferenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      onNotify("Upload a PNG, JPEG, or WebP reference image (SVG is blocked).", "error");
      return;
    }
    if (file.size > MAX_REFERENCE_IMAGE_BYTES) {
      onNotify("Reference image must be 8 MB or smaller.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setReferenceDataUrl(reader.result);
        setReferenceFileName(file.name);
        // Require fresh explicit confirmation per uploaded reference file
        setLikenessConsentGranted(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseTitle.trim()) {
      onNotify("Enter a release title or select a release first.", "error");
      return;
    }
    if (referenceDataUrl && useLikenessReference && !likenessConsentGranted) {
      onNotify("Confirm likeness consent before attaching your reference photo.", "error");
      return;
    }
    setSubmittingRequest(true);
    setErrorBanner(null);
    const chosenTex = TEXTURE_OPTIONS.find((t) => t.id === texturePreset);
    const composedTheme = [
      moodOrTheme.trim(),
      chosenTex ? `Texture Finish: ${chosenTex.label} (${chosenTex.spec})` : "",
    ]
      .filter(Boolean)
      .join(" | ");
    try {
      await api.creativeIntelligence.submitRequest(workspaceId, {
        releaseId: releaseId || undefined,
        releaseTitle: releaseTitle.trim(),
        moodOrTheme: composedTheme || undefined,
        directionId: directionId || undefined,
        referenceImageDataUrl: referenceDataUrl || undefined,
        useLikenessReference,
        likenessConsentGranted,
      });
      setMoodOrTheme("");
      setReferenceDataUrl(null);
      setReferenceFileName("");
      setUseLikenessReference(false);
      setLikenessConsentGranted(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onNotify(
        "Cover art creative brief sent to KeedoHub Studio. You will be notified when concepts and artwork are ready for review.",
        "success"
      );
      await loadOverview();
    } catch (err: any) {
      const msg = err?.message || "Unable to submit cover art request.";
      setErrorBanner(msg);
      onNotify(msg, "error");
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleRespondToJob = async (
    job: IntelligenceJob,
    action: "approve" | "request_revision" | "reject"
  ) => {
    const note = (revisionNoteByJob[job.id] || "").trim();
    if (action === "request_revision" && !note) {
      onNotify("Add a short revision note so KeedoHub Studio knows what to refine.", "error");
      return;
    }
    setBusyJobId(job.id);
    try {
      await api.creativeIntelligence.respondToJob(workspaceId, job.id, {
        action,
        note: note || undefined,
      });
      setOpenRevisionJobId(null);
      onNotify(
        action === "approve"
          ? "Concept / cover proposal approved."
          : action === "request_revision"
          ? "Revision feedback sent to KeedoHub Studio."
          : "Proposal rejected.",
        action === "reject" ? "info" : "success"
      );
      await loadOverview();
    } catch (err: any) {
      onNotify(err?.message || "Could not submit your response.", "error");
    } finally {
      setBusyJobId(null);
    }
  };

  const handleSelectFinalCover = async (job: IntelligenceJob) => {
    const chosenReleaseId =
      targetReleaseByJob[job.id] || job.releaseId || overview?.releases?.[0]?.id || "";
    if (!chosenReleaseId) {
      onNotify("Create or select a release first before attaching a final cover.", "error");
      return;
    }
    setBusyJobId(job.id);
    try {
      const res = await api.creativeIntelligence.selectReleaseCover(workspaceId, job.id, {
        releaseId: chosenReleaseId,
        confirmApproval: job.approvalStatus !== "approved",
      });
      onNotify(
        `Approved 3000×3000 master cover attached to "${res.release?.title || "your release"}".`,
        "success"
      );
      await loadOverview();
    } catch (err: any) {
      onNotify(err?.message || "Could not attach selected cover to release.", "error");
    } finally {
      setBusyJobId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-8 flex items-center justify-center gap-3 text-xs text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading Cover Art Studio…</span>
      </div>
    );
  }

  const publishedProposals = (overview?.recentJobs || []).filter(
    (j) => j.serviceId !== "ci_cover_art_request"
  );
  const artistBriefRequests = (overview?.recentJobs || []).filter(
    (j) => j.serviceId === "ci_cover_art_request"
  );
  const availableCoverAssets = overview?.availableCoverAssets || [];

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="rounded-xl border border-white/[0.09] bg-[#0B0B0B] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Cover Art Studio · KeedoHub Creative Production</span>
          </div>
          <h3 className="text-lg font-black text-white tracking-tight">
            Commission cover briefs, review studio concepts &amp; approve final release art
          </h3>
          <p className="text-xs text-[#F4EFE6]/65 max-w-2xl leading-relaxed">
            KeedoHub&apos;s creative team produces cover-art concepts and 3000×3000 DSP-ready masters tailored to your Artist DNA. Submit a creative brief and optional consented photo references below, then approve or request revisions on published artwork proposals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {errorBanner && (
        <div className="rounded-xl border border-[#FF1E1E]/40 bg-[#FF1E1E]/[0.08] px-4 py-3 text-xs text-red-100">
          {errorBanner}
        </div>
      )}

      {/* Submit Cover Art Creative Brief + Reference Upload */}
      <form
        onSubmit={handleSubmitRequest}
        className="rounded-xl border border-white/[0.09] bg-[#0C0C0C] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#F4EFE6]">
            <Palette className="w-4 h-4 text-[#FF1E1E]" />
            <span>Submit Cover Art Creative Brief</span>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            Produced by KeedoHub Studio
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {overview && overview.releases.length > 0 && (
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-zinc-400">Target Release</span>
              <select
                value={releaseId}
                onChange={(e) => handleReleaseChange(e.target.value)}
                className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white focus:border-[#FF1E1E] focus:outline-none"
              >
                <option value="">Standalone Concept</option>
                {overview.releases.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-400">Release Title *</span>
            <input
              type="text"
              value={releaseTitle}
              onChange={(e) => setReleaseTitle(e.target.value)}
              placeholder="e.g. Midnight Signal"
              className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF1E1E] focus:outline-none"
            />
          </label>

          {(() => {
            const allDirections = overview?.directions || [];
            const identityCount = allDirections.filter(
              (d) => (d.directionType || d.surface || "identity") !== "release"
            ).length;
            const releaseCount = allDirections.filter(
              (d) => (d.directionType || d.surface) === "release"
            ).length;
            const scopedDirections = allDirections.filter((d) => {
              const dtype = (d.directionType || d.surface) === "release" ? "release" : "identity";
              if (directionScopeFilter !== "all" && dtype !== directionScopeFilter) return false;
              return true;
            });
            const filteredDirections = scopedDirections.filter(
              (d) => visualFamilyFilter === "all" || d.visualFamily === visualFamilyFilter
            );
            const activeDir =
              filteredDirections.find((d) => d.id === directionId) ||
              allDirections.find((d) => d.id === directionId) ||
              filteredDirections[0] ||
              allDirections[0];
            const activeMeta = ALL_ACTIVE_DIRECTION_META.find((m) => m.id === activeDir?.id);
            const activeTexture = TEXTURE_OPTIONS.find((t) => t.id === texturePreset);
            const activeDirType =
              (activeDir?.directionType || activeDir?.surface) === "release"
                ? "release"
                : "identity";

            return (
              <div className="md:col-span-3 space-y-4">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold text-zinc-400">
                    Preferred Visual Direction ({filteredDirections.length} matching)
                  </span>
                  <select
                    value={
                      filteredDirections.some((d) => d.id === directionId)
                        ? directionId
                        : filteredDirections[0]?.id || directionId
                    }
                    onChange={(e) => setDirectionId(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white focus:border-[#FF1E1E] focus:outline-none"
                  >
                    {filteredDirections.map((d) => {
                      const dtype =
                        (d.directionType || d.surface) === "release"
                          ? "Release Cover"
                          : "Artist Identity";
                      return (
                        <option key={d.id} value={d.id}>
                          {d.label} · {dtype} ({d.visualFamilyName || d.shortLabel})
                        </option>
                      );
                    })}
                  </select>
                </label>

                <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mr-1">
                      Purpose:
                    </span>
                    {(
                      [
                        { id: "all" as const, label: `All Active (${allDirections.length})` },
                        { id: "identity" as const, label: `Artist Visual Identity (${identityCount})` },
                        { id: "release" as const, label: `Release Cover (${releaseCount})` },
                      ]
                    ).map((scopeOpt) => (
                      <button
                        key={scopeOpt.id}
                        type="button"
                        onClick={() => {
                          setDirectionScopeFilter(scopeOpt.id);
                          const nextPool = allDirections.filter((d) => {
                            const dtype =
                              (d.directionType || d.surface) === "release" ? "release" : "identity";
                            if (scopeOpt.id !== "all" && dtype !== scopeOpt.id) return false;
                            if (visualFamilyFilter !== "all" && d.visualFamily !== visualFamilyFilter) {
                              return false;
                            }
                            return true;
                          });
                          if (nextPool.length > 0 && !nextPool.some((d) => d.id === directionId)) {
                            setDirectionId(nextPool[0].id);
                          } else if (nextPool.length === 0) {
                            setVisualFamilyFilter("all");
                            const fallback = allDirections.find((d) => {
                              const dtype =
                                (d.directionType || d.surface) === "release" ? "release" : "identity";
                              return scopeOpt.id === "all" || dtype === scopeOpt.id;
                            });
                            if (fallback) setDirectionId(fallback.id);
                          }
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                          directionScopeFilter === scopeOpt.id
                            ? "bg-white text-black"
                            : "border border-white/[0.1] text-zinc-400 hover:text-white"
                        }`}
                      >
                        {scopeOpt.label}
                      </button>
                    ))}
                  </div>

                  {(overview?.visualFamilies || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mr-1">
                        Visual Family:
                      </span>
                      <button
                        type="button"
                        onClick={() => setVisualFamilyFilter("all")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                          visualFamilyFilter === "all"
                            ? "bg-[#FF1E1E] text-white"
                            : "border border-white/[0.1] text-zinc-400 hover:text-white"
                        }`}
                      >
                        All Families ({scopedDirections.length})
                      </button>
                      {(overview?.visualFamilies || []).map((fam) => {
                        const famCount = scopedDirections.filter(
                          (d) => d.visualFamily === fam.id
                        ).length;
                        return (
                          <button
                            key={fam.id}
                            type="button"
                            onClick={() => {
                              setVisualFamilyFilter(fam.id);
                              const firstInFam = scopedDirections.find(
                                (d) => d.visualFamily === fam.id
                              );
                              if (firstInFam) setDirectionId(firstInFam.id);
                            }}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                              visualFamilyFilter === fam.id
                                ? "bg-[#FF1E1E] text-white"
                                : "border border-white/[0.1] text-zinc-400 hover:text-white"
                            }`}
                          >
                            {fam.name} ({famCount})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Organized Active Art Direction Spotlight */}
                {activeDir && (
                  <div className="rounded-xl border border-white/[0.1] bg-[#08080B] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    <div className="lg:col-span-4 space-y-2.5 flex flex-col justify-between">
                      <div className="rounded-lg overflow-hidden border border-white/[0.12] shadow-lg">
                        <DirectionSampleCover
                          directionId={activeDir.id}
                          swatches={activeDir.paletteHint || []}
                          directionName={activeDir.label}
                          releaseTitle={releaseTitle.trim() || "SAMPLE"}
                          artistName={artistDNA?.stageName || artistDNA?.artistName || "Keedohub"}
                          typographyPairing={activeDir.typographyPairing}
                          showTypography={previewWithType}
                          sampleMode={activeDirType === "identity" ? "visual_identity" : "cover_art"}
                          texturePreset={texturePreset}
                          catalogCode="KH-BRAIN"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewWithType((v) => !v)}
                          className="rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-2.5 py-1 text-[10px] font-bold text-zinc-200 cursor-pointer"
                        >
                          {previewWithType ? "Clean Line-Art" : "Show Typography"}
                        </button>
                        <span className="text-[10px] font-mono text-zinc-500">
                          {activeDirType === "identity" ? "Visual Identity Spec" : "1:1 · 3000×3000 Target"}
                        </span>
                      </div>
                    </div>

                    <div className="lg:col-span-8 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.18em] font-bold">
                              <span className="text-[#FF1E1E]">
                                {activeDirType === "identity"
                                  ? "Artist Visual Identity Direction"
                                  : "Release Cover Direction"}
                              </span>
                              <span className="text-zinc-500">·</span>
                              <span className="text-zinc-300">
                                {activeDir.visualFamilyName || activeMeta?.familyLabel || activeDir.shortLabel}
                              </span>
                            </div>
                            <h4 className="text-base font-black text-white tracking-tight mt-0.5">
                              {activeDir.label}
                            </h4>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {(activeDir.paletteHint || []).slice(0, 4).map((hex) => (
                              <span
                                key={hex}
                                className="inline-flex items-center gap-1 rounded border border-white/[0.12] bg-black/40 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border border-white/25"
                                  style={{ backgroundColor: hex }}
                                />
                                {hex}
                              </span>
                            ))}
                          </div>
                        </div>

                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {activeMeta?.visualLanguage || activeDir.description || activeDir.lineworkNote}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.07] text-[11px]">
                          <div>
                            <span className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                              Linework &amp; Shading
                            </span>
                            <span className="text-zinc-200 leading-snug block mt-0.5">
                              {activeMeta?.lineworkAndShading || activeDir.lineworkNote}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                              Color &amp; Surface Spec
                            </span>
                            <span className="text-zinc-200 leading-snug block mt-0.5">
                              {activeMeta?.colorStrategy || "Aligned to Artist DNA swatches"} · {activeTexture?.spec}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Texture Finish Stack Selector */}
                      <div className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400 mr-1">
                            <Layers className="w-3 h-3 text-[#FF1E1E]" />
                            <span>Texture:</span>
                          </span>
                          {TEXTURE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setTexturePreset(opt.id)}
                              className={`rounded-md border px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                                texturePreset === opt.id
                                  ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-white"
                                  : "border-white/[0.1] bg-[#0B0B0E] text-zinc-400 hover:text-white"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <span className="text-[10px] text-zinc-500">
                          Paired with {activeDir.typographyPairing || "editorial"} typography
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Organized Direction Selector Grid */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-zinc-300">
                    Active Cover Art Brain Directions ({filteredDirections.length} of {allDirections.length})
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    15 Artist Visual Identity + 5 Release Cover directions across 5 visual families
                  </span>
                </div>
                {filteredDirections.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/[0.12] bg-[#080808] p-5 text-center text-xs text-zinc-400">
                    No active directions match this filter combination. Switch Purpose or Visual Family above.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {filteredDirections.map((d, idx) => {
                      const isSelected = d.id === activeDir?.id;
                      const isIdentity = (d.directionType || d.surface) !== "release";
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDirectionId(d.id)}
                          aria-pressed={isSelected}
                          className={`group text-left rounded-lg border p-2 transition-colors cursor-pointer space-y-1.5 ${
                            isSelected
                              ? "border-[#FF1E1E] bg-[#FF1E1E]/[0.08]"
                              : "border-white/[0.09] bg-[#080808] hover:border-white/[0.22]"
                          }`}
                        >
                          <div className="rounded overflow-hidden">
                            <DirectionSampleCover
                              directionId={d.id}
                              swatches={d.paletteHint || []}
                              directionName={d.label}
                              releaseTitle={releaseTitle.trim() || "SAMPLE"}
                              artistName={artistDNA?.stageName || artistDNA?.artistName || "Keedohub"}
                              typographyPairing={d.typographyPairing}
                              showTypography={previewWithType}
                              sampleMode={isIdentity ? "visual_identity" : "cover_art"}
                              texturePreset={texturePreset}
                              catalogCode={`KH-${String(idx + 1).padStart(2, "0")}`}
                            />
                          </div>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center justify-between gap-1 text-[9px] font-mono uppercase">
                              <span
                                className={
                                  isIdentity ? "text-amber-300 font-bold" : "text-sky-300 font-bold"
                                }
                              >
                                {isIdentity ? "Artist Identity" : "Release Cover"}
                              </span>
                              <span className="text-zinc-500 truncate">
                                {d.visualFamilyName || d.shortLabel}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-white truncate">{d.label}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-400">
            Mood, Story, Symbolism &amp; Creative References
          </span>
          <textarea
            value={moodOrTheme}
            onChange={(e) => setMoodOrTheme(e.target.value)}
            rows={3}
            placeholder="Share the story of the song, key imagery, lighting mood, or references for KeedoHub's design team…"
            className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF1E1E] focus:outline-none resize-none"
          />
        </label>

        {/* Optional Reference Photo with Likeness Consent */}
        <div className="rounded-lg border border-white/[0.08] bg-[#080808] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-zinc-200 block">
                Reference Photograph or Visual Inspiration (Optional · Max 8 MB · PNG/JPEG/WebP)
              </span>
              <span className="text-[10px] text-zinc-500">
                Stored privately in your workspace. Personal portraits always require your likeness consent.
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleReferenceFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/[0.06] cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{referenceFileName ? "Replace Photo" : "Upload Reference"}</span>
            </button>
          </div>

          {referenceFileName && (
            <div className="space-y-2 pt-1 border-t border-white/[0.07] text-[11px] text-zinc-300">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[#F4EFE6]/90">Attached: {referenceFileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setReferenceDataUrl(null);
                    setReferenceFileName("");
                    setUseLikenessReference(false);
                    setLikenessConsentGranted(false);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-[10px] text-zinc-400 hover:text-white underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useLikenessReference}
                  onChange={(e) => setUseLikenessReference(e.target.checked)}
                  className="accent-[#FF1E1E]"
                />
                <span>This reference depicts the artist&apos;s personal likeness</span>
              </label>
              {useLikenessReference && (
                <div className="space-y-1">
                  {savedDnaLikenessConsent && !likenessConsentGranted && (
                    <p className="text-[10px] text-zinc-400">
                      General likeness consent is on file in your Artist DNA, but uploading a personal photograph for cover art requires fresh explicit confirmation below.
                    </p>
                  )}
                  <label className="flex items-center gap-2 cursor-pointer text-amber-200">
                    <input
                      type="checkbox"
                      checked={likenessConsentGranted}
                      onChange={(e) => setLikenessConsentGranted(e.target.checked)}
                      className="accent-[#FF1E1E]"
                    />
                    <span>
                      I grant explicit consent for KeedoHub Studio to reference this specific photograph in this cover art brief
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submittingRequest}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF1E1E] px-5 py-2.5 text-xs font-black text-white hover:bg-[#e01919] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submittingRequest ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>{submittingRequest ? "Sending Creative Brief…" : "Submit Cover Art Brief to Studio"}</span>
        </button>
      </form>

      {/* Admin-Published Concepts & Artwork Proposals for Review */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-300">
            Studio Cover Concepts &amp; Artwork Proposals ({publishedProposals.length})
          </h4>
          {artistBriefRequests.length > 0 && (
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {artistBriefRequests.length} submitted {artistBriefRequests.length === 1 ? "brief" : "briefs"}
            </span>
          )}
        </div>

        {publishedProposals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#0B0B0B] p-6 text-center space-y-1.5">
            <p className="text-xs font-bold text-zinc-300">No published cover proposals yet</p>
            <p className="text-[11px] text-zinc-500 max-w-md mx-auto">
              Once you submit a cover art brief above, KeedoHub Studio will prepare concepts and high-resolution cover proofs here for your review and final selection.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {publishedProposals.map((job) => {
              const badge = STATUS_BADGE[job.approvalStatus] || STATUS_BADGE.pending_approval;
              const isBusy = busyJobId === job.id;
              const selectedRelId =
                targetReleaseByJob[job.id] || job.releaseId || overview?.releases?.[0]?.id || "";

              return (
                <div
                  key={job.id}
                  className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-white">{job.title}</span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">
                        {job.serviceId === "ci_cover_art_brief"
                          ? "Studio Concept Directions"
                          : "Cover Artwork Proof"}{" "}
                        · {new Date(job.updatedAt || job.createdAt).toLocaleDateString()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {job.status === "completed" && job.approvalStatus !== "approved" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRespondToJob(job, "approve")}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenRevisionJobId((prev) => (prev === job.id ? null : job.id))
                            }
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Request Revision</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRespondToJob(job, "reject")}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {openRevisionJobId === job.id && (
                    <div className="rounded-lg border border-sky-500/30 bg-sky-500/[0.06] p-3 space-y-2">
                      <label className="block text-[11px] font-bold text-sky-200">
                        Revision notes for KeedoHub Studio
                      </label>
                      <textarea
                        rows={2}
                        value={revisionNoteByJob[job.id] || ""}
                        onChange={(e) =>
                          setRevisionNoteByJob((prev) => ({ ...prev, [job.id]: e.target.value }))
                        }
                        placeholder="Describe color, typography, framing, or mood adjustments…"
                        className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-1.5 text-xs text-white"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenRevisionJobId(null)}
                          className="rounded-md px-2.5 py-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRespondToJob(job, "request_revision")}
                          className="rounded-md bg-sky-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-500 cursor-pointer disabled:opacity-50"
                        >
                          Send Revision Request
                        </button>
                      </div>
                    </div>
                  )}

                  {job.approvalNote && (
                    <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11px] text-zinc-300">
                      <span className="font-bold text-zinc-200">Note:</span> {job.approvalNote}
                    </div>
                  )}

                  {(job as any).qcReport && (
                    <div className="border-t border-white/[0.07] pt-2.5 text-[11px] text-zinc-400 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-200">
                          Quality Review: {((job as any).qcReport.overallStatus || "needs_review").replace(/_/g, " ")}
                        </span>
                        <span className="tabular-nums text-[10px] text-zinc-500">
                          {(job as any).qcReport.technicalSummary}
                        </span>
                      </div>
                      {Array.isArray((job as any).matchedReferences) && (job as any).matchedReferences.length > 0 && (
                        <div className="text-[10px] text-zinc-500">
                          Reference guidance: {(job as any).matchedReferences.map((r: any) => r.title).join(" · ")} (technique only, never copied)
                        </div>
                      )}
                    </div>
                  )}

                  {job.briefPayload && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-zinc-300 leading-relaxed">
                        {job.briefPayload.summary}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {job.briefPayload.concepts.map((c, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-white/[0.08] bg-[#080808] p-3 space-y-2"
                          >
                            <div className="text-xs font-black text-[#F4EFE6]">{c.title}</div>
                            <p className="text-[11px] text-zinc-400 leading-relaxed">{c.visualHook}</p>
                            <div className="flex items-center gap-1.5 pt-1">
                              {c.palette.map((hex, pIdx) => (
                                <span
                                  key={pIdx}
                                  className="w-4 h-4 rounded-sm border border-white/15"
                                  style={{ backgroundColor: hex }}
                                  title={hex}
                                />
                              ))}
                            </div>
                            <p className="text-[10px] text-zinc-500">{c.typographyPairing}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {job.privateAsset && (
                    <div className="flex flex-col sm:flex-row items-start gap-4 pt-1">
                      {privatePreviewUrls[job.id] ? (
                        <img
                          src={privatePreviewUrls[job.id]}
                          alt={job.title}
                          className="w-36 h-36 rounded-lg object-cover border border-white/[0.12] bg-[#080808]"
                        />
                      ) : (
                        <div className="w-36 h-36 rounded-lg border border-white/[0.1] bg-[#080808] flex items-center justify-center text-[10px] text-zinc-500">
                          Loading preview…
                        </div>
                      )}
                      <div className="space-y-2.5 flex-1 text-[11px] text-zinc-400">
                        <div className="font-bold text-zinc-200">
                          Studio Proof ({job.privateAsset.width}×{job.privateAsset.height})
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Select this approved artwork to generate and attach a 3000×3000 DSP-ready release cover.
                        </div>
                        {overview && overview.releases.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <select
                              value={selectedRelId}
                              onChange={(e) =>
                                setTargetReleaseByJob((prev) => ({
                                  ...prev,
                                  [job.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-white/[0.12] bg-[#080808] px-2.5 py-1.5 text-[11px] text-white"
                            >
                              {overview.releases.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={isBusy || job.approvalStatus === "rejected"}
                              onClick={() => void handleSelectFinalCover(job)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#e01919] disabled:opacity-40 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Select as Final Release Cover (3000×3000)</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submitted Artist Briefs */}
      {artistBriefRequests.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">
            Your Cover Art Brief Requests ({artistBriefRequests.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {artistBriefRequests.map((reqJob) => (
              <div
                key={reqJob.id}
                className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-lg border border-white/[0.1] bg-white/[0.03] flex items-center justify-center text-[#FF1E1E] shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{reqJob.title}</span>
                    <span className="text-[10px] font-mono text-amber-300 shrink-0">
                      With Studio
                    </span>
                  </div>
                  {reqJob.prompt && (
                    <p className="text-[11px] text-zinc-400 line-clamp-2">{reqJob.prompt}</p>
                  )}
                  <div className="flex items-center gap-3 text-[10px] text-zinc-500">
                    <span>{new Date(reqJob.createdAt).toLocaleDateString()}</span>
                    {reqJob.referenceAsset && <span>Consented reference attached</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing Approved Cover Vault */}
      {availableCoverAssets.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">
            Approved Cover Vault ({availableCoverAssets.length})
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {availableCoverAssets.slice(0, 8).map((asset) => (
              <div
                key={asset.id}
                className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] overflow-hidden"
              >
                <div className="aspect-square bg-black/40 relative">
                  <img
                    src={asset.url}
                    alt={asset.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 flex items-center gap-1.5 text-[11px] text-zinc-200 font-semibold truncate">
                  <Disc3 className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
                  <span className="truncate">{asset.name}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
