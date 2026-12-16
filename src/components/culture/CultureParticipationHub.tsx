import React, { useState } from "react";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Download,
  FileText,
  Flame,
  Send,
  ShieldCheck,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  CultureChallengeBrief,
  CultureResourceDrop,
  CultureSubmissionType,
} from "../../types";

const SUBMISSION_TYPES: Array<{ value: CultureSubmissionType; label: string; hint: string }> = [
  {
    value: "creative_challenge",
    label: "Creative Challenge Entry",
    hint: "Submit original artwork, direction studies, or visual links for active briefs.",
  },
  {
    value: "fix_this_brand",
    label: "Visual Identity & Rollout Clinic",
    hint: "Volunteer your artist project or release page for a public positioning & Artist DNA diagnosis.",
  },
  {
    value: "feature_nomination",
    label: "Next Up / Creator Nomination",
    hint: "Nominate an emerging independent artist, director, or studio executing high-craft work.",
  },
  {
    value: "resource_suggestion",
    label: "Creative Drop / Tool Request",
    hint: "Suggest a checklist, contract blueprint, or interactive calculator we should publish.",
  },
  {
    value: "editorial_pitch",
    label: "Editorial Essay Pitch",
    hint: "Pitch a documented case study or analytical breakdown to the KH editorial desk.",
  },
  {
    value: "opportunity_submission",
    label: "Opportunity Radar Tip",
    hint: "Share a verified grant, residency, sync brief, or creative fund with primary link.",
  },
];

interface CultureParticipationHubProps {
  challenges: CultureChallengeBrief[];
  drops: CultureResourceDrop[];
  savedDropIds: string[];
  onToggleSaveDrop: (dropId: string) => void;
  onDropDownloaded: (updatedDrop: CultureResourceDrop) => void;
  activeWorkspaceId?: string;
  userFullName?: string;
  userEmail?: string;
}

export const CultureParticipationHub: React.FC<CultureParticipationHubProps> = ({
  challenges,
  drops,
  savedDropIds,
  onToggleSaveDrop,
  onDropDownloaded,
  activeWorkspaceId,
  userFullName,
  userEmail,
}) => {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [submissionType, setSubmissionType] = useState<CultureSubmissionType>("creative_challenge");
  const [identityTrack, setIdentityTrack] = useState<"artist" | "all">("artist");
  const [challengeId, setChallengeId] = useState<string>("");
  const [submitterName, setSubmitterName] = useState(userFullName || "");
  const [submitterEmail, setSubmitterEmail] = useState(userEmail || "");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [consentOriginalRights, setConsentOriginalRights] = useState(false);
  const [consentPublishFeature, setConsentPublishFeature] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleDownloadDrop = async (drop: CultureResourceDrop) => {
    setDownloadingId(drop.id);
    try {
      const res = await api.publicContent.downloadCultureDrop(drop.id);
      onDropDownloaded(res.drop);
      const blob = new Blob([res.contentMarkdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename || `${drop.slug}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore error silently or keep fallback
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      await api.publicContent.submitCultureEntry({
        submissionType,
        identityTrack,
        submitterName,
        submitterEmail,
        title,
        summary,
        details: details || summary,
        externalUrl: externalUrl.trim() || undefined,
        challengeId: challengeId || undefined,
        workspaceId: activeWorkspaceId,
        consentOriginalRights,
        consentPublishFeature,
      });
      setSubmitFeedback({
        type: "success",
        text: "Submission received by KH / CULTURE Editorial Moderation. We review every entry manually before featuring.",
      });
      setTitle("");
      setSummary("");
      setDetails("");
      setExternalUrl("");
      setConsentOriginalRights(false);
      setConsentPublishFeature(false);
    } catch (err: any) {
      setSubmitFeedback({
        type: "error",
        text: err?.message || "Please verify all required fields and consent checks.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-12 text-left">
      {/* Creative Drops Section */}
      <section className="space-y-4">
        <div className="border-b border-[var(--bento-border)] pb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              Franchise · Creative Drop
            </div>
            <h2 className="font-['Space_Grotesk'] text-2xl font-bold text-[var(--bento-text)] mt-1">
              Downloadable Frameworks &amp; Blueprints
            </h2>
          </div>
          <span className="font-mono text-xs text-[var(--bento-muted)]">
            {drops.length} Verified Toolkits
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {drops.map((drop) => {
            const isSaved = savedDropIds.includes(drop.id);
            return (
              <div
                key={drop.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="text-[var(--accent-pill-text)] font-bold">
                      {drop.category} · {drop.track}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleSaveDrop(drop.id)}
                      aria-label={isSaved ? "Unsave drop" : "Save drop"}
                      className={`p-1 rounded cursor-pointer ${
                        isSaved ? "text-[var(--accent-pill-text)]" : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] leading-snug">
                    {drop.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{drop.summary}</p>

                  {drop.deliverableItems?.length > 0 && (
                    <ul className="space-y-1 pt-2 border-t border-[var(--bento-border)] text-[11px] text-[var(--bento-muted)]">
                      {drop.deliverableItems.slice(0, 4).map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <FileText className="w-3 h-3 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    {drop.downloadCount} downloads · {drop.format}
                  </span>
                  <button
                    type="button"
                    disabled={downloadingId === drop.id}
                    onClick={() => handleDownloadDrop(drop)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95 disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingId === drop.id ? "Preparing..." : "Download .md"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Creative Challenges + Fix This Brand + Community Submission Desk */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <Flame className="w-3.5 h-3.5" />
              <span>Open Community Briefs</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-2xl font-bold text-[var(--bento-text)] mt-1">
              Challenges &amp; Live Critiques
            </h2>
          </div>

          <div className="space-y-3">
            {challenges.map((ch) => (
              <div
                key={ch.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                  <span className="text-[var(--accent-pill-text)] font-bold">
                    {ch.franchiseId === "fix_this_brand"
                      ? "IDENTITY & VISUAL AUDIT"
                      : ch.franchiseId.replace(/_/g, " ")}
                  </span>
                  <span className="text-[var(--bento-muted)]">
                    Due {new Date(ch.deadlineAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  {ch.title}
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{ch.prompt}</p>
                {ch.criteria?.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-[var(--bento-muted)] border-t border-[var(--bento-border)] pt-2">
                    {ch.criteria.map((c, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="pt-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--bento-subtle)]">{ch.prizeNote}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmissionType(
                        ch.franchiseId === "fix_this_brand" ? "fix_this_brand" : "creative_challenge"
                      );
                      setChallengeId(ch.id);
                    }}
                    className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer shrink-0"
                  >
                    <span>Respond to Brief</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Unified Submission Desk (6 formats) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4"
        >
          <div className="border-b border-[var(--bento-border)] pb-3 space-y-1">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              Community Submission Desk · All 6 Formats
            </div>
            <h3 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
              Submit Work, Visual Audit Requests, Pitches or Radar Tips
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                Submission Format
              </label>
              <select
                value={submissionType}
                onChange={(e) => setSubmissionType(e.target.value as CultureSubmissionType)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              >
                {SUBMISSION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                Focus Track
              </label>
              <select
                value={identityTrack}
                onChange={(e) => setIdentityTrack(e.target.value as "artist" | "all")}
                className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              >
                <option value="artist">Music Artists &amp; Releases</option>
                <option value="all">All Creative Intelligence</option>
              </select>
            </div>
          </div>

          <p className="text-[11px] text-[var(--bento-muted)]">
            {SUBMISSION_TYPES.find((t) => t.value === submissionType)?.hint}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                Your Name / Studio *
              </label>
              <input
                type="text"
                required
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
                placeholder="Name or alias"
                className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={submitterEmail}
                onChange={(e) => setSubmitterEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                Entry Title *
              </label>
              <input
                type="text"
                required
                minLength={4}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Project, nominee, or pitch headline"
                className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                Reference URL (https://)
              </label>
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
              Summary (10–500 chars) *
            </label>
            <input
              type="text"
              required
              minLength={10}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Concise overview for editorial review"
              className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1">
              Context, Credits &amp; Notes
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Full rationale, design decisions, or primary source verification links"
              className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--bento-border)] text-xs text-[var(--bento-muted)]">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentOriginalRights}
                onChange={(e) => setConsentOriginalRights(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm this submission is original work, verified public information, or properly credited, and I retain ownership of my IP. *
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentPublishFeature}
                onChange={(e) => setConsentPublishFeature(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Optional: I grant KeedoHub permission to feature or spotlight this approved entry inside KH / CULTURE and public showcase drafts.
              </span>
            </label>
          </div>

          {submitFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                submitFeedback.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                  : "border-red-500/40 bg-red-500/10 text-red-400"
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{submitFeedback.text}</span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs inline-flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? "Submitting to Desk..." : "Submit for Editorial Review"}</span>
          </button>
        </form>
      </section>
    </div>
  );
};
