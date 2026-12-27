import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  Eye,
  History,
  Layers,
  Loader2,
  MessageSquare,
  Music2,
  Palette,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  ArtistPersonalBrandSystem,
  ArtistVisualIdentitySpec,
  CreativeIdentityRevisionEvent,
  CreativeIdentityStatus,
} from "../../types";
import {
  DirectionSampleCover,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  deriveFontsFromPairing,
  derivePaletteFromStyle,
  isDefaultKeedoPalette,
  normalizeIdentityHex as normalizeHex,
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
  onChangeTypography: (next: { heading: string; body: string; notes: string }) => void;
  personalBrand: Required<{
    humanBeing: Required<NonNullable<ArtistPersonalBrandSystem["humanBeing"]>>;
    artist: Required<NonNullable<ArtistPersonalBrandSystem["artist"]>>;
    citizen: Required<NonNullable<ArtistPersonalBrandSystem["citizen"]>>;
  }>;
  onChangePersonalBrand: (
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

type BrandDimensionKey = "humanBeing" | "artist" | "citizen";

const ARCHETYPE_PRESETS = [
  "The Visionary",
  "The Storyteller",
  "The Rebel Poet",
  "The Alchemist",
  "The Griot",
  "The Architect",
];

function computeArtistSerial(workspaceId: string, slug: string, location: string): string {
  const seed = `${workspaceId || "kh"}:${slug || "artist"}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = String((hash >>> 0) % 10000).padStart(4, "0");
  const locClean = location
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

async function renderArtistIdCardPngDataUrl(params: {
  displayName: string;
  legalName: string;
  serialCode: string;
  genreLine: string;
  location: string;
  archetype: string;
  tagline: string;
  portraitUrl: string;
  palette: VisualIdentityPalette;
  studioStatusLabel: string;
  headingFont: string;
  bodyFont: string;
  publicHandle: string;
}): Promise<string> {
  const W = 1600;
  const H = 1000;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const accent = normalizeHex(params.palette.accent, "#FF1E1E");
  const primary = normalizeHex(params.palette.primary, "#171717");
  const secondary = normalizeHex(params.palette.secondary, "#262626");
  const canvasColor = normalizeHex(params.palette.canvas, "#F1EEE7");
  const inkColor = normalizeHex(params.palette.ink, "#080808");

  // Outer Obsidian matte plate
  ctx.fillStyle = "#080808";
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid lines
  ctx.strokeStyle = "#161616";
  ctx.lineWidth = 2;
  for (let gx = 160; gx < W; gx += 160) {
    ctx.beginPath();
    ctx.moveTo(gx, 48);
    ctx.lineTo(gx, H - 48);
    ctx.stroke();
  }
  for (let gy = 160; gy < H; gy += 160) {
    ctx.beginPath();
    ctx.moveTo(48, gy);
    ctx.lineTo(W - 48, gy);
    ctx.stroke();
  }

  // Outer hairline frame
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 28);
  ctx.fillStyle = "#0D0D0F";
  ctx.fill();
  ctx.strokeStyle = "#2A2A2E";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Left vertical accent rail
  ctx.fillStyle = accent;
  ctx.fillRect(92, 92, 16, 48);

  // Top Header Text
  ctx.fillStyle = "#F1EEE7";
  ctx.font = "700 24px monospace";
  ctx.fillText("KEEDOHUB  ·  OFFICIAL ARTIST VISUAL IDENTITY", 126, 124);

  ctx.textAlign = "right";
  ctx.fillStyle = "#A1A1AA";
  ctx.font = "700 22px monospace";
  ctx.fillText(params.serialCode, W - 96, 124);
  ctx.textAlign = "left";

  // Horizontal divider
  ctx.strokeStyle = "#222226";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(92, 166);
  ctx.lineTo(W - 92, 166);
  ctx.stroke();

  // Portrait Box on Left
  const px = 92;
  const py = 210;
  const pw = 390;
  const ph = 470;
  drawRoundedRect(ctx, px, py, pw, ph, 18);
  ctx.fillStyle = "#151518";
  ctx.fill();
  ctx.strokeStyle = "#323238";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  let drewPhoto = false;
  if (params.portraitUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Portrait load blocked"));
        el.src = params.portraitUrl;
      });
      ctx.save();
      drawRoundedRect(ctx, px + 8, py + 8, pw - 16, ph - 16, 14);
      ctx.clip();
      const iw = img.naturalWidth || pw;
      const ih = img.naturalHeight || ph;
      const scale = Math.max((pw - 16) / iw, (ph - 16) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, px + 8 + (pw - 16 - dw) / 2, py + 8 + (ph - 16 - dh) / 2, dw, dh);
      ctx.restore();
      drewPhoto = true;
    } catch {
      drewPhoto = false;
    }
  }

  if (!drewPhoto) {
    // Geometric vector vinyl monogram emblem fallback
    const cx = px + pw / 2;
    const cy = py + ph / 2;
    ctx.strokeStyle = "#2E2E34";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.fillStyle = "#F1EEE7";
    ctx.textAlign = "center";
    ctx.font = "800 72px sans-serif";
    ctx.fillText(getInitials(params.displayName), cx, cy + 24);
    ctx.textAlign = "left";
  }

  // Registration corner crosshairs around portrait
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px - 10, py + 22);
  ctx.lineTo(px - 10, py - 10);
  ctx.lineTo(px + 22, py - 10);
  ctx.moveTo(px + pw - 22, py + ph + 10);
  ctx.lineTo(px + pw + 10, py + ph + 10);
  ctx.lineTo(px + pw + 10, py + ph - 22);
  ctx.stroke();

  // Right Identity Data Block
  const rx = 532;
  const maxW = W - rx - 96;

  ctx.fillStyle = accent;
  ctx.font = "700 22px monospace";
  ctx.fillText(
    `${(params.archetype || "ARTIST IDENTITY").toUpperCase()}  ·  ${params.studioStatusLabel.toUpperCase()}`,
    rx,
    244
  );

  // Stage Name
  ctx.fillStyle = "#F1EEE7";
  ctx.font = "800 68px sans-serif";
  ctx.fillText(params.displayName.slice(0, 24), rx, 326, maxW);

  if (params.legalName && params.legalName.toLowerCase() !== params.displayName.toLowerCase()) {
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "500 24px sans-serif";
    ctx.fillText(`Credit: ${params.legalName}`, rx, 368, maxW);
  }

  // Metadata line
  ctx.fillStyle = "#D4D4D8";
  ctx.font = "600 26px monospace";
  ctx.fillText(
    `${params.genreLine || "Music Artist"}  ·  ${params.location || "Global"}`,
    rx,
    430,
    maxW
  );

  // Tagline block
  drawRoundedRect(ctx, rx, 468, maxW, 114, 14);
  ctx.fillStyle = "#16161A";
  ctx.fill();
  ctx.strokeStyle = "#2A2A30";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#8C8C96";
  ctx.font = "700 18px monospace";
  ctx.fillText("SIGNATURE POSITIONING", rx + 26, 504);

  ctx.fillStyle = "#F1EEE7";
  ctx.font = "600 26px sans-serif";
  const quoteText = params.tagline
    ? `"${params.tagline.slice(0, 68)}"`
    : "Three-Dimensional Artist Identity · Human · Artist · Citizen";
  ctx.fillText(quoteText, rx + 26, 548, maxW - 52);

  // Font pairing & public handle row
  ctx.fillStyle = "#8C8C96";
  ctx.font = "700 18px monospace";
  ctx.fillText("TYPOGRAPHY SPEC", rx, 628);
  ctx.fillText("SHOWCASE", rx + 470, 628);

  ctx.fillStyle = "#E4E4E7";
  ctx.font = "600 22px sans-serif";
  ctx.fillText(`${params.headingFont} / ${params.bodyFont}`, rx, 664, 430);
  ctx.fillText(params.publicHandle, rx + 470, 664, maxW - 470);

  // Bottom Color Registration Strip
  ctx.strokeStyle = "#222226";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(92, 738);
  ctx.lineTo(W - 92, 738);
  ctx.stroke();

  ctx.fillStyle = "#A1A1AA";
  ctx.font = "700 18px monospace";
  ctx.fillText("ACTIVE VISUAL PALETTE", 92, 778);

  const swatches: Array<{ label: string; color: string }> = [
    { label: "PRIMARY", color: primary },
    { label: "SECONDARY", color: secondary },
    { label: "ACCENT", color: accent },
    { label: "CANVAS", color: canvasColor },
    { label: "INK", color: inkColor },
  ];
  const swW = 264;
  const swGap = 24;
  swatches.forEach((sw, i) => {
    const sx = 92 + i * (swW + swGap);
    const sy = 804;
    drawRoundedRect(ctx, sx, sy, swW, 102, 12);
    ctx.fillStyle = "#141417";
    ctx.fill();
    ctx.strokeStyle = "#2B2B31";
    ctx.lineWidth = 2;
    ctx.stroke();

    drawRoundedRect(ctx, sx + 14, sy + 16, 68, 70, 8);
    ctx.fillStyle = sw.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#F1EEE7";
    ctx.font = "700 18px monospace";
    ctx.fillText(sw.label, sx + 96, sy + 44);
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 18px monospace";
    ctx.fillText(sw.color, sx + 96, sy + 72);
  });

  return canvas.toDataURL("image/png");
}

/**
 * Vector emblem tailored to the real meaning of each personal branding dimension.
 */
function DimensionMeaningVector({
  dimension,
  accentColor,
}: {
  dimension: BrandDimensionKey;
  accentColor: string;
}) {
  if (dimension === "humanBeing") {
    // Concentric compass / origin root — represents core self, origin myth, values
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 shrink-0"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="112" height="112" rx="12" fill="#0B0B0D" stroke="#252529" strokeWidth="1.5" />
        <circle cx="60" cy="60" r="38" fill="none" stroke="#2D2D33" strokeWidth="1.2" strokeDasharray="4 4" />
        <circle cx="60" cy="60" r="24" fill="none" stroke="#F1EEE7" strokeWidth="1.4" opacity="0.8" />
        <path d="M60 16 L66 54 L104 60 L66 66 L60 104 L54 66 L16 60 L54 54 Z" fill="none" stroke={accentColor} strokeWidth="1.6" />
        <circle cx="60" cy="60" r="6" fill={accentColor} />
      </svg>
    );
  }
  if (dimension === "artist") {
    // Acoustic waveform splitting through a geometric prism — sound craft into visual form
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 shrink-0"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="112" height="112" rx="12" fill="#0B0B0D" stroke="#252529" strokeWidth="1.5" />
        <polygon points="60,22 94,86 26,86" fill="none" stroke="#F1EEE7" strokeWidth="1.8" />
        <line x1="16" y1="62" x2="46" y2="62" stroke={accentColor} strokeWidth="2.2" />
        <line x1="74" y1="54" x2="104" y2="44" stroke="#F1EEE7" strokeWidth="1.5" />
        <line x1="74" y1="62" x2="104" y2="62" stroke={accentColor} strokeWidth="2" />
        <line x1="74" y1="70" x2="104" y2="80" stroke="#A1A1AA" strokeWidth="1.5" />
        <circle cx="60" cy="62" r="5" fill={accentColor} />
      </svg>
    );
  }
  // Citizen — audience constellation & cultural bridge network
  return (
    <svg
      viewBox="0 0 120 120"
      className="w-20 h-20 shrink-0"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="112" height="112" rx="12" fill="#0B0B0D" stroke="#252529" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="34" fill="none" stroke="#2D2D33" strokeWidth="1.5" />
      <line x1="60" y1="60" x2="34" y2="36" stroke="#F1EEE7" strokeWidth="1.2" opacity="0.65" />
      <line x1="60" y1="60" x2="88" y2="38" stroke="#F1EEE7" strokeWidth="1.2" opacity="0.65" />
      <line x1="60" y1="60" x2="86" y2="84" stroke="#F1EEE7" strokeWidth="1.2" opacity="0.65" />
      <line x1="60" y1="60" x2="32" y2="82" stroke="#F1EEE7" strokeWidth="1.2" opacity="0.65" />
      <circle cx="34" cy="36" r="5" fill="#F1EEE7" />
      <circle cx="88" cy="38" r="5" fill={accentColor} />
      <circle cx="86" cy="84" r="4" fill="#A1A1AA" />
      <circle cx="32" cy="82" r="4" fill="#F1EEE7" />
      <circle cx="60" cy="60" r="8" fill={accentColor} stroke="#0B0B0D" strokeWidth="2" />
    </svg>
  );
}

export const ArtistVisualIdentityStudio: React.FC<ArtistVisualIdentityStudioProps> = ({
  workspaceId,
  artistName,
  stageName,
  location,
  primaryGenre,
  secondaryGenres,
  pressPhotoUrl,
  website,
  publicSlug,
  publicEnabled,
  preferredColours,
  onChangePreferredColours,
  typographyHeading,
  typographyBody,
  typographyNotes,
  onChangeTypography,
  personalBrand,
  onChangePersonalBrand,
  onSaveIdentityChanges,
  brandBriefPendingReview = false,
  brandBriefSubmittedAt,
  submittingBrief = false,
  onSubmitIdentityBrief,
  isSaving,
  saveStatus,
  lastSavedAt,
  creativeIdentityStatus,
  statusMeta,
  approvedVisualIdentity,
  proposedVisualIdentity,
  activeDisplayIdentity,
  hasPendingProposal,
  artistIdentityFeedback,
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
  onNavigateSection,
  onNotify,
  displayMode = "all",
  onSelectSection,
}) => {
  const [activeDimension, setActiveDimension] = useState<BrandDimensionKey>("humanBeing");
  const [idCardFace, setIdCardFace] = useState<"front" | "back">("front");
  const [exportingCard, setExportingCard] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showIdentityHistory, setShowIdentityHistory] = useState(displayMode === "approval");
  const [imgError, setImgError] = useState(false);
  const [briefNoteDraft, setBriefNoteDraft] = useState("");
  const [styleFilter, setStyleFilter] = useState<"all" | "lineart" | "free" | "pro">("all");
  const [inspectedStyleId, setInspectedStyleId] = useState<string | null>(null);
  const [previewSampleMode, setPreviewSampleMode] = useState<"artist" | "sample">("artist");

  const showIdentityContent = displayMode === "all" || displayMode === "identity";
  const showApprovalContent = displayMode === "all" || displayMode === "approval";

  const displayName = stageName.trim() || artistName.trim() || "Artist";
  const legalName = artistName.trim();
  const serialCode = useMemo(
    () => computeArtistSerial(workspaceId, publicSlug, location),
    [workspaceId, publicSlug, location]
  );

  const selectedVisualDirectionId =
    activeDisplayIdentity?.visualDirectionId || personalBrand.artist.visualDirectionId || "";
  const selectedVisualStyle: VisualIdentityDirectionCatalogItem | null = useMemo(
    () =>
      ILLUSTRATED_IDENTITY_DIRECTIONS.find((item) => item.id === selectedVisualDirectionId) || null,
    [selectedVisualDirectionId]
  );
  const studioAssignedStyle: VisualIdentityDirectionCatalogItem | null = useMemo(
    () =>
      ILLUSTRATED_IDENTITY_DIRECTIONS.find(
        (item) => item.id === (activeDisplayIdentity?.visualDirectionId || "")
      ) || null,
    [activeDisplayIdentity?.visualDirectionId]
  );
  const activeStyleForSystem = studioAssignedStyle || selectedVisualStyle;

  // Active Visual System resolves:
  // 1) Approved/proposed Studio Visual Identity palette
  // 2) Selected illustrated Visual Identity style (when Artist DNA still has untouched KeedoHub default)
  // 3) Artist DNA saved preferredColours
  const isUsingStylePaletteFallback = Boolean(
    !activeDisplayIdentity?.colorPalette &&
      selectedVisualStyle &&
      isDefaultKeedoPalette(preferredColours)
  );
  const activePalette: VisualIdentityPalette = useMemo(() => {
    if (activeDisplayIdentity?.colorPalette) {
      return {
        primary: normalizeHex(activeDisplayIdentity.colorPalette.primary, "#171717"),
        secondary: normalizeHex(activeDisplayIdentity.colorPalette.secondary, "#262626"),
        accent: normalizeHex(activeDisplayIdentity.colorPalette.accent, "#FF1E1E"),
        canvas: normalizeHex(activeDisplayIdentity.colorPalette.canvas, "#F1EEE7"),
        ink: normalizeHex(activeDisplayIdentity.colorPalette.ink, "#080808"),
      };
    }
    if (selectedVisualStyle && isDefaultKeedoPalette(preferredColours)) {
      return derivePaletteFromStyle(selectedVisualStyle);
    }
    return {
      primary: normalizeHex(preferredColours.primary, "#171717"),
      secondary: normalizeHex(preferredColours.secondary, "#262626"),
      accent: normalizeHex(preferredColours.accent, "#FF1E1E"),
      canvas: normalizeHex(preferredColours.canvas, "#F1EEE7"),
      ink: normalizeHex(preferredColours.ink, "#080808"),
    };
  }, [activeDisplayIdentity, preferredColours, selectedVisualStyle]);

  const styleDerivedFonts = selectedVisualStyle
    ? deriveFontsFromPairing(selectedVisualStyle.typographyPairing)
    : null;
  const isUsingDefaultFonts =
    (!typographyHeading || typographyHeading === "Space Grotesk") &&
    (!typographyBody || typographyBody === "Plus Jakarta Sans");
  const activeHeadingFont =
    activeDisplayIdentity?.typographyDirection?.headingFont ||
    (isUsingDefaultFonts && styleDerivedFonts ? styleDerivedFonts.heading : typographyHeading) ||
    "Space Grotesk";
  const activeBodyFont =
    activeDisplayIdentity?.typographyDirection?.bodyFont ||
    (isUsingDefaultFonts && styleDerivedFonts ? styleDerivedFonts.body : typographyBody) ||
    "Plus Jakarta Sans";
  const activeMood =
    activeDisplayIdentity?.visualMood ||
    selectedVisualStyle?.tagline ||
    personalBrand.artist.sonicAesthetic ||
    "Architectural Editorial & High Contrast";

  const genreLine = [primaryGenre, ...secondaryGenres.slice(0, 2)]
    .map((g) => g.trim())
    .filter(Boolean)
    .join(" · ");

  const publicHandle = publicSlug
    ? `keedohub.com/artist/${publicSlug}`
    : website || "KeedoHub Artist Workspace";

  const filteredIdentityStyles = useMemo(() => {
    return ILLUSTRATED_IDENTITY_DIRECTIONS.filter((item) => {
      if (styleFilter === "free") return item.tierAccess === "free";
      if (styleFilter === "pro") return item.tierAccess === "pro";
      if (styleFilter === "lineart") {
        return /line[- ]?art|hand[- ]?inked|graphic[- ]?novel|underground-hip-hop|panorama|comic/i.test(
          `${item.id} ${item.familyLabel} ${item.lineworkAndShading}`
        );
      }
      return true;
    });
  }, [styleFilter]);
  const sampleCardTitle = previewSampleMode === "sample" ? "SAMPLE" : displayName;
  const sampleCardArtist =
    previewSampleMode === "sample" ? "Keedohub" : publicSlug ? `@${publicSlug}` : "Keedohub";

  const handleSelectIllustratedStyle = (item: VisualIdentityDirectionCatalogItem) => {
    onChangePersonalBrand("artist", "visualDirectionId", item.id);
    if (onChangePreferredColours) {
      onChangePreferredColours(derivePaletteFromStyle(item));
    }
    const pairedFonts = deriveFontsFromPairing(item.typographyPairing);
    onChangeTypography({
      heading: pairedFonts.heading,
      body: pairedFonts.body,
      notes: `${item.name} — ${item.lineworkAndShading}`,
    });
    if (!personalBrand.artist.sonicAesthetic.trim()) {
      onChangePersonalBrand(
        "artist",
        "sonicAesthetic",
        `${item.name} — ${item.visualLanguage}`
      );
    }
    onNotify(`Applied "${item.name}" palette, typography, and visual style.`, "success");
  };

  // Dimension completeness calculation (non-vanity editorial progress)
  const dimensionCompletion = useMemo(() => {
    const scoreVals = (vals: string[]) => {
      const filled = vals.filter((v) => v.trim().length > 0).length;
      return { filled, total: vals.length };
    };
    return {
      humanBeing: scoreVals([
        personalBrand.humanBeing.archetype,
        personalBrand.humanBeing.coreValues,
        personalBrand.humanBeing.brandMyth,
        personalBrand.humanBeing.tagline,
      ]),
      artist: scoreVals([
        personalBrand.artist.manifesto,
        personalBrand.artist.livePromise,
        personalBrand.artist.brandVoice,
        personalBrand.artist.sonicAesthetic,
      ]),
      citizen: scoreVals([
        personalBrand.citizen.missionStatement,
        personalBrand.citizen.listenerCommunity,
        personalBrand.citizen.brandPromise,
        personalBrand.citizen.partnerCollabs,
      ]),
    };
  }, [personalBrand]);

  const copyTextWithFeedback = async (value: string, label: string, keyId: string) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(keyId);
      onNotify(`${label} copied.`, "success");
      window.setTimeout(() => setCopiedKey((prev) => (prev === keyId ? null : prev)), 1800);
    } catch {
      onNotify(`Unable to copy ${label}.`, "error");
    }
  };

  const handleDownloadArtistCard = async () => {
    if (exportingCard) return;
    setExportingCard(true);
    try {
      const pngUrl = await renderArtistIdCardPngDataUrl({
        displayName,
        legalName,
        serialCode,
        genreLine: genreLine || "Independent Artist",
        location: location || "Global",
        archetype: personalBrand.humanBeing.archetype || "Artist Identity",
        tagline: personalBrand.humanBeing.tagline,
        portraitUrl: pressPhotoUrl,
        palette: activePalette,
        studioStatusLabel: statusMeta.label,
        headingFont: activeHeadingFont,
        bodyFont: activeBodyFont,
        publicHandle,
      });
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = `${(publicSlug || displayName || "artist").toLowerCase().replace(/[^a-z0-9-]+/g, "-")}-keedohub-id-card.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      onNotify("Downloaded Official KeedoHub Artist ID Card (PNG).", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to export Artist ID Card.", "error");
    } finally {
      setExportingCard(false);
    }
  };

  const isStudioPaletteLocked = Boolean(activeDisplayIdentity?.colorPalette);

  return (
    <div className="workspace-page space-y-6 max-w-6xl mx-auto">
      {/* =====================================================================
          HERO STAGE: 3D ARTIST BRAND VECTOR + COLLECTIBLE ARTIST ID CARD
          ===================================================================== */}
      {showIdentityContent && (
      <>
      <section className="rounded-xl border border-[#252525] bg-[#080808] text-[#F1EEE7] overflow-hidden">
        {/* Top Registration Masthead */}
        <div className="px-5 sm:px-7 py-3.5 border-b border-[#222226] bg-[#0B0B0D] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2.5 h-2.5 shrink-0"
              style={{ backgroundColor: activePalette.accent }}
              aria-hidden="true"
            />
            <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#F1EEE7] whitespace-nowrap">
              Creative Department · Visual Identity
            </span>
            <span className="hidden sm:inline font-mono text-[10px] text-[#787880]">·</span>
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
              {statusMeta.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="font-mono text-[10px] text-[#787880] tabular-nums mr-1">
              {saveStatus === "saving"
                ? "Autosaving..."
                : saveStatus === "saved" && lastSavedAt
                ? `Saved ${lastSavedAt}`
                : saveStatus === "error"
                ? "Save paused"
                : "Autosave active"}
            </span>
            {onSelectSection ? (
              hasPendingProposal && (
                <button
                  type="button"
                  onClick={() => onSelectSection("approval")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Review Proposal</span>
                </button>
              )
            ) : (
              onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection("profile")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2E] bg-[#141417] px-3 py-1.5 text-xs font-semibold text-[#F1EEE7] hover:border-[#F1EEE7]/40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Edit Artist DNA</span>
                </button>
              )
            )}
            {displayMode === "all" && (brandBriefPendingReview ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
                <Clock className="w-3.5 h-3.5" />
                <span>In Studio Review</span>
              </span>
            ) : (
              onSubmitIdentityBrief &&
              !hasPendingProposal && (
                <button
                  type="button"
                  onClick={() => onSubmitIdentityBrief(briefNoteDraft)}
                  disabled={submittingBrief}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2E] bg-[#141417] px-3 py-1.5 text-xs font-semibold text-[#F1EEE7] hover:border-[#F1EEE7]/40 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {submittingBrief ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{submittingBrief ? "Sending..." : "Submit for Studio Approval"}</span>
                </button>
              )
            ))}
            <button
              type="button"
              onClick={() => void onSaveIdentityChanges()}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              style={{ backgroundColor: activePalette.accent }}
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{isSaving ? "Saving..." : "Save Identity"}</span>
            </button>
          </div>
        </div>

        {/* Split Hero Body: Left Interactive Brand Vector Architecture, Right Live Artist ID Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* LEFT: Typography + Interactive 3-Dimensional Personal Branding Triad Vector */}
          <div className="lg:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-5 border-b lg:border-b-0 lg:border-r border-[#222226]">
            <div className="space-y-2.5">
              <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F1EEE7] leading-tight text-balance">
                {displayName} — Visual &amp; Brand Identity
              </h1>
              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed max-w-xl">
                Position and merge your three core identities—who you are, the art you craft, and the culture you serve—into one unmistakable visual world and official Artist ID.
              </p>
            </div>

            {/* Interactive Vector Hero Triad SVG (Human Being · Artist · Citizen -> Your Artist Brand) */}
            <div className="rounded-lg border border-[#222226] bg-[#0B0B0D] p-3 sm:p-4">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 560 350"
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Interactive Three-Dimensional Artist Branding Diagram connecting Human Being, Artist, and Citizen into Your Artist Brand"
                className="w-full h-auto block"
              >
                {/* Structural Registration Grid */}
                <g stroke="#17171A" strokeWidth="1" aria-hidden="true">
                  <line x1="0" y1="70" x2="560" y2="70" />
                  <line x1="0" y1="280" x2="560" y2="280" />
                  <line x1="140" y1="0" x2="140" y2="350" />
                  <line x1="420" y1="0" x2="420" y2="350" />
                </g>

                {/* Header Label Inside Vector Frame */}
                <text
                  x="16"
                  y="24"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                  letterSpacing="1.8"
                  fill="#787880"
                >
                  THREE-DIMENSIONAL ARTIST BRANDING
                </text>
                <text
                  x="544"
                  y="24"
                  textAnchor="end"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                  letterSpacing="1.5"
                  fill={activePalette.accent}
                >
                  TAP NODE TO EDIT
                </text>

                {/* Outer Orbit Circle */}
                <circle
                  cx="280"
                  cy="192"
                  r="128"
                  fill="none"
                  stroke="#222226"
                  strokeWidth="1.2"
                  strokeDasharray="6 6"
                  className="kh-vector-spin-slow"
                />

                {/* Triad Connecting Vector Paths (Dashed animated trajectories) */}
                <polygon
                  points="280,74 128,274 432,274"
                  fill="none"
                  stroke="#32323A"
                  strokeWidth="1.8"
                />
                <polygon
                  points="280,74 128,274 432,274"
                  fill="none"
                  stroke="#F1EEE7"
                  strokeWidth="1.3"
                  strokeDasharray="5 7"
                  opacity="0.55"
                  className="kh-vector-dash"
                />

                {/* Energy lines converging into central prism core */}
                <line
                  x1="280"
                  y1="108"
                  x2="280"
                  y2="176"
                  stroke={activeDimension === "humanBeing" ? activePalette.accent : "#3F3F46"}
                  strokeWidth="1.6"
                />
                <line
                  x1="158"
                  y1="262"
                  x2="246"
                  y2="218"
                  stroke={activeDimension === "artist" ? activePalette.accent : "#3F3F46"}
                  strokeWidth="1.6"
                />
                <line
                  x1="402"
                  y1="262"
                  x2="314"
                  y2="218"
                  stroke={activeDimension === "citizen" ? activePalette.accent : "#3F3F46"}
                  strokeWidth="1.6"
                />

                {/* Central Core: YOUR ARTIST BRAND */}
                <g aria-hidden="true">
                  <polygon
                    points="280,154 328,232 232,232"
                    fill="#141418"
                    stroke={activePalette.accent}
                    strokeWidth="2"
                  />
                  <circle cx="280" cy="204" r="3" fill={activePalette.accent} className="kh-vector-node-glow" />
                  <text
                    x="280"
                    y="196"
                    textAnchor="middle"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fontSize="8.5"
                    fontWeight="700"
                    letterSpacing="1.6"
                    fill="#A1A1AA"
                  >
                    ARTIST BRAND
                  </text>
                  <text
                    x="280"
                    y="223"
                    textAnchor="middle"
                    fontFamily="Space Grotesk, sans-serif"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    {(personalBrand.humanBeing.archetype || displayName).slice(0, 16)}
                  </text>
                </g>

                {/* NODE 1 (TOP): HUMAN BEING */}
                <g
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveDimension("humanBeing")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveDimension("humanBeing");
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x="184"
                    y="42"
                    width="192"
                    height="56"
                    rx="8"
                    fill={activeDimension === "humanBeing" ? "#1E1E24" : "#121215"}
                    stroke={activeDimension === "humanBeing" ? activePalette.accent : "#32323A"}
                    strokeWidth={activeDimension === "humanBeing" ? "2" : "1.4"}
                  />
                  <circle
                    cx="206"
                    cy="70"
                    r="11"
                    fill="#080808"
                    stroke={activeDimension === "humanBeing" ? activePalette.accent : "#52525B"}
                    strokeWidth="1.5"
                  />
                  <text
                    x="206"
                    y="73.5"
                    textAnchor="middle"
                    fontFamily="ui-monospace, Menlo, monospace"
                    fontSize="9"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    01
                  </text>
                  <text
                    x="226"
                    y="66"
                    fontFamily="Space Grotesk, sans-serif"
                    fontSize="12.5"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    HUMAN BEING
                  </text>
                  <text
                    x="226"
                    y="82"
                    fontFamily="ui-monospace, Menlo, monospace"
                    fontSize="9"
                    fill="#A1A1AA"
                  >
                    Values · Myth · Archetype ({dimensionCompletion.humanBeing.filled}/4)
                  </text>
                </g>

                {/* NODE 2 (BOTTOM LEFT): ARTIST */}
                <g
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveDimension("artist")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveDimension("artist");
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x="24"
                    y="256"
                    width="200"
                    height="62"
                    rx="8"
                    fill={activeDimension === "artist" ? "#1E1E24" : "#121215"}
                    stroke={activeDimension === "artist" ? activePalette.accent : "#32323A"}
                    strokeWidth={activeDimension === "artist" ? "2" : "1.4"}
                  />
                  <circle
                    cx="46"
                    cy="287"
                    r="11"
                    fill="#080808"
                    stroke={activeDimension === "artist" ? activePalette.accent : "#52525B"}
                    strokeWidth="1.5"
                  />
                  <text
                    x="46"
                    y="290.5"
                    textAnchor="middle"
                    fontFamily="ui-monospace, Menlo, monospace"
                    fontSize="9"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    02
                  </text>
                  <text
                    x="66"
                    y="282"
                    fontFamily="Space Grotesk, sans-serif"
                    fontSize="12.5"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    ARTIST
                  </text>
                  <text
                    x="66"
                    y="299"
                    fontFamily="ui-monospace, Menlo, monospace"
                    fontSize="9"
                    fill="#A1A1AA"
                  >
                    Manifesto · Voice · Visuals ({dimensionCompletion.artist.filled}/4)
                  </text>
                </g>

                {/* NODE 3 (BOTTOM RIGHT): CITIZEN */}
                <g
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveDimension("citizen")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveDimension("citizen");
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x="336"
                    y="256"
                    width="200"
                    height="62"
                    rx="8"
                    fill={activeDimension === "citizen" ? "#1E1E24" : "#121215"}
                    stroke={activeDimension === "citizen" ? activePalette.accent : "#32323A"}
                    strokeWidth={activeDimension === "citizen" ? "2" : "1.4"}
                  />
                  <circle
                    cx="358"
                    cy="287"
                    r="11"
                    fill="#080808"
                    stroke={activeDimension === "citizen" ? activePalette.accent : "#52525B"}
                    strokeWidth="1.5"
                  />
                  <text
                    x="358"
                    y="290.5"
                    textAnchor="middle"
                    fontFamily="ui-monospace, Menlo, monospace"
                    fontSize="9"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    03
                  </text>
                  <text
                    x="378"
                    y="282"
                    fontFamily="Space Grotesk, sans-serif"
                    fontSize="12.5"
                    fontWeight="700"
                    fill="#F1EEE7"
                  >
                    CITIZEN
                  </text>
                  <text
                    x="378"
                    y="299"
                    fontFamily="ui-monospace, Menlo, monospace"
                    fontSize="9"
                    fill="#A1A1AA"
                  >
                    Mission · Fans · Collabs ({dimensionCompletion.citizen.filled}/4)
                  </text>
                </g>
              </svg>
            </div>
          </div>

          {/* RIGHT: Collectible Official KeedoHub Artist ID Card */}
          <div className="lg:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-4 bg-[#0B0B0D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#A1A1AA]">
                  Artist Identity Credential
                </p>
                <p className="text-xs text-[#787880]">
                  Synchronized live from your Artist DNA, Palette &amp; Brand Pillars.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIdCardFace((f) => (f === "front" ? "back" : "front"))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2E] bg-[#141417] px-3 py-1.5 text-[11px] font-semibold text-[#F1EEE7] hover:border-[#F1EEE7]/40 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{idCardFace === "front" ? "View Manifesto Back" : "View Credential Front"}</span>
              </button>
            </div>

            {/* PHYSICAL CREDENTIAL CARD PLATE */}
            <div
              className="relative rounded-xl border border-[#2D2D34] bg-[#080808] p-4 sm:p-5 overflow-hidden shadow-2xl"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 92% 14%, rgba(241, 238, 231, 0.05), transparent 45%)",
              }}
            >
              {/* Top Registration Header on ID Card */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#222226]">
                <div className="flex items-center gap-2 min-w-0">
                  {/* Minimal KeedoHub Triad Seal Emblem */}
                  <svg viewBox="0 0 36 36" className="w-6 h-6 shrink-0" aria-hidden="true">
                    <circle cx="18" cy="18" r="16" fill="none" stroke="#F1EEE7" strokeWidth="1.2" opacity="0.65" />
                    <polygon points="18,7 28,25 8,25" fill="none" stroke={activePalette.accent} strokeWidth="1.6" />
                    <circle cx="18" cy="19" r="2.2" fill="#F1EEE7" />
                  </svg>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F1EEE7] truncate">
                    KEEDOHUB · ARTIST ID
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold tracking-wider text-[#A1A1AA] tabular-nums shrink-0">
                  {serialCode}
                </span>
              </div>

              {idCardFace === "front" ? (
                <div className="pt-4 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    {/* Vector Crosshair Portrait Frame */}
                    <div className="relative w-28 h-32 sm:w-32 sm:h-36 shrink-0 rounded-lg border border-[#303036] bg-[#141417] overflow-hidden flex items-center justify-center">
                      {pressPhotoUrl && !imgError ? (
                        <img
                          src={pressPhotoUrl}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          onError={() => setImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <svg viewBox="0 0 120 140" className="w-full h-full" aria-hidden="true">
                          <rect width="120" height="140" fill="#121215" />
                          <circle cx="60" cy="70" r="38" fill="none" stroke="#2D2D33" strokeWidth="1.4" />
                          <circle cx="60" cy="70" r="24" fill="none" stroke={activePalette.accent} strokeWidth="1.4" />
                          <text
                            x="60"
                            y="78"
                            textAnchor="middle"
                            fontFamily="Space Grotesk, sans-serif"
                            fontSize="24"
                            fontWeight="800"
                            fill="#F1EEE7"
                          >
                            {getInitials(displayName)}
                          </text>
                        </svg>
                      )}
                      {/* Precision Corner Brackets */}
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2"
                        style={{ borderColor: activePalette.accent }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2"
                        style={{ borderColor: activePalette.accent }}
                      />
                    </div>

                    {/* Right Credential Meta */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div
                        className="font-mono text-[10px] font-bold uppercase tracking-[0.14em]"
                        style={{ color: activePalette.accent }}
                      >
                        {personalBrand.humanBeing.archetype || "Define Brand Archetype"} · {statusMeta.label}
                      </div>
                      <div>
                        <h2 className="font-['Space_Grotesk'] text-2xl font-extrabold text-[#F1EEE7] leading-tight truncate">
                          {displayName}
                        </h2>
                        {legalName && legalName.toLowerCase() !== displayName.toLowerCase() && (
                          <p className="text-[11px] text-[#A1A1AA] truncate">Credit: {legalName}</p>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-[#D4D4D8] truncate">
                        {genreLine || "Genre pending"} · {location || "Global"}
                      </p>

                      <div className="rounded-lg border border-[#242429] bg-[#121215] px-3 py-2">
                        <p className="font-mono text-[9px] uppercase tracking-wider text-[#787880]">
                          Signature Positioning
                        </p>
                        <p className="text-xs text-[#F1EEE7] font-medium line-clamp-2 mt-0.5">
                          {personalBrand.humanBeing.tagline
                            ? `“${personalBrand.humanBeing.tagline}”`
                            : "Add your tagline below to stamp your Artist ID."}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Registration Color Bar Strip */}
                  <div className="pt-3 border-t border-[#222226] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { k: "primary", label: "PRI" },
                          { k: "secondary", label: "SEC" },
                          { k: "accent", label: "ACC" },
                          { k: "canvas", label: "CAN" },
                          { k: "ink", label: "INK" },
                        ] as const
                      ).map((sw) => (
                        <div key={sw.k} className="flex items-center gap-1 pr-1.5">
                          <span
                            className="w-4 h-4 rounded-sm border border-white/20 shrink-0"
                            style={{ backgroundColor: activePalette[sw.k] }}
                            title={`${sw.label}: ${activePalette[sw.k]}`}
                          />
                          <span className="font-mono text-[9px] text-[#A1A1AA] hidden sm:inline">
                            {activePalette[sw.k]}
                          </span>
                        </div>
                      ))}
                    </div>
                    <span className="font-mono text-[10px] text-[#787880] truncate">
                      {publicEnabled ? publicHandle : "Private Workspace Credential"}
                    </span>
                  </div>
                </div>
              ) : (
                /* BACK FACE: MANIFESTO, PROMISE, TYPOGRAPHY & VERIFICATION MATRIX */
                <div className="pt-4 space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[#242429] bg-[#121215] p-3 space-y-1">
                      <p
                        className="font-mono text-[9px] font-bold uppercase tracking-wider"
                        style={{ color: activePalette.accent }}
                      >
                        Art Manifesto
                      </p>
                      <p className="text-xs text-[#E4E4E7] leading-relaxed line-clamp-3">
                        {personalBrand.artist.manifesto ||
                          "Articulate why you create and what makes your sound unmistakable."}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#242429] bg-[#121215] p-3 space-y-1">
                      <p
                        className="font-mono text-[9px] font-bold uppercase tracking-wider"
                        style={{ color: activePalette.accent }}
                      >
                        Brand Promise &amp; Mission
                      </p>
                      <p className="text-xs text-[#E4E4E7] leading-relaxed line-clamp-3">
                        {personalBrand.citizen.brandPromise ||
                          personalBrand.citizen.missionStatement ||
                          "Define what fans can count on every release, stage, and visual."}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#222226]">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-mono text-[9px] uppercase tracking-wider text-[#787880]">
                        Visual Type System
                      </p>
                      <p className="text-xs text-[#F1EEE7] font-semibold truncate">
                        {activeHeadingFont} · {activeBodyFont}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">{activeMood}</p>
                    </div>

                    {/* Deterministic Geometric Verification Matrix */}
                    <svg viewBox="0 0 60 60" className="w-12 h-12 shrink-0" aria-hidden="true">
                      <rect width="60" height="60" rx="4" fill="#141417" stroke="#2D2D33" strokeWidth="1" />
                      {[0, 1, 2, 3].map((row) =>
                        [0, 1, 2, 3].map((col) => {
                          const code = serialCode.charCodeAt((row * 4 + col) % serialCode.length);
                          const filled = (code + row + col) % 2 === 0;
                          if (!filled) return null;
                          const isAcc = row === 1 && col === 2;
                          return (
                            <rect
                              key={`${row}-${col}`}
                              x={10 + col * 11}
                              y={10 + row * 11}
                              width="8"
                              height="8"
                              rx="1"
                              fill={isAcc ? activePalette.accent : "#F1EEE7"}
                              opacity={isAcc ? 1 : 0.85}
                            />
                          );
                        })
                      )}
                    </svg>
                  </div>
                </div>
              )}
            </div>

            {/* ID Card Utility Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={exportingCard}
                onClick={() => void handleDownloadArtistCard()}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                style={{ backgroundColor: activePalette.accent }}
              >
                {exportingCard ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{exportingCard ? "Exporting PNG..." : "Download Artist ID Card"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void copyTextWithFeedback(
                    `${displayName} (${serialCode})\nGenre: ${genreLine || "Music"}\nLocation: ${location || "Global"}\nArchetype: ${personalBrand.humanBeing.archetype || "Artist"}\nTagline: ${personalBrand.humanBeing.tagline || "N/A"}\nPalette: ${activePalette.primary}, ${activePalette.secondary}, ${activePalette.accent}, ${activePalette.canvas}, ${activePalette.ink}`,
                    "Artist ID summary",
                    "id_summary"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2E] bg-[#141417] px-3.5 py-2 text-xs font-semibold text-[#F1EEE7] hover:border-[#F1EEE7]/40 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedKey === "id_summary" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copy Identity Brief</span>
              </button>

              {publicEnabled && publicSlug && (
                <a
                  href={`/artist/${publicSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A1A1AA] hover:text-[#F1EEE7] ml-auto whitespace-nowrap"
                >
                  <span>Public Showcase</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 1: VISUAL SYSTEM — PALETTE ARCHITECTURE & LIVE SPECIMEN
          ===================================================================== */}
      <section className="bento-card p-5 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                01. Color System, Typography &amp; Visual Language
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                {isStudioPaletteLocked
                  ? "Synced directly from your KeedoHub Studio Creative Identity. Click any color plate to copy hex codes."
                  : activeStyleForSystem
                  ? `Synced directly from your selected illustrated style: ${activeStyleForSystem.name}. Click any color plate to copy hex codes.`
                  : "Calibrated from your Artist DNA and refined by KeedoHub Creative Directors. Click any color plate to copy hex codes."}
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] shrink-0">
            {isStudioPaletteLocked
              ? "Studio Visual System"
              : activeStyleForSystem
              ? `${activeStyleForSystem.familyLabel} · Active`
              : "Studio-Calibrated System"}
          </span>
        </div>

        {/* Active Illustrated Visual Identity Source Banner inside Section 01 */}
        {activeStyleForSystem && (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden shrink-0 border border-[var(--bento-border)]">
              <DirectionSampleCover
                directionId={activeStyleForSystem.id}
                swatches={activeStyleForSystem.swatchHexes}
                directionName={activeStyleForSystem.name}
                releaseTitle={displayName}
                artistName={publicSlug ? `@${publicSlug}` : "Keedohub"}
                typographyPairing={activeStyleForSystem.typographyPairing}
                showTypography={true}
                sampleMode="visual_identity"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                {studioAssignedStyle ? "Approved Visual Identity Style" : "Active Illustrated Visual Identity"}
                {isUsingStylePaletteFallback ? " · Palette Auto-Synced" : ""}
              </div>
              <div className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">
                {activeStyleForSystem.name}
              </div>
              <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">
                {activeStyleForSystem.colorStrategy} — {activeStyleForSystem.lineworkAndShading}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isStudioPaletteLocked && !isUsingStylePaletteFallback && onChangePreferredColours && (
                <button
                  type="button"
                  onClick={() => handleSelectIllustratedStyle(activeStyleForSystem)}
                  className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer whitespace-nowrap"
                >
                  Sync Style Palette
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("illustrated-visual-identity-section");
                  el?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
              >
                Change Style
              </button>
            </div>
          </div>
        )}

        {/* 60-30-10 Proportion Visual Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
            <span>60 · 30 · 10 Palette Balance</span>
            <span>Canvas 60% · Structure &amp; Ink 30% · Signal Accent 10%</span>
          </div>
          <div className="h-3 w-full rounded-md overflow-hidden flex border border-[var(--bento-border)]">
            <div style={{ width: "42%", backgroundColor: activePalette.canvas }} title={`Canvas ${activePalette.canvas}`} />
            <div style={{ width: "18%", backgroundColor: activePalette.ink }} title={`Ink ${activePalette.ink}`} />
            <div style={{ width: "18%", backgroundColor: activePalette.primary }} title={`Primary ${activePalette.primary}`} />
            <div style={{ width: "12%", backgroundColor: activePalette.secondary }} title={`Secondary ${activePalette.secondary}`} />
            <div style={{ width: "10%", backgroundColor: activePalette.accent }} title={`Accent ${activePalette.accent}`} />
          </div>
        </div>

        {/* 5 Architectural Swatch Plates (Synced from Studio / DNA — click to copy hex) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(
            [
              { key: "primary", label: "Primary Surface", role: "Lead brand tone" },
              { key: "secondary", label: "Secondary Support", role: "Depth & layer frame" },
              { key: "accent", label: "Signal Accent", role: "10% focal callouts" },
              { key: "canvas", label: "Canvas Ground", role: "Editorial space" },
              { key: "ink", label: "Primary Ink", role: "Typography & contrast" },
            ] as const
          ).map((sw) => {
            const hex = activePalette[sw.key];
            return (
              <div
                key={sw.key}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-full h-14 rounded-lg border border-black/15 dark:border-white/15"
                    style={{ backgroundColor: hex }}
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[var(--bento-text)] truncate">
                    {sw.label}
                  </div>
                  <div className="text-[10px] text-[var(--bento-subtle)] truncate">{sw.role}</div>
                </div>
                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[var(--bento-border)]/70">
                  <button
                    type="button"
                    onClick={() => void copyTextWithFeedback(hex, sw.label, `sw_${sw.key}`)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] cursor-pointer tabular-nums"
                  >
                    {copiedKey === `sw_${sw.key}` ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-65" />
                    )}
                    <span>{hex}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Visual Application Specimens + Type System */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[var(--bento-border)]">
          {/* Specimen Card 1: Canvas Poster Plate */}
          <div
            className="lg:col-span-5 rounded-xl p-5 flex flex-col justify-between min-h-[188px] border border-[var(--bento-border)]"
            style={{
              backgroundColor: activePalette.canvas,
              color: activePalette.ink,
            }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-[0.16em]">
              <span style={{ color: activePalette.accent }}>
                {primaryGenre || "Editorial Release"}
              </span>
              <span className="opacity-70">{serialCode}</span>
            </div>
            <div className="space-y-1.5 my-4">
              <div
                className="text-2xl font-extrabold tracking-tight leading-none"
                style={{ fontFamily: activeHeadingFont }}
              >
                {displayName}
              </div>
              <div className="text-xs opacity-80 leading-relaxed" style={{ fontFamily: activeBodyFont }}>
                {personalBrand.humanBeing.tagline || activeMood}
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-black/10 text-[10px] font-mono">
              <span>{activeHeadingFont}</span>
              <span
                className="w-6 h-1.5 inline-block"
                style={{ backgroundColor: activePalette.accent }}
              />
            </div>
          </div>

          {/* Specimen Card 2: Dark Stage Poster Plate */}
          <div
            className="lg:col-span-4 rounded-xl p-5 flex flex-col justify-between min-h-[188px] border border-white/10"
            style={{
              backgroundColor: activePalette.primary,
              color: activePalette.canvas,
            }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] opacity-85">
              <span>Live &amp; Campaign World</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: activePalette.accent }}
              />
            </div>
            <div className="space-y-1.5 my-4">
              <div
                className="text-lg font-bold leading-snug"
                style={{ fontFamily: activeHeadingFont }}
              >
                {activeDisplayIdentity?.directionName ||
                  activeStyleForSystem?.name ||
                  personalBrand.artist.sonicAesthetic ||
                  `${displayName} Aesthetic`}
              </div>
              <p className="text-[11px] opacity-85 line-clamp-3" style={{ fontFamily: activeBodyFont }}>
                {personalBrand.artist.livePromise ||
                  activeDisplayIdentity?.directionSummary ||
                  "Every cover, stage screen, and press kit shares one unmistakable visual rhythm."}
              </p>
            </div>
            <div className="text-[10px] font-mono opacity-75">
              {activeBodyFont} · Primary Ground
            </div>
          </div>

          {/* Typography Spec Controls */}
          <div className="lg:col-span-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                Typography System
              </p>
              {isStudioPaletteLocked ? (
                <>
                  <div className="text-xs text-[var(--bento-text)]">
                    <span className="text-[var(--bento-subtle)] block text-[10px]">Display Face</span>
                    <strong>{activeHeadingFont}</strong>
                  </div>
                  <div className="text-xs text-[var(--bento-text)]">
                    <span className="text-[var(--bento-subtle)] block text-[10px]">Body Face</span>
                    <strong>{activeBodyFont}</strong>
                  </div>
                </>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-[var(--bento-muted)]">Display Font Character</span>
                    <select
                      value={typographyHeading}
                      onChange={(e) =>
                        onChangeTypography({
                          heading: e.target.value,
                          body: typographyBody,
                          notes: typographyNotes,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] cursor-pointer"
                    >
                      <option value="Space Grotesk">Space Grotesk (Architectural)</option>
                      <option value="Outfit">Outfit (Modern Geometric)</option>
                      <option value="Playfair Display">Playfair Display (Editorial Serif)</option>
                      <option value="Fraunces">Fraunces (Warm Analog Serif)</option>
                      <option value="Oswald">Oswald (Poster Condensed)</option>
                      <option value="Bricolage Grotesque">Bricolage Grotesque (Expressive)</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-[var(--bento-muted)]">Body Font Character</span>
                    <select
                      value={typographyBody}
                      onChange={(e) =>
                        onChangeTypography({
                          heading: typographyHeading,
                          body: e.target.value,
                          notes: typographyNotes,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] cursor-pointer"
                    >
                      <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                      <option value="DM Sans">DM Sans</option>
                      <option value="Manrope">Manrope</option>
                      <option value="Lora">Lora (Editorial Prose)</option>
                    </select>
                  </label>
                </>
              )}
            </div>
            <p className="text-[11px] text-[var(--bento-muted)] leading-snug">
              {activeDisplayIdentity?.typographyDirection?.treatmentNotes ||
                typographyNotes ||
                "Clean display tracking paired with readable editorial body typography."}
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 1B: ILLUSTRATED VISUAL IDENTITY WORLD (15 DIRECTIONS)
          ===================================================================== */}
      <section id="illustrated-visual-identity-section" className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                01B. Illustrated Visual Identity World (15 Styles)
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Choose the hand-drawn comic, line-art, or illustrated character language that defines your Artist Visual Identity across press kits, stage visuals, and KeedoHub Creative Identity proposals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPreviewSampleMode((m) => (m === "artist" ? "sample" : "artist"))
              }
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
            >
              {previewSampleMode === "sample"
                ? "Previewing: SAMPLE / Keedohub"
                : `Previewing: ${displayName}`}
            </button>
          </div>
        </div>

        {selectedVisualStyle && (
          <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-[var(--bento-border)]">
              <DirectionSampleCover
                directionId={selectedVisualStyle.id}
                swatches={selectedVisualStyle.swatchHexes}
                directionName={selectedVisualStyle.name}
                releaseTitle={sampleCardTitle}
                artistName={sampleCardArtist}
                typographyPairing={selectedVisualStyle.typographyPairing}
                showTypography={true}
                sampleMode="visual_identity"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Selected Visual Identity World · {selectedVisualStyle.familyLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setInspectedStyleId(selectedVisualStyle.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Inspect Full Style</span>
                </button>
              </div>
              <h3 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">
                {selectedVisualStyle.name}
              </h3>
              <p className="text-xs text-[var(--bento-muted)] line-clamp-2">
                {selectedVisualStyle.tagline} — {selectedVisualStyle.lineworkAndShading}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All Styles (${ILLUSTRATED_IDENTITY_DIRECTIONS.length})` },
                { id: "lineart", label: "Hand-Drawn & Comic Ink" },
                { id: "free", label: "Included (Free & Pro)" },
                { id: "pro", label: "Pro Studio" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStyleFilter(tab.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  styleFilter === tab.id
                    ? "bg-theme-accent text-white border-transparent"
                    : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
            Click a sample plate to inspect · Release covers use dedicated Cover Art directions
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {filteredIdentityStyles.map((style, idx) => {
            const isSelected = selectedVisualDirectionId === style.id;
            return (
              <div
                key={style.id}
                className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2.5 transition-colors ${
                  isSelected
                    ? "border-[var(--accent-color)] bg-[var(--accent-light)]/35"
                    : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)]"
                }`}
              >
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setInspectedStyleId(style.id)}
                    className="group relative block w-full rounded-lg overflow-hidden cursor-pointer"
                    title={`Inspect ${style.name}`}
                  >
                    <DirectionSampleCover
                      directionId={style.id}
                      swatches={style.swatchHexes}
                      directionName={style.name}
                      releaseTitle={sampleCardTitle}
                      artistName={sampleCardArtist}
                      typographyPairing={style.typographyPairing}
                      showTypography={true}
                      sampleMode="visual_identity"
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1 rounded-md bg-black/80 border border-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </span>
                    </div>
                  </button>

                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                      <span className="text-[var(--accent-pill-text)] font-bold tabular-nums">
                        {String(idx + 1).padStart(2, "0")} · {style.tierAccess}
                      </span>
                      <span className="truncate">{style.familyLabel}</span>
                    </div>
                    <h3 className="text-xs font-bold text-[var(--bento-text)] leading-snug truncate">
                      {style.name}
                    </h3>
                    <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2 leading-snug">
                      {style.tagline}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--bento-border)]/70 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {style.swatchHexes.map((hex) => (
                      <span
                        key={hex}
                        className="w-3 h-3 rounded-sm border border-black/15 dark:border-white/20"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectIllustratedStyle(style)}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? "bg-theme-accent text-white"
                        : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] hover:border-[var(--accent-border)]"
                    }`}
                  >
                    {isSelected ? "Selected" : "Use Style"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: THREE-DIMENSIONAL PERSONAL BRANDING TOOLS (CURATED SUITE)
          ===================================================================== */}
      <section className="bento-card p-5 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                02. Three-Dimensional Artist Branding Suite
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Define the essential building blocks across all three identities so every song, press kit, and artwork speaks the same truth.
              </p>
            </div>
          </div>

          {/* Segmented Dimension Selector */}
          <div
            role="tablist"
            aria-label="Personal Branding Dimensions"
            className="flex items-center gap-1 p-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] shrink-0 overflow-x-auto"
          >
            {(
              [
                { id: "humanBeing", num: "01", label: "Human Being", icon: <Compass className="w-3.5 h-3.5" /> },
                { id: "artist", num: "02", label: "Artist", icon: <Music2 className="w-3.5 h-3.5" /> },
                { id: "citizen", num: "03", label: "Citizen", icon: <Users className="w-3.5 h-3.5" /> },
              ] as const
            ).map((tab) => {
              const active = activeDimension === tab.id;
              const stats = dimensionCompletion[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveDimension(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-theme-accent text-white"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.num}. {tab.label}</span>
                  <span className={`font-mono text-[10px] tabular-nums ${active ? "text-white/85" : "text-[var(--bento-subtle)]"}`}>
                    ({stats.filled}/{stats.total})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Dimension Workbench with Semantic Vector Graphic */}
        {activeDimension === "humanBeing" && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4">
              <DimensionMeaningVector dimension="humanBeing" accentColor={activePalette.accent} />
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Dimension I · The Core Self Behind the Music
                </p>
                <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  Human Being — Archetype, Values, Myth &amp; Tagline
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  Listeners fall in love with the human truth before the rollouts. Anchor your natural personality, lived values, and one-line signature truth.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Brand Archetype
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ARCHETYPE_PRESETS.map((arch) => {
                    const selected = personalBrand.humanBeing.archetype.toLowerCase() === arch.toLowerCase();
                    return (
                      <button
                        key={arch}
                        type="button"
                        onClick={() => onChangePersonalBrand("humanBeing", "archetype", arch)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                          selected
                            ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                            : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        {arch}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={personalBrand.humanBeing.archetype}
                  onChange={(e) => onChangePersonalBrand("humanBeing", "archetype", e.target.value)}
                  placeholder="e.g. The Visionary Rebel · The Nocturnal Storyteller"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Signature Tagline <span className="text-[var(--bento-subtle)] font-normal">(Stamps ID Card &amp; EPK)</span>
                </label>
                <input
                  type="text"
                  value={personalBrand.humanBeing.tagline}
                  onChange={(e) => onChangePersonalBrand("humanBeing", "tagline", e.target.value)}
                  placeholder="e.g. Midnight soul from Lagos to London"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
                <p className="text-[11px] text-[var(--bento-subtle)]">
                  One memorable line someone can repeat in 5 seconds after hearing your track.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Core Values &amp; Beliefs
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.humanBeing.coreValues}
                  onChange={(e) => onChangePersonalBrand("humanBeing", "coreValues", e.target.value)}
                  placeholder="What 3 values guide your art, lyrics, and decisions—even when nobody is watching?"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Personal Myth / Origin Story
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.humanBeing.brandMyth}
                  onChange={(e) => onChangePersonalBrand("humanBeing", "brandMyth", e.target.value)}
                  placeholder="The pivotal studio night, neighborhood root, or turning point behind your artist name."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>
          </div>
        )}

        {activeDimension === "artist" && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4">
              <DimensionMeaningVector dimension="artist" accentColor={activePalette.accent} />
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Dimension II · The Craft, Stage &amp; Visual World
                </p>
                <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  Artist — Art Manifesto, Live Promise, Voice &amp; Aesthetic
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  Translate your sound into words, visual rules, and a clear live/listening experience that KeedoHub&apos;s Creative Studio builds upon.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Art Manifesto
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.artist.manifesto}
                  onChange={(e) => onChangePersonalBrand("artist", "manifesto", e.target.value)}
                  placeholder="Why you make music—what artistic rule or emotion drives every song and cover you put out."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Live &amp; Release Promise
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.artist.livePromise}
                  onChange={(e) => onChangePersonalBrand("artist", "livePromise", e.target.value)}
                  placeholder="What does a fan experience at your live show or on first listen with headphones?"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Brand Voice &amp; Language <span className="text-[var(--bento-subtle)] font-normal">(Syncs to Captions)</span>
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.artist.brandVoice}
                  onChange={(e) => onChangePersonalBrand("artist", "brandVoice", e.target.value)}
                  placeholder="e.g. Poetic, unhurried, direct—conversational Lagos pidgin mixed with reflective storytelling."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Sonic &amp; Stage Aesthetic
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.artist.sonicAesthetic}
                  onChange={(e) => onChangePersonalBrand("artist", "sonicAesthetic", e.target.value)}
                  placeholder="e.g. Analog 35mm film textures, warm obsidian tailoring, neon red stage wash, polyrhythmic guitars."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>
          </div>
        )}

        {activeDimension === "citizen" && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4">
              <DimensionMeaningVector dimension="citizen" accentColor={activePalette.accent} />
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Dimension III · Culture, Audience &amp; Partnership World
                </p>
                <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  Citizen — Mission, Listener Community, Brand Promise &amp; Collabs
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  Great artist brands stand for something larger than a single track—clarify who you gather, what you promise fans, and who belongs in your orbit.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Mission &amp; Cultural Purpose
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.citizen.missionStatement}
                  onChange={(e) => onChangePersonalBrand("citizen", "missionStatement", e.target.value)}
                  placeholder="What conversation, feeling, or community movement does your career champion?"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Core Listener Community
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.citizen.listenerCommunity}
                  onChange={(e) => onChangePersonalBrand("citizen", "listenerCommunity", e.target.value)}
                  placeholder="Describe the day-one listeners who replay your music late at night and bring friends to shows."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Brand Promise to Fans
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.citizen.brandPromise}
                  onChange={(e) => onChangePersonalBrand("citizen", "brandPromise", e.target.value)}
                  placeholder="The standard you keep across every song, video, merch drop, and fan interaction."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--bento-text)]">
                  Aligned Partners &amp; Collaborations
                </label>
                <textarea
                  rows={3}
                  value={personalBrand.citizen.partnerCollabs}
                  onChange={(e) => onChangePersonalBrand("citizen", "partnerCollabs", e.target.value)}
                  placeholder="Producers, fashion houses, film sync worlds, festivals, and co-writers aligned with your aesthetic."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Merged Brand Synthesis Strip (All 3 Dimensions At a Glance) */}
        <div className="pt-5 border-t border-[var(--bento-border)] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              01 · Human Being
            </div>
            <div className="font-bold text-[var(--bento-text)]">
              {personalBrand.humanBeing.archetype || "Archetype not set"}
            </div>
            <p className="text-[var(--bento-muted)] line-clamp-2">
              {personalBrand.humanBeing.coreValues ||
                personalBrand.humanBeing.brandMyth ||
                "Add core values and personal origin story."}
            </p>
          </div>
          <div className="space-y-1 md:border-l md:border-[var(--bento-border)] md:pl-4">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              02 · Artist
            </div>
            <div className="font-bold text-[var(--bento-text)]">
              {genreLine || "Sonic Positioning"}
            </div>
            <p className="text-[var(--bento-muted)] line-clamp-2">
              {personalBrand.artist.manifesto ||
                personalBrand.artist.brandVoice ||
                "Define your art manifesto, live promise, and brand voice."}
            </p>
          </div>
          <div className="space-y-1 md:border-l md:border-[var(--bento-border)] md:pl-4">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              03 · Citizen
            </div>
            <div className="font-bold text-[var(--bento-text)]">
              {personalBrand.citizen.listenerCommunity
                ? personalBrand.citizen.listenerCommunity.slice(0, 48)
                : "Listener Community"}
            </div>
            <p className="text-[var(--bento-muted)] line-clamp-2">
              {personalBrand.citizen.missionStatement ||
                personalBrand.citizen.brandPromise ||
                "Clarify your cultural mission, fan promise, and collabs."}
            </p>
          </div>
        </div>
      </section>

      {/* Read-only Studio Visual Direction directives summary when in focused Identity section */}
      {displayMode === "identity" && (
        <section className="bento-card p-5 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  03. Art Direction, Boundaries &amp; References
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Creative Department visual standards governing photography, composition, consistency rules, and styles to avoid.
                </p>
              </div>
            </div>
            {onSelectSection && (
              <button
                type="button"
                onClick={() => onSelectSection("approval")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <span>{hasPendingProposal ? "Review & Approve Proposal" : "Approval & History"}</span>
              </button>
            )}
          </div>

          {!activeDisplayIdentity ? (
            <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-5 text-center space-y-2">
              <p className="text-sm font-bold text-[var(--bento-text)]">
                No Creative Direction Published Yet
              </p>
              <p className="text-xs text-[var(--bento-muted)] max-w-lg mx-auto">
                Your visual preferences and 3D brand pillars above are saved for KeedoHub&apos;s Creative Department. Submit a brief or check status in the Approval section.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold tabular-nums">
                    {hasPendingProposal
                      ? `Proposed Direction · v${activeDisplayIdentity.versionNumber || 1} (Pending Approval)`
                      : `Approved Active Direction · v${activeDisplayIdentity.versionNumber || 1}`}
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    {activeDisplayIdentity.directionName}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[var(--accent-pill-text)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
              {studioAssignedStyle && (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-[var(--bento-border)]">
                    <DirectionSampleCover
                      directionId={studioAssignedStyle.id}
                      swatches={studioAssignedStyle.swatchHexes}
                      directionName={studioAssignedStyle.name}
                      releaseTitle={displayName}
                      artistName={publicSlug ? `@${publicSlug}` : "Keedohub"}
                      typographyPairing={studioAssignedStyle.typographyPairing}
                      showTypography={true}
                      sampleMode="visual_identity"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                      Studio Illustrated Direction · {studioAssignedStyle.familyLabel}
                    </div>
                    <div className="text-xs font-bold text-[var(--bento-text)]">
                      {studioAssignedStyle.name}
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">
                      {studioAssignedStyle.lineworkAndShading}
                    </p>
                  </div>
                </div>
              )}
              <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                {activeDisplayIdentity.directionSummary}
              </p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border-t border-[var(--bento-border)] pt-4 text-xs">
                <div className="space-y-3">
                  {activeDisplayIdentity.photographyTreatment && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Photography &amp; Portrait Treatment
                      </span>
                      <p className="text-[var(--bento-text)] leading-relaxed">
                        {activeDisplayIdentity.photographyTreatment}
                      </p>
                    </div>
                  )}
                  {Array.isArray(activeDisplayIdentity.imageryRules) &&
                    activeDisplayIdentity.imageryRules.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Imagery Guidance
                        </span>
                        <ul className="space-y-1 text-[var(--bento-muted)]">
                          {activeDisplayIdentity.imageryRules.map((rule, i) => (
                            <li key={i}>— {rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  {Array.isArray(activeDisplayIdentity.compositionRules) &&
                    activeDisplayIdentity.compositionRules.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Composition &amp; Layout Principles
                        </span>
                        <ul className="space-y-1 text-[var(--bento-muted)]">
                          {activeDisplayIdentity.compositionRules.map((rule, i) => (
                            <li key={i}>— {rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  {Array.isArray(activeDisplayIdentity.graphicElements) &&
                    activeDisplayIdentity.graphicElements.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Graphic Elements &amp; Visual Language
                        </span>
                        <p className="text-[var(--bento-muted)]">
                          {activeDisplayIdentity.graphicElements.join(" · ")}
                        </p>
                      </div>
                    )}
                </div>
                <div className="space-y-3">
                  {Array.isArray(activeDisplayIdentity.preferredVisualFamilies) &&
                    activeDisplayIdentity.preferredVisualFamilies.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Preferred Visual Families
                        </span>
                        <p className="text-[var(--bento-text)]">
                          {activeDisplayIdentity.preferredVisualFamilies.join(" · ")}
                        </p>
                      </div>
                    )}
                  {Array.isArray(activeDisplayIdentity.genreCulturalInfluences) &&
                    activeDisplayIdentity.genreCulturalInfluences.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Genre &amp; Cultural Influences
                        </span>
                        <p className="text-[var(--bento-muted)]">
                          {activeDisplayIdentity.genreCulturalInfluences.join(" · ")}
                        </p>
                      </div>
                    )}
                  {Array.isArray(activeDisplayIdentity.consistencyRules) &&
                    activeDisplayIdentity.consistencyRules.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Visual Consistency Guide
                        </span>
                        <ul className="space-y-1 text-[var(--bento-muted)]">
                          {activeDisplayIdentity.consistencyRules.map((rule, i) => (
                            <li key={i}>— {rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  {Array.isArray(activeDisplayIdentity.avoidRules) &&
                    activeDisplayIdentity.avoidRules.length > 0 && (
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                          Styles to Avoid
                        </span>
                        <ul className="space-y-1 text-[var(--bento-muted)]">
                          {activeDisplayIdentity.avoidRules.map((rule, i) => (
                            <li key={i}>— {rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              </div>
              {safeReferenceUrls.length > 0 && (
                <div className="border-t border-[var(--bento-border)] pt-4 space-y-2">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                    Reference Artwork &amp; Imagery
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {safeReferenceUrls.slice(0, 4).map((url, idx) => (
                      <a
                        key={`${url}-${idx}`}
                        href={url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="block rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden hover:border-[var(--accent-border)]"
                      >
                        <img
                          src={url}
                          alt={`Creative reference ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover"
                          loading="lazy"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      </>
      )}

      {/* =====================================================================
          SECTION 3: KEEDOHUB STUDIO CREATIVE DIRECTION & GOVERNANCE
          ===================================================================== */}
      {showApprovalContent && (
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                {displayMode === "approval"
                  ? "Identity Approval & Studio Review"
                  : "03. KeedoHub Studio Creative Direction"}
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                {displayMode === "approval"
                  ? "Preview the proposed visual direction, grant likeness consent, approve or request revisions, and inspect version history."
                  : "Formal visual identity directions crafted by KeedoHub's creative directors from your Artist DNA and brand pillars."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {(identityHistory.length > 0 || identityRevisionEvents.length > 0) && (
              <button
                type="button"
                onClick={() => setShowIdentityHistory((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                <span>Version History</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[var(--accent-pill-text)] shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{statusMeta.label}</span>
            </span>
          </div>
        </div>

        {/* Likeness Consent Control */}
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[var(--bento-text)]">
              Artist Likeness Consent
            </div>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Allow KeedoHub Studio to reference your uploaded artist portraits in cover art and promotional campaign proposals.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap">
            <input
              type="checkbox"
              checked={likenessConsentApproved}
              disabled={savingLikeness}
              onChange={(e) => onToggleLikenessConsent(e.target.checked)}
              className="rounded border-[var(--bento-border)]"
            />
            <span>{likenessConsentApproved ? "Consent Granted" : "Consent Not Granted"}</span>
          </label>
        </div>

        <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{statusMeta.helper}</p>

        {/* Artist Brief -> Admin Studio Approval Loop */}
        {brandBriefPendingReview ? (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Brand Brief Queued for Admin Studio Approval</span>
              </div>
              <p className="text-[11px] text-[var(--bento-muted)]">
                KeedoHub Creative Directors received your 3D Brand pillars and DNA preferences
                {brandBriefSubmittedAt ? ` on ${formatIdentityDate(brandBriefSubmittedAt)}` : ""}.
                You will get a direct alert once a proposal is ready for your sign-off.
              </p>
            </div>
          </div>
        ) : (
          onSubmitIdentityBrief &&
          !hasPendingProposal && (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
              <input
                type="text"
                value={briefNoteDraft}
                onChange={(e) => setBriefNoteDraft(e.target.value)}
                placeholder="Optional creative note for Admin Studio (e.g. align next release look with Acoustic/Heritage mood)..."
                className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
              />
              <button
                type="button"
                disabled={submittingBrief}
                onClick={() => {
                  onSubmitIdentityBrief(briefNoteDraft);
                  setBriefNoteDraft("");
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {submittingBrief ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {submittingBrief
                    ? "Submitting..."
                    : approvedVisualIdentity
                    ? "Request Studio Refresh"
                    : "Submit for Studio Approval"}
                </span>
              </button>
            </div>
          )
        )}

        {artistIdentityFeedback && (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 px-3.5 py-2.5 text-xs text-[var(--bento-text)]">
            <span className="font-semibold">Your latest feedback:</span> {artistIdentityFeedback}
          </div>
        )}

        {hasPendingProposal && approvedVisualIdentity && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs text-[var(--bento-text)]">
            Currently active:{" "}
            <strong className="tabular-nums">
              {approvedVisualIdentity.directionName} (v{approvedVisualIdentity.versionNumber || 1})
            </strong>
            . It stays live across releases until you approve this new proposal.
          </div>
        )}

        {!activeDisplayIdentity ? (
          <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 text-center space-y-2">
            <Sparkles className="w-6 h-6 mx-auto text-[var(--accent-pill-text)] opacity-80" />
            <p className="text-sm font-bold text-[var(--bento-text)]">
              Studio Creative Direction Proposal Pending
            </p>
            <p className="text-xs text-[var(--bento-muted)] max-w-lg mx-auto">
              {displayMode === "approval"
                ? "Your Artist Profile and Creative Identity preferences are synced live. Once KeedoHub Studio publishes a bespoke visual direction from your brief, you can preview and approve it right here."
                : "Your Three-Dimensional Brand Pillars and Artist ID Card above are synced live. Once KeedoHub Studio publishes a bespoke visual direction from your brief, you can review and approve it right here."}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold tabular-nums">
                  {hasPendingProposal
                    ? `Studio Proposal Pending Approval · v${activeDisplayIdentity.versionNumber || 1}`
                    : `Approved Active Identity · v${activeDisplayIdentity.versionNumber || 1}`}
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {activeDisplayIdentity.directionName}
                </h3>
                {activeDisplayIdentity.approvedAt && !hasPendingProposal && (
                  <p className="text-[11px] text-[var(--bento-subtle)]">
                    Approved {formatIdentityDate(activeDisplayIdentity.approvedAt)}
                  </p>
                )}
              </div>

              {hasPendingProposal && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => onRespondCreativeIdentity("approve")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Identity</span>
                  </button>
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => onToggleRevisionInput(!showRevisionInput)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-bold text-sky-300 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Request Changes</span>
                  </button>
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => {
                      if (!identityFeedbackDraft.trim()) {
                        onToggleRevisionInput(true);
                        onNotify("Please enter a short note explaining why you are declining.", "info");
                        return;
                      }
                      onRespondCreativeIdentity("reject");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>

            {showRevisionInput && hasPendingProposal && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3.5 space-y-2.5">
                <label className="block text-xs font-bold text-sky-200">
                  Feedback for KeedoHub Studio
                </label>
                <textarea
                  rows={2}
                  value={identityFeedbackDraft}
                  onChange={(e) => onChangeIdentityFeedbackDraft(e.target.value)}
                  placeholder="Share what colors, typography, mood, or visual boundaries should change..."
                  className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleRevisionInput(false)}
                    className="px-3 py-1 text-xs text-[var(--bento-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => onRespondCreativeIdentity("request_changes")}
                    className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500 cursor-pointer"
                  >
                    Send Revision Notes
                  </button>
                </div>
              </div>
            )}

            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              {activeDisplayIdentity.directionSummary}
            </p>

            {studioAssignedStyle && (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 flex flex-col sm:flex-row sm:items-center gap-3.5">
                <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-[var(--bento-border)]">
                  <DirectionSampleCover
                    directionId={studioAssignedStyle.id}
                    swatches={studioAssignedStyle.swatchHexes}
                    directionName={studioAssignedStyle.name}
                    releaseTitle={displayName}
                    artistName={publicSlug ? `@${publicSlug}` : "Keedohub"}
                    typographyPairing={studioAssignedStyle.typographyPairing}
                    showTypography={true}
                    sampleMode="visual_identity"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                    Visual Identity Art Language · {studioAssignedStyle.familyLabel}
                  </span>
                  <div className="text-xs font-bold text-[var(--bento-text)]">
                    {studioAssignedStyle.name}
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    {studioAssignedStyle.lineworkAndShading}
                  </p>
                </div>
              </div>
            )}

            {/* Compact Palette & Typography Preview Snapshot inside Approval view */}
            {displayMode === "approval" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5">
                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                    Color Palette Snapshot
                  </span>
                  <div className="flex items-center gap-2">
                    {(["primary", "secondary", "accent", "canvas", "ink"] as const).map((key) => (
                      <div key={key} className="flex-1 min-w-0 text-center space-y-1">
                        <span
                          className="block h-7 rounded-md border border-black/15 dark:border-white/15"
                          style={{ backgroundColor: activePalette[key] }}
                          title={`${key}: ${activePalette[key]}`}
                        />
                        <span className="block font-mono text-[9px] text-[var(--bento-muted)] uppercase truncate">
                          {key}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-1 md:border-l md:border-[var(--bento-border)] md:pl-3.5 flex flex-col justify-center">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                    Typography Direction
                  </span>
                  <div className="text-xs font-bold text-[var(--bento-text)] truncate">
                    {activeHeadingFont} <span className="font-normal text-[var(--bento-subtle)]">/</span> {activeBodyFont}
                  </div>
                  {(activeDisplayIdentity.typographyDirection?.treatmentNotes || typographyNotes) && (
                    <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">
                      {activeDisplayIdentity.typographyDirection?.treatmentNotes || typographyNotes}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Studio Visual & Composition Directives */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border-t border-[var(--bento-border)] pt-4 text-xs">
              <div className="space-y-3">
                {activeDisplayIdentity.photographyTreatment && (
                  <div>
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                      Photography &amp; Portrait Treatment
                    </span>
                    <p className="text-[var(--bento-text)] leading-relaxed">
                      {activeDisplayIdentity.photographyTreatment}
                    </p>
                  </div>
                )}

                {Array.isArray(activeDisplayIdentity.imageryRules) &&
                  activeDisplayIdentity.imageryRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Imagery Guidance
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.imageryRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.compositionRules) &&
                  activeDisplayIdentity.compositionRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Composition &amp; Layout Principles
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.compositionRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.graphicElements) &&
                  activeDisplayIdentity.graphicElements.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Graphic Elements &amp; Visual Language
                      </span>
                      <p className="text-[var(--bento-muted)]">
                        {activeDisplayIdentity.graphicElements.join(" · ")}
                      </p>
                    </div>
                  )}
              </div>

              <div className="space-y-3">
                {Array.isArray(activeDisplayIdentity.preferredVisualFamilies) &&
                  activeDisplayIdentity.preferredVisualFamilies.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Preferred Visual Families
                      </span>
                      <p className="text-[var(--bento-text)]">
                        {activeDisplayIdentity.preferredVisualFamilies.join(" · ")}
                      </p>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.genreCulturalInfluences) &&
                  activeDisplayIdentity.genreCulturalInfluences.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Genre &amp; Cultural Influences
                      </span>
                      <p className="text-[var(--bento-muted)]">
                        {activeDisplayIdentity.genreCulturalInfluences.join(" · ")}
                      </p>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.consistencyRules) &&
                  activeDisplayIdentity.consistencyRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Visual Consistency Guide
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.consistencyRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.avoidRules) &&
                  activeDisplayIdentity.avoidRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Styles to Avoid
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.avoidRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            </div>

            {safeReferenceUrls.length > 0 && (
              <div className="border-t border-[var(--bento-border)] pt-4 space-y-2">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Reference Artwork &amp; Imagery
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {safeReferenceUrls.slice(0, 4).map((url, idx) => (
                    <a
                      key={`${url}-${idx}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="block rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden hover:border-[var(--accent-border)]"
                    >
                      <img
                        src={url}
                        alt={`Creative reference ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover"
                        loading="lazy"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {showIdentityHistory && (identityHistory.length > 0 || identityRevisionEvents.length > 0) && (
          <div className="border-t border-[var(--bento-border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                Approved Version History
              </span>
              <span className="text-[10px] text-[var(--bento-subtle)]">
                Prior releases keep their original approved identity
              </span>
            </div>

            {identityHistory.length > 0 && (
              <div className="divide-y divide-[var(--bento-border)] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                {identityHistory.map((ver) => (
                  <div
                    key={ver.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[var(--bento-text)] tabular-nums">
                        v{ver.versionNumber || 1} — {ver.directionName}
                      </span>
                      <span className="ml-2 text-[11px] text-[var(--bento-muted)]">
                        {ver.approvedAt ? `Approved ${formatIdentityDate(ver.approvedAt)}` : ""}
                        {ver.supersededAt ? ` · Superseded ${formatIdentityDate(ver.supersededAt)}` : ""}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                      Superseded
                    </span>
                  </div>
                ))}
              </div>
            )}

            {identityRevisionEvents.length > 0 && (
              <div className="space-y-1">
                {identityRevisionEvents.slice(0, 8).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-[var(--bento-border)]/40 text-[11px]"
                  >
                    <span className="text-[var(--bento-muted)]">
                      {ev.note || ev.event.replace(/_/g, " ")}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                      {formatIdentityDate(ev.at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* FULL-SIZE VISUAL IDENTITY STYLE INSPECTOR MODAL */}
      {inspectedStyleId &&
        (() => {
          const currentIndex = ILLUSTRATED_IDENTITY_DIRECTIONS.findIndex(
            (d) => d.id === inspectedStyleId
          );
          const item = currentIndex >= 0 ? ILLUSTRATED_IDENTITY_DIRECTIONS[currentIndex] : null;
          if (!item) return null;
          const prevItem =
            ILLUSTRATED_IDENTITY_DIRECTIONS[
              (currentIndex - 1 + ILLUSTRATED_IDENTITY_DIRECTIONS.length) %
                ILLUSTRATED_IDENTITY_DIRECTIONS.length
            ];
          const nextItem =
            ILLUSTRATED_IDENTITY_DIRECTIONS[
              (currentIndex + 1) % ILLUSTRATED_IDENTITY_DIRECTIONS.length
            ];
          const isSelected = selectedVisualDirectionId === item.id;

          return (
            <div
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label={`${item.name} visual identity inspector`}
              onClick={() => setInspectedStyleId(null)}
            >
              <div
                className="w-full max-w-4xl rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                      Visual Identity Style {String(currentIndex + 1).padStart(2, "0")} of{" "}
                      {ILLUSTRATED_IDENTITY_DIRECTIONS.length} · {item.familyLabel}
                    </p>
                    <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
                      {item.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInspectedStyleId(prevItem.id)}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      aria-label="Previous visual identity style"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectedStyleId(nextItem.id)}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      aria-label="Next visual identity style"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectedStyleId(null)}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      aria-label="Close inspector"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className="md:col-span-6 space-y-2.5">
                    <div className="rounded-xl overflow-hidden border border-[var(--bento-border)] shadow-lg">
                      <DirectionSampleCover
                        directionId={item.id}
                        swatches={item.swatchHexes}
                        directionName={item.name}
                        releaseTitle={sampleCardTitle}
                        artistName={sampleCardArtist}
                        typographyPairing={item.typographyPairing}
                        showTypography={true}
                        sampleMode="visual_identity"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--bento-muted)]">
                      <span className="font-mono">
                        {sampleCardTitle} · {sampleCardArtist}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewSampleMode((m) => (m === "artist" ? "sample" : "artist"))
                        }
                        className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer"
                      >
                        {previewSampleMode === "sample"
                          ? `Show "${displayName}"`
                          : 'Show "SAMPLE / Keedohub"'}
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-6 space-y-3 text-xs">
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1">
                      <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)]">
                        Identity Mood
                      </span>
                      <p className="text-[var(--bento-text)] leading-relaxed">{item.tagline}</p>
                    </div>
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1">
                      <span className="font-mono text-[10px] font-bold uppercase text-[var(--bento-subtle)]">
                        Visual Language &amp; Worldbuilding
                      </span>
                      <p className="text-[var(--bento-muted)] leading-relaxed">
                        {item.visualLanguage}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1">
                      <span className="font-mono text-[10px] font-bold uppercase text-[var(--bento-subtle)]">
                        Ink &amp; Shading Craft
                      </span>
                      <p className="text-[var(--bento-muted)] leading-relaxed">
                        {item.lineworkAndShading}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1">
                      <span className="font-mono text-[10px] font-bold uppercase text-[var(--bento-subtle)]">
                        Color &amp; Surface Notes
                      </span>
                      <p className="text-[var(--bento-muted)] leading-relaxed">
                        {item.colorStrategy} · {item.textureNotes}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.swatchHexes.map((hex) => (
                          <span
                            key={hex}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-1 font-mono text-[10px] text-[var(--bento-text)]"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-sm border border-black/15 dark:border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                            {hex}
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectIllustratedStyle(item);
                          setInspectedStyleId(null);
                        }}
                        className="rounded-lg bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        {isSelected ? "Active Style" : "Select as My Visual Identity Style"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
