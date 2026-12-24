import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ImagePlus,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { api } from "../../services/api";

type IntelligenceOverview = Awaited<ReturnType<typeof api.creativeIntelligence.getOverview>>;
type IntelligenceJob = IntelligenceOverview["recentJobs"][number];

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

  const [releaseId, setReleaseId] = useState<string>("");
  const [releaseTitle, setReleaseTitle] = useState<string>("");
  const [moodOrTheme, setMoodOrTheme] = useState<string>("");
  const [directionId, setDirectionId] = useState<string>("");

  const [selectedPrompt, setSelectedPrompt] = useState<string>("");
  const [confirmCreditUsage, setConfirmCreditUsage] = useState(false);

  const [referenceDataUrl, setReferenceDataUrl] = useState<string | null>(null);
  const [referenceFileName, setReferenceFileName] = useState<string>("");
  const [useLikenessReference, setUseLikenessReference] = useState(false);
  const [likenessConsentGranted, setLikenessConsentGranted] = useState(false);

  const [generatingBrief, setGeneratingBrief] = useState(false);
  const [generatingConcept, setGeneratingConcept] = useState(false);
  const [approvingJobId, setApprovingJobId] = useState<string | null>(null);

  const [privatePreviewUrls, setPrivatePreviewUrls] = useState<Record<string, string>>({});
  const previewUrlsRef = useRef<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await api.creativeIntelligence.getOverview(workspaceId);
      setOverview(data);
      if (!directionId && data.directions?.[0]?.id) {
        setDirectionId(data.directions[0].id);
      }
      if (!releaseId && data.releases?.[0]) {
        setReleaseId(data.releases[0].id);
        setReleaseTitle((prev) => prev || data.releases[0].title);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || "Unable to load Music Cover Art Brain right now.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, directionId, releaseId]);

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
    const jobsWithAssets = overview.recentJobs.filter((j) => j.privateAsset?.previewUrl);
    for (const job of jobsWithAssets) {
      const key = job.id;
      if (previewUrlsRef.current[key]) continue;
      api.creativeIntelligence
        .fetchPrivateAssetBlobUrl(job.privateAsset!.previewUrl)
        .then((blobUrl) => {
          if (cancelled) {
            URL.revokeObjectURL(blobUrl);
            return;
          }
          previewUrlsRef.current[key] = blobUrl;
          setPrivatePreviewUrls((prev) => ({ ...prev, [key]: blobUrl }));
        })
        .catch(() => {
          // Leave unloaded preview state honest
        });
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
    if (file.size > 6 * 1024 * 1024) {
      onNotify("Reference image must be 6 MB or smaller.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setReferenceDataUrl(reader.result);
        setReferenceFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateBrief = async () => {
    if (!releaseTitle.trim()) {
      onNotify("Enter a release title before generating cover art concepts.", "error");
      return;
    }
    setGeneratingBrief(true);
    setErrorBanner(null);
    try {
      const res = await api.creativeIntelligence.createCoverBrief(workspaceId, {
        releaseId: releaseId || undefined,
        releaseTitle: releaseTitle.trim(),
        moodOrTheme: moodOrTheme.trim() || undefined,
        directionId: directionId || undefined,
      });
      onNotify("3 art-directed cover concepts generated. Review and approve below.", "success");
      const firstPrompt = res.job?.briefPayload?.concepts?.[0]?.promptPreview;
      if (firstPrompt) setSelectedPrompt(firstPrompt);
      await loadOverview();
    } catch (err: any) {
      const msg = err?.message || "Cover art brief generation failed.";
      setErrorBanner(msg);
      onNotify(msg, "error");
    } finally {
      setGeneratingBrief(false);
    }
  };

  const handleGenerateConcept = async () => {
    if (!releaseTitle.trim() || !selectedPrompt.trim()) {
      onNotify("Enter a release title and concept prompt first.", "error");
      return;
    }
    if (!confirmCreditUsage) {
      onNotify("Confirm credit usage before generating a private concept proof.", "error");
      return;
    }
    if (referenceDataUrl && useLikenessReference && !likenessConsentGranted) {
      onNotify("Grant likeness consent before using a personal artist photo reference.", "error");
      return;
    }
    setGeneratingConcept(true);
    setErrorBanner(null);
    try {
      await api.creativeIntelligence.generateCoverConcept(workspaceId, {
        releaseId: releaseId || undefined,
        releaseTitle: releaseTitle.trim(),
        prompt: selectedPrompt.trim(),
        directionId: directionId || undefined,
        aspectRatio: "1:1",
        confirmCreditUsage: true,
        referenceImageDataUrl: referenceDataUrl || undefined,
        useLikenessReference,
        likenessConsentGranted,
      });
      setConfirmCreditUsage(false);
      onNotify("Private concept proof saved. Inspect and explicitly approve before delivery.", "success");
      await loadOverview();
    } catch (err: any) {
      const msg = err?.message || "Concept proof generation failed.";
      setErrorBanner(msg);
      onNotify(msg, "error");
    } finally {
      setGeneratingConcept(false);
    }
  };

  const handleApproveJob = async (job: IntelligenceJob) => {
    setApprovingJobId(job.id);
    try {
      await api.creativeIntelligence.approveJob(workspaceId, job.id);
      onNotify("Approved for studio delivery.", "success");
      await loadOverview();
    } catch (err: any) {
      onNotify(err?.message || "Could not approve this item.", "error");
    } finally {
      setApprovingJobId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-8 flex items-center justify-center gap-3 text-xs text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading Music Cover Art Brain…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header / Quotas */}
      <div className="rounded-xl border border-white/[0.09] bg-[#0B0B0B] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Music Cover Art Brain · Creative Intelligence</span>
          </div>
          <h3 className="text-lg font-black text-white tracking-tight">
            Art-directed release concepts & private concept proofs
          </h3>
          <p className="text-xs text-[#F4EFE6]/65 max-w-2xl leading-relaxed">
            Grounded in your Artist DNA and active release metadata. Paid proof generation always requires explicit confirmation, stores privately, and waits for your approval before delivery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {overview && (
            <>
              <div className="rounded-lg border border-white/[0.08] bg-[#080808] px-3 py-2 text-right">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                  Briefs (30d)
                </div>
                <div className="text-sm font-black text-white tabular-nums">
                  {overview.quotas.briefs.used} / {overview.quotas.briefs.limit}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#080808] px-3 py-2 text-right">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                  Proofs (30d)
                </div>
                <div className="text-sm font-black text-white tabular-nums">
                  {overview.quotas.imageConcepts.used} / {overview.quotas.imageConcepts.limit}
                </div>
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Honest provider configuration notice */}
      {overview && !overview.capabilities.textBriefsConfigured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 flex items-start gap-3 text-xs text-amber-200/90">
          <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <span className="font-bold text-amber-100">AI generation is paused on this server.</span>{" "}
            Server-side provider credentials are not currently active. Requests return an honest unavailable notice without fabricating outputs or deducting quota.
          </div>
        </div>
      )}

      {errorBanner && (
        <div className="rounded-xl border border-[#FF1E1E]/40 bg-[#FF1E1E]/[0.08] px-4 py-3 text-xs text-red-100">
          {errorBanner}
        </div>
      )}

      {/* Brief Builder + Proof Generator */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Step 1: 3-Concept Art Direction Brief */}
        <div className="rounded-xl border border-white/[0.09] bg-[#0C0C0C] p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#F4EFE6]">
            <Palette className="w-4 h-4 text-[#FF1E1E]" />
            <span>1. Art Direction Brief (3 Concepts)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {overview && overview.releases.length > 0 && (
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-zinc-400">Link Release</span>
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
              <span className="text-[11px] font-bold text-zinc-400">Release Title</span>
              <input
                type="text"
                value={releaseTitle}
                onChange={(e) => setReleaseTitle(e.target.value)}
                placeholder="e.g. Midnight Signal"
                className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF1E1E] focus:outline-none"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-400">Visual Direction</span>
            <select
              value={directionId}
              onChange={(e) => setDirectionId(e.target.value)}
              className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white focus:border-[#FF1E1E] focus:outline-none"
            >
              {(overview?.directions || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} — {d.shortLabel}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-400">Mood, Story or Era Notes</span>
            <textarea
              value={moodOrTheme}
              onChange={(e) => setMoodOrTheme(e.target.value)}
              rows={3}
              placeholder="Rain-slicked midnight highway, editorial grain, warm paper contrast…"
              className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF1E1E] focus:outline-none resize-none"
            />
          </label>

          <button
            type="button"
            onClick={() => void handleCreateBrief()}
            disabled={generatingBrief}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF1E1E] px-4 py-2.5 text-xs font-black text-white hover:bg-[#e01919] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {generatingBrief ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{generatingBrief ? "Drafting 3 Concepts…" : "Generate 3 Art-Directed Concepts"}</span>
          </button>
        </div>

        {/* Step 2: Controlled Concept Proof Generation */}
        <div className="rounded-xl border border-white/[0.09] bg-[#0C0C0C] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#F4EFE6]">
              <ImagePlus className="w-4 h-4 text-[#FF1E1E]" />
              <span>2. Private Concept Proof (1:1)</span>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
              Est. ${overview?.capabilities.estimatedImageConceptCostUsd.toFixed(2) || "0.04"}
            </span>
          </div>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-400">Concept Prompt</span>
            <textarea
              value={selectedPrompt}
              onChange={(e) => setSelectedPrompt(e.target.value)}
              rows={3}
              placeholder="Select a concept below or describe your exact lighting, framing, and symbolism…"
              className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#FF1E1E] focus:outline-none resize-none"
            />
          </label>

          {/* Optional Reference Photo */}
          <div className="rounded-lg border border-white/[0.08] bg-[#080808] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-zinc-300">
                Optional Reference Photo (PNG/JPEG/WebP)
              </span>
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
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] px-2.5 py-1 text-[10px] font-bold text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>{referenceFileName ? "Replace" : "Attach"}</span>
              </button>
            </div>
            {referenceFileName && (
              <div className="space-y-1.5 text-[11px] text-zinc-400">
                <div className="truncate text-[#F4EFE6]/80">Attached: {referenceFileName}</div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useLikenessReference}
                    onChange={(e) => setUseLikenessReference(e.target.checked)}
                    className="accent-[#FF1E1E]"
                  />
                  <span>This photo depicts the artist&apos;s personal likeness</span>
                </label>
                {useLikenessReference && (
                  <label className="flex items-center gap-2 cursor-pointer text-amber-200/90">
                    <input
                      type="checkbox"
                      checked={likenessConsentGranted}
                      onChange={(e) => setLikenessConsentGranted(e.target.checked)}
                      className="accent-[#FF1E1E]"
                    />
                    <span>I confirm explicit artist consent to reference this likeness</span>
                  </label>
                )}
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-white/[0.08] bg-[#080808] p-3 cursor-pointer text-[11px] text-zinc-300">
            <input
              type="checkbox"
              checked={confirmCreditUsage}
              onChange={(e) => setConfirmCreditUsage(e.target.checked)}
              className="mt-0.5 accent-[#FF1E1E]"
            />
            <span>
              I confirm using 1 concept proof credit from my workspace quota. Outputs remain private until explicitly approved.
            </span>
          </label>

          <button
            type="button"
            onClick={() => void handleGenerateConcept()}
            disabled={generatingConcept || !confirmCreditUsage}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#FF1E1E] bg-[#FF1E1E]/15 px-4 py-2.5 text-xs font-black text-white hover:bg-[#FF1E1E] disabled:opacity-40 transition-colors cursor-pointer"
          >
            {generatingConcept ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>{generatingConcept ? "Generating Private Proof…" : "Generate Controlled Concept Proof"}</span>
          </button>
        </div>
      </div>

      {/* Recent Concepts & Proofs */}
      <div className="space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">
          Recent Concepts &amp; Private Proofs ({overview?.recentJobs.length || 0})
        </h4>
        {!overview || overview.recentJobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#0B0B0B] p-6 text-center text-xs text-zinc-500">
            No cover art concepts yet. Generate a 3-concept brief above to start your release visual direction.
          </div>
        ) : (
          <div className="space-y-3">
            {overview.recentJobs.map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-white">{job.title}</div>
                    <div className="text-[10px] text-zinc-500">
                      {job.status.toUpperCase()} ·{" "}
                      {job.approvalStatus === "approved" ? "Approved" : "Pending Approval"}
                    </div>
                  </div>
                  {job.status === "completed" && job.approvalStatus !== "approved" && (
                    <button
                      type="button"
                      onClick={() => void handleApproveJob(job)}
                      disabled={approvingJobId === job.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/90 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{approvingJobId === job.id ? "Approving…" : "Approve"}</span>
                    </button>
                  )}
                </div>

                {job.errorMessage && (
                  <div className="text-[11px] text-red-300/90 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    {job.errorMessage}
                  </div>
                )}

                {job.briefPayload && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {job.briefPayload.concepts.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-white/[0.08] bg-[#080808] p-3 space-y-2 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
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
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPrompt(c.promptPreview);
                            setDirectionId(c.directionId);
                            onNotify(`Loaded "${c.title}" into Concept Proof prompt.`, "info");
                          }}
                          className="w-full rounded-md border border-white/[0.12] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-bold text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                        >
                          Use Concept Prompt
                        </button>
                      </div>
                    ))}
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
                        Loading private preview…
                      </div>
                    )}
                    <div className="space-y-1 text-[11px] text-zinc-400">
                      <div className="font-bold text-zinc-200">
                        Private asset ({job.privateAsset.width}×{job.privateAsset.height})
                      </div>
                      <div>Storage: {job.privateAsset.storageDriver === "s3_compatible" ? "Cloudflare R2 (private)" : "Local private store"}</div>
                      <div className="text-[10px] text-zinc-500">
                        Only authenticated members of this workspace can access this proof.
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
