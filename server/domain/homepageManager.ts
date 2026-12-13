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
      tagline: "Artist-first workstation layout built for releases, promo momentum, and creative output",
      creativeDirection:
        "Signature bento workstation pairing Artist OS preview, release & post-release workflows, curated pathways, and transparent artist membership cards.",
      typographyDirection: "Space Grotesk + Plus Jakarta Sans + JetBrains Mono",
      layoutPattern: "Bento Artist OS Matrix",
      heroEyebrow: "KEEDOHUB — CREATIVE INFRASTRUCTURE FOR MUSIC ARTISTS",
      artistHeadline: "Creative infrastructure for artists—from release day through ongoing promotion.",
      artistSubheadline:
        "Releasing a song is only half the battle. Keep Artist DNA structured, generate ongoing promo ideas, produce 3000px cover art and campaign visuals, and maintain press-ready momentum after distribution.",
      brandHeadline: "Creative infrastructure for artists—from release day through ongoing promotion.",
      brandSubheadline:
        "Releasing a song is only half the battle. Keep Artist DNA structured, generate ongoing promo ideas, produce 3000px cover art and campaign visuals, and maintain press-ready momentum after distribution.",
      primaryCtaLabel: "Open Artist Workspace",
      secondaryCtaLabel: "Start Release Brief",
      motionIntensity: "subtle",
      featuredSections: ["hero", "tracks", "portfolio", "capabilities", "workflow", "membership"],
      accentEmphasis: "signal_red",
      isDefaultBaseline: true,
      updatedAt: nowIso,
    },
    cinematic_infrastructure: {
      id: "cinematic_infrastructure",
      slug: "cinematic-infrastructure",
      name: "Cinematic Infrastructure",
      shortLabel: "Variant 02",
      tagline: "Architectural widescreen showcase built for recording artists and lasting release visibility",
      creativeDirection:
        "Widescreen architectural canvas with hairline grids, kinetic coordinate headers, Signal Red anchor rules, and managed release asset staging.",
      typographyDirection: "Monumental Space Grotesk + Structured Editorial Serif + Mono Index",
      layoutPattern: "Widescreen Architectural Dossier",
      heroEyebrow: "CREATIVE INFRASTRUCTURE FOR MUSIC ARTISTS · STUDIO OS",
      artistHeadline: "Turn every master release into a lasting visual campaign.",
      artistSubheadline:
        "One disciplined creative department for independent music artists. Unify Artist DNA, 3000px DSP cover direction, post-drop visual rollouts, and EPK press dossiers without losing post-release momentum.",
      brandHeadline: "Turn every master release into a lasting visual campaign.",
      brandSubheadline:
        "One disciplined creative department for independent music artists. Unify Artist DNA, 3000px DSP cover direction, post-drop visual rollouts, and EPK press dossiers without losing post-release momentum.",
      primaryCtaLabel: "Open Artist Workspace",
      secondaryCtaLabel: "Start Release Brief",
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
      tagline: "Editorial exhibition layout tailored to music releases, sonic culture, and promo continuity",
      creativeDirection:
        "Bold editorial exhibition aesthetic combining brutalist grid tension, oversized condensed headline locks, kinetic culture marquee, and curated release specimen plates.",
      typographyDirection: "Oversized Display Grotesk + Cormorant Editorial Italic + Signal Mono",
      layoutPattern: "Avant-Garde Exhibition Poster",
      heroEyebrow: "CREATIVE INFRASTRUCTURE FOR MUSIC ARTISTS · EDITION 03",
      artistHeadline: "Distribution puts your song online. Visual culture keeps it alive.",
      artistSubheadline:
        "For independent artists building lasting careers. Organize releases, prepare cover artwork and motion loops, maintain consistent promotional content after launch, and house every master and EPK in one workstation.",
      brandHeadline: "Distribution puts your song online. Visual culture keeps it alive.",
      brandSubheadline:
        "For independent artists building lasting careers. Organize releases, prepare cover artwork and motion loops, maintain consistent promotional content after launch, and house every master and EPK in one workstation.",
      primaryCtaLabel: "Launch Artist Workspace",
      secondaryCtaLabel: "Start Release Brief",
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
      isDefaultBaseline: false,
      updatedAt: nowIso,
    },
  };
}

export function createInitialHomepageExperienceState(
  nowIso = new Date().toISOString()
): HomepageExperienceState {
  return {
    activeVariantId: "studio_os_classic",
    previousVariantId: null,
    variants: buildDefaultVariantConfigs(nowIso),
    history: [
      {
        id: `hp_hist_${crypto.randomUUID().slice(0, 8)}`,
        variantId: "studio_os_classic",
        action: "published",
        actorEmail: "system@keedohub.com.ng",
        actorRole: "system",
        note: "Initialized default Classic Studio OS homepage baseline.",
        timestamp: nowIso,
      },
    ],
    updatedAt: nowIso,
    updatedBy: "system",
  };
}

const LEGACY_BUSINESS_COPY_RE =
  /artist\s*&\s*business|for\s+businesses|brand\s+os|company\s+profile|business\s+operations/i;

function sanitizeBoundedText(input: unknown, fallback: string, maxLen: number): string {
  if (typeof input !== "string") return fallback;
  const trimmed = input.trim().replace(/\s+/g, " ");
  if (!trimmed || LEGACY_BUSINESS_COPY_RE.test(trimmed)) return fallback;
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
    : "studio_os_classic";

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
