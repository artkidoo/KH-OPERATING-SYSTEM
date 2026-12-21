import type {
  KhSessionAssetItem,
  KhSessionCapabilityReport,
  KhSessionCharacterRecord,
  KhSessionEpisodeRecord,
  KhSessionHostConfig,
  KhSessionProductionStage,
  PublicKhSessionEpisode,
} from "../../src/types";
import { sanitizeBlogCoverUrl, sanitizeExternalUrl, sanitizePlainText } from "./cultureEngine";

export const KH_SESSION_PRODUCTION_STAGES: KhSessionProductionStage[] = [
  "invited",
  "confirmed",
  "scheduled",
  "prep_approved",
  "recorded",
  "assets_uploaded",
  "edited_animated",
  "artist_review",
  "editorial_approval",
  "published",
  "declined",
  "archived",
];

export const KH_SESSION_STAGE_LABELS: Record<KhSessionProductionStage, string> = {
  invited: "Artist Invited",
  confirmed: "Participation Confirmed",
  scheduled: "Interview Scheduled",
  prep_approved: "Questions & Prep Approved",
  recorded: "Interview Recorded",
  assets_uploaded: "Recording & Assets Uploaded",
  edited_animated: "Edited & Animated",
  artist_review: "Artist Review",
  editorial_approval: "Final Editorial Approval",
  published: "Published",
  declined: "Invitation Declined",
  archived: "Archived",
};

export function sanitizeKhMediaUrl(
  raw: unknown,
  options?: { allowDataImage?: boolean }
): { ok: boolean; url: string; error?: string } {
  const value = String(raw || "").trim();
  if (!value) return { ok: true, url: "" };
  const lower = value.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:image/svg") ||
    lower.startsWith("data:text/")
  ) {
    return { ok: false, url: "", error: "Unsafe media URL scheme rejected." };
  }
  if (options?.allowDataImage && lower.startsWith("data:image/")) {
    return sanitizeBlogCoverUrl(value);
  }
  if (value.startsWith("/") && !value.startsWith("//")) {
    return { ok: true, url: value.slice(0, 500) };
  }
  return sanitizeExternalUrl(value);
}

export function slugifyKhSessionTitle(title: string): string {
  return (
    String(title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 72) || `kh-session-${Date.now().toString(36)}`
  );
}

export function isCharacterApprovedForPublicUse(
  character: KhSessionCharacterRecord | undefined | null
): boolean {
  if (!character) return false;
  if (!character.likenessPermissionGranted || Boolean(character.likenessRevokedAt)) {
    return false;
  }
  return character.status === "approved" || character.status === "published_usage";
}

export function validateEpisodeForPublication(params: {
  episode: KhSessionEpisodeRecord;
  character?: KhSessionCharacterRecord | null;
  hostConfig?: KhSessionHostConfig | null;
}): { ok: boolean; blockers: string[] } {
  const { episode, character } = params;
  const blockers: string[] = [];

  if (!sanitizePlainText(episode.title, 180)) {
    blockers.push("Episode title is required before publication.");
  }
  if (!sanitizePlainText(episode.description, 2000)) {
    blockers.push("Episode description is required before publication.");
  }

  const hasVerifiedRecordingOrTranscript =
    episode.sourceRecordingStatus === "uploaded_private" ||
    episode.sourceRecordingStatus === "verified" ||
    Boolean(episode.transcriptApprovedByArtist && (episode.transcriptNotes || "").trim().length >= 20);
  if (!hasVerifiedRecordingOrTranscript) {
    blockers.push(
      "Cannot publish without a real interview recording or artist-approved interview notes/transcript."
    );
  }

  const publicCover = episode.coverApproved && episode.coverImageUrl
    ? sanitizeKhMediaUrl(episode.coverImageUrl, { allowDataImage: true })
    : { ok: false, url: "" };
  const publicVideo = episode.publishedVideoUrl
    ? sanitizeKhMediaUrl(episode.publishedVideoUrl)
    : { ok: false, url: "" };

  const hasApprovedCover = Boolean(publicCover.ok && publicCover.url);
  const hasPublicVideo = Boolean(publicVideo.ok && publicVideo.url);
  const hasPublicVideoAsset = (episode.assets || []).some(
    (a) => a.kind === "episode_video" && a.visibility === "public" && a.approvedForPublic
  );

  if (!hasPublicVideo && !hasPublicVideoAsset) {
    blockers.push("An approved public episode video URL or video asset is required before publication.");
  }
  if (!hasApprovedCover) {
    blockers.push("Approved episode cover artwork is required before publication.");
  }

  if (episode.artistReviewStatus === "revision_requested") {
    blockers.push("Artist requested revisions; resolve artist review before publishing.");
  }

  if (episode.artistCharacterId) {
    if (!character || character.workspaceId !== episode.workspaceId) {
      blockers.push("Linked artist character record was not found for this workspace.");
    } else if (!isCharacterApprovedForPublicUse(character)) {
      blockers.push(
        "Artist likeness permission and explicit character approval are required before publishing this episode."
      );
    }
  }

  if (episode.usesHostCharacter && params.hostConfig && params.hostConfig.approvalStatus !== "approved") {
    blockers.push(
      "KH Sessions host character awaits explicit founder reference approval before publishing episodes that feature the host character."
    );
  }

  return { ok: blockers.length === 0, blockers };
}

export function toPublicKhSessionEpisode(
  episode: KhSessionEpisodeRecord,
  character?: KhSessionCharacterRecord | null
): PublicKhSessionEpisode | null {
  if (episode.status !== "published" || episode.productionStage !== "published") {
    return null;
  }

  const safeCover =
    episode.coverApproved && episode.coverImageUrl
      ? sanitizeKhMediaUrl(episode.coverImageUrl, { allowDataImage: true })
      : { ok: false, url: "" };

  const videoAsset = (episode.assets || []).find(
    (a) => a.kind === "episode_video" && a.visibility === "public" && a.approvedForPublic
  );
  const safeVideoRaw = episode.publishedVideoUrl || videoAsset?.url || "";
  const safeVideo = safeVideoRaw ? sanitizeKhMediaUrl(safeVideoRaw) : { ok: false, url: "" };

  const captionsAsset = (episode.assets || []).find(
    (a) => a.kind === "captions_subtitles" && a.visibility === "public" && a.approvedForPublic
  );
  const safeCaptionsRaw = episode.captionsUrl || captionsAsset?.url || "";
  const safeCaptions = safeCaptionsRaw ? sanitizeKhMediaUrl(safeCaptionsRaw) : { ok: false, url: "" };

  const publicDerivatives: PublicKhSessionEpisode["publicDerivatives"] = (episode.assets || [])
    .filter(
      (a): a is KhSessionAssetItem & { kind: Exclude<KhSessionAssetItem["kind"], "source_recording"> } =>
        a.kind !== "source_recording" && a.visibility === "public" && a.approvedForPublic
    )
    .map((a) => {
      const checked = sanitizeKhMediaUrl(a.url, { allowDataImage: a.kind === "episode_cover" || a.kind === "quote_graphic" });
      if (!checked.ok || !checked.url) return null;
      return {
        id: a.id,
        kind: a.kind,
        title: a.title,
        url: checked.url,
        aspectRatio: a.aspectRatio,
        durationSec: a.durationSec,
        language: a.language,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const approvedTranscriptExcerpt =
    episode.transcriptApprovedByArtist && episode.transcriptNotes
      ? sanitizePlainText(episode.transcriptNotes, 600)
      : undefined;

  return {
    id: episode.id,
    slug: episode.slug,
    episodeNumber: episode.episodeNumber,
    title: episode.title,
    subtitle: episode.subtitle,
    description: episode.description,
    artistName: episode.artistName,
    artistSlug: episode.artistSlug,
    releaseId: episode.releaseId,
    releaseSlug: episode.releaseSlug,
    featured: Boolean(episode.featured),
    coverImageUrl: safeCover.ok && safeCover.url ? safeCover.url : undefined,
    videoUrl: safeVideo.ok && safeVideo.url ? safeVideo.url : undefined,
    captionsUrl: safeCaptions.ok && safeCaptions.url ? safeCaptions.url : undefined,
    durationLabel: episode.durationLabel,
    approvedTranscriptExcerpt,
    publicDerivatives,
    publishedAt: episode.publishedAt || episode.updatedAt || episode.createdAt,
    usesHostCharacter: Boolean(episode.usesHostCharacter),
    artistCharacterApproved: episode.artistCharacterId
      ? isCharacterApprovedForPublicUse(character)
      : false,
  };
}

export function getKhSessionsMediaCapabilities(): KhSessionCapabilityReport {
  return {
    nativeCapabilities: [
      "10-stage interview production tracking (invited through published)",
      "Permanent host character foundation config (awaits explicit founder reference approval)",
      "Artist reference photo intake strictly separated from likeness permission consent",
      "Character concept review, revision requests, explicit approval, and revocation history",
      "Server-enforced publication gate blocking unrecorded interviews or unapproved likenesses",
      "Private source recording vs. public derivative asset separation (clips, quotes, covers, cutdowns, subtitles)",
      "Responsive public KH Sessions showcase and HTML5 video playback with optional WebVTT captions",
      "Editorial release-announcement draft sync connected to canonical Phase 1 releases",
    ],
    externalDependencies: [
      {
        capability: "Automated character animation & lip-sync video rendering",
        status: "external_required",
        detail:
          "No automated 2D/3D character animation or lip-sync rendering engine is connected in this runtime. Finished animated episodes must be produced in an external animation pipeline and attached as approved video assets.",
      },
      {
        capability: "Founder host character artwork & likeness reference",
        status: "human_production_required",
        detail:
          "Host character remains in pending_reference status until an explicit founder reference image and approval are provided by operations.",
      },
      {
        capability: "Speech-to-text transcription & subtitle timing",
        status: "external_required",
        detail:
          "Automated interview transcription is not wired to a live Whisper/speech provider. Approved notes/transcripts and WebVTT caption files must be uploaded or edited manually before artist approval.",
      },
      {
        capability: "Production object storage / CDN video streaming",
        status: "external_required",
        detail:
          "Configure persistent object storage and adaptive video delivery (HLS/CDN) before serving high-bitrate full-length episodes at production scale.",
      },
    ],
  };
}
