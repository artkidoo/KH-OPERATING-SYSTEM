/**
 * KeedoHub Creative Identity Governance
 *
 * Shared, backward-compatible helpers ensuring:
 * 1. KeedoHub Creative Department develops & versions artist Creative Identities.
 * 2. Only explicitly artist-approved identity versions become active for production.
 * 3. Historical approved versions are preserved as "superseded" (never overwritten).
 * 4. Existing campaigns can pin and resolve their original approved identity version.
 * 5. Private Admin notes, rationale, provider/model metadata, and cost never leak to artists.
 * 6. Approved identities guide creative systems as a flexible reference — never a rigid template.
 */

export type CreativeIdentityLifecycleStatus =
  | "unassigned"
  | "draft_internal"
  | "internal_review"
  | "pending_artist_approval"
  | "changes_requested"
  | "approved"
  | "superseded";

export type CreativeIdentityRevisionEventType =
  | "created"
  | "submitted_internal_review"
  | "brief_submitted"
  | "published"
  | "revision_requested"
  | "approved"
  | "superseded";

export interface CreativeIdentityRevisionEvent {
  id: string;
  versionId?: string;
  versionNumber?: number;
  event: CreativeIdentityRevisionEventType;
  actorName: string;
  actorRole: "admin" | "artist";
  note?: string;
  at: string;
}

export const CREATIVE_IDENTITY_STATUS_LABELS: Record<CreativeIdentityLifecycleStatus, string> = {
  unassigned: "Not Started",
  draft_internal: "In Development",
  internal_review: "Internal Review",
  pending_artist_approval: "Awaiting Artist Approval",
  changes_requested: "Revision Requested",
  approved: "Approved",
  superseded: "Superseded",
};

export function getCreativeIdentityStatusLabel(status?: string | null): string {
  if (!status) return CREATIVE_IDENTITY_STATUS_LABELS.unassigned;
  return (
    CREATIVE_IDENTITY_STATUS_LABELS[status as CreativeIdentityLifecycleStatus] ||
    String(status).replace(/_/g, " ")
  );
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function normalizeHex(val: unknown, fallback: string): string {
  const clean = String(val || "").trim();
  return HEX_COLOR_RE.test(clean) ? clean.toUpperCase() : fallback;
}

function normalizeStringList(val: unknown, maxItems = 8, maxLen = 180): string[] {
  const rawList = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(/[\n;]+/)
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of rawList) {
    const clean = String(entry || "").trim().slice(0, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function isSafeReferenceArtworkUrl(raw: unknown): boolean {
  const url = String(raw || "").trim();
  if (!url || url.length > 1000) return false;
  if (url.startsWith("/uploads/")) return !url.includes("..") && !url.includes("\\");
  if (/^https?:\/\//i.test(url)) return true;
  return false;
}

function normalizeReferenceUrls(val: unknown, maxItems = 8): string[] {
  const rawList = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(/[\n,;]+/)
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of rawList) {
    const clean = String(entry || "").trim();
    if (!clean || !isSafeReferenceArtworkUrl(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function computeNextCreativeIdentityVersionNumber(artistDNA: Record<string, any> | null | undefined): number {
  if (!artistDNA || typeof artistDNA !== "object") return 1;
  let maxV = 0;
  const check = (spec: any) => {
    const n = Number(spec?.versionNumber);
    if (Number.isFinite(n) && n > maxV) maxV = Math.floor(n);
  };
  check(artistDNA.visualIdentity);
  check(artistDNA.preferences?.visualIdentity);
  check(artistDNA.proposedVisualIdentity);
  check(artistDNA.preferences?.proposedVisualIdentity);
  if (Array.isArray(artistDNA.creativeIdentityHistory)) {
    for (const h of artistDNA.creativeIdentityHistory) check(h);
  }
  // If an approved identity already existed prior to version numbering, count it as v1 so the next is v2.
  if (
    maxV === 0 &&
    (artistDNA.visualIdentity?.status === "approved" ||
      artistDNA.preferences?.visualIdentity?.status === "approved")
  ) {
    return 2;
  }
  return maxV + 1;
}

export interface NormalizedCreativeIdentitySpec {
  id: string;
  status: "proposed" | "approved" | "superseded";
  versionNumber?: number;
  visualDirectionId?: string;
  directionName: string;
  directionSummary: string;
  visualMood: string;
  themeMode: "light" | "dark";
  colorPalette: {
    primary: string;
    secondary: string;
    accent: string;
    canvas: string;
    ink: string;
  };
  typographyDirection: {
    headingFont: string;
    bodyFont: string;
    mood: string;
    treatmentNotes: string;
  };
  imageryRules: string[];
  compositionRules: string[];
  avoidRules: string[];
  groundedSignalsUsed: string[];
  referencesInput: string[];
  photographyTreatment?: string;
  graphicElements: string[];
  motionIdentity?: string;
  preferredVisualFamilies: string[];
  genreCulturalInfluences: string[];
  consistencyRules: string[];
  referenceArtworkUrls: string[];
  evolutionNotes?: string;
  source: "gemini" | "creative_brain_deterministic";
  generatedAt: string;
  createdBy?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  publishedAt?: string;
  publishedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  supersededAt?: string;
  supersededByVersionId?: string;
}

export function normalizeCreativeIdentitySpec(
  rawDir: Record<string, any>,
  options: {
    status: "proposed" | "approved" | "superseded";
    fallbackName?: string;
    fallbackPalette?: Record<string, any>;
    versionNumber?: number;
    actorName?: string;
    nowIso?: string;
    preserveTimestamps?: boolean;
  }
): NormalizedCreativeIdentitySpec {
  const now = options.nowIso || new Date().toISOString();
  const prevPalette = options.fallbackPalette || {};
  const raw = rawDir && typeof rawDir === "object" ? rawDir : {};

  const spec: NormalizedCreativeIdentitySpec = {
    id: String(raw.id || `vi_${Date.now().toString(36)}`).slice(0, 80),
    status: options.status,
    ...(Number.isFinite(Number(options.versionNumber ?? raw.versionNumber)) &&
    Number(options.versionNumber ?? raw.versionNumber) >= 1
      ? { versionNumber: Math.floor(Number(options.versionNumber ?? raw.versionNumber)) }
      : {}),
    ...(raw.visualDirectionId && String(raw.visualDirectionId).trim()
      ? { visualDirectionId: String(raw.visualDirectionId).trim().slice(0, 80) }
      : {}),
    directionName: String(raw.directionName || options.fallbackName || "Creative Direction")
      .trim()
      .slice(0, 120),
    directionSummary: String(raw.directionSummary || raw.creativePositioning || "")
      .trim()
      .slice(0, 480),
    visualMood: String(raw.visualMood || "").trim().slice(0, 160),
    themeMode: raw.themeMode === "light" ? "light" : "dark",
    colorPalette: {
      primary: normalizeHex(raw.colorPalette?.primary, prevPalette.primary || "#18181B"),
      secondary: normalizeHex(raw.colorPalette?.secondary, prevPalette.secondary || "#27272A"),
      accent: normalizeHex(raw.colorPalette?.accent, prevPalette.accent || "#D4A373"),
      canvas: normalizeHex(raw.colorPalette?.canvas, prevPalette.canvas || "#09090B"),
      ink: normalizeHex(raw.colorPalette?.ink, "#FAFAFA"),
    },
    typographyDirection: {
      headingFont: String(raw.typographyDirection?.headingFont || "Cormorant Garamond")
        .trim()
        .slice(0, 80),
      bodyFont: String(raw.typographyDirection?.bodyFont || "Plus Jakarta Sans")
        .trim()
        .slice(0, 80),
      mood: String(raw.typographyDirection?.mood || "editorial_serif").trim().slice(0, 60),
      treatmentNotes: String(raw.typographyDirection?.treatmentNotes || "").trim().slice(0, 320),
    },
    imageryRules: normalizeStringList(raw.imageryRules, 8, 220),
    compositionRules: normalizeStringList(raw.compositionRules, 8, 220),
    avoidRules: normalizeStringList(raw.avoidRules, 8, 220),
    groundedSignalsUsed: normalizeStringList(raw.groundedSignalsUsed, 12, 160),
    referencesInput: normalizeStringList(raw.referencesInput, 8, 240),
    // Enriched Creative Identity governance components (all optional, additive)
    ...(raw.photographyTreatment !== undefined && String(raw.photographyTreatment || "").trim()
      ? { photographyTreatment: String(raw.photographyTreatment).trim().slice(0, 400) }
      : {}),
    graphicElements: normalizeStringList(raw.graphicElements, 8, 180),
    ...(raw.motionIdentity !== undefined && String(raw.motionIdentity || "").trim()
      ? { motionIdentity: String(raw.motionIdentity).trim().slice(0, 320) }
      : {}),
    preferredVisualFamilies: normalizeStringList(raw.preferredVisualFamilies, 6, 80),
    genreCulturalInfluences: normalizeStringList(raw.genreCulturalInfluences, 8, 160),
    consistencyRules: normalizeStringList(raw.consistencyRules, 8, 220),
    referenceArtworkUrls: normalizeReferenceUrls(raw.referenceArtworkUrls, 8),
    ...(raw.evolutionNotes
      ? { evolutionNotes: String(raw.evolutionNotes).trim().slice(0, 600) }
      : {}),
    source: raw.source === "gemini" ? "gemini" : "creative_brain_deterministic",
    generatedAt: String(raw.generatedAt || now),
    ...(raw.createdBy || options.actorName ? { createdBy: String(raw.createdBy || options.actorName).slice(0, 120) } : {}),
    ...(raw.reviewedBy ? { reviewedBy: String(raw.reviewedBy).slice(0, 120) } : {}),
    ...(raw.reviewedAt ? { reviewedAt: String(raw.reviewedAt) } : {}),
    ...(options.preserveTimestamps && raw.publishedAt ? { publishedAt: String(raw.publishedAt) } : {}),
    ...(options.preserveTimestamps && raw.publishedBy ? { publishedBy: String(raw.publishedBy).slice(0, 120) } : {}),
    ...(options.preserveTimestamps && raw.approvedAt ? { approvedAt: String(raw.approvedAt) } : {}),
    ...(options.preserveTimestamps && raw.approvedBy ? { approvedBy: String(raw.approvedBy).slice(0, 120) } : {}),
    ...(raw.supersededAt ? { supersededAt: String(raw.supersededAt) } : {}),
    ...(raw.supersededByVersionId ? { supersededByVersionId: String(raw.supersededByVersionId).slice(0, 80) } : {}),
  };

  return spec;
}

/**
 * Strips private Admin notes, internal rationale, provider/model metadata,
 * and cost fields from a Creative Identity object before exposing it to an artist.
 */
export function sanitizeVisualIdentityForArtist(
  spec: Record<string, any> | null | undefined
): Record<string, any> | null {
  if (!spec || typeof spec !== "object") return null;
  const clean: Record<string, any> = { ...spec };
  delete clean.source;
  delete clean.providerId;
  delete clean.modelUsed;
  delete clean.model;
  delete clean.estimatedCostUsd;
  delete clean.costUsd;
  delete clean.internalAdminNotes;
  delete clean.internalRationale;
  delete clean.draftDirection;
  delete clean.creativeIdentityInternal;
  // Re-validate reference artwork URLs defensively on read
  if (Array.isArray(clean.referenceArtworkUrls)) {
    clean.referenceArtworkUrls = normalizeReferenceUrls(clean.referenceArtworkUrls, 8);
  }
  return clean;
}

/**
 * Authoritative resolver used across ALL creative production systems.
 *
 * - Only returns an identity version that was explicitly approved (`status === "approved"`
 *   or archived `"superseded"` when explicitly requested via `pinnedVersionId`).
 * - Never returns an unpublished draft, internal review, or unapproved proposal.
 * - Preserves historical version pinning for existing release campaigns.
 */
export function getApprovedCreativeIdentity(
  artistDNA: Record<string, any> | null | undefined,
  pinnedVersionId?: string | null
): Record<string, any> | null {
  if (!artistDNA || typeof artistDNA !== "object") return null;
  const current =
    artistDNA.visualIdentity && typeof artistDNA.visualIdentity === "object"
      ? artistDNA.visualIdentity
      : artistDNA.preferences?.visualIdentity && typeof artistDNA.preferences.visualIdentity === "object"
      ? artistDNA.preferences.visualIdentity
      : null;

  const history: Array<Record<string, any>> = Array.isArray(artistDNA.creativeIdentityHistory)
    ? artistDNA.creativeIdentityHistory
    : Array.isArray(artistDNA.preferences?.creativeIdentityHistory)
    ? artistDNA.preferences.creativeIdentityHistory
    : [];

  if (pinnedVersionId) {
    if (current && current.id === pinnedVersionId && current.status === "approved") {
      return current;
    }
    const historicalMatch = history.find(
      (h) =>
        h &&
        typeof h === "object" &&
        h.id === pinnedVersionId &&
        (h.status === "approved" || h.status === "superseded")
    );
    if (historicalMatch) return historicalMatch;
  }

  if (current && current.status === "approved") {
    return current;
  }
  return null;
}

/**
 * Formats an approved Creative Identity as a concise, non-rigid reference block
 * for creative production prompts and briefs.
 */
export function buildCreativeIdentityGuidanceSummary(
  vi: Record<string, any> | null | undefined
): string {
  if (!vi || typeof vi !== "object") return "";
  const versionTag = vi.versionNumber ? ` (v${vi.versionNumber})` : "";
  const palette = vi.colorPalette
    ? `${vi.colorPalette.primary} / ${vi.colorPalette.secondary} / ${vi.colorPalette.accent} (canvas ${vi.colorPalette.canvas})`
    : "";
  const typo = vi.typographyDirection?.headingFont
    ? `${vi.typographyDirection.headingFont} + ${vi.typographyDirection.bodyFont || "Sans"}`
    : "";
  const parts = [
    `Approved Creative Identity Reference${versionTag}: ${vi.directionName || vi.visualMood || "Active Direction"}`,
    vi.visualMood ? `Mood: ${vi.visualMood}` : "",
    palette ? `Palette: ${palette}` : "",
    typo ? `Typography: ${typo}` : "",
    vi.photographyTreatment ? `Photography: ${vi.photographyTreatment}` : "",
    Array.isArray(vi.imageryRules) && vi.imageryRules.length > 0
      ? `Imagery: ${vi.imageryRules.slice(0, 3).join("; ")}`
      : "",
    Array.isArray(vi.graphicElements) && vi.graphicElements.length > 0
      ? `Graphic Language: ${vi.graphicElements.slice(0, 3).join("; ")}`
      : "",
    Array.isArray(vi.consistencyRules) && vi.consistencyRules.length > 0
      ? `Consistency: ${vi.consistencyRules.slice(0, 2).join("; ")}`
      : "",
    Array.isArray(vi.avoidRules) && vi.avoidRules.length > 0
      ? `Avoid: ${vi.avoidRules.slice(0, 3).join("; ")}`
      : "",
    "Use as a flexible creative reference, not a rigid template — preserve identity coherence while allowing unique release concepts, compositions, photography, and typography treatments.",
  ].filter(Boolean);
  return parts.join(" · ");
}

export function buildRevisionHistoryEvent(params: {
  versionId?: string;
  versionNumber?: number;
  event: CreativeIdentityRevisionEventType;
  actorName: string;
  actorRole: "admin" | "artist";
  note?: string;
  at?: string;
}): CreativeIdentityRevisionEvent {
  return {
    id: `ci_ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ...(params.versionId ? { versionId: params.versionId } : {}),
    ...(Number.isFinite(Number(params.versionNumber)) && Number(params.versionNumber) >= 1
      ? { versionNumber: Math.floor(Number(params.versionNumber)) }
      : {}),
    event: params.event,
    actorName: String(params.actorName || (params.actorRole === "admin" ? "KeedoHub Studio" : "Artist")).slice(0, 120),
    actorRole: params.actorRole,
    ...(params.note ? { note: String(params.note).trim().slice(0, 600) } : {}),
    at: params.at || new Date().toISOString(),
  };
}
