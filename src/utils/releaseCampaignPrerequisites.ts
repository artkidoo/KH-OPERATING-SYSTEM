import type { Release } from "../types";

export type ReleaseCampaignPrerequisiteKey =
  | "cover_artwork"
  | "master_audio"
  | "story_narrative"
  | "release_links";

export const LINK_DEPENDENT_DELIVERABLE_KEYS = [
  "presave_smartlink_hero",
  "pre_save_24h_reminder",
  "release_date_announcement",
  "out_now_hero_poster",
  "dsp_curator_pitch_pack",
  "streaming_canvas_banners",
  "dsp_vector_banner",
  "presave_schematic",
] as const;

export function isDeliverableBlockedByMissingLink(
  deliverableKey: string,
  linksDone: boolean
): boolean {
  if (linksDone) return false;
  return (LINK_DEPENDENT_DELIVERABLE_KEYS as readonly string[]).includes(deliverableKey);
}

export interface ReleaseCampaignPrerequisiteCheck {
  ready: boolean;
  coreReady: boolean;
  canPrepareCampaign: boolean;
  coverDone: boolean;
  audioDone: boolean;
  storyDone: boolean;
  linksDone: boolean;
  step1Ready: boolean;
  step2Ready: boolean;
  missingFields: ReleaseCampaignPrerequisiteKey[];
  missingLabels: string[];
  coreMissingFields: ReleaseCampaignPrerequisiteKey[];
  coreMissingLabels: string[];
  linkDependentDeliverables: string[];
  summaryText: string;
}

export function evaluateReleaseCampaignPrerequisites(
  release: Partial<Release> | null | undefined,
  options?: { resolvedCoverUrl?: string | null; trackCount?: number }
): ReleaseCampaignPrerequisiteCheck {
  if (!release) {
    return {
      ready: false,
      coreReady: false,
      canPrepareCampaign: false,
      coverDone: false,
      audioDone: false,
      storyDone: false,
      linksDone: false,
      step1Ready: false,
      step2Ready: false,
      missingFields: ["cover_artwork", "master_audio", "story_narrative", "release_links"],
      missingLabels: ["Cover Artwork", "Master Audio", "Release Story", "Release Links"],
      coreMissingFields: ["cover_artwork", "master_audio", "story_narrative"],
      coreMissingLabels: ["Cover Artwork", "Master Audio", "Release Story"],
      linkDependentDeliverables: [...LINK_DEPENDENT_DELIVERABLE_KEYS],
      summaryText: "Select or create a release with cover art, master audio, and release story.",
    };
  }

  const coverDone = Boolean(
    options?.resolvedCoverUrl ||
      (typeof release.coverUrl === "string" && release.coverUrl.trim().length > 0) ||
      release.coverAssetId ||
      release.coverStatus === "approved" ||
      release.coverStatus === "delivered"
  );

  const audioDone = Boolean(
    (typeof options?.trackCount === "number" && options.trackCount > 0) ||
      (Array.isArray(release.tracks) && release.tracks.length > 0) ||
      release.masterAudioAssetId ||
      release.audioAssetId ||
      (typeof release.audioUrl === "string" && release.audioUrl.trim().length > 0)
  );

  const storyText = String(
    release.songStory || release.narrative || (release as any).description || ""
  ).trim();
  const storyDone = storyText.length >= 10;

  const linksDone = Boolean(
    (typeof release.preSaveUrl === "string" && release.preSaveUrl.trim().length > 0) ||
      (typeof release.preSaveLink === "string" && release.preSaveLink.trim().length > 0) ||
      (typeof release.smartLinkUrl === "string" && release.smartLinkUrl.trim().length > 0) ||
      (typeof release.streamingLink === "string" && release.streamingLink.trim().length > 0) ||
      Object.values(release.dspLinks || {}).some((v) => typeof v === "string" && v.trim().length > 0) ||
      Object.values(release.smartLinks || {}).some((v) => typeof v === "string" && v.trim().length > 0)
  );

  const coreMissingFields: ReleaseCampaignPrerequisiteKey[] = [];
  const coreMissingLabels: string[] = [];

  if (!coverDone) {
    coreMissingFields.push("cover_artwork");
    coreMissingLabels.push("Cover Artwork");
  }
  if (!audioDone) {
    coreMissingFields.push("master_audio");
    coreMissingLabels.push("Master Audio");
  }
  if (!storyDone) {
    coreMissingFields.push("story_narrative");
    coreMissingLabels.push("Release Story");
  }

  const missingFields: ReleaseCampaignPrerequisiteKey[] = [...coreMissingFields];
  const missingLabels: string[] = [...coreMissingLabels];
  if (!linksDone) {
    missingFields.push("release_links");
    missingLabels.push("Pre-Save / Streaming Link");
  }

  const coreReady = coreMissingFields.length === 0;
  const ready = missingFields.length === 0;
  return {
    ready,
    coreReady,
    canPrepareCampaign: coreReady,
    coverDone,
    audioDone,
    storyDone,
    linksDone,
    step1Ready: coverDone && audioDone,
    step2Ready: storyDone && linksDone,
    missingFields,
    missingLabels,
    coreMissingFields,
    coreMissingLabels,
    linkDependentDeliverables: [...LINK_DEPENDENT_DELIVERABLE_KEYS],
    summaryText: ready
      ? "All required release info complete."
      : coreReady
      ? "Cover, Master Audio, and Release Story ready. Add a Pre-Save or Streaming URL before posting link-dependent cards."
      : `Complete ${coreMissingLabels.join(", ")} before campaign production starts.`,
  };
}
