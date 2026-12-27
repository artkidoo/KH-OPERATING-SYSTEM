import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Film,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Palette,
  Send,
  ShieldCheck,
  Type,
  XCircle,
} from "lucide-react";
import {
  ArtistPersonalBrandSystem,
  ArtistVisualIdentitySpec,
  CreativeIdentityRevisionEvent,
  CreativeIdentityStatus,
} from "../../types";
import type { VisualIdentityPalette } from "./artworkCatalog";

export type { VisualIdentityPalette };

export interface ArtistVisualIdentityStudioProps {
  workspaceId: string;
  artistName: string;
  stageName: string;
  location: string;
  primaryGenre: string;
  secondaryGenres: string[];
  pressPhotoUrl: string;
  website: string;
  publicSlug: string;
  publicEnabled: boolean;
  preferredColours: VisualIdentityPalette;
  onChangePreferredColours?: (next: VisualIdentityPalette) => void;
  typographyHeading: string;
  typographyBody: string;
  typographyNotes: string;
  onChangeTypography?: (next: { heading: string; body: string; notes: string }) => void;
  personalBrand?: Required<{
    humanBeing: Required<NonNullable<ArtistPersonalBrandSystem["humanBeing"]>>;
    artist: Required<NonNullable<ArtistPersonalBrandSystem["artist"]>>;
    citizen: Required<NonNullable<ArtistPersonalBrandSystem["citizen"]>>;
  }>;
  onChangePersonalBrand?: (
    dimension: "humanBeing" | "artist" | "citizen",
    field: string,
    value: string
  ) => void;
  onSaveIdentityChanges: () => Promise<void> | void;
  brandBriefPendingReview?: boolean;
  brandBriefSubmittedAt?: string;
  submittingBrief?: boolean;
  onSubmitIdentityBrief?: (note?: string) => void;
  isSaving: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  lastSavedAt: string | null;
  creativeIdentityStatus: CreativeIdentityStatus;
  statusMeta: { label: string; helper: string };
  approvedVisualIdentity: ArtistVisualIdentitySpec | null;
  proposedVisualIdentity: ArtistVisualIdentitySpec | null;
  activeDisplayIdentity: ArtistVisualIdentitySpec | null;
  hasPendingProposal: boolean;
  artistIdentityFeedback: string;
  likenessConsentApproved: boolean;
  savingLikeness: boolean;
  onToggleLikenessConsent: (next: boolean) => void;
  respondingIdentity: boolean;
  identityFeedbackDraft: string;
  onChangeIdentityFeedbackDraft: (v: string) => void;
  showRevisionInput: boolean;
  onToggleRevisionInput: (next?: boolean) => void;
  onRespondCreativeIdentity: (action: "approve" | "request_changes" | "reject") => void;
  identityHistory: ArtistVisualIdentitySpec[];
  identityRevisionEvents: CreativeIdentityRevisionEvent[];
  safeReferenceUrls: string[];
  formatIdentityDate: (iso?: string) => string;
  onNavigateSection?: (sec: string) => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  displayMode?: "all" | "identity" | "approval";
  onSelectSection?: (sec: "profile" | "identity" | "approval") => void;
}

function computeArtistSerial(workspaceId: string, slug: string, location: string): string {
  const seed = `${workspaceId || "kh"}:${slug || "artist"}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = String((hash >>> 0) % 10000).padStart(4, "0");
  const locClean =
    location
      .replace(/[^a-zA-Z]/g, "")
      .toUpperCase()
      .slice(0, 3) || "GLB";
  return `KH-${num}-${locClean}`;
}

function getInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "AR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolvePaletteSwatches(spec: ArtistVisualIdentitySpec | null): Array<{ role: string; hex: string }> {
  if (!spec) return [];
  const palette: any = (spec as any).colorPalette || (spec as any).palette || {};
  const entries: Array<{ role: string; hex?: string }> = [
    { role: "Primary", hex: palette.primary || (spec as any).primaryColor },
    { role: "Secondary", hex: palette.secondary || (spec as any).secondaryColor },
    { role: "Accent", hex: palette.accent || (spec as any).accentColor },
    { role: "Surface", hex: palette.background || palette.canvas },
    { role: "Ink", hex: palette.text || palette.ink },
  ];
  return entries
    .filter((e): e is { role: string; hex: string } => typeof e.hex === "string" && /^#[0-9a-fA-F]{3,8}$/.test(e.hex.trim()))
    .map((e) => ({ role: e.role, hex: e.hex.trim().toUpperCase() }));
}

function resolveTypography(spec: ArtistVisualIdentitySpec | null): { display: string; body: string } | null {
  if (!spec) return null;
  const raw = (spec as any).typographyPairing || (spec as any).typography;
  if (typeof raw === "string" && raw.trim()) {
    const parts = raw.split(/[\/·+]/).map((p) => p.trim()).filter(Boolean);
    return {
      display: parts[0] || raw.trim(),
      body: parts[1] || "Plus Jakarta Sans",
    };
  }
  if (raw && typeof raw === "object") {
    const display = String(raw.display || raw.heading || raw.primary || "").trim();
    const body = String(raw.body || raw.secondary || "").trim();
    if (display || body) {
      return { display: display || "Editorial Display", body: body || "Plus Jakarta Sans" };
    }
  }
  return null;
}

export function ArtistVisualIdentityStudio({
  workspaceId,
  artistName,
  stageName,
  location,
  primaryGenre,
  secondaryGenres,
  pressPhotoUrl,
  publicSlug,
  creativeIdentityStatus,
  statusMeta,
  approvedVisualIdentity,
  proposedVisualIdentity,
  hasPendingProposal,
  artistIdentityFeedback,
  brandBriefPendingReview,
  brandBriefSubmittedAt,
  submittingBrief,
  onSubmitIdentityBrief,
  likenessConsentApproved,
  savingLikeness,
  onToggleLikenessConsent,
  respondingIdentity,
  identityFeedbackDraft,
  onChangeIdentityFeedbackDraft,
  showRevisionInput,
  onToggleRevisionInput,
  onRespondCreativeIdentity,
  identityHistory,
  identityRevisionEvents,
  safeReferenceUrls,
  formatIdentityDate,
  displayMode = "all",
  onSelectSection,
}: ArtistVisualIdentityStudioProps) {
  const [requestNote, setRequestNote] = useState("");
  const [showRequestBox, setShowRequestBox] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [portraitBroken, setPortraitBroken] = useState(false);

  const displayName = (stageName || artistName || "Artist").trim();
  const serialId = useMemo(
    () => computeArtistSerial(workspaceId, publicSlug || displayName, location),
    [workspaceId, publicSlug, displayName, location]
  );

  // Only show artist-approved identity as official; pending proposal is explicitly labelled as proposal.
  const officialIdentity =
    creativeIdentityStatus === "approved" && approvedVisualIdentity
      ? approvedVisualIdentity
      : null;
  const visibleSpec = hasPendingProposal ? proposedVisualIdentity : officialIdentity;
  const isOfficial = Boolean(officialIdentity && !hasPendingProposal);

  const paletteSwatches = useMemo(() => resolvePaletteSwatches(visibleSpec), [visibleSpec]);
  const typography = useMemo(() => resolveTypography(visibleSpec), [visibleSpec]);

  const directionName = visibleSpec?.directionName || "";
  const visualLanguage =
    visibleSpec?.directionSummary ||
    visibleSpec?.visualMood ||
    "";
  const graphicElements = visibleSpec?.graphicElements || "";
  const photographyDirection = visibleSpec?.photographyTreatment || "";
  const motionIdentity = (visibleSpec as any)?.motionIdentity || "";
  const versionLabel =
    visibleSpec?.versionNumber != null ? `v${visibleSpec.versionNumber}` : "";

  const statusColorClass =
    creativeIdentityStatus === "approved"
      ? "text-emerald-400"
      : creativeIdentityStatus === "pending_artist_approval"
      ? "text-amber-300"
      : creativeIdentityStatus === "changes_requested"
      ? "text-sky-300"
      : "text-[var(--bento-muted)]";

  const showIdentityView = displayMode === "all" || displayMode === "identity";
  const showApprovalView = displayMode === "all" || displayMode === "approval";

  return (
    <div className="space-y-6">
      {/* OFFICIAL VECTOR-STYLE ARTIST IDENTITY CREDENTIAL */}
      {showIdentityView && (
        <section
          aria-label="Artist Identity Credential"
          className="relative overflow-hidden rounded-2xl border border-white/[0.12] bg-[#080808] text-white"
        >
          {/* Subtle architectural vector background geometry */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
            preserveAspectRatio="none"
            viewBox="0 0 1200 540"
            fill="none"
          >
            <path d="M0 90H1200M0 450H1200" stroke="#FFFFFF" strokeWidth="0.75" strokeOpacity="0.35" />
            <path d="M360 0V540M840 0V540" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.22" />
            <circle cx="1090" cy="110" r="140" stroke="#FF1E1E" strokeWidth="0.9" strokeOpacity="0.55" />
            <circle cx="1090" cy="110" r="88" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.3" />
            <path d="M840 450L1090 110L1200 220" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.25" />
          </svg>

          <div className="relative z-10 p-5 sm:p-7 space-y-6">
            {/* Credential Top Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                <span className="text-[#FF1E1E] font-bold">KeedoHub</span>
                <span aria-hidden="true">·</span>
                <span>Artist Identity Credential</span>
                {versionLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-zinc-300">{versionLabel}</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className={`font-semibold ${statusColorClass}`}>
                  {hasPendingProposal ? "Proposal Awaiting Approval" : statusMeta.label}
                </span>
                <span aria-hidden="true" className="text-zinc-700">|</span>
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">{serialId}</span>
              </div>
            </div>

            {/* Credential Hero Split: Portrait + Core Identity */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-3 flex justify-center md:justify-start">
                <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-white/[0.14] bg-[#0C0C0C] flex items-center justify-center shrink-0">
                  {pressPhotoUrl && !portraitBroken ? (
                    <img
                      src={pressPhotoUrl}
                      alt={`${displayName} official artist portrait`}
                      referrerPolicy="no-referrer"
                      onError={() => setPortraitBroken(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-1 text-zinc-500">
                      <span className="font-['Space_Grotesk'] text-3xl font-bold tracking-tight text-white/80">
                        {getInitials(displayName)}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider">Portrait</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="md:col-span-9 space-y-3 text-center md:text-left min-w-0">
                <div className="space-y-1">
                  <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                    {displayName}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    {[
                      primaryGenre || "Genre unset",
                      ...secondaryGenres.slice(0, 2),
                      location || "Location unset",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
                  {isOfficial
                    ? "Your approved Creative Identity governs colour, typography, imagery, and motion direction across releases, press kits, and studio assets."
                    : hasPendingProposal
                    ? "A Creative Identity proposal from KeedoHub Studio is ready for your review. It does not become official until you approve it."
                    : statusMeta.helper}
                </p>

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1">
                  {hasPendingProposal && onSelectSection && (
                    <button
                      type="button"
                      onClick={() => onSelectSection("approval")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Review &amp; Approve Proposal</span>
                    </button>
                  )}

                  {!visibleSpec && onSubmitIdentityBrief && !brandBriefPendingReview && (
                    <button
                      type="button"
                      onClick={() => setShowRequestBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Request Creative Identity</span>
                    </button>
                  )}

                  {brandBriefPendingReview && !hasPendingProposal && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Request received
                        {brandBriefSubmittedAt ? ` · ${formatIdentityDate(brandBriefSubmittedAt)}` : ""}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Optional lightweight request note (no questionnaires, no 3D brand pillars) */}
            {showRequestBox && !visibleSpec && onSubmitIdentityBrief && (
              <div className="rounded-xl border border-white/[0.1] bg-[#0C0C0C] p-4 space-y-3">
                <label className="block text-xs font-semibold text-zinc-200">
                  Optional creative direction note for KeedoHub Studio
                </label>
                <textarea
                  rows={2}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="Share any references, mood, or visual boundaries (optional)..."
                  className="w-full rounded-lg border border-white/[0.12] bg-[#080808] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF1E1E]"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRequestBox(false)}
                    className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submittingBrief}
                    onClick={() => {
                      onSubmitIdentityBrief(requestNote.trim() || undefined);
                      setRequestNote("");
                      setShowRequestBox(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {submittingBrief ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{submittingBrief ? "Sending..." : "Send Request"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* CREDENTIAL SPECIFICATION GRID (Read-Only, Governed by Approved Direction) */}
            {visibleSpec ? (
              <div className="border-t border-white/[0.08] pt-5 space-y-5">
                {hasPendingProposal && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-2.5 text-xs text-amber-200">
                    Proposed direction awaiting your approval — not yet active as your official Artist Identity.
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Illustration / Visual Direction */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                      <Palette className="w-3.5 h-3.5 text-[#FF1E1E]" />
                      <span>Visual Direction</span>
                    </div>
                    <p className="text-sm font-semibold text-white">
                      {directionName || "Custom Studio Direction"}
                    </p>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {visualLanguage || "Curated by KeedoHub Studio from your sound and approved portrait."}
                    </p>
                  </div>

                  {/* Colour System (Read-Only) */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                      <span>Colour System</span>
                      <span className="font-mono text-[10px] text-zinc-500">Studio-governed</span>
                    </div>
                    {paletteSwatches.length > 0 ? (
                      <div className="grid grid-cols-5 gap-2">
                        {paletteSwatches.map((sw) => (
                          <div key={`${sw.role}-${sw.hex}`} className="space-y-1 min-w-0">
                            <div
                              className="h-8 w-full rounded-md border border-white/15"
                              style={{ backgroundColor: sw.hex }}
                              title={`${sw.role}: ${sw.hex}`}
                            />
                            <p className="truncate font-mono text-[9.5px] text-zinc-400">{sw.role}</p>
                            <p className="truncate font-mono text-[9px] text-zinc-500 tabular-nums">{sw.hex}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500">Defined with your published identity package.</p>
                    )}
                  </div>

                  {/* Typography System (Read-Only) */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                      <Type className="w-3.5 h-3.5 text-[#FF1E1E]" />
                      <span>Typography System</span>
                    </div>
                    <p className="text-sm font-semibold text-white">
                      {typography?.display || "Studio-selected Display"}
                    </p>
                    <p className="text-xs text-zinc-400">
                      Body: {typography?.body || "Plus Jakarta Sans"}
                    </p>
                  </div>

                  {/* Graphic Elements */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-1.5">
                    <div className="text-[11px] font-medium text-zinc-400">Graphic Elements</div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {Array.isArray(graphicElements)
                        ? graphicElements.join(" · ")
                        : graphicElements || "Hairline framing, editorial contrast, and disciplined spacing."}
                    </p>
                  </div>

                  {/* Photography Direction */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                      <ImageIcon className="w-3.5 h-3.5 text-[#FF1E1E]" />
                      <span>Photography Direction</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {photographyDirection || "Artist portrait photography remains strictly distinct from release cover artwork."}
                    </p>
                  </div>

                  {/* Motion Identity (Connected to Motion Brain) */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0B] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                      <Film className="w-3.5 h-3.5 text-[#FF1E1E]" />
                      <span>Motion Identity</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {motionIdentity || "Measured pacing and crisp editorial transitions shared across visualizers and teasers."}
                    </p>
                  </div>
                </div>

                {/* Approved / Proposed Reference Examples */}
                {safeReferenceUrls.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    <p className="text-[11px] font-medium text-zinc-400">
                      {hasPendingProposal ? "Proposed Visual References" : "Approved Visual Examples"}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {safeReferenceUrls.slice(0, 4).map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="aspect-square overflow-hidden rounded-xl border border-white/[0.1] bg-[#0C0C0C]"
                        >
                          <img
                            src={url}
                            alt={`Visual identity reference ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="border-t border-white/[0.08] pt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-white">01. You share your essentials</p>
                  <p className="text-zinc-400 leading-relaxed">
                    Stage name, bio, genres, and your official artist portrait live in Artist Profile.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-white">02. Studio crafts your direction</p>
                  <p className="text-zinc-400 leading-relaxed">
                    KeedoHub defines your illustration style, colour system, typography, photography, and motion rules.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-white">03. You review &amp; approve</p>
                  <p className="text-zinc-400 leading-relaxed">
                    Nothing becomes official until you explicitly approve it inside the Approval tab.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* APPROVAL, LIKENESS CONSENT & VERSION GOVERNANCE */}
      {showApprovalView && (
        <section
          aria-label="Creative Identity Approval and Governance"
          className="bento-card p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--bento-text)]">
                <ShieldCheck className="w-4 h-4 text-[#FF1E1E]" />
                <span>Creative Identity Approval &amp; Likeness Consent</span>
              </div>
              <p className="text-xs text-[var(--bento-muted)]">{statusMeta.helper}</p>
            </div>
            <span className={`text-xs font-semibold ${statusColorClass}`}>
              {statusMeta.label}
            </span>
          </div>

          {/* Likeness Consent */}
          <label className="flex items-start gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={likenessConsentApproved}
              disabled={savingLikeness}
              onChange={(e) => onToggleLikenessConsent(e.target.checked)}
              className="mt-0.5 rounded border-[var(--bento-border)]"
            />
            <span className="space-y-0.5 text-xs">
              <span className="block font-semibold text-[var(--bento-text)]">
                Authorize use of my uploaded artist portrait for KeedoHub Studio productions
              </span>
              <span className="block text-[var(--bento-muted)]">
                Uploading a portrait never grants public use automatically. You can revoke consent at any time.
              </span>
            </span>
          </label>

          {/* Pending Proposal Actions */}
          {hasPendingProposal ? (
            <div className="space-y-4 rounded-xl border border-amber-500/35 bg-amber-500/[0.05] p-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-amber-200">
                  Proposal Ready: {directionName || "Studio Creative Identity"}
                  {versionLabel ? ` · ${versionLabel}` : ""}
                </p>
                {visualLanguage && (
                  <p className="text-xs text-[var(--bento-muted)]">{visualLanguage}</p>
                )}
              </div>

              {showRevisionInput && (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={identityFeedbackDraft}
                    onChange={(e) => onChangeIdentityFeedbackDraft(e.target.value)}
                    placeholder="Describe the changes you would like KeedoHub Studio to make..."
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={respondingIdentity}
                  onClick={() => onRespondCreativeIdentity("approve")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {respondingIdentity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Approve Identity</span>
                </button>

                <button
                  type="button"
                  disabled={respondingIdentity}
                  onClick={() => {
                    if (!showRevisionInput) {
                      onToggleRevisionInput(true);
                    } else {
                      onRespondCreativeIdentity("request_changes");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{showRevisionInput ? "Submit Revision Notes" : "Request Revisions"}</span>
                </button>

                {showRevisionInput && (
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => onRespondCreativeIdentity("reject")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 px-3.5 py-2 text-xs font-semibold text-red-400 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Decline Proposal</span>
                  </button>
                )}
              </div>
            </div>
          ) : officialIdentity ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Active Approved Identity: {directionName || "Studio Creative Identity"}
                  {versionLabel ? ` · ${versionLabel}` : ""}
                </span>
              </span>
              {officialIdentity.approvedAt && (
                <span className="text-[var(--bento-muted)] tabular-nums">
                  Approved {formatIdentityDate(officialIdentity.approvedAt)}
                </span>
              )}
            </div>
          ) : null}

          {artistIdentityFeedback && (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-4 py-3 text-xs">
              <p className="font-semibold text-[var(--bento-text)] mb-1">Latest Artist Feedback</p>
              <p className="text-[var(--bento-muted)]">{artistIdentityFeedback}</p>
            </div>
          )}

          {/* Version History & Revision Log */}
          {(identityHistory.length > 0 || identityRevisionEvents.length > 0) && (
            <div className="border-t border-[var(--bento-border)] pt-4 space-y-3">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>
                  {showHistory ? "Hide" : "View"} Version History ({identityHistory.length}) &amp; Activity ({identityRevisionEvents.length})
                </span>
              </button>

              {showHistory && (
                <div className="space-y-3">
                  {identityHistory.length > 0 && (
                    <div className="space-y-2">
                      {identityHistory.map((item, idx) => (
                        <div
                          key={`${item.id || idx}-${item.versionNumber || idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[var(--bento-text)]">
                            {item.directionName || "Identity Version"}
                            {item.versionNumber != null ? ` · v${item.versionNumber}` : ""}
                          </span>
                          <span className="text-[var(--bento-muted)] tabular-nums">
                            {item.status || "archived"}
                            {item.approvedAt ? ` · ${formatIdentityDate(item.approvedAt)}` : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {identityRevisionEvents.length > 0 && (
                    <div className="space-y-1.5">
                      {identityRevisionEvents.slice(0, 10).map((ev, idx) => (
                        <div
                          key={`${ev.id || idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] py-1.5 text-[11px]"
                        >
                          <span className="text-[var(--bento-text)]">
                            {ev.event.replace(/_/g, " ")}
                            {ev.note ? ` — ${ev.note}` : ""}
                          </span>
                          <span className="text-[var(--bento-subtle)] tabular-nums">
                            {ev.at ? formatIdentityDate(ev.at) : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
