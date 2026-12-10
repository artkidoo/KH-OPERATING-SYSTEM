import React from "react";
import { jsPDF } from "jspdf";
import {
  BrandCreativePaletteVariantId,
  BrandCreativeTreatmentId,
  BrandDesignTokenSnapshot,
  BrandRoomBrandKit,
  BrandRoomContactTreatmentId,
  BrandRoomIllustrationId,
  BrandRoomLayoutId,
} from "../types";
import {
  buildIllustrationSvgMarkup,
  buildOfficialKeedoLogoSvgMarkup,
  EditorialIllustrationStage,
  IllustrationBox,
  OfficialKeedoLogoMark,
} from "../components/admin/brandRoomIllustrations";

export interface NeutralArtboardFormat {
  id: string;
  aspectRatio: string;
  width: number;
  height: number;
  label?: string;
}

export interface NeutralArtboardPalette {
  id: string;
  name: string;
  background: string;
  surface: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
}

export interface ArtboardBrandIdentity {
  mode: "keedohub_brand_room" | "member_brand";
  brandName: string;
  tagline?: string;
  logoUrl?: string;
  headingFont?: string;
  bodyFont?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  website?: string;
  market?: string;
  keedoBrandKit?: BrandRoomBrandKit;
}

export interface NeutralArtboardSpec {
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  layoutId: BrandRoomLayoutId;
  illustrationId?: BrandRoomIllustrationId;
  contactTreatment?: BrandRoomContactTreatmentId;
  categoryLabel?: string;
  imageUrl?: string;
  treatmentIds?: BrandCreativeTreatmentId[];
  showLogo?: boolean;
  showFooter?: boolean;
  footerLeftText?: string;
  footerRightText?: string;
  specCells?: Array<{ k: string; v: string }>;
}

export function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function cleanArtboardCopy(str: string): string {
  return String(str || "")
    .replace(/\s*\/\/\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeHexColor(input: string | undefined, fallback: string): string {
  const raw = String(input || "").trim();
  const match = raw.match(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/);
  if (!match) return fallback;
  if (match[1].length === 3) {
    const [r, g, b] = match[1].split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return `#${match[1].toUpperCase()}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex, "#0F172A").slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  const r = Math.round(a.r * (1 - w) + b.r * w);
  const g = Math.round(a.g * (1 - w) + b.g * w);
  const bl = Math.round(a.b * (1 - w) + b.b * w);
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`.toUpperCase();
}

export function getInkContrastForHex(hex: string): "#FFFFFF" | "#0F172A" {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0F172A" : "#FFFFFF";
}

export function isSafeArtboardImageUrl(url?: string): boolean {
  const trimmed = String(url || "").trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/uploads/")) return true;
  if (/^https:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) return true;
  return false;
}

export function wrapArtboardTextLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number
): string[] {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (!cleaned || maxLines <= 0) return [];
  const safeMaxChars = Math.max(8, Math.floor(maxCharsPerLine));
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  let truncated = false;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= safeMaxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) {
        truncated = true;
        current = "";
        break;
      }
      if (word.length > safeMaxChars) {
        current = word.slice(0, Math.max(4, safeMaxChars - 1)) + "…";
        truncated = true;
      } else {
        current = word;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length >= maxLines) {
    truncated = true;
  }
  if (truncated && lines.length > 0) {
    const lastIdx = lines.length - 1;
    const last = lines[lastIdx];
    if (last && !last.endsWith("…")) {
      lines[lastIdx] = last.replace(/[.,;:!?]?$/, "") + "…";
    }
  }
  return lines;
}

export function slugifyArtboardFilename(title: string, fallback = "creative-asset"): string {
  return (
    String(title || fallback)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || fallback
  );
}

/**
 * Generates 6 cohesive Brand-DNA-adaptive palettes guaranteeing accessible text contrast
 * across dark, ivory, primary-color, secondary-color, warm sandstone, and obsidian moods.
 */
export function deriveMemberBrandPalettes(
  tokens?: Partial<BrandDesignTokenSnapshot>
): Record<BrandCreativePaletteVariantId, NeutralArtboardPalette> {
  const primary = normalizeHexColor(tokens?.primaryColor, "#18181B");
  const secondary = normalizeHexColor(tokens?.secondaryColor, "#334155");
  const accentRaw = normalizeHexColor(tokens?.accentColor, "#E11D48");

  const darkBg = mixHex(primary, "#09090B", 0.78);
  const darkSurface = mixHex(primary, "#18181B", 0.62);
  const darkAccent =
    getInkContrastForHex(accentRaw) === "#0F172A"
      ? accentRaw
      : mixHex(accentRaw, "#FFFFFF", 0.14);

  const primaryInk = getInkContrastForHex(primary);
  const primaryMuted =
    primaryInk === "#FFFFFF" ? mixHex(primary, "#FFFFFF", 0.72) : mixHex(primary, "#0F172A", 0.68);
  const primarySurface =
    primaryInk === "#FFFFFF" ? mixHex(primary, "#FFFFFF", 0.1) : mixHex(primary, "#0F172A", 0.08);
  const primaryAccent =
    Math.abs(
      hexToRgb(accentRaw).r + hexToRgb(accentRaw).g + hexToRgb(accentRaw).b -
        (hexToRgb(primary).r + hexToRgb(primary).g + hexToRgb(primary).b)
    ) < 120
      ? primaryInk === "#FFFFFF"
        ? "#FDE047"
        : "#0F172A"
      : accentRaw;

  const secondaryInk = getInkContrastForHex(secondary);
  const secondaryMuted =
    secondaryInk === "#FFFFFF"
      ? mixHex(secondary, "#FFFFFF", 0.72)
      : mixHex(secondary, "#0F172A", 0.65);
  const secondarySurface =
    secondaryInk === "#FFFFFF"
      ? mixHex(secondary, "#FFFFFF", 0.12)
      : mixHex(secondary, "#0F172A", 0.08);

  const lightBg = mixHex("#FAFAF9", primary, 0.04);
  const lightSurface = mixHex("#F4F4F5", secondary, 0.07);
  const lightAccent =
    getInkContrastForHex(accentRaw) === "#FFFFFF" ? accentRaw : mixHex(accentRaw, "#0F172A", 0.35);

  return {
    brand_dark: {
      id: "brand_dark",
      name: "Deep Brand Contrast",
      background: darkBg,
      surface: darkSurface,
      accent: darkAccent,
      textPrimary: "#FAFAFA",
      textMuted: mixHex(darkBg, "#FFFFFF", 0.65),
    },
    brand_light: {
      id: "brand_light",
      name: "Clean Studio Ivory",
      background: lightBg,
      surface: lightSurface,
      accent: lightAccent,
      textPrimary: "#0F172A",
      textMuted: "#475569",
    },
    brand_primary: {
      id: "brand_primary",
      name: "Brand Primary Immersion",
      background: primary,
      surface: primarySurface,
      accent: primaryAccent,
      textPrimary: primaryInk,
      textMuted: primaryMuted,
    },
    brand_secondary: {
      id: "brand_secondary",
      name: "Brand Secondary Studio",
      background: secondary,
      surface: secondarySurface,
      accent: primaryAccent,
      textPrimary: secondaryInk,
      textMuted: secondaryMuted,
    },
    editorial_stone: {
      id: "editorial_stone",
      name: "Warm Sand & Sandstone",
      background: "#F5F0E8",
      surface: "#EAE2D3",
      accent: lightAccent,
      textPrimary: "#1C1917",
      textMuted: "#57534E",
    },
    high_contrast_ink: {
      id: "high_contrast_ink",
      name: "Executive Obsidian",
      background: "#0B0D12",
      surface: "#151922",
      accent: accentRaw,
      textPrimary: "#FFFFFF",
      textMuted: "#94A3B8",
    },
  };
}

const FALLBACK_KEEDO_KIT: BrandRoomBrandKit = {
  brandName: "KEEDOHUB",
  tagline: "Creative Infrastructure for Artists & Businesses",
  officialEmail: "official_keedohub@gmail.com",
  emailConfirmedByOwner: false,
  phoneNumber: "+234-810-446-5924",
  whatsappNumber: "+234-810-446-5924",
  whatsappUrl: "https://wa.me/2348104465924",
  location: "Lagos, Nigeria",
  websiteUrl: "https://keedohub.com.ng",
  instagramHandle: "",
  xHandle: "",
  linkedinHandle: "",
  youtubeHandle: "",
  logoVariant: "official_kh",
};

function resolveKeedoContactLines(
  treatment: BrandRoomContactTreatmentId,
  brandKit?: BrandRoomBrandKit
): { primary: string; secondary: string; badge?: string } {
  const kit = { ...FALLBACK_KEEDO_KIT, ...(brandKit || {}) };
  const email = kit.emailConfirmedByOwner ? (kit.officialEmail || "").trim() : "";
  const whatsapp = (kit.whatsappNumber || kit.phoneNumber || "").trim();
  const location = (kit.location || "").trim();
  const website = (kit.websiteUrl || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const handles = [kit.instagramHandle, kit.xHandle, kit.linkedinHandle]
    .map((h) => (h || "").trim())
    .filter(Boolean)
    .slice(0, 2);

  switch (treatment) {
    case "none":
      return { primary: "", secondary: "" };
    case "signature":
      return {
        primary: website ? `${website} · ${kit.tagline}` : `${kit.brandName} · ${kit.tagline}`,
        secondary: location || "ARTIST OS + BRAND OS",
      };
    case "minimal_footer":
      return {
        primary: [website, email].filter(Boolean).join(" · ") || "KEEDOHUB CREATIVE OS",
        secondary: location,
      };
    case "cta_footer":
      return {
        primary: [website, email, whatsapp ? `WhatsApp ${whatsapp}` : ""]
          .filter(Boolean)
          .slice(0, 2)
          .join(" · "),
        secondary: location || "CREATIVE OS",
      };
    case "whatsapp_response":
      return {
        primary: whatsapp ? `WHATSAPP STUDIO: ${whatsapp}` : email,
        secondary: [email, location].filter(Boolean).join(" · "),
        badge: whatsapp ? `WhatsApp ${whatsapp}` : email,
      };
    case "contact_panel":
      return {
        primary: [email, whatsapp ? `Tel/WA ${whatsapp}` : ""].filter(Boolean).join("  |  "),
        secondary: [location, website].filter(Boolean).join(" · "),
      };
    case "end_card":
      return {
        primary: [email, whatsapp, website].filter(Boolean).join(" · "),
        secondary: handles.length > 0 ? handles.join(" · ") : location,
      };
    case "website_strip":
      return {
        primary:
          [website, handles[0], location].filter(Boolean).join(" · ") ||
          `${kit.brandName} · ${location}`,
        secondary: email,
      };
    default:
      return {
        primary: [email, whatsapp].filter(Boolean).join(" · "),
        secondary: location,
      };
  }
}

export interface ComputedNeutralArtboardLayout {
  w: number;
  h: number;
  isWide: boolean;
  isPortrait: boolean;
  isVertical9x16: boolean;
  isCentered: boolean;
  isSplit: boolean;
  isManifesto: boolean;
  padX: number;
  padYTop: number;
  padYBottom: number;
  scale: number;
  textAnchor: "start" | "middle";
  anchorX: number;
  textColumnX: number;
  availableTextWidth: number;
  topBarY: number;
  topRuleY: number;
  eyebrowY: number;
  eyebrowText: string;
  headlineStartY: number;
  headlineSize: number;
  headlineLineHeight: number;
  headlineLines: string[];
  afterHeadlineY: number;
  subSize: number;
  subLineHeight: number;
  subLines: string[];
  afterSubY: number;
  bodySize: number;
  bodyLineHeight: number;
  bodyLines: string[];
  eyebrowSize: number;
  specStripY: number;
  specStripH: number;
  specCells: Array<{ k: string; v: string }>;
  contactBoxY: number;
  contactBoxH: number;
  ctaX: number;
  ctaY: number;
  ctaW: number;
  ctaH: number;
  footerY: number;
  splitX: number;
  illustrationBox: IllustrationBox;
  illustrationOpacity: number;
  illustrationFramed: boolean;
  categoryHeaderLabel: string;
  illustrationId: BrandRoomIllustrationId;
  contactTreatment: BrandRoomContactTreatmentId;
  contactInfo: { primary: string; secondary: string; badge?: string };
  showLogo: boolean;
  showFooter: boolean;
  footerLeftText: string;
  footerRightText: string;
  displayFontFamily: string;
  bodyFontFamily: string;
}

export function computeNeutralArtboardLayout(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  identity: ArtboardBrandIdentity
): ComputedNeutralArtboardLayout {
  const w = Math.max(320, Number(format.width) || 1080);
  const h = Math.max(320, Number(format.height) || 1080);
  const isVertical9x16 = format.aspectRatio === "9:16";
  const isPortrait = h > w * 1.12;
  const isWide = w > h * 1.32;
  const scale = Math.min(w, h) / 1080;

  const layoutId = spec.layoutId || "illustrated_story";
  const illustrationId: BrandRoomIllustrationId =
    spec.illustrationId || "brand_identity_architecture";
  const contactTreatment: BrandRoomContactTreatmentId =
    spec.contactTreatment || (identity.mode === "keedohub_brand_room" ? "cta_footer" : "minimal_footer");

  const contactInfo =
    identity.mode === "keedohub_brand_room"
      ? resolveKeedoContactLines(contactTreatment, identity.keedoBrandKit)
      : {
          primary: cleanArtboardCopy(
            spec.footerLeftText ||
              [identity.brandName, identity.tagline].filter(Boolean).join(" · ")
          ),
          secondary: cleanArtboardCopy(
            spec.footerRightText ||
              [identity.website?.replace(/^https?:\/\//i, ""), identity.market]
                .filter(Boolean)
                .join(" · ") ||
              `${w}×${h}PX`
          ),
        };

  const isCentered = layoutId === "monolith_quote" || layoutId === "spotlight_metric";
  const isSplit = layoutId === "split_showcase" || layoutId === "manifesto_column";
  const isTopVisual =
    layoutId === "illustrated_story" ||
    layoutId === "diagram_explainer" ||
    layoutId === "collage_poster";
  const isInsetVisual =
    layoutId === "swiss_editorial" ||
    layoutId === "product_release_grid" ||
    layoutId === "brutalist_typo";
  const isManifesto = layoutId === "manifesto_column";

  const padX = Math.round(w * 0.076);
  const letterboxH = layoutId === "cinematic_banner" ? Math.round(h * 0.08) : 0;

  const padYTop = isVertical9x16
    ? Math.round(h * 0.11)
    : layoutId === "cinematic_banner"
    ? Math.max(Math.round(h * 0.108), letterboxH + Math.round(22 * scale))
    : Math.round(h * 0.074);
  const padYBottom = isVertical9x16
    ? Math.round(h * 0.115)
    : layoutId === "cinematic_banner"
    ? Math.max(Math.round(h * 0.108), letterboxH + Math.round(22 * scale))
    : Math.round(h * 0.074);

  const topBarY = padYTop;
  const logoH = Math.round(30 * scale);
  const topRuleY = topBarY + logoH + Math.round(14 * scale);
  const footerY = h - padYBottom;

  const splitX = isSplit ? Math.round(w * (isWide ? 0.54 : 0.56)) : w;
  const manifestoGutterOffset = isManifesto ? Math.round(40 * scale) : 0;

  let illustrationBox: IllustrationBox;
  let illustrationOpacity = 1;
  let illustrationFramed = true;

  const contentInnerW = w - padX * 2;
  const contentAreaTop = topRuleY + Math.round(22 * scale);

  if (isSplit) {
    const colGap = Math.round(28 * scale);
    const panelX = splitX + colGap * 0.45;
    const panelW = w - padX - panelX;
    const panelH = Math.max(180 * scale, footerY - Math.round(40 * scale) - contentAreaTop);
    illustrationBox = {
      x: panelX,
      y: contentAreaTop,
      w: panelW,
      h: panelH,
    };
    illustrationFramed = true;
  } else if (isTopVisual && !isWide) {
    const stageH = Math.round(isVertical9x16 ? h * 0.34 : isPortrait ? h * 0.38 : h * 0.37);
    illustrationBox = {
      x: padX,
      y: contentAreaTop,
      w: contentInnerW,
      h: stageH,
    };
    illustrationFramed = layoutId !== "illustrated_story";
  } else if (isTopVisual && isWide) {
    const stageW = Math.round(contentInnerW * 0.41);
    illustrationBox = {
      x: w - padX - stageW,
      y: contentAreaTop,
      w: stageW,
      h: Math.round(footerY - contentAreaTop - Math.round(42 * scale)),
    };
    illustrationFramed = true;
  } else if (isInsetVisual) {
    const insetW = Math.round(contentInnerW * (isWide ? 0.34 : 0.38));
    const insetH = Math.round((isWide ? 240 : 285) * scale);
    illustrationBox = {
      x: w - padX - insetW,
      y: contentAreaTop + Math.round(4 * scale),
      w: insetW,
      h: insetH,
    };
    illustrationFramed = true;
  } else if (layoutId === "monolith_quote" || layoutId === "spotlight_metric") {
    const crestW = Math.round(contentInnerW * (isWide ? 0.24 : 0.44));
    const crestH = Math.round((isWide ? 128 : 210) * scale);
    illustrationBox = {
      x: (w - crestW) / 2,
      y: contentAreaTop,
      w: crestW,
      h: crestH,
    };
    illustrationOpacity = 0.92;
    illustrationFramed = layoutId === "spotlight_metric";
  } else if (layoutId === "cinematic_banner") {
    illustrationBox = {
      x: Math.round(w * 0.36),
      y: contentAreaTop,
      w: Math.round(w * 0.58),
      h: Math.round(footerY - contentAreaTop - Math.round(40 * scale)),
    };
    illustrationOpacity = 0.34;
    illustrationFramed = false;
  } else if (isPortrait || isVertical9x16) {
    const stageH = Math.round(h * 0.27);
    illustrationBox = {
      x: padX,
      y: contentAreaTop,
      w: contentInnerW,
      h: stageH,
    };
    illustrationOpacity = 0.9;
    illustrationFramed = true;
  } else {
    const stageW = Math.round(contentInnerW * (isWide ? 0.4 : 0.44));
    const stageH = Math.round(
      isWide ? footerY - contentAreaTop - Math.round(42 * scale) : 340 * scale
    );
    illustrationBox = {
      x: w - padX - stageW,
      y: contentAreaTop + Math.round(8 * scale),
      w: stageW,
      h: stageH,
    };
    illustrationOpacity = 0.88;
    illustrationFramed = false;
  }

  const textColumnX = isCentered ? padX : padX + manifestoGutterOffset;
  let rightBoundary = w - padX;

  if (isSplit) {
    rightBoundary = splitX - Math.round(24 * scale);
  } else if (isWide && isTopVisual) {
    rightBoundary = illustrationBox.x - Math.round(30 * scale);
  } else if (isInsetVisual && !isPortrait && !isVertical9x16) {
    rightBoundary = illustrationBox.x - Math.round(26 * scale);
  } else if (layoutId === "kinetic_poster" && !isPortrait && !isVertical9x16) {
    rightBoundary = illustrationBox.x - Math.round(28 * scale);
  }

  const availableTextWidth = Math.max(180, rightBoundary - textColumnX);
  const textAnchor: "start" | "middle" = isCentered ? "middle" : "start";
  const anchorX = isCentered ? w / 2 : textColumnX;

  const hasContactPanel =
    identity.mode === "keedohub_brand_room" &&
    (contactTreatment === "contact_panel" ||
      contactTreatment === "whatsapp_response" ||
      contactTreatment === "end_card");
  const contactBoxH = hasContactPanel ? Math.round((isWide ? 48 : 58) * scale) : 0;
  const contactBoxY = hasContactPanel
    ? footerY - Math.round(32 * scale) - contactBoxH
    : footerY - Math.round(24 * scale);

  const ctaH = Math.round((isWide ? 48 : 54) * scale);
  const ctaDefault = identity.mode === "keedohub_brand_room" ? "Explore KeedoHub" : "Explore Offer";
  const ctaLabelText = cleanArtboardCopy(spec.ctaLabel || ctaDefault);
  const narrowCtaWidth =
    isSplit || (isWide && (isTopVisual || layoutId === "kinetic_poster"));
  const ctaW = Math.min(
    narrowCtaWidth ? availableTextWidth : contentInnerW,
    Math.max(220 * scale, ctaLabelText.length * 12.5 * scale + 84 * scale)
  );
  const ctaY =
    (hasContactPanel ? contactBoxY : footerY - Math.round(28 * scale)) -
    Math.round(18 * scale) -
    ctaH;
  const ctaX = isCentered ? (w - ctaW) / 2 : textColumnX;

  const specCells =
    spec.specCells && spec.specCells.length > 0
      ? spec.specCells.slice(0, 3)
      : identity.mode === "keedohub_brand_room"
      ? [
          { k: "ARTIST OS", v: "Releases + Covers" },
          { k: "BRAND OS", v: "Identity + Docs" },
          { k: "STUDIO QC", v: "Master Delivery" },
        ]
      : [
          { k: "BRAND", v: identity.brandName || "Brand Edition" },
          { k: "FORMAT", v: format.aspectRatio || "1:1" },
          { k: "EDITION", v: spec.categoryLabel || "CAMPAIGN" },
        ];

  const specStripH =
    layoutId === "product_release_grid" ? Math.round((isWide ? 54 : 70) * scale) : 0;
  const specStripY = specStripH > 0 ? ctaY - specStripH - Math.round(18 * scale) : ctaY;
  const maxTextBottomY = (specStripH > 0 ? specStripY : ctaY) - Math.round(22 * scale);

  let contentMinTopY = contentAreaTop + Math.round(18 * scale);
  if (isTopVisual && !isWide) {
    contentMinTopY = illustrationBox.y + illustrationBox.h + Math.round(30 * scale);
  } else if (layoutId === "monolith_quote" || layoutId === "spotlight_metric") {
    contentMinTopY = illustrationBox.y + illustrationBox.h + Math.round((isWide ? 18 : 28) * scale);
  } else if (layoutId === "cinematic_banner") {
    contentMinTopY = topRuleY + Math.round((isWide ? 48 : 165) * scale);
  } else if ((isInsetVisual || layoutId === "kinetic_poster") && (isPortrait || isVertical9x16)) {
    contentMinTopY = illustrationBox.y + illustrationBox.h + Math.round(28 * scale);
  }

  let headlineSize = Math.round(
    (isWide ? 46 : isVertical9x16 ? 62 : isPortrait ? 60 : 56) *
      scale *
      (layoutId === "brutalist_typo"
        ? 1.08
        : layoutId === "monolith_quote"
        ? 0.9
        : isSplit || isTopVisual
        ? 0.88
        : 1)
  );
  const subSize = Math.round((isWide ? 21 : 25) * scale);
  const bodySize = Math.round((isWide ? 16.5 : 19.5) * scale);
  const eyebrowSize = Math.round((isWide ? 15 : 17) * scale);

  const defaultEyebrow =
    identity.mode === "keedohub_brand_room"
      ? "KEEDOHUB · CREATIVE OS"
      : `${(identity.brandName || "BRAND").toUpperCase()} · EDITION`;
  const eyebrowText = cleanArtboardCopy(spec.eyebrow || defaultEyebrow).toUpperCase();
  const categoryHeaderLabel = cleanArtboardCopy(
    spec.categoryLabel || (identity.mode === "keedohub_brand_room" ? "MARKETING STUDIO" : "CAMPAIGN")
  ).toUpperCase();

  const effectiveTextW =
    (isInsetVisual || layoutId === "kinetic_poster") && !isPortrait && !isVertical9x16
      ? Math.max(180, illustrationBox.x - textColumnX - Math.round(26 * scale))
      : availableTextWidth;

  const calcChars = (pxSize: number, avgGlyphFactor: number) =>
    Math.max(10, Math.floor(effectiveTextW / (pxSize * avgGlyphFactor)));

  let maxHlLines = isWide ? 2 : isTopVisual ? 3 : 4;
  let maxSubLines = isWide ? 2 : 3;
  let maxBodyLines = isWide ? 0 : isTopVisual ? 2 : 3;

  let headlineLines: string[] = [];
  let subLines: string[] = [];
  let bodyLines: string[] = [];
  let headlineLineHeight = Math.round(headlineSize * 1.12);
  const subLineHeight = Math.round(subSize * 1.32);
  const bodyLineHeight = Math.round(bodySize * 1.36);

  const safeHeadline = cleanArtboardCopy(
    spec.headline || identity.tagline || "Built with Consistent Creative Craft."
  );
  const safeSub = cleanArtboardCopy(spec.subheadline);
  const safeBody = cleanArtboardCopy(spec.bodyCopy);
  const afterHlGap = Math.round(14 * scale);
  const afterSubGap = Math.round(14 * scale);

  for (let pass = 0; pass < 7; pass++) {
    const hlFactor = pass >= 5 ? 0.78 : pass >= 3 ? 0.88 : 1;
    const curHlSize = Math.round(headlineSize * hlFactor);
    headlineLineHeight = Math.round(curHlSize * 1.12);

    headlineLines = wrapArtboardTextLines(safeHeadline, calcChars(curHlSize, 0.6), maxHlLines);
    subLines = wrapArtboardTextLines(safeSub, calcChars(subSize, 0.57), maxSubLines);
    bodyLines =
      maxBodyLines > 0 ? wrapArtboardTextLines(safeBody, calcChars(bodySize, 0.57), maxBodyLines) : [];

    const eyebrowGap = Math.round(Math.max(46 * scale, curHlSize * 0.88));
    const totalNeeded =
      eyebrowGap +
      Math.max(1, headlineLines.length) * headlineLineHeight +
      (subLines.length > 0 ? afterHlGap + subLines.length * subLineHeight : 0) +
      (bodyLines.length > 0 ? afterSubGap + bodyLines.length * bodyLineHeight : 0);

    if (contentMinTopY + totalNeeded <= maxTextBottomY || pass === 6) {
      headlineSize = curHlSize;
      break;
    }

    if (maxBodyLines > 1) {
      maxBodyLines = 1;
    } else if (maxBodyLines === 1) {
      maxBodyLines = 0;
    } else if (maxSubLines > 1) {
      maxSubLines = 1;
    } else if (maxHlLines > 2 && pass >= 2) {
      maxHlLines = 2;
    }
  }

  const finalEyebrowGap = Math.round(Math.max(46 * scale, headlineSize * 0.88));
  const stackHeight =
    finalEyebrowGap +
    Math.max(1, headlineLines.length) * headlineLineHeight +
    (subLines.length > 0 ? afterHlGap + subLines.length * subLineHeight : 0) +
    (bodyLines.length > 0 ? afterSubGap + bodyLines.length * bodyLineHeight : 0);

  const availableZoneH = Math.max(0, maxTextBottomY - contentMinTopY);
  const eyebrowY =
    layoutId === "cinematic_banner"
      ? Math.round(Math.max(contentMinTopY, maxTextBottomY - stackHeight - Math.round(10 * scale)))
      : isCentered || isVertical9x16
      ? Math.round(contentMinTopY + Math.max(0, availableZoneH - stackHeight) * 0.35)
      : Math.round(contentMinTopY + Math.max(0, availableZoneH - stackHeight) * 0.25);

  const headlineStartY = eyebrowY + finalEyebrowGap;
  const afterHeadlineY =
    headlineStartY + Math.max(1, headlineLines.length) * headlineLineHeight + afterHlGap;
  const afterSubY =
    afterHeadlineY + (subLines.length > 0 ? subLines.length * subLineHeight + afterSubGap : 0);

  const showLogo = spec.showLogo !== false;
  const showFooter =
    identity.mode === "keedohub_brand_room"
      ? contactTreatment !== "none"
      : spec.showFooter !== false;

  const brandUpper = (identity.brandName || "BRAND").toUpperCase();
  const footerLeftText =
    identity.mode === "keedohub_brand_room"
      ? contactBoxH > 0
        ? `${brandUpper} · CREATIVE OPERATING SYSTEM`
        : contactInfo.primary
      : contactInfo.primary || brandUpper;
  const footerRightText =
    identity.mode === "keedohub_brand_room"
      ? contactBoxH > 0
        ? `${w}×${h}PX`
        : contactInfo.secondary || `${w}×${h}PX`
      : contactInfo.secondary || `${w}×${h}PX`;

  const displayFontFamily = identity.headingFont
    ? `${identity.headingFont}, Space Grotesk, Plus Jakarta Sans, sans-serif`
    : "Space Grotesk, Plus Jakarta Sans, sans-serif";
  const bodyFontFamily = identity.bodyFont
    ? `${identity.bodyFont}, Plus Jakarta Sans, system-ui, sans-serif`
    : "Plus Jakarta Sans, system-ui, sans-serif";

  return {
    w,
    h,
    isWide,
    isPortrait,
    isVertical9x16,
    isCentered,
    isSplit,
    isManifesto,
    padX,
    padYTop,
    padYBottom,
    scale,
    textAnchor,
    anchorX,
    textColumnX,
    availableTextWidth: effectiveTextW,
    topBarY,
    topRuleY,
    eyebrowY,
    eyebrowText,
    headlineStartY,
    headlineSize,
    headlineLineHeight,
    headlineLines,
    afterHeadlineY,
    subSize,
    subLineHeight,
    subLines,
    afterSubY,
    bodySize,
    bodyLineHeight,
    bodyLines,
    eyebrowSize,
    specStripY,
    specStripH,
    specCells,
    contactBoxY,
    contactBoxH,
    ctaX,
    ctaY,
    ctaW,
    ctaH,
    footerY,
    splitX,
    illustrationBox,
    illustrationOpacity,
    illustrationFramed,
    categoryHeaderLabel,
    illustrationId,
    contactTreatment,
    contactInfo,
    showLogo,
    showFooter,
    footerLeftText,
    footerRightText,
    displayFontFamily,
    bodyFontFamily,
  };
}

function getBrandInitials(brandName: string): string {
  const words = String(brandName || "BR")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] || ""}${words[1][0] || ""}`.toUpperCase();
  }
  return (words[0] || "BR").slice(0, 2).toUpperCase();
}

const MemberBrandMark: React.FC<{
  x: number;
  y: number;
  height: number;
  palette: NeutralArtboardPalette;
  identity: ArtboardBrandIdentity;
}> = ({ x, y, height, palette, identity }) => {
  if (isSafeArtboardImageUrl(identity.logoUrl)) {
    return (
      <image
        href={identity.logoUrl}
        x={x}
        y={y}
        width={height * 1.5}
        height={height}
        preserveAspectRatio="xMinYMid meet"
      />
    );
  }
  const initials = getBrandInitials(identity.brandName);
  const inkOnAccent = getInkContrastForHex(palette.accent);
  return (
    <g>
      <rect x={x} y={y} width={height} height={height} rx={height * 0.22} fill={palette.accent} />
      <rect
        x={x + height * 0.14}
        y={y + height * 0.14}
        width={height * 0.72}
        height={height * 0.72}
        rx={height * 0.14}
        fill="none"
        stroke={inkOnAccent}
        strokeOpacity={0.35}
        strokeWidth={1.2}
      />
      <text
        x={x + height / 2}
        y={y + height * 0.66}
        textAnchor="middle"
        fill={inkOnAccent}
        fontSize={height * 0.44}
        fontWeight={800}
        fontFamily="Space Grotesk, Plus Jakarta Sans, sans-serif"
      >
        {initials}
      </text>
    </g>
  );
};

function buildMemberBrandMarkSvgMarkup(
  x: number,
  y: number,
  height: number,
  palette: NeutralArtboardPalette,
  identity: ArtboardBrandIdentity,
  includeImageLogo = true
): string {
  if (includeImageLogo && isSafeArtboardImageUrl(identity.logoUrl)) {
    return `<image href="${escapeXml(identity.logoUrl!.trim())}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(height * 1.5).toFixed(1)}" height="${height.toFixed(1)}" preserveAspectRatio="xMinYMid meet" />`;
  }
  const initials = escapeXml(getBrandInitials(identity.brandName));
  const inkOnAccent = getInkContrastForHex(palette.accent);
  return `<g><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${height.toFixed(1)}" height="${height.toFixed(1)}" rx="${(height * 0.22).toFixed(1)}" fill="${palette.accent}" /><rect x="${(x + height * 0.14).toFixed(1)}" y="${(y + height * 0.14).toFixed(1)}" width="${(height * 0.72).toFixed(1)}" height="${(height * 0.72).toFixed(1)}" rx="${(height * 0.14).toFixed(1)}" fill="none" stroke="${inkOnAccent}" stroke-opacity="0.35" stroke-width="1.2" /><text x="${(x + height / 2).toFixed(1)}" y="${(y + height * 0.66).toFixed(1)}" text-anchor="middle" fill="${inkOnAccent}" font-size="${(height * 0.44).toFixed(1)}" font-weight="800" font-family="Space Grotesk, Plus Jakarta Sans, sans-serif">${initials}</text></g>`;
}

export const NeutralArtboard: React.FC<{
  spec: NeutralArtboardSpec;
  format: NeutralArtboardFormat;
  palette: NeutralArtboardPalette;
  identity: ArtboardBrandIdentity;
  showGuides?: boolean;
  className?: string;
}> = ({ spec, format, palette, identity, showGuides = false, className = "" }) => {
  const L = computeNeutralArtboardLayout(spec, format, identity);
  const s = L.scale;
  const uid = `${palette.id}-${spec.layoutId}-${L.illustrationId}-${format.id}-${identity.mode}`;
  const brandName = (identity.brandName || "BRAND").toUpperCase();
  const treatments = new Set<BrandCreativeTreatmentId>(spec.treatmentIds || ["clean"]);
  const hasPhotoSlot = isSafeArtboardImageUrl(spec.imageUrl);
  const ctaTextColor =
    identity.mode === "keedohub_brand_room" ? "#FFFFFF" : getInkContrastForHex(palette.accent);
  const logoOffset = L.showLogo
    ? identity.mode === "keedohub_brand_room"
      ? 46 * s
      : 40 * s
    : 0;

  return (
    <svg
      viewBox={`0 0 ${L.w} ${L.h}`}
      role="img"
      aria-label={`${brandName} creative preview: ${spec.headline || "campaign visual"}`}
      className={`w-full h-auto block select-none ${className}`}
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.background} />
          <stop offset="100%" stopColor={palette.surface} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`} cx="78%" cy="18%" r="70%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity={treatments.has("duotone_wash") ? 0.34 : 0.22} />
          <stop offset="100%" stopColor={palette.background} stopOpacity="0" />
        </radialGradient>
        <pattern id={`dots-${uid}`} width={28 * s} height={28 * s} patternUnits="userSpaceOnUse">
          <circle
            cx={treatments.has("halftone_dots") ? 8 * s : 2 * s}
            cy={treatments.has("halftone_dots") ? 8 * s : 2 * s}
            r={treatments.has("halftone_dots") ? 2.4 * s : 1 * s}
            fill={treatments.has("halftone_dots") ? palette.accent : palette.textMuted}
            fillOpacity={treatments.has("halftone_dots") ? 0.18 : 0.1}
          />
        </pattern>
        {treatments.has("paper_grain") && (
          <pattern id={`grain-${uid}`} width={16 * s} height={16 * s} patternUnits="userSpaceOnUse">
            <rect x={1 * s} y={2 * s} width={1.5 * s} height={1.5 * s} fill={palette.textMuted} fillOpacity={0.14} />
            <rect x={9 * s} y={7 * s} width={1.2 * s} height={1.2 * s} fill={palette.textPrimary} fillOpacity={0.08} />
            <rect x={5 * s} y={13 * s} width={1.5 * s} height={1.5 * s} fill={palette.accent} fillOpacity={0.1} />
          </pattern>
        )}
        {treatments.has("editorial_grid") && (
          <pattern id={`edgrid-${uid}`} width={Math.max(40, L.w / 6)} height={Math.max(40, L.h / 8)} patternUnits="userSpaceOnUse">
            <line x1={0} y1={0} x2={0} y2={Math.max(40, L.h / 8)} stroke={palette.textMuted} strokeOpacity={0.14} strokeWidth={1 * s} />
            <line x1={0} y1={0} x2={Math.max(40, L.w / 6)} y2={0} stroke={palette.textMuted} strokeOpacity={0.1} strokeWidth={1 * s} />
          </pattern>
        )}
        {hasPhotoSlot && (
          <clipPath id={`photo-clip-${uid}`}>
            <rect
              x={L.illustrationBox.x}
              y={L.illustrationBox.y}
              width={L.illustrationBox.w}
              height={L.illustrationBox.h}
              rx={16 * s}
            />
          </clipPath>
        )}
      </defs>

      <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#bg-${uid})`} />
      <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#glow-${uid})`} />
      <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#dots-${uid})`} />

      {treatments.has("duotone_wash") && (
        <ellipse
          cx={L.w * 0.22}
          cy={L.h * 0.85}
          rx={L.w * 0.55}
          ry={L.h * 0.35}
          fill={palette.accent}
          fillOpacity={0.14}
        />
      )}
      {treatments.has("editorial_grid") && (
        <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#edgrid-${uid})`} />
      )}
      {treatments.has("paper_grain") && (
        <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#grain-${uid})`} />
      )}
      {treatments.has("risograph_offset") && (
        <g opacity={0.42}>
          <circle cx={L.w * 0.86} cy={L.h * 0.16} r={96 * s} fill="none" stroke={palette.accent} strokeWidth={3 * s} strokeDasharray="10 6" />
          <circle cx={L.w * 0.845} cy={L.h * 0.172} r={96 * s} fill="none" stroke={palette.textMuted} strokeOpacity={0.55} strokeWidth={1.8 * s} />
        </g>
      )}
      {treatments.has("frame_rule") && (
        <g>
          <rect
            x={L.padX * 0.48}
            y={L.padYTop * 0.52}
            width={L.w - L.padX * 0.96}
            height={L.h - L.padYTop * 0.52 - L.padYBottom * 0.52}
            fill="none"
            stroke={palette.textMuted}
            strokeOpacity={0.34}
            strokeWidth={1.5 * s}
          />
          <rect
            x={L.padX * 0.56}
            y={L.padYTop * 0.6}
            width={L.w - L.padX * 1.12}
            height={L.h - L.padYTop * 0.6 - L.padYBottom * 0.6}
            fill="none"
            stroke={palette.accent}
            strokeOpacity={0.32}
            strokeWidth={1 * s}
          />
        </g>
      )}

      {/* Layout Architecture Layer */}
      {L.isSplit && (
        <g>
          <rect x={L.splitX} y={0} width={L.w - L.splitX} height={L.h} fill={palette.surface} opacity={0.78} />
          <line x1={L.splitX} y1={0} x2={L.splitX} y2={L.h} stroke={palette.accent} strokeWidth={2.5 * s} />
        </g>
      )}

      {spec.layoutId === "kinetic_poster" && (
        <g>
          <polygon
            points={`${L.w * 0.42},0 ${L.w},0 ${L.w},${L.h * 0.72} ${L.w * 0.14},${L.h}`}
            fill={palette.accent}
            opacity={0.12}
          />
          <line x1={0} y1={L.h * 0.84} x2={L.w} y2={L.h * 0.28} stroke={palette.accent} strokeOpacity={0.55} strokeWidth={3 * s} />
        </g>
      )}

      {spec.layoutId === "brutalist_typo" && (
        <g>
          <rect x={L.padX} y={L.topRuleY + 8 * s} width={L.w - L.padX * 2} height={4 * s} fill={palette.textPrimary} opacity={0.85} />
          <rect x={L.padX} y={L.ctaY - 12 * s} width={L.w - L.padX * 2} height={2 * s} fill={palette.accent} opacity={0.7} />
        </g>
      )}

      {spec.layoutId === "collage_poster" && (
        <g>
          <rect
            x={L.illustrationBox.x - 10 * s}
            y={L.illustrationBox.y - 10 * s}
            width={L.illustrationBox.w + 20 * s}
            height={L.illustrationBox.h + 20 * s}
            rx={16 * s}
            fill={palette.accent}
            fillOpacity={0.12}
            stroke={palette.accent}
            strokeOpacity={0.45}
            strokeWidth={1.5 * s}
          />
          <rect x={L.illustrationBox.x + 24 * s} y={L.illustrationBox.y - 18 * s} width={68 * s} height={16 * s} rx={3 * s} fill={palette.accent} />
        </g>
      )}

      {(spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric") && (
        <g>
          <rect
            x={L.padX * 0.65}
            y={L.padYTop * 0.78}
            width={L.w - L.padX * 1.3}
            height={L.h - L.padYTop * 0.78 - L.padYBottom * 0.78}
            fill="none"
            stroke={palette.textMuted}
            strokeOpacity={0.25}
            strokeWidth={1.5 * s}
          />
        </g>
      )}

      {(spec.layoutId === "swiss_editorial" || spec.layoutId === "product_release_grid") && (
        <g opacity={0.25}>
          <line x1={L.padX} y1={0} x2={L.padX} y2={L.h} stroke={palette.textMuted} strokeWidth={1 * s} />
          <line x1={L.w - L.padX} y1={0} x2={L.w - L.padX} y2={L.h} stroke={palette.textMuted} strokeWidth={1 * s} />
        </g>
      )}

      {L.isManifesto && (
        <g>
          <line
            x1={L.padX + 18 * s}
            y1={L.topRuleY + 18 * s}
            x2={L.padX + 18 * s}
            y2={L.ctaY + L.ctaH}
            stroke={palette.accent}
            strokeOpacity={0.62}
            strokeWidth={2 * s}
          />
          <text x={L.padX} y={L.eyebrowY} fill={palette.accent} fontSize={13 * s} fontWeight={700} fontFamily="ui-monospace, Menlo, monospace">
            01
          </text>
          <text x={L.padX} y={L.headlineStartY} fill={palette.textMuted} fontSize={13 * s} fontWeight={700} fontFamily="ui-monospace, Menlo, monospace">
            02
          </text>
        </g>
      )}

      {spec.layoutId === "cinematic_banner" && (
        <g>
          <rect x={0} y={0} width={L.w} height={Math.round(L.h * 0.08)} fill="#000000" opacity={0.86} />
          <rect x={0} y={L.h - Math.round(L.h * 0.08)} width={L.w} height={Math.round(L.h * 0.08)} fill="#000000" opacity={0.86} />
          <line x1={0} y1={Math.round(L.h * 0.08)} x2={L.w} y2={Math.round(L.h * 0.08)} stroke={palette.accent} strokeOpacity={0.5} strokeWidth={1.5 * s} />
          <line x1={0} y1={L.h - Math.round(L.h * 0.08)} x2={L.w} y2={L.h - Math.round(L.h * 0.08)} stroke={palette.accent} strokeOpacity={0.5} strokeWidth={1.5 * s} />
        </g>
      )}

      {/* Visual Stage (Custom Brand Image Slot OR Editorial Vector Illustration) */}
      <g>
        {L.illustrationFramed && (
          <rect
            x={L.illustrationBox.x}
            y={L.illustrationBox.y}
            width={L.illustrationBox.w}
            height={L.illustrationBox.h}
            rx={16 * s}
            fill={palette.surface}
            fillOpacity={0.62}
            stroke={palette.textMuted}
            strokeOpacity={0.25}
            strokeWidth={1.5 * s}
          />
        )}
        {hasPhotoSlot ? (
          <g clipPath={`url(#photo-clip-${uid})`} opacity={L.illustrationOpacity}>
            <image
              href={spec.imageUrl!.trim()}
              x={L.illustrationBox.x}
              y={L.illustrationBox.y}
              width={L.illustrationBox.w}
              height={L.illustrationBox.h}
              preserveAspectRatio="xMidYMid slice"
            />
            <rect
              x={L.illustrationBox.x}
              y={L.illustrationBox.y}
              width={L.illustrationBox.w}
              height={L.illustrationBox.h}
              fill={palette.accent}
              fillOpacity={0.08}
            />
          </g>
        ) : (
          <EditorialIllustrationStage
            illustrationId={L.illustrationId}
            box={{
              x: L.illustrationBox.x + 12 * s,
              y: L.illustrationBox.y + 12 * s,
              w: Math.max(40, L.illustrationBox.w - 24 * s),
              h: Math.max(40, L.illustrationBox.h - 24 * s),
            }}
            palette={palette}
            opacity={L.illustrationOpacity}
          />
        )}
      </g>

      {/* Brand Header */}
      <g>
        {L.showLogo &&
          (identity.mode === "keedohub_brand_room" ? (
            <OfficialKeedoLogoMark
              x={L.padX}
              y={L.topBarY - 2 * s}
              height={28 * s}
              palette={palette}
              brandKit={identity.keedoBrandKit}
            />
          ) : (
            <MemberBrandMark
              x={L.padX}
              y={L.topBarY - 2 * s}
              height={28 * s}
              palette={palette}
              identity={identity}
            />
          ))}
        <text
          x={L.padX + logoOffset}
          y={L.topBarY + 18 * s}
          fill={palette.textPrimary}
          fontSize={18 * s}
          fontWeight={800}
          letterSpacing={2 * s}
          fontFamily={L.displayFontFamily}
        >
          {brandName}
        </text>
        <text
          x={L.w - L.padX}
          y={L.topBarY + 17 * s}
          textAnchor="end"
          fill={palette.textMuted}
          fontSize={12.5 * s}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {format.aspectRatio} · {L.categoryHeaderLabel}
        </text>
        <line
          x1={L.padX}
          y1={L.topRuleY}
          x2={L.w - L.padX}
          y2={L.topRuleY}
          stroke={palette.textMuted}
          strokeOpacity={0.25}
          strokeWidth={1.5 * s}
        />
      </g>

      {/* Eyebrow */}
      <text
        x={L.anchorX}
        y={L.eyebrowY}
        textAnchor={L.textAnchor}
        fill={palette.accent}
        fontSize={L.eyebrowSize}
        fontWeight={700}
        letterSpacing={1.8 * s}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {L.eyebrowText}
      </text>

      {/* Display Headline */}
      {L.headlineLines.map((line, idx) => (
        <text
          key={`hl-${idx}`}
          x={L.anchorX}
          y={L.headlineStartY + idx * L.headlineLineHeight}
          textAnchor={L.textAnchor}
          fill={palette.textPrimary}
          fontSize={L.headlineSize}
          fontWeight={800}
          letterSpacing={-1.0 * s}
          fontFamily={L.displayFontFamily}
        >
          {line}
        </text>
      ))}

      {/* Subheadline */}
      {L.subLines.map((line, idx) => (
        <text
          key={`sub-${idx}`}
          x={L.anchorX}
          y={L.afterHeadlineY + idx * L.subLineHeight}
          textAnchor={L.textAnchor}
          fill={palette.textMuted}
          fontSize={L.subSize}
          fontWeight={500}
          fontFamily={L.bodyFontFamily}
        >
          {line}
        </text>
      ))}

      {/* Supporting Body Copy */}
      {L.bodyLines.map((line, idx) => (
        <text
          key={`body-${idx}`}
          x={L.anchorX}
          y={L.afterSubY + idx * L.bodyLineHeight}
          textAnchor={L.textAnchor}
          fill={palette.textPrimary}
          opacity={0.82}
          fontSize={L.bodySize}
          fontWeight={400}
          fontFamily={L.bodyFontFamily}
        >
          {line}
        </text>
      ))}

      {/* Spec Strip */}
      {L.specStripH > 0 && (
        <g>
          {L.specCells.map((cell, idx) => {
            const totalW = L.w - L.padX * 2;
            const gap = 12 * s;
            const cellW = (totalW - gap * 2) / 3;
            const cx = L.padX + idx * (cellW + gap);
            return (
              <g key={`${cell.k}-${idx}`}>
                <rect
                  x={cx}
                  y={L.specStripY}
                  width={cellW}
                  height={L.specStripH}
                  rx={8 * s}
                  fill={palette.surface}
                  stroke={palette.textMuted}
                  strokeOpacity={0.28}
                  strokeWidth={1.2 * s}
                />
                <text
                  x={cx + 14 * s}
                  y={L.specStripY + 23 * s}
                  fill={palette.accent}
                  fontSize={12 * s}
                  fontWeight={700}
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  {cell.k}
                </text>
                <text
                  x={cx + 14 * s}
                  y={L.specStripY + (L.isWide ? 42 : 48) * s}
                  fill={palette.textPrimary}
                  fontSize={14.5 * s}
                  fontWeight={600}
                  fontFamily={L.bodyFontFamily}
                >
                  {cell.v}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* CTA Button */}
      <g>
        <rect x={L.ctaX} y={L.ctaY} width={L.ctaW} height={L.ctaH} rx={10 * s} fill={palette.accent} />
        <text
          x={L.ctaX + L.ctaW / 2}
          y={L.ctaY + L.ctaH / 2 + 6.5 * s}
          textAnchor="middle"
          fill={ctaTextColor}
          fontSize={Math.round(18 * s)}
          fontWeight={700}
          fontFamily={L.displayFontFamily}
        >
          {cleanArtboardCopy(
            spec.ctaLabel ||
              (identity.mode === "keedohub_brand_room" ? "Explore KeedoHub" : "Explore Offer")
          )}{" "}
          →
        </text>
      </g>

      {/* Optional Contact Panel (Brand Room internal treatments) */}
      {L.contactBoxH > 0 && (
        <g>
          <rect
            x={L.padX}
            y={L.contactBoxY}
            width={L.w - L.padX * 2}
            height={L.contactBoxH}
            rx={10 * s}
            fill={palette.surface}
            stroke={palette.accent}
            strokeOpacity={0.45}
            strokeWidth={1.4 * s}
          />
          <text
            x={L.padX + 16 * s}
            y={L.contactBoxY + L.contactBoxH * 0.44}
            fill={palette.textPrimary}
            fontSize={13.5 * s}
            fontWeight={700}
            fontFamily="ui-monospace, Menlo, monospace"
          >
            {L.contactInfo.primary}
          </text>
          {L.contactInfo.secondary && (
            <text
              x={L.padX + 16 * s}
              y={L.contactBoxY + L.contactBoxH * 0.78}
              fill={palette.textMuted}
              fontSize={12 * s}
              fontWeight={500}
              fontFamily="ui-monospace, Menlo, monospace"
            >
              {L.contactInfo.secondary}
            </text>
          )}
        </g>
      )}

      {/* Footer */}
      {L.showFooter ? (
        <g>
          <text
            x={L.padX}
            y={L.footerY}
            fill={palette.textMuted}
            fontSize={12.5 * s}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {L.footerLeftText}
          </text>
          <text
            x={L.w - L.padX}
            y={L.footerY}
            textAnchor="end"
            fill={palette.textMuted}
            fontSize={12.5 * s}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {L.footerRightText}
          </text>
        </g>
      ) : (
        <text
          x={L.w - L.padX}
          y={L.footerY}
          textAnchor="end"
          fill={palette.textMuted}
          fillOpacity={0.45}
          fontSize={11.5 * s}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {brandName}
        </text>
      )}

      {showGuides && (
        <g pointerEvents="none">
          <rect
            x={L.padX}
            y={L.padYTop}
            width={L.w - L.padX * 2}
            height={L.h - L.padYTop - L.padYBottom}
            fill="none"
            stroke="#38BDF8"
            strokeWidth={2 * s}
            strokeDasharray="10 8"
          />
          <rect
            x={L.illustrationBox.x}
            y={L.illustrationBox.y}
            width={L.illustrationBox.w}
            height={L.illustrationBox.h}
            fill="none"
            stroke="#F59E0B"
            strokeWidth={1.5 * s}
            strokeDasharray="6 6"
          />
        </g>
      )}
    </svg>
  );
};

export function buildNeutralArtboardSvgMarkup(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  identity: ArtboardBrandIdentity,
  options?: { omitExternalImages?: boolean }
): string {
  const L = computeNeutralArtboardLayout(spec, format, identity);
  const s = L.scale;
  const brandName = (identity.brandName || "BRAND").toUpperCase();
  const treatments = new Set<BrandCreativeTreatmentId>(spec.treatmentIds || ["clean"]);
  const includeExternalImages = !options?.omitExternalImages;
  const hasPhotoSlot = includeExternalImages && isSafeArtboardImageUrl(spec.imageUrl);
  const ctaTextColor =
    identity.mode === "keedohub_brand_room" ? "#FFFFFF" : getInkContrastForHex(palette.accent);
  const logoOffset = L.showLogo
    ? identity.mode === "keedohub_brand_room"
      ? 46 * s
      : 40 * s
    : 0;

  let treatmentDefs = "";
  let treatmentLayers = "";

  if (treatments.has("duotone_wash")) {
    treatmentLayers += `<ellipse cx="${(L.w * 0.22).toFixed(1)}" cy="${(L.h * 0.85).toFixed(1)}" rx="${(L.w * 0.55).toFixed(1)}" ry="${(L.h * 0.35).toFixed(1)}" fill="${palette.accent}" fill-opacity="0.14" />`;
  }
  if (treatments.has("editorial_grid")) {
    const gw = Math.max(40, L.w / 6);
    const gh = Math.max(40, L.h / 8);
    treatmentDefs += `<pattern id="edgrid" width="${gw.toFixed(1)}" height="${gh.toFixed(1)}" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="${gh.toFixed(1)}" stroke="${palette.textMuted}" stroke-opacity="0.14" stroke-width="${1 * s}" /><line x1="0" y1="0" x2="${gw.toFixed(1)}" y2="0" stroke="${palette.textMuted}" stroke-opacity="0.1" stroke-width="${1 * s}" /></pattern>`;
    treatmentLayers += `<rect width="${L.w}" height="${L.h}" fill="url(#edgrid)" />`;
  }
  if (treatments.has("paper_grain")) {
    treatmentDefs += `<pattern id="grain" width="${16 * s}" height="${16 * s}" patternUnits="userSpaceOnUse"><rect x="${1 * s}" y="${2 * s}" width="${1.5 * s}" height="${1.5 * s}" fill="${palette.textMuted}" fill-opacity="0.14" /><rect x="${9 * s}" y="${7 * s}" width="${1.2 * s}" height="${1.2 * s}" fill="${palette.textPrimary}" fill-opacity="0.08" /><rect x="${5 * s}" y="${13 * s}" width="${1.5 * s}" height="${1.5 * s}" fill="${palette.accent}" fill-opacity="0.1" /></pattern>`;
    treatmentLayers += `<rect width="${L.w}" height="${L.h}" fill="url(#grain)" />`;
  }
  if (treatments.has("risograph_offset")) {
    treatmentLayers += `<g opacity="0.42"><circle cx="${(L.w * 0.86).toFixed(1)}" cy="${(L.h * 0.16).toFixed(1)}" r="${96 * s}" fill="none" stroke="${palette.accent}" stroke-width="${3 * s}" stroke-dasharray="10 6" /><circle cx="${(L.w * 0.845).toFixed(1)}" cy="${(L.h * 0.172).toFixed(1)}" r="${96 * s}" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.55" stroke-width="${1.8 * s}" /></g>`;
  }
  if (treatments.has("frame_rule")) {
    treatmentLayers += `<rect x="${(L.padX * 0.48).toFixed(1)}" y="${(L.padYTop * 0.52).toFixed(1)}" width="${(L.w - L.padX * 0.96).toFixed(1)}" height="${(L.h - L.padYTop * 0.52 - L.padYBottom * 0.52).toFixed(1)}" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.34" stroke-width="${1.5 * s}" /><rect x="${(L.padX * 0.56).toFixed(1)}" y="${(L.padYTop * 0.6).toFixed(1)}" width="${(L.w - L.padX * 1.12).toFixed(1)}" height="${(L.h - L.padYTop * 0.6 - L.padYBottom * 0.6).toFixed(1)}" fill="none" stroke="${palette.accent}" stroke-opacity="0.32" stroke-width="${1 * s}" />`;
  }

  let geometrySvg = "";
  if (L.isSplit) {
    geometrySvg = `<g><rect x="${L.splitX}" y="0" width="${L.w - L.splitX}" height="${L.h}" fill="${palette.surface}" opacity="0.78" /><line x1="${L.splitX}" y1="0" x2="${L.splitX}" y2="${L.h}" stroke="${palette.accent}" stroke-width="${2.5 * s}" /></g>`;
  } else if (spec.layoutId === "kinetic_poster") {
    geometrySvg = `<g><polygon points="${L.w * 0.42},0 ${L.w},0 ${L.w},${L.h * 0.72} ${L.w * 0.14},${L.h}" fill="${palette.accent}" opacity="0.12" /><line x1="0" y1="${L.h * 0.84}" x2="${L.w}" y2="${L.h * 0.28}" stroke="${palette.accent}" stroke-opacity="0.55" stroke-width="${3 * s}" /></g>`;
  } else if (spec.layoutId === "brutalist_typo") {
    geometrySvg = `<g><rect x="${L.padX}" y="${L.topRuleY + 8 * s}" width="${L.w - L.padX * 2}" height="${4 * s}" fill="${palette.textPrimary}" opacity="0.85" /><rect x="${L.padX}" y="${L.ctaY - 12 * s}" width="${L.w - L.padX * 2}" height="${2 * s}" fill="${palette.accent}" opacity="0.7" /></g>`;
  } else if (spec.layoutId === "collage_poster") {
    geometrySvg = `<g><rect x="${L.illustrationBox.x - 10 * s}" y="${L.illustrationBox.y - 10 * s}" width="${L.illustrationBox.w + 20 * s}" height="${L.illustrationBox.h + 20 * s}" rx="${16 * s}" fill="${palette.accent}" fill-opacity="0.12" stroke="${palette.accent}" stroke-opacity="0.45" stroke-width="${1.5 * s}" /><rect x="${L.illustrationBox.x + 24 * s}" y="${L.illustrationBox.y - 18 * s}" width="${68 * s}" height="${16 * s}" rx="${3 * s}" fill="${palette.accent}" /></g>`;
  } else if (spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric") {
    geometrySvg = `<rect x="${L.padX * 0.65}" y="${L.padYTop * 0.78}" width="${L.w - L.padX * 1.3}" height="${L.h - L.padYTop * 0.78 - L.padYBottom * 0.78}" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.25" stroke-width="${1.5 * s}" />`;
  } else if (L.isManifesto) {
    geometrySvg = `<g><line x1="${L.padX + 18 * s}" y1="${L.topRuleY + 18 * s}" x2="${L.padX + 18 * s}" y2="${L.ctaY + L.ctaH}" stroke="${palette.accent}" stroke-opacity="0.62" stroke-width="${2 * s}" /><text x="${L.padX}" y="${L.eyebrowY}" fill="${palette.accent}" font-size="${13 * s}" font-weight="700" font-family="monospace">01</text><text x="${L.padX}" y="${L.headlineStartY}" fill="${palette.textMuted}" font-size="${13 * s}" font-weight="700" font-family="monospace">02</text></g>`;
  } else if (spec.layoutId === "cinematic_banner") {
    geometrySvg = `<g><rect x="0" y="0" width="${L.w}" height="${Math.round(L.h * 0.08)}" fill="#000000" opacity="0.86" /><rect x="0" y="${L.h - Math.round(L.h * 0.08)}" width="${L.w}" height="${Math.round(L.h * 0.08)}" fill="#000000" opacity="0.86" /><line x1="0" y1="${Math.round(L.h * 0.08)}" x2="${L.w}" y2="${Math.round(L.h * 0.08)}" stroke="${palette.accent}" stroke-opacity="0.5" stroke-width="${1.5 * s}" /><line x1="0" y1="${L.h - Math.round(L.h * 0.08)}" x2="${L.w}" y2="${L.h - Math.round(L.h * 0.08)}" stroke="${palette.accent}" stroke-opacity="0.5" stroke-width="${1.5 * s}" /></g>`;
  } else {
    geometrySvg = `<g opacity="0.25"><line x1="${L.padX}" y1="0" x2="${L.padX}" y2="${L.h}" stroke="${palette.textMuted}" stroke-width="${1 * s}" /><line x1="${L.w - L.padX}" y1="0" x2="${L.w - L.padX}" y2="${L.h}" stroke="${palette.textMuted}" stroke-width="${1 * s}" /></g>`;
  }

  const illustrationFrameXml = L.illustrationFramed
    ? `<rect x="${L.illustrationBox.x}" y="${L.illustrationBox.y}" width="${L.illustrationBox.w}" height="${L.illustrationBox.h}" rx="${16 * s}" fill="${palette.surface}" fill-opacity="0.62" stroke="${palette.textMuted}" stroke-opacity="0.25" stroke-width="${1.5 * s}" />`
    : "";

  if (hasPhotoSlot) {
    treatmentDefs += `<clipPath id="photo-clip"><rect x="${L.illustrationBox.x}" y="${L.illustrationBox.y}" width="${L.illustrationBox.w}" height="${L.illustrationBox.h}" rx="${16 * s}" /></clipPath>`;
  }

  const illustrationXml = hasPhotoSlot
    ? `<g clip-path="url(#photo-clip)" opacity="${L.illustrationOpacity}"><image href="${escapeXml(spec.imageUrl!.trim())}" x="${L.illustrationBox.x}" y="${L.illustrationBox.y}" width="${L.illustrationBox.w}" height="${L.illustrationBox.h}" preserveAspectRatio="xMidYMid slice" /><rect x="${L.illustrationBox.x}" y="${L.illustrationBox.y}" width="${L.illustrationBox.w}" height="${L.illustrationBox.h}" fill="${palette.accent}" fill-opacity="0.08" /></g>`
    : buildIllustrationSvgMarkup(
        L.illustrationId,
        {
          x: L.illustrationBox.x + 12 * s,
          y: L.illustrationBox.y + 12 * s,
          w: Math.max(40, L.illustrationBox.w - 24 * s),
          h: Math.max(40, L.illustrationBox.h - 24 * s),
        },
        palette,
        L.illustrationOpacity
      );

  const logoXml = !L.showLogo
    ? ""
    : identity.mode === "keedohub_brand_room"
    ? buildOfficialKeedoLogoSvgMarkup(
        L.padX,
        L.topBarY - 2 * s,
        28 * s,
        palette,
        identity.keedoBrandKit
      )
    : buildMemberBrandMarkSvgMarkup(
        L.padX,
        L.topBarY - 2 * s,
        28 * s,
        palette,
        identity,
        includeExternalImages
      );

  const hlSvg = L.headlineLines
    .map(
      (line, idx) =>
        `<text x="${L.anchorX}" y="${L.headlineStartY + idx * L.headlineLineHeight}" text-anchor="${L.textAnchor}" fill="${palette.textPrimary}" font-size="${L.headlineSize}" font-weight="800" letter-spacing="${-1.0 * s}" font-family="${escapeXml(L.displayFontFamily)}">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const subSvg = L.subLines
    .map(
      (line, idx) =>
        `<text x="${L.anchorX}" y="${L.afterHeadlineY + idx * L.subLineHeight}" text-anchor="${L.textAnchor}" fill="${palette.textMuted}" font-size="${L.subSize}" font-weight="500" font-family="${escapeXml(L.bodyFontFamily)}">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const bodySvg = L.bodyLines
    .map(
      (line, idx) =>
        `<text x="${L.anchorX}" y="${L.afterSubY + idx * L.bodyLineHeight}" text-anchor="${L.textAnchor}" fill="${palette.textPrimary}" opacity="0.82" font-size="${L.bodySize}" font-family="${escapeXml(L.bodyFontFamily)}">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const specStripSvg =
    L.specStripH > 0
      ? L.specCells
          .map((cell, idx) => {
            const totalW = L.w - L.padX * 2;
            const gap = 12 * s;
            const cellW = (totalW - gap * 2) / 3;
            const cx = L.padX + idx * (cellW + gap);
            return `<rect x="${cx}" y="${L.specStripY}" width="${cellW}" height="${L.specStripH}" rx="${8 * s}" fill="${palette.surface}" stroke="${palette.textMuted}" stroke-opacity="0.28" stroke-width="${1.2 * s}" /><text x="${cx + 14 * s}" y="${L.specStripY + 23 * s}" fill="${palette.accent}" font-size="${12 * s}" font-weight="700" font-family="monospace">${escapeXml(cell.k)}</text><text x="${cx + 14 * s}" y="${L.specStripY + (L.isWide ? 42 : 48) * s}" fill="${palette.textPrimary}" font-size="${14.5 * s}" font-weight="600" font-family="${escapeXml(L.bodyFontFamily)}">${escapeXml(cell.v)}</text>`;
          })
          .join("\n  ")
      : "";

  const contactPanelXml =
    L.contactBoxH > 0
      ? `<rect x="${L.padX}" y="${L.contactBoxY}" width="${L.w - L.padX * 2}" height="${L.contactBoxH}" rx="${10 * s}" fill="${palette.surface}" stroke="${palette.accent}" stroke-opacity="0.45" stroke-width="${1.4 * s}" /><text x="${L.padX + 16 * s}" y="${L.contactBoxY + L.contactBoxH * 0.44}" fill="${palette.textPrimary}" font-size="${13.5 * s}" font-weight="700" font-family="monospace">${escapeXml(L.contactInfo.primary)}</text>${L.contactInfo.secondary ? `<text x="${L.padX + 16 * s}" y="${L.contactBoxY + L.contactBoxH * 0.78}" fill="${palette.textMuted}" font-size="${12 * s}" font-weight="500" font-family="monospace">${escapeXml(L.contactInfo.secondary)}</text>` : ""}`
      : "";

  const footerXml = L.showFooter
    ? `<text x="${L.padX}" y="${L.footerY}" fill="${palette.textMuted}" font-size="${12.5 * s}" font-family="monospace">${escapeXml(L.footerLeftText)}</text><text x="${L.w - L.padX}" y="${L.footerY}" text-anchor="end" fill="${palette.textMuted}" font-size="${12.5 * s}" font-family="monospace">${escapeXml(L.footerRightText)}</text>`
    : `<text x="${L.w - L.padX}" y="${L.footerY}" text-anchor="end" fill="${palette.textMuted}" fill-opacity="0.45" font-size="${11.5 * s}" font-family="monospace">${escapeXml(brandName)}</text>`;

  const dotCx = treatments.has("halftone_dots") ? 8 * s : 2 * s;
  const dotR = treatments.has("halftone_dots") ? 2.4 * s : 1 * s;
  const dotFill = treatments.has("halftone_dots") ? palette.accent : palette.textMuted;
  const dotOpacity = treatments.has("halftone_dots") ? 0.18 : 0.1;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.w} ${L.h}" width="${L.w}" height="${L.h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.background}" />
      <stop offset="100%" stop-color="${palette.surface}" />
    </linearGradient>
    <radialGradient id="glow" cx="78%" cy="18%" r="70%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="${treatments.has("duotone_wash") ? 0.34 : 0.22}" />
      <stop offset="100%" stop-color="${palette.background}" stop-opacity="0" />
    </radialGradient>
    <pattern id="dots" width="${28 * s}" height="${28 * s}" patternUnits="userSpaceOnUse">
      <circle cx="${dotCx}" cy="${dotCx}" r="${dotR}" fill="${dotFill}" fill-opacity="${dotOpacity}" />
    </pattern>
    ${treatmentDefs}
  </defs>
  <rect width="${L.w}" height="${L.h}" fill="url(#bg)" />
  <rect width="${L.w}" height="${L.h}" fill="url(#glow)" />
  <rect width="${L.w}" height="${L.h}" fill="url(#dots)" />
  ${treatmentLayers}
  ${geometrySvg}
  ${illustrationFrameXml}
  ${illustrationXml}
  ${logoXml}
  <text x="${L.padX + logoOffset}" y="${L.topBarY + 18 * s}" fill="${palette.textPrimary}" font-size="${18 * s}" font-weight="800" letter-spacing="${2 * s}" font-family="${escapeXml(L.displayFontFamily)}">${escapeXml(brandName)}</text>
  <text x="${L.w - L.padX}" y="${L.topBarY + 17 * s}" text-anchor="end" fill="${palette.textMuted}" font-size="${12.5 * s}" font-family="monospace">${escapeXml(format.aspectRatio)} · ${escapeXml(L.categoryHeaderLabel)}</text>
  <line x1="${L.padX}" y1="${L.topRuleY}" x2="${L.w - L.padX}" y2="${L.topRuleY}" stroke="${palette.textMuted}" stroke-opacity="0.25" stroke-width="${1.5 * s}" />
  <text x="${L.anchorX}" y="${L.eyebrowY}" text-anchor="${L.textAnchor}" fill="${palette.accent}" font-size="${L.eyebrowSize}" font-weight="700" letter-spacing="${1.8 * s}" font-family="monospace">${escapeXml(L.eyebrowText)}</text>
  ${hlSvg}
  ${subSvg}
  ${bodySvg}
  ${specStripSvg}
  <rect x="${L.ctaX}" y="${L.ctaY}" width="${L.ctaW}" height="${L.ctaH}" rx="${10 * s}" fill="${palette.accent}" />
  <text x="${L.ctaX + L.ctaW / 2}" y="${L.ctaY + L.ctaH / 2 + 6.5 * s}" text-anchor="middle" fill="${ctaTextColor}" font-size="${Math.round(18 * s)}" font-weight="700" font-family="${escapeXml(L.displayFontFamily)}">${escapeXml(
    cleanArtboardCopy(
      spec.ctaLabel ||
        (identity.mode === "keedohub_brand_room" ? "Explore KeedoHub" : "Explore Offer")
    )
  )} &#8594;</text>
  ${contactPanelXml}
  ${footerXml}
</svg>`;
}

async function svgMarkupToCanvas(
  svgMarkup: string,
  width: number,
  height: number,
  bgColor: string
): Promise<HTMLCanvasElement> {
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const timeoutId = window.setTimeout(() => {
        image.onload = null;
        image.onerror = null;
        reject(new Error("Timed out rasterizing SVG artwork"));
      }, 10000);
      image.onload = () => {
        window.clearTimeout(timeoutId);
        resolve(image);
      };
      image.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(new Error("Failed to rasterize SVG artwork"));
      };
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderArtboardToCanvas(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  identity: ArtboardBrandIdentity,
  targetScale = 1
): Promise<HTMLCanvasElement> {
  const outW = Math.max(240, Math.round(format.width * targetScale));
  const outH = Math.max(240, Math.round(format.height * targetScale));
  const primarySvg = buildNeutralArtboardSvgMarkup(spec, format, palette, identity);
  try {
    const canvas = await svgMarkupToCanvas(primarySvg, outW, outH, palette.background);
    // Verify canvas is not tainted before returning
    canvas.toDataURL("image/png");
    return canvas;
  } catch {
    // Graceful fallback without remote cross-origin image tags so exports never taint or fail
    const cleanSvg = buildNeutralArtboardSvgMarkup(spec, format, palette, identity, {
      omitExternalImages: true,
    });
    return svgMarkupToCanvas(cleanSvg, outW, outH, palette.background);
  }
}

export async function renderArtboardToPngDataUrl(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  identity: ArtboardBrandIdentity,
  maxEdge = 960
): Promise<string> {
  const longest = Math.max(format.width, format.height);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const canvas = await renderArtboardToCanvas(spec, format, palette, identity, scale);
  return canvas.toDataURL("image/png");
}

export function triggerClientFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadArtboardPng(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  title: string,
  identity: ArtboardBrandIdentity
) {
  const canvas = await renderArtboardToCanvas(spec, format, palette, identity);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
  });
  triggerClientFileDownload(blob, `${slugifyArtboardFilename(title)}-${format.id}.png`);
}

export async function downloadArtboardJpeg(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  title: string,
  identity: ArtboardBrandIdentity
) {
  const canvas = await renderArtboardToCanvas(spec, format, palette, identity);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("JPEG encoding failed"))),
      "image/jpeg",
      0.94
    );
  });
  triggerClientFileDownload(blob, `${slugifyArtboardFilename(title)}-${format.id}.jpg`);
}

export function downloadArtboardSvg(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  title: string,
  identity: ArtboardBrandIdentity
) {
  const svgMarkup = buildNeutralArtboardSvgMarkup(spec, format, palette, identity);
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  triggerClientFileDownload(blob, `${slugifyArtboardFilename(title)}-${format.id}.svg`);
}

export async function downloadArtboardPdf(
  spec: NeutralArtboardSpec,
  format: NeutralArtboardFormat,
  palette: NeutralArtboardPalette,
  title: string,
  identity: ArtboardBrandIdentity
) {
  const canvas = await renderArtboardToCanvas(spec, format, palette, identity);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const orientation = format.width >= format.height ? "landscape" : "portrait";
  const pdf = new jsPDF({
    orientation,
    unit: "px",
    format: [format.width, format.height],
  });
  pdf.addImage(dataUrl, "JPEG", 0, 0, format.width, format.height);
  pdf.save(`${slugifyArtboardFilename(title)}-${format.id}.pdf`);
}

export async function downloadMultiFormatBatch(params: {
  spec: NeutralArtboardSpec;
  formats: NeutralArtboardFormat[];
  palette: NeutralArtboardPalette;
  title: string;
  identity: ArtboardBrandIdentity;
  exportType?: "png" | "jpeg" | "pdf";
}): Promise<{ exportedCount: number }> {
  const type = params.exportType || "png";
  let exportedCount = 0;
  for (const fmt of params.formats) {
    if (type === "jpeg") {
      await downloadArtboardJpeg(params.spec, fmt, params.palette, params.title, params.identity);
    } else if (type === "pdf") {
      await downloadArtboardPdf(params.spec, fmt, params.palette, params.title, params.identity);
    } else {
      await downloadArtboardPng(params.spec, fmt, params.palette, params.title, params.identity);
    }
    exportedCount++;
    await new Promise((r) => setTimeout(r, 140));
  }
  return { exportedCount };
}
