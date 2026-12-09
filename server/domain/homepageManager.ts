import crypto from "crypto";
import type {
  HomepageExperienceState,
  HomepageMotionIntensity,
  HomepagePublishHistoryEntry,
  HomepageSectionId,
  HomepageVariantConfig,
  HomepageVariantId,
  HomepageVariantStatus,
} from "../../src/types";

export const VALID_HOMEPAGE_VARIANT_IDS: readonly HomepageVariantId[] = [
  "studio_os_classic",
  "cinematic_infrastructure",
  "experimental_culture",
] as const;

export const VALID_HOMEPAGE_SECTIONS: readonly HomepageSectionId[] = [
  "hero",
  "tracks",
  "portfolio",
  "journal",
  "capabilities",
  "workflow",
  "membership",
] as const;

export const VALID_MOTION_INTENSITIES: readonly HomepageMotionIntensity[] = [
  "subtle",
  "balanced",
  "expressive",
] as const;

export function isValidHomepageVariantId(value: unknown): value is HomepageVariantId {
  return (
    typeof value === "string" &&
    (VALID_HOMEPAGE_VARIANT_IDS as readonly string[]).includes(value)
  );
}

export function buildDefaultVariantConfigs(nowIso = new Date().toISOString()): Record<
  HomepageVariantId,
  HomepageVariantConfig
> {
  return {
    studio_os_classic: {
      id: "studio_os_classic",
      slug: "classic-studio-os",
      name: "Classic Studio OS",
      shortLabel: "Variant 01",
      tagline: "Bento workstation layout with interactive Artist & Business infrastructure switch",
      creativeDirection:
        "Signature bento modular matrix pairing direct Artist/Brand entry toggles, open workstation preview, curated pathways, and transparent membership cards.",
      typographyDirection: "Space Grotesk + Plus Jakarta Sans + JetBrains Mono",
      layoutPattern: "Bento Workspace Matrix",
      heroEyebrow: "THE CREATIVE INFRASTRUCTURE FOR ARTISTS AND BUSINESSES",
      artistHeadline: "Creative infrastructure for every release and career move.",
      artistSubheadline:
        "Use curated release resources, organize your artist identity, and commission cover artwork, promotional visuals, and press materials—all managed alongside your projects.",
      brandHeadline: "Creative infrastructure that keeps your brand ready to grow.",
      brandSubheadline:
        "Structure your brand foundations, explore industry-relevant creative resources, and request visual identity, marketing materials, and business documents in one workspace.",
      primaryCtaLabel: "Open workspace",
      secondaryCtaLabel: "Request support",
      motionIntensity: "subtle",
      featuredSections: ["hero", "tracks", "portfolio", "capabilities", "workflow", "membership"],
      accentEmphasis: "signal_red",
      isDefaultBaseline: false,
      updatedAt: nowIso,
    },
    cinematic_infrastructure: {
      id: "cinematic_infrastructure",
      slug: "cinematic-infrastructure",
      name: "Cinematic Infrastructure",
      shortLabel: "Variant 02",
      tagline: "Architectural widescreen showcase, asymmetric editorial rhythm & filmic proof stage",
      creativeDirection:
        "Widescreen obsidian-and-gallery architectural canvas built with razor hairline grids, kinetic coordinate headers, Signal Red anchor rules, and live studio reel curation.",
      typographyDirection: "Monumental Space Grotesk + Structured Editorial Serif + Mono Index",
      layoutPattern: "Widescreen Architectural Dossier",
      heroEyebrow: "LAGOS · GLOBAL CREATIVE INFRASTRUCTURE · STUDIO OS",
      artistHeadline: "Architect every sonic era from master release to world-class visual rollouts.",
      artistSubheadline:
        "One disciplined creative department for independent recording artists. Keep Artist DNA, cover direction, DSP campaign suites, and press dossiers unified under managed human production.",
      brandHeadline: "Build cultural authority with creative operations engineered to scale.",
      brandSubheadline:
        "Structured Brand DNA, editorial proposals, identity systems, and scheduled campaign production—executed by human studio directors inside a single client workspace.",
      primaryCtaLabel: "Enter Studio OS",
      secondaryCtaLabel: "Commission a Brief",
      motionIntensity: "balanced",
      featuredSections: [
        "hero",
        "tracks",
        "capabilities",
        "portfolio",
        "journal",
        "workflow",
        "membership",
      ],
      accentEmphasis: "signal_red",
      isDefaultBaseline: false,
      updatedAt: nowIso,
    },
    experimental_culture: {
      id: "experimental_culture",
      slug: "experimental-culture",
      name: "Experimental Creative Culture",
      shortLabel: "Variant 03",
      tagline: "Avant-garde Swiss-Lagos exhibition layout, kinetic typography cadence & cultural runway",
      creativeDirection:
        "Bold editorial exhibition aesthetic combining brutalist grid tension, oversized condensed headline locks, rhythmic kinetic marquee cadence, and curated specimen plates.",
      typographyDirection: "Oversized Display Grotesk + Cormorant Editorial Italic + Signal Mono",
      layoutPattern: "Avant-Garde Exhibition Poster",
      heroEyebrow: "CREATIVE CULTURE SYSTEM · EDITION 03",
      artistHeadline: "Culture moves when sound and visual language move as one.",
      artistSubheadline:
        "For artists defining the next sonic wave. Release strategy, cover direction, motion visualizers, and press kits delivered without agency chaos.",
      brandHeadline: "Brands win culture through sharp systems, never fragmented templates.",
      brandSubheadline:
        "Identity architecture, executive dossiers, and managed campaign assets built for ambitious ventures ready to command attention.",
      primaryCtaLabel: "Launch Workspace",
      secondaryCtaLabel: "Start Creative Brief",
      motionIntensity: "expressive",
      featuredSections: [
        "hero",
        "tracks",
        "portfolio",
        "journal",
        "capabilities",
        "workflow",
        "membership",
      ],
      accentEmphasis: "obsidian_contrast",
      isDefaultBaseline: true,
      updatedAt: nowIso,
    },
  };
}

export function createInitialHomepageExperienceState(
  nowIso = new Date().toISOString()
): HomepageExperienceState {
  return {
    activeVariantId: "experimental_culture",
    previousVariantId: null,
    variants: buildDefaultVariantConfigs(nowIso),
    history: [
      {
        id: `hp_hist_${crypto.randomUUID().slice(0, 8)}`,
        variantId: "experimental_culture",
        action: "published",
        actorEmail: "system@keedohub.com.ng",
        actorRole: "system",
        note: "Initialized default Experimental Creative Culture homepage baseline.",
        timestamp: nowIso,
      },
    ],
    updatedAt: nowIso,
    updatedBy: "system",
  };
}

function sanitizeBoundedText(input: unknown, fallback: string, maxLen: number): string {
  if (typeof input !== "string") return fallback;
  const trimmed = input.trim().replace(/\s+/g, " ");
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function normalizeHomepageVariantConfig(
  variantId: HomepageVariantId,
  raw: Partial<HomepageVariantConfig> | undefined,
  defaults: Record<HomepageVariantId, HomepageVariantConfig>
): HomepageVariantConfig {
  const base = defaults[variantId];
  if (!raw || typeof raw !== "object") return { ...base };

  const motionIntensity: HomepageMotionIntensity = (
    VALID_MOTION_INTENSITIES as readonly string[]
  ).includes(String(raw.motionIntensity || ""))
    ? (raw.motionIntensity as HomepageMotionIntensity)
    : base.motionIntensity;

  const featuredSections = Array.isArray(raw.featuredSections)
    ? Array.from(
        new Set(
          raw.featuredSections.filter((s): s is HomepageSectionId =>
            (VALID_HOMEPAGE_SECTIONS as readonly string[]).includes(String(s))
          )
        )
      )
    : [...base.featuredSections];

  const accentEmphasis =
    raw.accentEmphasis === "signal_red" ||
    raw.accentEmphasis === "obsidian_contrast" ||
    raw.accentEmphasis === "editorial_mono"
      ? raw.accentEmphasis
      : base.accentEmphasis;

  return {
    ...base,
    name: sanitizeBoundedText(raw.name, base.name, 80),
    tagline: sanitizeBoundedText(raw.tagline, base.tagline, 180),
    heroEyebrow: sanitizeBoundedText(raw.heroEyebrow, base.heroEyebrow, 110),
    artistHeadline: sanitizeBoundedText(raw.artistHeadline, base.artistHeadline, 160),
    artistSubheadline: sanitizeBoundedText(raw.artistSubheadline, base.artistSubheadline, 360),
    brandHeadline: sanitizeBoundedText(raw.brandHeadline, base.brandHeadline, 160),
    brandSubheadline: sanitizeBoundedText(raw.brandSubheadline, base.brandSubheadline, 360),
    primaryCtaLabel: sanitizeBoundedText(raw.primaryCtaLabel, base.primaryCtaLabel, 48),
    secondaryCtaLabel: sanitizeBoundedText(raw.secondaryCtaLabel, base.secondaryCtaLabel, 48),
    motionIntensity,
    featuredSections: featuredSections.length > 0 ? featuredSections : ["hero"],
    accentEmphasis,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeHomepageExperienceState(
  raw: Partial<HomepageExperienceState> | undefined | null
): HomepageExperienceState {
  const nowIso = new Date().toISOString();
  const defaults = buildDefaultVariantConfigs(nowIso);
  if (!raw || typeof raw !== "object") {
    return createInitialHomepageExperienceState(nowIso);
  }

  const activeVariantId: HomepageVariantId = isValidHomepageVariantId(raw.activeVariantId)
    ? raw.activeVariantId
    : "experimental_culture";

  const previousVariantId: HomepageVariantId | null =
    isValidHomepageVariantId(raw.previousVariantId) && raw.previousVariantId !== activeVariantId
      ? raw.previousVariantId
      : null;

  const variants: Record<HomepageVariantId, HomepageVariantConfig> = {
    studio_os_classic: normalizeHomepageVariantConfig(
      "studio_os_classic",
      raw.variants?.studio_os_classic,
      defaults
    ),
    cinematic_infrastructure: normalizeHomepageVariantConfig(
      "cinematic_infrastructure",
      raw.variants?.cinematic_infrastructure,
      defaults
    ),
    experimental_culture: normalizeHomepageVariantConfig(
      "experimental_culture",
      raw.variants?.experimental_culture,
      defaults
    ),
  };

  const history: HomepagePublishHistoryEntry[] = Array.isArray(raw.history)
    ? raw.history
        .filter((h) => h && isValidHomepageVariantId(h.variantId))
        .slice(0, 40)
    : [];

  return {
    activeVariantId,
    previousVariantId,
    variants,
    history,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : nowIso,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : "system",
  };
}

export function deriveVariantStatuses(
  state: HomepageExperienceState
): Record<HomepageVariantId, HomepageVariantStatus> {
  const result: Record<HomepageVariantId, HomepageVariantStatus> = {
    studio_os_classic: "draft",
    cinematic_infrastructure: "draft",
    experimental_culture: "draft",
  };
  const everPublished = new Set<HomepageVariantId>(
    (state.history || [])
      .filter((h) => h.action === "published" || h.action === "reverted")
      .map((h) => h.variantId)
  );
  for (const id of VALID_HOMEPAGE_VARIANT_IDS) {
    if (state.activeVariantId === id) {
      result[id] = "active";
    } else if (state.previousVariantId === id || everPublished.has(id)) {
      result[id] = "published";
    } else {
      result[id] = "draft";
    }
  }
  return result;
}
