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
  Sparkles,
  Type,
  XCircle,
} from "lucide-react";
import {
  ArtistPersonalBrandSystem,
  ArtistVisualIdentitySpec,
  CreativeIdentityRevisionEvent,
  CreativeIdentityStatus,
} from "../../types";
import {
  DirectionArtworkPreview,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  type VisualIdentityDirectionCatalogItem,
  type VisualIdentityPalette,
} from "./artworkCatalog";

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

type IllustratedStyleArchetype =
  | "comic"
  | "street_graffiti"
  | "cinematic_noir"
  | "afrofuturist"
  | "ligne_claire"
  | "minimal_vector";

function resolveStyleArchetype(
  directionId?: string,
  directionName?: string
): IllustratedStyleArchetype {
  const key = `${directionId || ""} ${directionName || ""}`.toLowerCase();
  if (/comic|cartoon|pop-surrealism|graphic-novel|hand-inked-comic/.test(key)) {
    return "comic";
  }
  if (/graffiti|street|rap-character|underground/.test(key)) {
    return "street_graffiti";
  }
  if (/noir|cinematic|mythology|monochrome|dark/.test(key)) {
    return "cinematic_noir";
  }
  if (/afrofuturist|psychedelic|surreal|fantasy|dreamlike/.test(key)) {
    return "afrofuturist";
  }
  if (/ligne-claire|panorama|clean-pen|realism|architectural/.test(key)) {
    return "ligne_claire";
  }
  return "minimal_vector";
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
  const dir: any = (spec as any).typographyDirection;
  if (dir && typeof dir === "object") {
    const display = String(dir.headingFont || dir.displayFont || dir.pairingName || "").trim();
    const body = String(dir.bodyFont || dir.secondary || "").trim();
    if (display || body) {
      return { display: display || "Editorial Display", body: body || "Plus Jakarta Sans" };
    }
  }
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

/**
 * Authentic vector background geometry tuned to the selected illustrated identity style.
 */
const StyleVectorBackdrop: React.FC<{
  archetype: IllustratedStyleArchetype;
  accentHex: string;
}> = ({ archetype, accentHex }) => {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      preserveAspectRatio="none"
      viewBox="0 0 1000 600"
      fill="none"
    >
      <defs>
        {/* Halftone dot pattern for comic/cartoon styles */}
        <pattern id="cred-halftone-dots" x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1.5" fill={accentHex} fillOpacity="0.14" />
        </pattern>
        {/* Diagonal crosshatch for street/ink styles */}
        <pattern id="cred-crosshatch" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="20" y2="20" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.08" />
        </pattern>
      </defs>

      {/* Baseline Outer Registration Border & Calibration Rulers */}
      <rect x="12" y="12" width="976" height="576" stroke="#FFFFFF" strokeWidth="0.75" strokeOpacity="0.15" />
      <line x1="12" y1="56" x2="988" y2="56" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.12" />

      {/* Corner Registration Target Crosshairs (┌ ┐ └ ┘) */}
      <g stroke={accentHex} strokeWidth="1.2" strokeOpacity="0.7">
        <path d="M6 24V6H24M976 6H994V24M6 576V594H24M976 594H994V576" />
      </g>

      {/* Style-Specific Vector Geometry */}
      {archetype === "comic" && (
        <g aria-hidden="true">
          <rect x="12" y="56" width="976" height="532" fill="url(#cred-halftone-dots)" />
          {/* Action perspective rays radiating from top-right */}
          <g stroke={accentHex} strokeWidth="0.8" strokeOpacity="0.25">
            <line x1="950" y1="80" x2="200" y2="600" />
            <line x1="950" y1="80" x2="420" y2="600" />
            <line x1="950" y1="80" x2="680" y2="600" />
            <line x1="950" y1="80" x2="0" y2="380" />
            <line x1="950" y1="80" x2="0" y2="220" />
          </g>
          {/* Comic panel angle cut */}
          <polygon points="900,56 988,56 988,144" fill={accentHex} fillOpacity="0.08" />
        </g>
      )}

      {archetype === "street_graffiti" && (
        <g aria-hidden="true">
          <rect x="12" y="56" width="976" height="532" fill="url(#cred-crosshatch)" />
          {/* 45-degree street stencil cuts & marker strokes */}
          <g stroke={accentHex} strokeWidth="1" strokeOpacity="0.32">
            <line x1="720" y1="56" x2="988" y2="324" />
            <line x1="760" y1="56" x2="988" y2="284" strokeDasharray="6 6" />
            <line x1="12" y1="460" x2="152" y2="600" />
          </g>
          <g stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.18">
            <rect x="780" y="90" width="160" height="90" strokeDasharray="3 4" />
            <circle cx="860" cy="135" r="28" />
          </g>
        </g>
      )}

      {archetype === "cinematic_noir" && (
        <g aria-hidden="true">
          {/* High-contrast chiaroscuro light beams */}
          <polygon points="12,56 420,56 988,600 580,600" fill="#FFFFFF" fillOpacity="0.03" />
          <polygon points="620,56 860,56 988,380 988,180" fill={accentHex} fillOpacity="0.05" />
          {/* Anamorphic widescreen 2.39:1 scope crosshairs */}
          <g stroke="#FFFFFF" strokeWidth="0.75" strokeOpacity="0.25">
            <line x1="880" y1="120" x2="960" y2="120" />
            <line x1="920" y1="80" x2="920" y2="160" />
            <circle cx="920" cy="120" r="18" strokeDasharray="4 4" />
          </g>
        </g>
      )}

      {archetype === "afrofuturist" && (
        <g aria-hidden="true">
          {/* Concentric planetary orbit vectors & radiant sonic wave */}
          <circle cx="860" cy="220" r="160" stroke={accentHex} strokeWidth="0.8" strokeOpacity="0.3" strokeDasharray="8 6" />
          <circle cx="860" cy="220" r="110" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.2" />
          <circle cx="860" cy="220" r="60" stroke={accentHex} strokeWidth="1" strokeOpacity="0.45" />
          {/* Wave line */}
          <path
            d="M50 360 Q 250 280, 450 360 T 850 360 T 988 360"
            stroke="#FFFFFF"
            strokeWidth="0.75"
            strokeOpacity="0.18"
            strokeDasharray="4 4"
          />
        </g>
      )}

      {archetype === "ligne_claire" && (
        <g aria-hidden="true">
          {/* Precision architectural draft grid */}
          <g stroke="#FFFFFF" strokeWidth="0.5" strokeOpacity="0.14">
            <line x1="300" y1="56" x2="300" y2="588" />
            <line x1="650" y1="56" x2="650" y2="588" />
            <line x1="12" y1="280" x2="988" y2="280" />
          </g>
          {/* Compass calibration arcs */}
          <path d="M 820 90 A 90 90 0 0 1 970 240" stroke={accentHex} strokeWidth="1" strokeOpacity="0.35" />
          <circle cx="820" cy="240" r="6" stroke={accentHex} strokeWidth="1.2" />
        </g>
      )}

      {archetype === "minimal_vector" && (
        <g aria-hidden="true">
          {/* Swiss precision lines & registration bullseye */}
          <circle cx="910" cy="130" r="48" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.18" />
          <circle cx="910" cy="130" r="24" stroke={accentHex} strokeWidth="0.9" strokeOpacity="0.4" />
          <line x1="910" y1="70" x2="910" y2="190" stroke="#FFFFFF" strokeWidth="0.5" strokeOpacity="0.2" />
          <line x1="850" y1="130" x2="970" y2="130" stroke="#FFFFFF" strokeWidth="0.5" strokeOpacity="0.2" />
        </g>
      )}
    </svg>
  );
};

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

  // Active identity specification: pending proposal takes review priority; otherwise approved identity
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
  const rawMotionIdentity = (visibleSpec as any)?.motionIdentity;
  const motionIdentity =
    typeof rawMotionIdentity === "string"
      ? rawMotionIdentity
      : rawMotionIdentity && typeof rawMotionIdentity === "object"
      ? [rawMotionIdentity.character || rawMotionIdentity.feel, rawMotionIdentity.transitionStyle || rawMotionIdentity.motionLanguage]
          .filter(Boolean)
          .join(" — ")
      : "";
  const versionLabel =
    visibleSpec?.versionNumber != null ? `v${visibleSpec.versionNumber}` : "";

  // Match active direction against illustrated catalog
  const matchedDirection: VisualIdentityDirectionCatalogItem | null = useMemo(() => {
    if (!visibleSpec) return null;
    const dirId = (visibleSpec as any).visualDirectionId;
    if (dirId) {
      const found = ILLUSTRATED_IDENTITY_DIRECTIONS.find((d) => d.id === dirId);
      if (found) return found;
    }
    const nameLower = (visibleSpec.directionName || "").toLowerCase();
    return (
      ILLUSTRATED_IDENTITY_DIRECTIONS.find(
        (d) =>
          d.id.toLowerCase() === nameLower ||
          d.name.toLowerCase() === nameLower ||
          nameLower.includes(d.name.toLowerCase()) ||
          nameLower.includes(d.id.toLowerCase())
      ) || null
    );
  }, [visibleSpec]);

  const archetype: IllustratedStyleArchetype = useMemo(
    () =>
      resolveStyleArchetype(
        (visibleSpec as any)?.visualDirectionId || matchedDirection?.id,
        directionName || matchedDirection?.name
      ),
    [visibleSpec, matchedDirection, directionName]
  );

  const accentHex =
    paletteSwatches.find((s) => s.role.toLowerCase() === "accent")?.hex ||
    paletteSwatches[0]?.hex ||
    "#FF1E1E";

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
      {/* ===================================================================== */}
      {/* BESPOKE ILLUSTRATED VECTOR ARTIST IDENTITY CREDENTIAL                */}
      {/* ===================================================================== */}
      {showIdentityView && (
        <section
          aria-label="Artist Identity Credential"
          className="relative overflow-hidden rounded-2xl border border-white/[0.14] bg-[#070709] text-white shadow-xl"
        >
          {/* Dynamic Illustrated Vector Linework Backdrop */}
          <StyleVectorBackdrop archetype={archetype} accentHex={accentHex} />

          <div className="relative z-10 p-4 sm:p-7 space-y-6">
            {/* 1. Official Header & Serial Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] pb-3.5">
              <div className="flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                <span className="text-[#FF1E1E] font-bold">KEEDOHUB</span>
                <span aria-hidden="true" className="text-zinc-600">/</span>
                <span className="text-zinc-200 font-bold">Artist Identity Credential</span>
                {versionLabel && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-bold tabular-nums text-white">
                      {versionLabel}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5 text-xs">
                <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] ${statusColorClass}`}>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      creativeIdentityStatus === "approved"
                        ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                        : "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"
                    }`}
                  />
                  <span>{hasPendingProposal ? "PROPOSAL · PENDING APPROVAL" : statusMeta.label}</span>
                </span>
                <span aria-hidden="true" className="text-zinc-700">|</span>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">{serialId}</span>
              </div>
            </div>

            {/* 2. Hero Identity Block: Illustrated Portrait Frame + Direct Artist Explanation */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-center">
              {/* Illustrated Portrait Frame with Vector Brackets */}
              <div className="md:col-span-3 flex justify-center md:justify-start">
                <div className="relative p-1 rounded-2xl border border-white/20 bg-[#0C0C0E] shadow-lg">
                  {/* Outer vector bracket accents */}
                  <span className="pointer-events-none absolute -top-1 -left-1 h-3 w-3 border-t-2 border-l-2 border-[#FF1E1E]" />
                  <span className="pointer-events-none absolute -top-1 -right-1 h-3 w-3 border-t-2 border-r-2 border-[#FF1E1E]" />
                  <span className="pointer-events-none absolute -bottom-1 -left-1 h-3 w-3 border-b-2 border-l-2 border-[#FF1E1E]" />
                  <span className="pointer-events-none absolute -bottom-1 -right-1 h-3 w-3 border-b-2 border-r-2 border-[#FF1E1E]" />

                  <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-xl overflow-hidden bg-black flex items-center justify-center">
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
                    {/* Corner badge tag */}
                    <div className="absolute bottom-1.5 inset-x-1.5 bg-black/85 backdrop-blur-sm border border-white/10 px-2 py-0.5 text-center font-mono text-[8.5px] uppercase tracking-wider text-zinc-300 truncate">
                      {displayName}
                    </div>
                  </div>
                </div>
              </div>

              {/* Direct Explanation to the Artist */}
              <div className="md:col-span-9 space-y-3 text-center md:text-left min-w-0">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {isOfficial
                        ? "YOUR OFFICIAL VISUAL IDENTITY"
                        : hasPendingProposal
                        ? "PROPOSED VISUAL IDENTITY DIRECTION"
                        : "ARTIST CREATIVE IDENTITY"}
                    </span>
                  </div>

                  <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl font-extrabold tracking-tight text-white truncate">
                    {displayName}
                  </h1>

                  <p className="font-mono text-xs text-zinc-400 tabular-nums">
                    {[
                      primaryGenre || "Genre unset",
                      ...secondaryGenres.slice(0, 2),
                      location || "Location unset",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                {/* Plain, direct explanation to the artist without lecturing on color theory */}
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
                  {isOfficial ? (
                    <>
                      <strong className="text-white font-semibold">This is your visual identity.</strong> Everything
                      released in your name—cover artwork, Spotify Canvas loops, social rollout suites, and press
                      materials—is designed in this illustrated visual world.
                    </>
                  ) : hasPendingProposal ? (
                    <>
                      <strong className="text-amber-200 font-semibold">This is your proposed visual identity.</strong> KeedoHub
                      Studio crafted this direction from your sound and DNA. Review the illustrated style below and approve to make it official.
                    </>
                  ) : (
                    statusMeta.helper
                  )}
                </p>

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1">
                  {hasPendingProposal && onSelectSection && (
                    <button
                      type="button"
                      onClick={() => onSelectSection("approval")}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC1414] transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Review &amp; Approve Proposal</span>
                    </button>
                  )}

                  {!visibleSpec && onSubmitIdentityBrief && !brandBriefPendingReview && (
                    <button
                      type="button"
                      onClick={() => setShowRequestBox((v) => !v)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC1414] transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>Request Creative Identity</span>
                    </button>
                  )}

                  {brandBriefPendingReview && !hasPendingProposal && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-mono">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Request in review
                        {brandBriefSubmittedAt ? ` · ${formatIdentityDate(brandBriefSubmittedAt)}` : ""}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Optional lightweight creative note */}
            {showRequestBox && !visibleSpec && onSubmitIdentityBrief && (
              <div className="rounded-xl border border-white/15 bg-[#0C0C0E] p-4 space-y-3">
                <label className="block text-xs font-semibold text-zinc-200">
                  Optional visual notes or references for KeedoHub Studio
                </label>
                <textarea
                  rows={2}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="Share any preferred visual moods, references, or boundaries (optional)..."
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF1E1E]"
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
                    <span>{submittingBrief ? "Sending..." : "Submit to Studio"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* 3. CENTERPIECE: ILLUSTRATED VECTOR IDENTITY SPECIFICATION PLATE    */}
            {/* ================================================================= */}
            {visibleSpec && (
              <div className="border-t border-white/[0.1] pt-5 space-y-4">
                {/* Visual Direction Editorial Plate with Bespoke Illustrated Artwork */}
                <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0B0B0D] grid grid-cols-1 md:grid-cols-12">
                  {/* Illustrated Identity World Preview */}
                  <div className="md:col-span-4 relative border-b md:border-b-0 md:border-r border-white/10 bg-[#08080A] overflow-hidden min-h-[168px]">
                    <DirectionArtworkPreview
                      directionId={
                        matchedDirection?.id ||
                        (visibleSpec as any)?.illustratedDirectionId ||
                        "editorial-panorama-line-art"
                      }
                      swatches={
                        paletteSwatches.length >= 3
                          ? paletteSwatches.map((s) => s.hex)
                          : matchedDirection?.swatchHexes || ["#0B0B0D", "#FF1E1E", "#F1EEE7", "#94A3B8"]
                      }
                      title={directionName || matchedDirection?.name || "Studio Identity"}
                      artistName={displayName}
                      releaseTitle={displayName}
                      square={false}
                      catalogCode={matchedDirection?.familyLabel?.slice(0, 12) || "KH-ID"}
                    />
                  </div>

                  {/* Curated Editorial Direction Summary */}
                  <div className="md:col-span-8 p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#FF1E1E] font-bold">
                          {matchedDirection?.familyLabel || "EDITORIAL IDENTITY DIRECTION"}
                        </span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span className="font-mono text-[10px] uppercase text-zinc-400">
                          {isOfficial ? "Approved for Release Work" : "Pending Artist Sign-Off"}
                        </span>
                      </div>
                      <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-white tracking-tight">
                        {directionName || matchedDirection?.name || "Studio Visual Identity"}
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl leading-relaxed">
                        {visualLanguage ||
                          matchedDirection?.visualLanguage ||
                          "Curated visual world guiding covers, campaigns, press kits, and ongoing artist content."}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                      <div className="space-y-0.5">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 block">
                          Illustrated Craft
                        </span>
                        <span className="font-['Space_Grotesk'] text-xs font-semibold text-zinc-100">
                          {matchedDirection?.lineworkAndShading?.split(",")[0] || "Weighted Ink Contours"}
                        </span>
                      </div>
                      <div className="space-y-0.5 sm:text-right">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 block">
                          Edition Seal
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#FF1E1E] tabular-nums">
                          {versionLabel || "DRAFT"} · {serialId}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sleek 4-Column Vector Spec Ledger (Low text, high vector presence) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {/* SPEC 1: Colour System (swatches rendered as clean color blocks) */}
                  <div className="rounded-xl border border-white/15 bg-[#0C0C0E] p-3.5 flex flex-col justify-between gap-2.5 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                        Colour System
                      </span>
                      <Palette className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    </div>

                    {paletteSwatches.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-5 gap-1 rounded-md overflow-hidden border border-white/15 p-0.5 bg-black/50">
                          {paletteSwatches.map((sw) => (
                            <div
                              key={`${sw.role}-${sw.hex}`}
                              className="h-7 w-full rounded-xs transition-transform hover:scale-105"
                              style={{ backgroundColor: sw.hex }}
                              title={`${sw.role}: ${sw.hex}`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center justify-between font-mono text-[9px] text-zinc-400 tabular-nums">
                          <span className="truncate">{paletteSwatches[0]?.hex}</span>
                          <span className="truncate">{paletteSwatches[2]?.hex || paletteSwatches[1]?.hex}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500 font-mono">Palette calibrated per release.</p>
                    )}
                  </div>

                  {/* SPEC 2: Typography System (type specimen preview) */}
                  <div className="rounded-xl border border-white/15 bg-[#0C0C0E] p-3.5 flex flex-col justify-between gap-2 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                        Typography System
                      </span>
                      <Type className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-white truncate">
                        {typography?.display || "Space Grotesk"}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-400 truncate">
                        Body: {typography?.body || "Plus Jakarta Sans"}
                      </div>
                    </div>

                    <div className="font-mono text-[10px] text-zinc-500 tracking-widest pt-1 border-t border-white/10 truncate">
                      Aa Bb Gg 0-9
                    </div>
                  </div>

                  {/* SPEC 3: Motion Identity (vector loop cadence) */}
                  <div className="rounded-xl border border-white/15 bg-[#0C0C0E] p-3.5 flex flex-col justify-between gap-2 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                        Motion Identity
                      </span>
                      <Film className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white truncate">
                        {motionIdentity ? motionIdentity.split("—")[0].trim() : "Kinetic Vector Loop"}
                      </div>
                      <p className="text-[11px] text-zinc-400 line-clamp-2">
                        {motionIdentity || "Crisp editorial cuts & loop pacing for Spotify Canvas and teasers."}
                      </p>
                    </div>

                    <div className="font-mono text-[9px] text-[#FF1E1E] uppercase tracking-wider pt-1 border-t border-white/10">
                      1080×1920 CANVAS READY
                    </div>
                  </div>

                  {/* SPEC 4: Graphic Elements & Vector Framing */}
                  <div className="rounded-xl border border-white/15 bg-[#0C0C0E] p-3.5 flex flex-col justify-between gap-2 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                        Vector Linework
                      </span>
                      <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white truncate">
                        {matchedDirection?.lineworkAndShading?.split(",")[0] || "Heavy Ink Outlines"}
                      </div>
                      <p className="text-[11px] text-zinc-400 line-clamp-2">
                        {Array.isArray(graphicElements)
                          ? graphicElements.slice(0, 3).join(" · ")
                          : graphicElements || matchedDirection?.textureNotes || "Halftone dots, hairline framing & cel shading."}
                      </p>
                    </div>

                    <div className="font-mono text-[9px] text-zinc-500 uppercase tracking-wider pt-1 border-t border-white/10">
                      3000×3000 DSP VAULT
                    </div>
                  </div>
                </div>

                {/* Visual Reference Thumbnails */}
                {safeReferenceUrls.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase text-zinc-400 tracking-wider">
                      <span>{hasPendingProposal ? "Proposed Style References" : "Approved Style Specimens"}</span>
                      <span className="text-zinc-500 tabular-nums">{safeReferenceUrls.length} assets</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {safeReferenceUrls.slice(0, 4).map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="group relative aspect-square overflow-hidden rounded-lg border border-white/15 bg-black"
                        >
                          <img
                            src={url}
                            alt={`Visual identity reference ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <span className="absolute top-1.5 left-1.5 bg-black/80 px-1.5 py-0.5 font-mono text-[8px] font-bold text-white">
                            0{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* APPROVAL, LIKENESS CONSENT & VERSION GOVERNANCE                       */}
      {/* ===================================================================== */}
      {showApprovalView && (
        <section
          aria-label="Creative Identity Approval and Governance"
          className="bento-card p-4 sm:p-6 space-y-4 sm:space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                <ShieldCheck className="w-4 h-4 text-[#FF1E1E]" />
                <span>Creative Identity Approval &amp; Likeness Consent</span>
              </div>
              <p className="text-xs text-[var(--bento-muted)]">{statusMeta.helper}</p>
            </div>
            <span className={`text-xs font-bold uppercase tracking-wider ${statusColorClass}`}>
              {statusMeta.label}
            </span>
          </div>

          {/* Likeness Consent */}
          <label className="flex items-start gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 sm:p-4 cursor-pointer">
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC1414] transition-colors cursor-pointer disabled:opacity-50"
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{showRevisionInput ? "Submit Revision Notes" : "Request Revisions"}</span>
                </button>

                {showRevisionInput && (
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => onRespondCreativeIdentity("reject")}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-500/35 px-3.5 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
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
