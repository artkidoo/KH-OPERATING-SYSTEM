import React, { useCallback, useEffect, useState } from "react";
import { Check, Clapperboard, FileText, Film, Link2, Sparkles } from "lucide-react";
import { api } from "../../services/api";

interface MotionLyricsBrainPanelProps {
  workspaceId: string;
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
}

const STAGE_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  static_design: { label: "Static Design", cls: "border-white/15 text-white/70" },
  motion_concept: { label: "Motion Concept", cls: "border-amber-500/35 text-amber-300" },
  rendered_preview: { label: "Rendered Preview", cls: "border-sky-500/35 text-sky-300" },
  completed_video: { label: "Completed Video", cls: "border-emerald-500/35 text-emerald-300" },
};

export function MotionLyricsBrainPanel({ workspaceId, onNotify }: MotionLyricsBrainPanelProps) {
  const [tab, setTab] = useState<"motion" | "lyrics">("motion");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [motionIdentity, setMotionIdentity] = useState<any>(null);
  const [motionFormats, setMotionFormats] = useState<any[]>([]);
  const [lyricCapabilities, setLyricCapabilities] = useState<any[]>([]);
  const [motionBriefs, setMotionBriefs] = useState<any[]>([]);
  const [lyricPackages, setLyricPackages] = useState<any[]>([]);

  // Motion Brain form
  const [motionFormatId, setMotionFormatId] = useState("animated_artist_poster");
  const [motionTitle, setMotionTitle] = useState("");
  const [motionRatio, setMotionRatio] = useState<"9:16" | "1:1" | "4:5" | "16:9">("9:16");
  const [motionNotes, setMotionNotes] = useState("");

  // Lyrics Brain form
  const [lyricCapability, setLyricCapability] = useState("lyric_to_motion");
  const [lyricTitle, setLyricTitle] = useState("");
  const [rawLyrics, setRawLyrics] = useState("");
  const [lyricRatio, setLyricRatio] = useState<"9:16" | "1:1" | "4:5" | "16:9">("9:16");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.creativeIntelligence.getMotionLyricsOverview(workspaceId);
      setMotionIdentity(res.motionIdentity || null);
      setMotionFormats(res.motionFormats || []);
      setLyricCapabilities(res.lyricCapabilities || []);
      setMotionBriefs(res.motionBriefs || []);
      setLyricPackages(res.lyricPackages || []);
    } catch (err: any) {
      onNotify(err?.message || "Unable to load Motion & Lyrics Brain.", "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateMotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (motionTitle.trim().length < 2) {
      onNotify("Enter a short title for the motion concept.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await api.creativeIntelligence.createMotionConcept(workspaceId, {
        formatId: motionFormatId,
        title: motionTitle.trim(),
        aspectRatio: motionRatio,
        notes: motionNotes.trim(),
      });
      setMotionTitle("");
      setMotionNotes("");
      onNotify("Motion concept created (storyboard stage — no video rendered yet).", "success");
      await load();
    } catch (err: any) {
      onNotify(err?.message || "Failed to create motion concept.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateLyrics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lyricTitle.trim().length < 2) {
      onNotify("Enter a title for the lyric package.", "error");
      return;
    }
    if (!rawLyrics.trim()) {
      onNotify("Paste your lyrics first — Lyrics Brain never invents lyrics.", "error");
      return;
    }
    if (!rightsConfirmed) {
      onNotify("Confirm you hold rights/permission to use these lyrics.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.creativeIntelligence.createLyricPackage(workspaceId, {
        capability: lyricCapability,
        title: lyricTitle.trim(),
        rawLyrics,
        rightsConfirmed,
        aspectRatio: lyricRatio,
      });
      setLyricTitle("");
      setRawLyrics("");
      setRightsConfirmed(false);
      onNotify(
        res.linkedMotionRunId
          ? "Verbatim lyrics packaged and connected to a new Motion Brain concept."
          : "Verbatim lyrics packaged and awaiting your approval.",
        "success"
      );
      await load();
    } catch (err: any) {
      onNotify(err?.message || "Failed to package lyrics.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveLyrics = async (packageId: string) => {
    try {
      await api.creativeIntelligence.approveLyricPackage(workspaceId, packageId);
      onNotify("Lyric package approved.", "success");
      await load();
    } catch (err: any) {
      onNotify(err?.message || "Approval failed.", "error");
    }
  };

  const handleSendToWorkDesk = async (runId: string) => {
    try {
      const res = await api.creativeIntelligence.sendMotionOrLyricToWorkDesk(workspaceId, runId);
      onNotify(
        res.alreadySent
          ? "Already queued in Work Desk."
          : "Sent to Work Desk for KeedoHub production and review.",
        "success"
      );
      await load();
    } catch (err: any) {
      onNotify(err?.message || "Could not send to Work Desk.", "error");
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Approved Motion Identity */}
      <div className="rounded-xl border border-white/10 bg-[#0B0B0B] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
            Connected Creative Intelligence
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-[#F5F2EB]">
            Motion Brain &amp; Lyrics Brain
          </h3>
          <p className="text-xs text-white/60 max-w-2xl">
            {motionIdentity
              ? `Synced to: ${motionIdentity.directionName} · ${motionIdentity.motionCharacter}`
              : "Grounded in your approved Artist Visual Identity & Motion Identity."}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab("motion")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer border transition-colors ${
              tab === "motion"
                ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-[#F5F2EB]"
                : "border-white/15 bg-[#080808] text-white/65 hover:text-white"
            }`}
          >
            <Film className="w-3.5 h-3.5" /> Motion Brain ({motionBriefs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("lyrics")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer border transition-colors ${
              tab === "lyrics"
                ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-[#F5F2EB]"
                : "border-white/15 bg-[#080808] text-white/65 hover:text-white"
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Lyrics Brain ({lyricPackages.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-white/10 bg-[#0B0B0B] p-8 text-center text-xs text-white/50">
          Loading Motion &amp; Lyrics Brain…
        </div>
      ) : tab === "motion" ? (
        <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-4">
          <form
            onSubmit={handleCreateMotion}
            className="rounded-xl border border-white/10 bg-[#0B0B0B] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
              <Clapperboard className="w-4 h-4 text-[#FF1E1E]" />
              New Motion Concept
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Format</span>
              <select
                value={motionFormatId}
                onChange={(e) => setMotionFormatId(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              >
                {motionFormats.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Title</span>
              <input
                type="text"
                value={motionTitle}
                onChange={(e) => setMotionTitle(e.target.value)}
                placeholder="e.g. Lagos Live Session Teaser"
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Aspect Ratio</span>
              <select
                value={motionRatio}
                onChange={(e) => setMotionRatio(e.target.value as any)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              >
                <option value="9:16">9:16 (Vertical Reels / Shorts / Canvas)</option>
                <option value="4:5">4:5 (Feed Portrait)</option>
                <option value="1:1">1:1 (Square)</option>
                <option value="16:9">16:9 (Landscape / Stage)</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Direction Note (Optional)</span>
              <textarea
                rows={3}
                value={motionNotes}
                onChange={(e) => setMotionNotes(e.target.value)}
                placeholder="Mood, pacing, or key visual cue..."
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#FF1E1E] px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Preparing Concept…" : "Create Motion Concept"}
            </button>
            <p className="text-[11px] text-white/45">
              Output begins honestly at <span className="text-amber-300">Motion Concept</span> stage (storyboard &amp; pacing cues) before any preview rendering or final video approval.
            </p>
          </form>

          <div className="space-y-3">
            {motionBriefs.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0B0B0B] p-8 text-center text-xs text-white/50">
                No motion concepts yet. Create one directly or bridge verbatim lines from Lyrics Brain.
              </div>
            ) : (
              motionBriefs.map((item) => {
                const badge = STAGE_BADGE_MAP[item.outputStage] || STAGE_BADGE_MAP.motion_concept;
                const mb = item.motionBrief;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-[#0B0B0B] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-[#F5F2EB]">{mb?.title || item.title}</div>
                      <span className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-white/55 font-mono">
                      {mb?.formatLabel} · {mb?.aspectRatio} · {mb?.durationSec}s
                      {mb?.sourceLyricBriefId ? " · Linked from Lyrics Brain" : ""}
                    </div>
                    {Array.isArray(mb?.scenes) && mb.scenes.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-white/10">
                        {mb.scenes.slice(0, 4).map((sc: any) => (
                          <div key={sc.index} className="text-[11px] text-white/75 flex gap-2">
                            <span className="font-mono text-white/40 shrink-0">
                              {sc.startSec}s–{sc.endSec}s
                            </span>
                            <span className="min-w-0 truncate">
                              {sc.onScreenText ? `“${sc.onScreenText}” — ` : ""}
                              {sc.motionTreatment}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="pt-1">
                      {item.sentToWorkDeskRequestId ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                          <Check className="w-3 h-3" /> Sent to Work Desk
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSendToWorkDesk(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-[#F5F2EB] hover:bg-white/10 cursor-pointer"
                        >
                          Send to Work Desk
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-4">
          <form
            onSubmit={handleCreateLyrics}
            className="rounded-xl border border-white/10 bg-[#0B0B0B] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
              <Sparkles className="w-4 h-4 text-[#FF1E1E]" />
              Package Artist-Supplied Lyrics
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Workflow</span>
              <select
                value={lyricCapability}
                onChange={(e) => setLyricCapability(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              >
                {lyricCapabilities.map((cap) => (
                  <option key={cap.id} value={cap.id}>
                    {cap.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Song / Piece Title</span>
              <input
                type="text"
                value={lyricTitle}
                onChange={(e) => setLyricTitle(e.target.value)}
                placeholder="e.g. Midnight Signal"
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Artist-Supplied Lyrics (preserved verbatim)</span>
              <textarea
                rows={6}
                value={rawLyrics}
                onChange={(e) => setRawLyrics(e.target.value)}
                placeholder="Paste your exact lyrics here…"
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB] font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-white/60">Format Ratio</span>
              <select
                value={lyricRatio}
                onChange={(e) => setLyricRatio(e.target.value as any)}
                className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-[#F5F2EB]"
              >
                <option value="9:16">9:16 (Vertical Lyric Video / Story)</option>
                <option value="4:5">4:5 (Lyric Poster / Feed)</option>
                <option value="1:1">1:1 (Quote Graphic)</option>
                <option value="16:9">16:9 (Widescreen Lyric Video)</option>
              </select>
            </label>
            <label className="flex items-start gap-2 text-[11px] text-white/75 cursor-pointer">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#FF1E1E]"
              />
              <span>
                I confirm I hold rights or permission to use these lyrics. Nothing will be invented or published without my approval.
              </span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#FF1E1E] px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Packaging…" : "Package Verbatim Lyrics"}
            </button>
          </form>

          <div className="space-y-3">
            {lyricPackages.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0B0B0B] p-8 text-center text-xs text-white/50">
                No lyric packages yet. Lyrics Brain preserves your wording exactly and never invents lines.
              </div>
            ) : (
              lyricPackages.map((pkg) => {
                const data = pkg.lyricPackage;
                const approved = pkg.approvalStatus === "approved";
                return (
                  <div
                    key={pkg.id}
                    className="rounded-xl border border-white/10 bg-[#0B0B0B] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-[#F5F2EB]">{data?.title || pkg.title}</div>
                      <span
                        className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded border ${
                          approved
                            ? "border-emerald-500/35 text-emerald-300"
                            : "border-amber-500/35 text-amber-300"
                        }`}
                      >
                        {approved ? "Approved" : "Awaiting Approval"}
                      </span>
                    </div>
                    <div className="text-[11px] text-white/55 font-mono">
                      {data?.lineCount || 0} lines · {data?.wordCount || 0} words · Verbatim Preserved
                    </div>
                    {pkg.linkedMotionRunId && (
                      <button
                        type="button"
                        onClick={() => setTab("motion")}
                        className="inline-flex items-center gap-1.5 text-[11px] text-[#FF1E1E] hover:underline cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" /> View linked Motion Brain concept
                      </button>
                    )}
                    {Array.isArray(data?.quoteCandidates) && data.quoteCandidates.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-white/10">
                        {data.quoteCandidates.slice(0, 2).map((line: string, i: number) => (
                          <div key={i} className="text-xs text-white/80 italic">
                            “{line}”
                          </div>
                        ))}
                      </div>
                    )}
                    {!approved ? (
                      <button
                        type="button"
                        onClick={() => void handleApproveLyrics(pkg.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Approve Lyrics
                      </button>
                    ) : pkg.sentToWorkDeskRequestId ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                        <Check className="w-3 h-3" /> Sent to Work Desk
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendToWorkDesk(pkg.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-[#F5F2EB] hover:bg-white/10 cursor-pointer"
                      >
                        Send to Work Desk
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
