import crypto from "node:crypto";
import { db } from "../db";
import {
  buildCreativeIdentityGuidanceSummary,
  getApprovedCreativeIdentity,
} from "./creativeIdentityGovernance";
import {
  generateGeminiCoverArtwork,
  getGeminiImageModel,
  getGeminiProviderSummary,
} from "../ai/geminiClient";
import type {
  CharacterProfilePublicDTO,
  CharacterProfileRecord,
  CharacterProfileWithVersionsDTO,
  CharacterRepresentationType,
  CharacterTurnaroundViewKey,
  CharacterVersionKind,
  CharacterVersionPublicDTO,
  CharacterVersionRecord,
  CharacterViewProvenance,
  CharacterVisualAttributes,
  CharacterVisualStyle,
} from "../../src/types";

export const CHARACTER_TURNAROUND_VIEWS: Array<{
  key: CharacterTurnaroundViewKey;
  label: string;
  defaultProvenanceFromFrontPortrait: "source_verified" | "interpreted_needs_approval";
}> = [
  { key: "front_head", label: "Front-Facing Head", defaultProvenanceFromFrontPortrait: "source_verified" },
  { key: "left_profile", label: "Left Profile", defaultProvenanceFromFrontPortrait: "interpreted_needs_approval" },
  { key: "right_profile", label: "Right Profile", defaultProvenanceFromFrontPortrait: "interpreted_needs_approval" },
  { key: "back_head", label: "Back of Head", defaultProvenanceFromFrontPortrait: "interpreted_needs_approval" },
  { key: "full_body_front", label: "Full-Body Front", defaultProvenanceFromFrontPortrait: "interpreted_needs_approval" },
  { key: "full_body_side", label: "Full-Body Side", defaultProvenanceFromFrontPortrait: "interpreted_needs_approval" },
  { key: "full_body_rear", label: "Full-Body Rear", defaultProvenanceFromFrontPortrait: "interpreted_needs_approval" },
];

export const CHARACTER_VISUAL_STYLES: Array<{ id: CharacterVisualStyle; label: string }> = [
  { id: "illustrated", label: "Illustrated" },
  { id: "cartoon", label: "Cartoon" },
  { id: "anime", label: "Anime" },
  { id: "painterly", label: "Painterly" },
  { id: "3d", label: "3D Character" },
  { id: "photorealistic", label: "Photorealistic" },
];

export const CHARACTER_REPRESENTATION_TYPES: Array<{
  id: CharacterRepresentationType;
  label: string;
  description: string;
  requiresLikenessConsent: boolean;
}> = [
  {
    id: "artist_photograph",
    label: "Artist Photograph",
    description: "Real photograph of the artist (never altered into implying an unapproved likeness).",
    requiresLikenessConsent: true,
  },
  {
    id: "approved_stylized_representation",
    label: "Approved Stylised Representation",
    description: "Artist-approved animated or illustrated representation inspired by the artist.",
    requiresLikenessConsent: true,
  },
  {
    id: "fictional_character",
    label: "Fictional Character",
    description: "Original character created for storytelling, videos, or music eras.",
    requiresLikenessConsent: false,
  },
  {
    id: "ai_visual_interpretation",
    label: "AI Visual Interpretation",
    description: "Concept interpretation explicitly marked as NOT a factual photograph of the artist.",
    requiresLikenessConsent: true,
  },
];

export const VALID_REPRESENTATION_TYPES = new Set<CharacterRepresentationType>(
  CHARACTER_REPRESENTATION_TYPES.map((r) => r.id)
);

export const VALID_VISUAL_STYLES = new Set<CharacterVisualStyle>(
  CHARACTER_VISUAL_STYLES.map((s) => s.id)
);

export const VALID_TURNAROUND_VIEWS = new Set<CharacterTurnaroundViewKey>(
  CHARACTER_TURNAROUND_VIEWS.map((v) => v.key)
);

export const VALID_VERSION_KINDS = new Set<CharacterVersionKind>([
  "reference_source",
  "turnaround_sheet",
  "outfit_variation",
  "expression_sheet",
  "pose_reference",
  "scene_reference",
  "lighting_reference",
  "storyboard_concept",
  "animated_sequence_plan",
]);

export const STANDARD_TURNAROUND_VIEW_KEYS: CharacterTurnaroundViewKey[] = [
  "front_head",
  "left_profile",
  "right_profile",
  "back_head",
  "full_body_front",
  "full_body_side",
  "full_body_rear",
];

// =============================================================================
// Pluggable Image Generation Provider Registry (allows new models cleanly)
// =============================================================================

export interface CharacterImageGenerationRequest {
  prompt: string;
  aspectRatio: "1:1" | "4:5" | "16:9" | "9:16";
  modelOverride?: string;
}

export type CharacterImageGenerationResult =
  | {
      ok: true;
      providerName: string;
      model: string;
      mimeType: string;
      buffer: Buffer;
      estimatedCostUsd: number;
      textNote?: string;
    }
  | {
      ok: false;
      configured: boolean;
      providerName: string;
      code: string;
      status: number;
      error: string;
      estimatedCostUsd: number;
    };

export interface CharacterImageProvider {
  id: string;
  label: string;
  isConfigured: () => boolean;
  generate: (req: CharacterImageGenerationRequest) => Promise<CharacterImageGenerationResult>;
}

const DEFAULT_GEMINI_CHARACTER_PROVIDER: CharacterImageProvider = {
  id: "gemini",
  label: "Google Gemini Image",
  isConfigured: () => getGeminiProviderSummary().configured,
  generate: async (req) => {
    const res = await generateGeminiCoverArtwork({
      prompt: req.prompt,
      aspectRatio: req.aspectRatio,
      modelOverride: req.modelOverride,
      timeoutMs: 45_000,
    });
    if (res.ok === false) {
      const failed = res as {
        ok: false;
        configured: boolean;
        code: string;
        status: number;
        error: string;
      };
      return {
        ok: false,
        configured: failed.configured,
        providerName: "gemini",
        code: failed.code,
        status: failed.status,
        error: failed.error,
        estimatedCostUsd: 0,
      };
    }
    return {
      ok: true,
      providerName: "gemini",
      model: res.model || getGeminiImageModel(),
      mimeType: res.mimeType,
      buffer: res.buffer,
      estimatedCostUsd: 0.04,
      textNote: res.textNote,
    };
  },
};

const providerRegistry = new Map<string, CharacterImageProvider>([
  [DEFAULT_GEMINI_CHARACTER_PROVIDER.id, DEFAULT_GEMINI_CHARACTER_PROVIDER],
]);

let activeProviderId = "gemini";

export function registerCharacterImageProvider(provider: CharacterImageProvider): void {
  providerRegistry.set(provider.id, provider);
}

export function setActiveCharacterImageProviderForTesting(provider: CharacterImageProvider | null): void {
  if (!provider) {
    providerRegistry.set("gemini", DEFAULT_GEMINI_CHARACTER_PROVIDER);
    activeProviderId = "gemini";
    return;
  }
  providerRegistry.set(provider.id, provider);
  activeProviderId = provider.id;
}

export function getActiveCharacterImageProvider(): CharacterImageProvider {
  return providerRegistry.get(activeProviderId) || DEFAULT_GEMINI_CHARACTER_PROVIDER;
}

export function listCharacterImageProviders() {
  return Array.from(providerRegistry.values()).map((p) => ({
    id: p.id,
    label: p.label,
    configured: p.isConfigured(),
    active: p.id === activeProviderId,
  }));
}

// =============================================================================
// Visual Consistency & Likeness Helpers
// =============================================================================

export function doesRepresentationRequireLikenessConsent(type: CharacterRepresentationType): boolean {
  return type !== "fictional_character";
}

export function isLikenessConsentValid(character: CharacterProfileRecord): boolean {
  if (!character.likenessConsentRequired) return true;
  return Boolean(character.likenessConsentGranted && !character.likenessRevokedAt);
}

export function sanitizeVisualAttributes(raw: any): CharacterVisualAttributes {
  const clean = (v: unknown) => {
    const s = String(v || "").trim().slice(0, 320);
    return s || undefined;
  };
  return {
    facialStructure: clean(raw?.facialStructure),
    skinTone: clean(raw?.skinTone),
    hair: clean(raw?.hair),
    eyes: clean(raw?.eyes),
    distinguishingFeatures: clean(raw?.distinguishingFeatures),
    clothing: clean(raw?.clothing),
    accessories: clean(raw?.accessories),
    proportions: clean(raw?.proportions),
    renderingTechnique: clean(raw?.renderingTechnique),
    lightingAndMaterials: clean(raw?.lightingAndMaterials),
  };
}

export function buildViewProvenance(
  views: CharacterTurnaroundViewKey[],
  hasFullTurnaroundReference = false
): CharacterViewProvenance[] {
  const metaMap = new Map(CHARACTER_TURNAROUND_VIEWS.map((v) => [v.key, v]));
  return views.map((view) => {
    if (hasFullTurnaroundReference) {
      return {
        view,
        provenance: "source_verified" as const,
        note: "Established from approved master reference.",
      };
    }
    const meta = metaMap.get(view);
    const prov = meta?.defaultProvenanceFromFrontPortrait || "interpreted_needs_approval";
    return {
      view,
      provenance: prov,
      note:
        prov === "source_verified"
          ? "Directly visible in source reference image."
          : "Not established by single source angle — generated interpretation requires human creative approval.",
    };
  });
}

/**
 * Compiles a structured, style-locked turnaround or derivative prompt grounded in
 * the approved Artist DNA, Creative Identity, and master character attributes.
 * Never invents unverified physical facts.
 */
export function compileCharacterProductionPrompt(params: {
  character: CharacterProfileRecord;
  kind: CharacterVersionKind;
  views: CharacterTurnaroundViewKey[];
  whiteBackgroundGrid: boolean;
  notes?: string;
  masterVersion?: CharacterVersionRecord | null;
}): string {
  const { character, kind, views, whiteBackgroundGrid, notes, masterVersion } = params;
  const dna = db.getArtistDNA(character.workspaceId);
  const identity = getApprovedCreativeIdentity(dna);
  const identitySummary = buildCreativeIdentityGuidanceSummary(identity);

  const attrLines = Object.entries(character.attributes)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `- ${k.replace(/([A-Z])/g, " $1").trim()}: ${v}`);

  const viewLabels = views
    .map((key) => CHARACTER_TURNAROUND_VIEWS.find((v) => v.key === key)?.label || key)
    .join(", ");

  const styleLabel =
    CHARACTER_VISUAL_STYLES.find((s) => s.id === character.visualStyle)?.label ||
    character.visualStyle;

  const lines = [
    `Professional animation-production ${kind.replace(/_/g, " ")} for character "${character.characterName}".`,
    `Representation type: ${character.representationType.replace(/_/g, " ")}.`,
    `Visual style (preserve strictly): ${styleLabel}.`,
    whiteBackgroundGrid
      ? "Layout: clean, crisp solid pure-white background character reference sheet grid with consistent scale lines and clear separation between panels."
      : "Layout: clean studio composition optimized for production reference.",
    views.length > 0 ? `Required views: ${viewLabels}.` : "",
    masterVersion
      ? `STRICT CHARACTER CONSISTENCY: Match approved Master v${masterVersion.versionNumber} (${masterVersion.label}) proportions, silhouette, facial structure, outfit, and rendering technique without accidental redesign.`
      : "",
    attrLines.length > 0 ? `Established visual attributes:\n${attrLines.join("\n")}` : "",
    character.uncertainDetails.length > 0
      ? `Uncertain details (keep understated & clean for creative review, do not invent exaggerated features): ${character.uncertainDetails.join("; ")}`
      : "",
    identitySummary ? identitySummary.slice(0, 500) : "",
    dna?.primaryGenre ? `Artist music world context: ${dna.primaryGenre}` : "",
    notes ? `Production direction notes: ${notes}` : "",
    "No watermarks, no random gibberish text, no logos unless explicitly specified.",
  ];

  return lines.filter(Boolean).join("\n");
}

// =============================================================================
// Serialization & Security (never leak storageKey, directionPrompt, or cost to artists)
// =============================================================================

export function serializeCharacterVersionForArtist(
  version: CharacterVersionRecord
): CharacterVersionPublicDTO {
  const {
    directionPrompt: _prompt,
    storageKey: _key,
    estimatedCostUsd: _cost,
    ...publicFields
  } = version;
  return {
    ...publicFields,
    previewUrl: version.hasMediaAsset
      ? `/api/workspaces/${encodeURIComponent(version.workspaceId)}/characters/${encodeURIComponent(
          version.characterId
        )}/versions/${encodeURIComponent(version.id)}/file`
      : undefined,
  };
}

export function serializeCharacterVersionForAdmin(
  version: CharacterVersionRecord
): CharacterVersionRecord {
  return {
    ...version,
    previewUrl: version.hasMediaAsset
      ? `/api/admin/character-intelligence/characters/${encodeURIComponent(
          version.characterId
        )}/versions/${encodeURIComponent(version.id)}/file`
      : undefined,
  };
}

export function buildCharacterProfileDTOForAdmin(
  character: CharacterProfileRecord
): CharacterProfileWithVersionsDTO {
  const versions = db
    .getCharacterVersions(character.id, character.workspaceId)
    .map(serializeCharacterVersionForAdmin);
  const approvedMasterVersion =
    (character.approvedMasterVersionId
      ? versions.find((v) => v.id === character.approvedMasterVersionId)
      : versions.find((v) => v.isApprovedMaster)) || null;
  return {
    ...character,
    versions,
    approvedMasterVersion,
  };
}

export function buildCharacterProfileDTOForArtist(
  character: CharacterProfileRecord
): CharacterProfilePublicDTO {
  const allVersions = db.getCharacterVersions(character.id, character.workspaceId);
  // Only expose uploaded references, approved masters, and items pending artist review (hide internal drafts/failures)
  const visible = allVersions
    .filter(
      (v) =>
        v.reviewStatus === "approved" ||
        v.reviewStatus === "pending_review" ||
        v.reviewStatus === "needs_correction" ||
        v.kind === "reference_source"
    )
    .map(serializeCharacterVersionForArtist);
  const approvedMasterVersion =
    (character.approvedMasterVersionId
      ? visible.find((v) => v.id === character.approvedMasterVersionId)
      : visible.find((v) => v.isApprovedMaster)) || null;
  return {
    ...character,
    versions: visible,
    approvedMasterVersion,
  };
}

// =============================================================================
// Existing System Integrations (Work Desk, Library, Approvals, KH Sessions)
// =============================================================================

export function ensureCharacterWorkDeskJob(params: {
  character: CharacterProfileRecord;
  actorUserId: string;
  actorName: string;
}): string {
  if (params.character.linkedProductionJobId) {
    const existing = db.getProductionJobById?.(params.character.linkedProductionJobId);
    if (existing) return existing.id;
  }
  const ws = db.getWorkspaceById(params.character.workspaceId);
  const job = db.createProductionJob(params.character.workspaceId, {
    requestId: `char_req_${params.character.id}`,
    userId: params.actorUserId,
    customerName: params.character.artistName || ws?.name || "Artist",
    identity: "artist",
    serviceId: "character_visual_intelligence",
    serviceName: `Character Reference — ${params.character.characterName}`,
    deliverables: [
      {
        id: `del_${crypto.randomUUID().substring(0, 8)}`,
        jobId: "",
        title: `${params.character.characterName} Turnaround Sheet`,
        category: "artwork",
        format: "PNG",
        specs: "White-background multi-view character reference grid",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ],
    assignedStudio: "KeedoHub Creative Department",
    priority: "medium",
    dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
    status: "IN_PRODUCTION",
    originalBriefDetails: params.character.description || params.character.characterName,
    revisions: [],
    approvals: [],
  });
  db.updateCharacterProfile(params.character.workspaceId, params.character.id, {
    linkedProductionJobId: job.id,
  });
  return job.id;
}

export function publishApprovedCharacterToLibrary(params: {
  character: CharacterProfileRecord;
  version: CharacterVersionRecord;
}): string {
  if (params.version.linkedLibraryAssetId) return params.version.linkedLibraryAssetId;
  const asset = db.createAsset(params.character.workspaceId, {
    name: `${params.character.characterName} — v${params.version.versionNumber} (${params.version.label})`,
    category: "artwork",
    assetKind: "visual",
    visibility: "workspace_shared",
    url: `/api/workspaces/${encodeURIComponent(params.character.workspaceId)}/characters/${encodeURIComponent(
      params.character.id
    )}/versions/${encodeURIComponent(params.version.id)}/file`,
    size: params.version.sizeBytes || 0,
    mimeType: params.version.mimeType || "image/png",
    dimensions:
      params.version.width && params.version.height
        ? `${params.version.width}×${params.version.height}px`
        : undefined,
    sha256: params.version.sha256,
    storageKey: params.version.storageKey,
    tags: [
      "character-reference",
      params.character.visualStyle,
      params.version.kind,
      params.version.isApprovedMaster ? "approved-master" : "character-variation",
    ],
    metadata: {
      characterId: params.character.id,
      characterName: params.character.characterName,
      characterVersionId: params.version.id,
      representationType: params.character.representationType,
      isApprovedMaster: params.version.isApprovedMaster,
      isRenderedVideo: params.version.isRenderedVideo,
      viewsIncluded: params.version.viewsIncluded,
    },
  });
  return asset.id;
}

export function createCharacterApprovalRecord(params: {
  character: CharacterProfileRecord;
  version: CharacterVersionRecord;
  actorUserId: string;
  actorName: string;
  actorEmail: string;
}): string {
  const approval = db.createApprovalRequest(params.character.workspaceId, {
    entityType: "production_job",
    entityId: params.character.linkedProductionJobId || params.character.id,
    entityTitle: `${params.character.characterName} (v${params.version.versionNumber})`,
    title: params.version.isMasterReplacementRequest
      ? `Approve Master Character Replacement — ${params.character.characterName}`
      : `Approve Character Reference — ${params.character.characterName} v${params.version.versionNumber}`,
    description: `${params.version.label}. Style: ${params.character.visualStyle}. Representation: ${params.character.representationType.replace(/_/g, " ")}.`,
    requestedBy: {
      id: params.actorUserId,
      name: params.actorName,
      email: params.actorEmail,
      role: "Creative Department",
    },
    requestedAt: new Date().toISOString(),
    status: "pending",
    currentVersion: `v${params.version.versionNumber}`,
    isClientVisible: true,
    assignedReviewers: [],
    reviews: [],
    deliverableUrl: `/api/workspaces/${encodeURIComponent(params.character.workspaceId)}/characters/${encodeURIComponent(
      params.character.id
    )}/versions/${encodeURIComponent(params.version.id)}/file`,
  });
  return approval.id;
}

export function appendCharacterHistory(
  character: CharacterProfileRecord,
  entry: {
    action: string;
    actorRole: "admin" | "artist" | "system";
    actorUserId?: string;
    actorName: string;
    note?: string;
  }
) {
  return [
    ...(character.history || []),
    {
      id: `chh_${crypto.randomUUID().substring(0, 8)}`,
      action: entry.action,
      actorRole: entry.actorRole,
      actorUserId: entry.actorUserId,
      actorName: entry.actorName,
      note: entry.note,
      at: new Date().toISOString(),
    },
  ].slice(-60);
}
