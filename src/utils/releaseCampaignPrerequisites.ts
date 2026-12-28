import type { Release } from "../types";

export type ReleaseCampaignPrerequisiteKey =
  | "cover_artwork"
  | "master_audio"
  | "story_narrative"
  | "release_links";

export interface ReleaseCampaignPrerequisiteCheck {
  ready: boolean;
  coverDone: boolean;
  audioDone: boolean;
  storyDone: boolean;
  linksDone: boolean;
  step1Ready: boolean;
  step2Ready: boolean;
  missingFields: ReleaseCampaignPrerequisiteKey[];
  missingLabels: string[];
  summaryText: string;
}

export function evaluateReleaseCampaignPrerequisites(
  release: Partial<Release> | null | undefined,
  options?: { resolvedCoverUrl?: string | null; trackCount?: number }
): ReleaseCampaignPrerequisiteCheck {
  if (!release) {
    return {
      ready: false,
      coverDone: false,
      audioDone: false,
      storyDone: false,
      linksDone: false,
      step1Ready: false,
      step2Ready: false,
      missingFields: ["cover_artwork", "master_audio", "story_narrative", "release_links"],
      missingLabels: ["Cover Artwork", "Master Audio", "Release Story", "Release Links"],
      summaryText: "Select or create a release with cover art, master audio, story, and links.",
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

  const missingFields: ReleaseCampaignPrerequisiteKey[] = [];
  const missingLabels: string[] = [];

  if (!coverDone) {
    missingFields.push("cover_artwork");
    missingLabels.push("Cover Artwork");
  }
  if (!audioDone) {
    missingFields.push("master_audio");
    missingLabels.push("Master Audio");
  }
  if (!storyDone) {
    missingFields.push("story_narrative");
    missingLabels.push("Release Story");
  }
  if (!linksDone) {
    missingFields.push("release_links");
    missingLabels.push("Pre-Save / Streaming Link");
  }

  const ready = missingFields.length === 0;
  return {
    ready,
    coverDone,
    audioDone,
    storyDone,
    linksDone,
    step1Ready: coverDone && audioDone,
    step2Ready: storyDone && linksDone,
    missingFields,
    missingLabels,
    summaryText: ready
      ? "All required release info complete."
      : `Complete ${missingLabels.join(", ")} before campaign delivery unlocks.`,
  };
}
