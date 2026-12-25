import crypto from "crypto";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";
import {
  BusinessDocumentTemplate,
  defaultBusinessDocumentTemplates,
  normalizeDocumentTemplate,
  resolveTemplateByAnyId,
} from "../../src/data/businessDocuments";
import {
  computeFinancialSummary,
  formatMoney,
  isSafeHttpOrDataImageUrl,
  parseRolloutMilestones,
  parseSplitSheet,
  resolveDocumentArchetype,
  resolveVisualTokens,
} from "../../src/data/documentLayoutSpecs";

export interface DocumentDiscographyItem {
  id: string;
  title: string;
  artistName: string;
  releaseType: string;
  releaseDate: string;
  genre: string;
  status: string;
  coverUrl?: string;
  isrc?: string;
  narrative?: string;
  trackCount: number;
  dspLinks: Array<{ platform: string; url: string }>;
}

export interface DocumentTrackItem {
  trackNumber: number;
  title: string;
  duration?: string;
  isrc?: string;
  featuredArtists?: string[];
  format?: string;
}

export interface DocumentCreditItem {
  name: string;
  role: string;
  share?: string;
  pro?: string;
}

export interface DocumentLinkItem {
  label: string;
  url: string;
}

export interface DocumentImageAsset {
  id: string;
  url: string;
  caption: string;
  category: string;
}

export interface DocumentPressMention {
  publication: string;
  headline: string;
  date?: string;
  quote?: string;
  url?: string;
}

export interface DocumentIdentityContext {
  identityType: "artist" | "brand";
  workspaceId: string;
  workspaceName: string;
  displayName: string;
  ownerName: string;
  tagline: string;
  sector: string;
  email: string;
  website: string;
  phone: string;
  address: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  headingFont?: string;
  bodyFont?: string;
  logoUrl?: string;
  registrationNumber?: string;
  taxId?: string;
  bankSummary?: string;
  currency: string;
  bio: string;
  artistBioShort?: string;
  artistBioExtended?: string;
  soundDescription?: string;
  audienceProfile?: string;
  positioning?: string;
  careerGoals?: string;
  contentPillars?: string[];
  valueProposition?: string;
  services?: string;
  paletteSummary?: string;
  typographySummary?: string;
  visualDirection?: string;
  voiceSummary?: string;
  highlights?: string;
  highlightsList?: string[];
  discography?: string;
  discographyItems?: DocumentDiscographyItem[];
  socialLinks?: string;
  socialLinksList?: DocumentLinkItem[];
  approvedImages?: DocumentImageAsset[];
  pressCoverage?: DocumentPressMention[];
  dnaUpdatedAt?: string;
  sourceHash?: string;
  releaseId?: string;
  releaseTitle?: string;
  releaseArtistName?: string;
  releaseType?: string;
  releaseStatus?: string;
  releaseGenre?: string;
  releaseDate?: string;
  releaseNarrative?: string;
  releaseIsrc?: string;
  releaseCoverUrl?: string;
  releaseFeaturedArtists?: string[];
  releaseTracks?: DocumentTrackItem[];
  releaseCredits?: DocumentCreditItem[];
  releaseDspLinks?: DocumentLinkItem[];
  releaseSmartLinks?: DocumentLinkItem[];
  releaseUpdatedAt?: string;
  releaseSourceHash?: string;
  verifiedFields: string[];
  missingProfileFields: Array<{ key: string; label: string }>;
}

function escapeHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMultilineHtml(str: unknown): string {
  return escapeHtml(str).replace(/\r?\n/g, "<br/>");
}

function sanitizeHref(raw: unknown): string | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s;
  return null;
}

function normalizeLinkEntries(raw: unknown): DocumentLinkItem[] {
  if (!raw || typeof raw !== "object") return [];
  const out: DocumentLinkItem[] = [];
  for (const [k, v] of Object.entries(raw as Record<string, any>)) {
    const url = sanitizeHref(v);
    if (!url) continue;
    const label = k.replace(/[_-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
    out.push({ label, url });
  }
  return out;
}

function buildShortBio(bio: string): string {
  const clean = String(bio || "").trim();
  if (!clean) return "";
  if (clean.length <= 240) return clean;
  const sentences = clean.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const s of sentences) {
    if ((out + " " + s).trim().length <= 260) out = (out + " " + s).trim();
    else break;
  }
  return out || `${clean.slice(0, 237).trim()}...`;
}

function sha256Short(payload: unknown): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload ?? {}))
    .digest("hex")
    .slice(0, 16);
}

export function getMasterTemplatesCatalog(
  overrides?: BusinessDocumentTemplate[] | null
): BusinessDocumentTemplate[] {
  const base = defaultBusinessDocumentTemplates.map((t) => normalizeDocumentTemplate(t));
  if (!Array.isArray(overrides) || overrides.length === 0) {
    return base;
  }
  const byId = new Map<string, BusinessDocumentTemplate>();
  for (const tpl of base) byId.set(tpl.id, tpl);
  for (const raw of overrides) {
    if (!raw || typeof raw !== "object") continue;
    const norm = normalizeDocumentTemplate(raw);
    // Exclude retired Brand-only templates from active Admin & Artist catalogs (ADR-020 / unified 10-template artist catalog)
    if (norm.audience === "brand" || String(norm.id || "").startsWith("brand-")) {
      continue;
    }
    byId.set(norm.id, norm);
  }
  return Array.from(byId.values());
}

export function resolveMasterTemplate(
  templateId: string,
  overrides?: BusinessDocumentTemplate[] | null
): BusinessDocumentTemplate | undefined {
  return resolveTemplateByAnyId(getMasterTemplatesCatalog(overrides), templateId);
}

export function isTemplatePublished(tpl: BusinessDocumentTemplate): boolean {
  if (tpl.lifecycle) return tpl.lifecycle === "published";
  return tpl.enabled !== false;
}

export function isTemplateVisibleToIdentity(
  tpl: BusinessDocumentTemplate,
  identityType: "artist" | "brand"
): boolean {
  if (!tpl.audience || tpl.audience === "shared") return true;
  return tpl.audience === identityType;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  not_requested: ["requested"],
  requested: ["under_review", "needs_information", "in_production", "approved", "ready", "rejected", "cancelled"],
  under_review: ["needs_information", "in_production", "approved", "ready", "rejected", "cancelled"],
  needs_information: ["under_review", "in_production", "approved", "ready", "rejected", "cancelled"],
  in_production: ["needs_information", "approved", "ready", "rejected", "cancelled"],
  approved: ["ready", "rejected"],
  ready: ["ready"],
  rejected: ["under_review", "requested"],
  cancelled: [],
};

export function isValidDocumentRequestTransition(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = VALID_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

export function resolveWorkspaceDocumentIdentity(input: {
  workspace: any;
  user?: any;
  brandCore?: any;
  brandDna?: any;
  artistDna?: any;
  releases?: any[];
  assets?: any[];
  releaseId?: string;
  strictReleaseScope?: boolean;
}): DocumentIdentityContext {
  const ws = input.workspace || {};
  const u = input.user || {};
  const isArtist = ws.identityType === "artist";
  const bCore = input.brandCore || {};
  const bDna = input.brandDna || {};
  const aDna = input.artistDna || {};
  const aPrefs = aDna.preferences || {};
  const releasesArr = Array.isArray(input.releases) ? input.releases : [];
  const activeReleases = releasesArr.filter((r: any) => r && !r.archived && r.status !== "cancelled");
  const selectedRelease = input.releaseId
    ? releasesArr.find((r: any) => r.id === input.releaseId) || null
    : input.strictReleaseScope
    ? null
    : activeReleases[0] || releasesArr[0] || null;

  const displayName = String(
    (isArtist
      ? aDna.stageName || aPrefs.stageName || aDna.artistName || aDna.artistIdentity
      : bCore.brandName || bDna.brandName || bDna.identity) ||
      ws.name ||
      "KeedoHub Workspace"
  ).trim();
  const bookingContact = String(aPrefs.bookingContact || aDna.bookingContact || "").trim();
  const ownerName = String(bookingContact || u.fullName || u.name || ws.ownerName || "Workspace Owner").trim();
  const tagline = String(
    (isArtist
      ? aPrefs.tagline ||
        aDna.tagline ||
        aDna.positioning ||
        aDna.subgenre ||
        aDna.soundDescription ||
        aDna.creativeDirection?.visualMood ||
        aDna.visualDirection
      : bCore.tagline || bDna.positioning) ||
      ws.bio ||
      ""
  ).trim();
  const sector = String(
    (isArtist ? aDna.primaryGenre || aDna.genre || ws.genreOrNiche : bCore.industry || bDna.businessCategory || ws.genreOrNiche) ||
      (isArtist ? "Recording Artist" : "Creative Brand")
  ).trim();
  const email = String(
    bCore.contactEmail || bDna.email || aPrefs.pressEmail || aDna.pressEmail || aPrefs.email || u.email || ""
  ).trim();
  const website = String(bCore.website || bDna.website || aPrefs.website || ws.website || "").trim();
  const phone = String(
    bCore.phone || bDna.phone || aPrefs.pressPhone || aDna.pressPhone || aPrefs.phone || ""
  ).trim();
  const address = String(bCore.location || bCore.address || bDna.location || aPrefs.location || aDna.location || "").trim();

  const approvedArtistVi = isArtist ? getApprovedCreativeIdentity(aDna) : null;
  const artistPrimary = approvedArtistVi?.colorPalette?.primary || aPrefs.preferredColours?.primary;
  const artistSecondary =
    approvedArtistVi?.colorPalette?.accent ||
    approvedArtistVi?.colorPalette?.secondary ||
    aPrefs.preferredColours?.accent ||
    aPrefs.preferredColours?.secondary;
  const primaryColor = String(
    (isArtist
      ? artistPrimary || "#27272A"
      : bCore.primaryColor || bDna.primaryColor || bDna.colors?.[0]) || "#FF1E1E"
  ).trim();
  const secondaryColor = String(
    (isArtist ? artistSecondary : bCore.secondaryColor || bDna.secondaryColor || bDna.colors?.[1]) || "#0B0B0B"
  ).trim();

  const headingFont =
    String(
      (isArtist
        ? approvedArtistVi?.typographyDirection?.headingFont ||
          aPrefs.typographyPreferences?.heading ||
          aDna.creativeDirection?.typographyCharacter
        : bCore.headingFont || bDna.headingFont) || ""
    ).trim() || undefined;
  const bodyFont =
    String(
      (isArtist
        ? approvedArtistVi?.typographyDirection?.bodyFont || aPrefs.typographyPreferences?.body
        : bCore.bodyFont || bDna.bodyFont) || ""
    ).trim() || undefined;
  const logoUrlRaw = String(
    (isArtist
      ? aDna.pressPhotoUrl || aPrefs.pressPhotoUrl || aPrefs.portraitUrl || aPrefs.logoUrl
      : bCore.logoUrl || bDna.logoUrl) || ""
  ).trim();
  const logoUrl = isSafeHttpOrDataImageUrl(logoUrlRaw) ? logoUrlRaw : undefined;

  const registrationNumber = String(bDna.rc || bCore.registrationNumber || "").trim() || undefined;
  const taxId = String(bDna.tax || bCore.taxId || "").trim() || undefined;
  const bankSummary = String(bDna.bank || bCore.bankDetails || "").trim() || undefined;
  const currency = String(ws.settings?.defaultCurrency || bCore.currency || "USD").trim();
  const bio = String(
    (isArtist ? aPrefs.bio || aDna.story : bCore.mission || bDna.story || bDna.positioning) || ws.bio || ""
  ).trim();
  const artistBioShort = isArtist ? buildShortBio(aPrefs.shortBio || aDna.shortBio || bio) : undefined;
  const artistBioExtended = isArtist ? String(aPrefs.extendedBio || aDna.story || bio || "").trim() : undefined;
  const soundDescription = isArtist ? String(aDna.soundDescription || "").trim() || undefined : undefined;
  const audienceProfile = isArtist ? String(aDna.audienceDemographics || "").trim() || undefined : undefined;
  const positioning = isArtist ? String(aDna.positioning || "").trim() || undefined : undefined;
  const careerGoals = isArtist ? String(aDna.goals || "").trim() || undefined : undefined;
  const contentPillars =
    isArtist && Array.isArray(aDna.contentPillars)
      ? aDna.contentPillars.map((p: any) => String(p || "").trim()).filter(Boolean)
      : [];

  const valueProposition = String(bCore.valueProposition || bDna.valueProposition || "").trim();
  const services = Array.isArray(bCore.services)
    ? bCore.services.join("\n")
    : Array.isArray(bDna.offers) && bDna.offers.length > 0
    ? bDna.offers
        .map((o: any) => `${o.name}${o.price ? ` (${o.price})` : ""}${o.description ? ` — ${o.description}` : ""}`)
        .join("\n")
    : String(bCore.services || "").trim();

  // Strictly real highlights only — never invent awards, stream counts or press quotes
  const highlightsList: string[] = [];
  if (Array.isArray(aDna.highlights)) {
    for (const h of aDna.highlights) {
      const s = String(h || "").trim();
      if (s) highlightsList.push(s);
    }
  } else if (typeof aDna.highlights === "string" && aDna.highlights.trim()) {
    for (const line of aDna.highlights.split(/\r?\n/)) {
      if (line.trim()) highlightsList.push(line.trim());
    }
  }
  if (highlightsList.length === 0 && Array.isArray(aDna.recurringThemes)) {
    for (const t of aDna.recurringThemes) {
      const s = String(t || "").trim();
      if (s) highlightsList.push(s);
    }
  }
  if (highlightsList.length === 0 && careerGoals) {
    highlightsList.push(careerGoals);
  }
  const highlights = highlightsList.join("\n");

  const pressCoverage: DocumentPressMention[] = Array.isArray(aDna.pressCoverage)
    ? aDna.pressCoverage
        .filter((p: any) => p && (p.publication || p.headline))
        .map((p: any) => ({
          publication: String(p.publication || "").trim(),
          headline: String(p.headline || "").trim(),
          date: p.date ? String(p.date).trim() : undefined,
          quote: p.quote ? String(p.quote).trim() : undefined,
          url: sanitizeHref(p.url) || undefined,
        }))
    : [];

  const discographyItems: DocumentDiscographyItem[] = activeReleases.slice(0, 8).map((r: any) => ({
    id: String(r.id),
    title: String(r.title || "Untitled Release"),
    artistName: String(r.artistName || displayName),
    releaseType: String(r.releaseType || "Release"),
    releaseDate: String(r.releaseDate || ""),
    genre: String(r.primaryGenre || r.genre || sector),
    status: String(r.status || "draft"),
    coverUrl: isSafeHttpOrDataImageUrl(r.coverUrl) ? String(r.coverUrl) : undefined,
    isrc: r.isrc || r.tracks?.[0]?.isrc || undefined,
    narrative: String(r.songStory || r.narrative || r.description || "").trim() || undefined,
    trackCount: Array.isArray(r.tracks) ? r.tracks.length : 0,
    dspLinks: normalizeLinkEntries(r.dspLinks).map((l) => ({ platform: l.label, url: l.url })),
  }));

  const discography =
    discographyItems.length > 0
      ? discographyItems
          .map(
            (r) =>
              `${r.title} (${r.releaseType}${r.releaseDate ? ` · ${r.releaseDate}` : ""}${
                r.trackCount > 0 ? ` · ${r.trackCount} ${r.trackCount === 1 ? "track" : "tracks"}` : ""
              })`
          )
          .join("\n")
      : undefined;

  const socialsObj = aPrefs.socialLinks || bDna.socialLinks || {};
  const socialLinksList = normalizeLinkEntries(socialsObj);
  const socialLinks =
    socialLinksList.length > 0
      ? socialLinksList.map((l) => `${l.label}: ${l.url}`).join(" · ")
      : undefined;

  // Approved real images from workspace assets & approved release cover artwork (never fabricate likenesses)
  const approvedImages: DocumentImageAsset[] = [];
  const seenUrls = new Set<string>();
  if (isArtist && logoUrl && !logoUrl.startsWith("/api/")) {
    seenUrls.add(logoUrl);
    approvedImages.push({
      id: "dna_primary_portrait",
      url: logoUrl,
      caption: `${displayName} — Primary Press Portrait`,
      category: "portrait",
    });
  }
  const assetsArr = Array.isArray(input.assets) ? input.assets : [];
  for (const asset of assetsArr) {
    if (!asset) continue;
    const cat = String(asset.category || "").toLowerCase();
    if (!["cover", "photo", "press", "portrait", "visual", "image", "artwork"].some((k) => cat.includes(k))) {
      continue;
    }
    const candidateUrl = String(asset.url || "").trim();
    if (!isSafeHttpOrDataImageUrl(candidateUrl) || candidateUrl.startsWith("/api/")) continue;
    if (seenUrls.has(candidateUrl)) continue;
    seenUrls.add(candidateUrl);
    approvedImages.push({
      id: String(asset.id || `img_${approvedImages.length + 1}`),
      url: candidateUrl,
      caption: String(asset.title || asset.name || (cat.includes("cover") ? "Release Artwork" : "Approved Artist Visual")),
      category: cat,
    });
    if (approvedImages.length >= 6) break;
  }
  for (const rel of activeReleases) {
    if (rel.coverUrl && isSafeHttpOrDataImageUrl(rel.coverUrl) && !seenUrls.has(rel.coverUrl)) {
      seenUrls.add(rel.coverUrl);
      approvedImages.push({
        id: `rel_cover_${rel.id}`,
        url: String(rel.coverUrl),
        caption: `${rel.title} — Official Release Artwork`,
        category: "cover",
      });
      if (approvedImages.length >= 6) break;
    }
  }

  // Strictly scoped single-release details
  const releaseTracks: DocumentTrackItem[] =
    selectedRelease && Array.isArray(selectedRelease.tracks)
      ? selectedRelease.tracks.map((t: any, idx: number) => ({
          trackNumber: Number(t.trackNumber || idx + 1),
          title: String(t.title || `Track ${idx + 1}`),
          duration: t.duration ? String(t.duration) : undefined,
          isrc: t.isrc ? String(t.isrc) : undefined,
          featuredArtists: Array.isArray(t.featuredArtists)
            ? t.featuredArtists.map((f: any) => String(f || "").trim()).filter(Boolean)
            : [],
          format: t.format ? String(t.format) : undefined,
        }))
      : [];

  const releaseCredits: DocumentCreditItem[] =
    selectedRelease && Array.isArray(selectedRelease.collaboratorCredits)
      ? selectedRelease.collaboratorCredits
          .filter((c: any) => c && (c.name || c.contributor))
          .map((c: any) => ({
            name: String(c.name || c.contributor || "").trim(),
            role: String(c.role || c.credit || "Contributor").trim(),
            share: c.share !== undefined && c.share !== "" ? String(c.share) : undefined,
            pro: c.pro ? String(c.pro).trim() : undefined,
          }))
      : [];

  const releaseDspLinks = selectedRelease ? normalizeLinkEntries(selectedRelease.dspLinks) : [];
  const releaseSmartLinks = selectedRelease ? normalizeLinkEntries(selectedRelease.smartLinks) : [];
  const releaseFeaturedArtists =
    selectedRelease && Array.isArray(selectedRelease.featuredArtists)
      ? selectedRelease.featuredArtists.map((f: any) => String(f || "").trim()).filter(Boolean)
      : [];
  const releaseCoverUrl =
    selectedRelease && isSafeHttpOrDataImageUrl(selectedRelease.coverUrl)
      ? String(selectedRelease.coverUrl)
      : undefined;

  const visualDirection =
    String((isArtist ? aDna.visualDirection : bCore.visualDirection || bDna.visualDirection) || "").trim() ||
    undefined;
  const voiceSummary =
    String((isArtist ? aDna.voiceAndLanguage : bDna.voiceTone) || "").trim() || undefined;
  const paletteSummary = `${primaryColor} · ${secondaryColor}`;
  const typographySummary = headingFont
    ? `${headingFont}${bodyFont ? ` + ${bodyFont}` : ""}`
    : "Cormorant Garamond + Plus Jakarta Sans";

  const verifiedFields: string[] = [];
  const missingProfileFields: Array<{ key: string; label: string }> = [];

  for (const [k, label, val] of [
    ["displayName", "Artist / Stage Name", displayName],
    ["email", "Contact / Booking Email", email],
    ["sector", isArtist ? "Primary Genre" : "Industry", sector],
    ["bio", "Artist Biography", bio],
  ] as const) {
    if (val) verifiedFields.push(k);
    else missingProfileFields.push({ key: k, label });
  }

  const dnaUpdatedAt = String(aDna.updatedAt || bDna.updatedAt || ws.updatedAt || "");
  const sourceHash = sha256Short({
    displayName,
    ownerName,
    tagline,
    sector,
    email,
    website,
    phone,
    address,
    bio,
    artistBioShort,
    logoUrl: logoUrl ? logoUrl.slice(0, 96) : "",
    soundDescription,
    audienceProfile,
    positioning,
    careerGoals,
    visualDirection,
    voiceSummary,
    highlights,
    socialLinks,
    discographyIds: discographyItems.map((d) => `${d.id}:${d.title}:${d.releaseDate}:${d.status}`),
    pressDigest: pressCoverage.map((p) => `${p.publication}:${p.headline}:${p.date || ""}:${p.quote || ""}:${p.url || ""}`),
    imageDigest: approvedImages.map((img) => `${img.id}:${img.caption}:${img.url.slice(0, 64)}`),
  });

  const releaseUpdatedAt = selectedRelease ? String(selectedRelease.updatedAt || selectedRelease.createdAt || "") : undefined;
  const releaseSourceHash = selectedRelease
    ? sha256Short({
        artistHash: sourceHash,
        releaseId: selectedRelease.id,
        title: selectedRelease.title,
        artistName: selectedRelease.artistName,
        releaseType: selectedRelease.releaseType,
        releaseDate: selectedRelease.releaseDate,
        genre: selectedRelease.primaryGenre || selectedRelease.genre,
        status: selectedRelease.status,
        narrative: selectedRelease.songStory || selectedRelease.narrative || selectedRelease.description,
        featuredArtists: releaseFeaturedArtists,
        tracks: releaseTracks,
        credits: releaseCredits,
        dspLinks: releaseDspLinks,
        smartLinks: releaseSmartLinks,
        hasCover: Boolean(releaseCoverUrl),
      })
    : undefined;

  return {
    identityType: isArtist ? "artist" : "brand",
    workspaceId: String(ws.id || ""),
    workspaceName: String(ws.name || displayName),
    displayName,
    ownerName,
    tagline,
    sector,
    email,
    website,
    phone,
    address,
    primaryColor,
    secondaryColor,
    accentColor: primaryColor,
    headingFont,
    bodyFont,
    logoUrl,
    registrationNumber,
    taxId,
    bankSummary,
    currency,
    bio,
    artistBioShort,
    artistBioExtended,
    soundDescription,
    audienceProfile,
    positioning,
    careerGoals,
    contentPillars,
    valueProposition: valueProposition || undefined,
    services: services || undefined,
    paletteSummary,
    typographySummary,
    visualDirection,
    voiceSummary,
    highlights: highlights || undefined,
    highlightsList,
    discography,
    discographyItems,
    socialLinks,
    socialLinksList,
    approvedImages,
    pressCoverage,
    dnaUpdatedAt,
    sourceHash,
    releaseId: selectedRelease?.id || undefined,
    releaseTitle: selectedRelease?.title || undefined,
    releaseArtistName: selectedRelease?.artistName || (selectedRelease ? displayName : undefined),
    releaseType: selectedRelease?.releaseType || undefined,
    releaseStatus: selectedRelease?.status || undefined,
    releaseGenre: selectedRelease ? String(selectedRelease.primaryGenre || selectedRelease.genre || sector) : undefined,
    releaseDate: selectedRelease?.releaseDate || undefined,
    releaseNarrative: selectedRelease
      ? String(selectedRelease.songStory || selectedRelease.narrative || selectedRelease.description || "").trim() || undefined
      : undefined,
    releaseIsrc: selectedRelease ? selectedRelease.isrc || selectedRelease.tracks?.[0]?.isrc || undefined : undefined,
    releaseCoverUrl,
    releaseFeaturedArtists,
    releaseTracks,
    releaseCredits,
    releaseDspLinks,
    releaseSmartLinks,
    releaseUpdatedAt,
    releaseSourceHash,
    verifiedFields,
    missingProfileFields,
  };
}

export function computeDocumentSourceHash(
  identityCtx: DocumentIdentityContext,
  scope?: "evergreen" | "release_specific"
): string {
  if (scope === "release_specific") {
    return identityCtx.releaseSourceHash || identityCtx.sourceHash || "";
  }
  return identityCtx.sourceHash || "";
}

export function evaluateDocumentFreshness(
  doc: {
    scope?: string;
    sourceHash?: string;
    identitySnapshot?: Record<string, any>;
    releaseId?: string;
  },
  currentIdentityCtx: DocumentIdentityContext
): { isStale: boolean; reason?: string; changedFields: string[] } {
  const scope = doc.scope === "release_specific" ? "release_specific" : "evergreen";
  const expectedHash = computeDocumentSourceHash(currentIdentityCtx, scope);
  if (!doc.sourceHash || !expectedHash || doc.sourceHash === expectedHash) {
    return { isStale: false, changedFields: [] };
  }
  const prev = (doc.identitySnapshot || {}) as Record<string, any>;
  const changedFields: string[] = [];
  if (prev.displayName !== currentIdentityCtx.displayName) changedFields.push("Artist Name");
  if (prev.ownerName !== currentIdentityCtx.ownerName) changedFields.push("Booking Contact");
  if (prev.bio !== currentIdentityCtx.bio || prev.artistBioShort !== currentIdentityCtx.artistBioShort) changedFields.push("Biography");
  if (prev.sector !== currentIdentityCtx.sector) changedFields.push("Genre");
  if (prev.email !== currentIdentityCtx.email) changedFields.push("Contact Email");
  if (prev.visualDirection !== currentIdentityCtx.visualDirection) changedFields.push("Visual Direction");
  if (prev.soundDescription !== currentIdentityCtx.soundDescription) changedFields.push("Sound Profile");
  if (prev.highlights !== currentIdentityCtx.highlights) changedFields.push("Highlights");
  if (JSON.stringify(prev.pressCoverage || []) !== JSON.stringify(currentIdentityCtx.pressCoverage || [])) {
    changedFields.push("Press Coverage");
  }
  if ((prev.approvedImages?.length || 0) !== (currentIdentityCtx.approvedImages?.length || 0) || prev.logoUrl !== currentIdentityCtx.logoUrl) {
    changedFields.push("Press Photos");
  }
  if (scope === "release_specific") {
    if (prev.releaseTitle !== currentIdentityCtx.releaseTitle) changedFields.push("Release Title");
    if (prev.releaseDate !== currentIdentityCtx.releaseDate) changedFields.push("Release Date");
    if (prev.releaseNarrative !== currentIdentityCtx.releaseNarrative) changedFields.push("Release Narrative");
    if (JSON.stringify(prev.releaseTracks || []) !== JSON.stringify(currentIdentityCtx.releaseTracks || [])) {
      changedFields.push("Tracklist");
    }
    if (JSON.stringify(prev.releaseDspLinks || []) !== JSON.stringify(currentIdentityCtx.releaseDspLinks || [])) {
      changedFields.push("Streaming Links");
    }
    if (Boolean(prev.releaseCoverUrl) !== Boolean(currentIdentityCtx.releaseCoverUrl)) {
      changedFields.push("Cover Artwork");
    }
  } else {
    if (prev.discography !== currentIdentityCtx.discography) changedFields.push("Discography");
  }
  return {
    isStale: true,
    reason:
      scope === "release_specific"
        ? `Release data updated${changedFields.length ? `: ${changedFields.join(", ")}` : ""}.`
        : `Artist DNA updated${changedFields.length ? `: ${changedFields.join(", ")}` : ""}.`,
    changedFields,
  };
}

export function buildCanonicalDocumentPrefill(
  template: BusinessDocumentTemplate,
  identityCtx: DocumentIdentityContext
): Record<string, string> {
  const auto: Record<string, string> = {};
  const releaseTitle = identityCtx.releaseTitle || "";
  const releaseDate = identityCtx.releaseDate || "";
  const linksLines = [
    ...(identityCtx.releaseDspLinks || []).map((l) => `${l.label}: ${l.url}`),
    ...(identityCtx.releaseSmartLinks || []).map((l) => `${l.label}: ${l.url}`),
    ...(identityCtx.socialLinksList || []).map((l) => `${l.label}: ${l.url}`),
  ].join("\n");

  if (template.id === "artist-epk") {
    auto.headline = identityCtx.tagline || `${identityCtx.displayName} — Official Artist Press Kit`;
    auto.location = identityCtx.address || "";
    auto.bio = identityCtx.artistBioExtended || identityCtx.bio || "";
    auto.highlights = identityCtx.highlights || "";
    auto.trackFocus = releaseTitle
      ? `${releaseTitle}${identityCtx.releaseType ? ` (${identityCtx.releaseType})` : ""}${releaseDate ? ` · ${releaseDate}` : ""}${
          identityCtx.releaseNarrative ? `\n${identityCtx.releaseNarrative}` : ""
        }`
      : "";
    auto.bookingContact = [identityCtx.ownerName, identityCtx.email].filter(Boolean).join(" · ");
  } else if (template.id === "artist-biography") {
    auto.bio = identityCtx.artistBioExtended || identityCtx.bio || "";
    auto.sonicSignature = [
      identityCtx.soundDescription ? `Sound: ${identityCtx.soundDescription}` : "",
      identityCtx.visualDirection ? `Visual Direction: ${identityCtx.visualDirection}` : "",
      identityCtx.voiceSummary ? `Voice: ${identityCtx.voiceSummary}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    auto.discography = identityCtx.discography || "";
    auto.bookingContact = [identityCtx.email, identityCtx.phone, identityCtx.website].filter(Boolean).join(" · ");
  } else if (template.id === "artist-press-release" && releaseTitle) {
    auto.headline = `${identityCtx.displayName} Announces ${identityCtx.releaseType || "Release"} "${releaseTitle}"`;
    auto.subheadline =
      identityCtx.releaseNarrative?.split(/(?<=[.!?])\s+/)[0] ||
      `${identityCtx.releaseGenre || identityCtx.sector}${releaseDate ? ` · Available ${releaseDate}` : ""}`;
    auto.pressBody = [
      `${identityCtx.displayName} presents "${releaseTitle}"${releaseDate ? `, scheduled for ${releaseDate}` : ""}.`,
      identityCtx.releaseNarrative || "",
      identityCtx.releaseTracks && identityCtx.releaseTracks.length > 0
        ? `Tracklist:\n${identityCtx.releaseTracks.map((t) => `${t.trackNumber}. ${t.title}${t.featuredArtists?.length ? ` (feat. ${t.featuredArtists.join(", ")})` : ""}`).join("\n")}`
        : "",
      identityCtx.bio ? `About ${identityCtx.displayName}:\n${identityCtx.artistBioShort || identityCtx.bio}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    auto.mediaAssets = linksLines;
  } else if (template.id === "artist-release-onesheet" && releaseTitle) {
    auto.campaignWindow = releaseDate ? `Release Target: ${releaseDate}` : "Upcoming Release";
    auto.dspStrategy = identityCtx.releaseDspLinks?.length
      ? identityCtx.releaseDspLinks.map((l) => `${l.label}: ${l.url}`).join("\n")
      : "";
    auto.teamCredits = identityCtx.releaseCredits?.length
      ? identityCtx.releaseCredits.map((c) => `${c.name} — ${c.role}`).join("\n")
      : "";
    auto.milestones = [
      `Release Lock | ${releaseDate || "TBA"} | ${releaseTitle} (${identityCtx.releaseType || "Release"})`,
      identityCtx.releaseTracks?.length
        ? `Master Tracklist | ${identityCtx.releaseTracks.length} ${identityCtx.releaseTracks.length === 1 ? "track" : "tracks"} | ${identityCtx.releaseTracks.map((t) => t.title).join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  } else if (template.id === "artist-split-sheet" && releaseTitle) {
    auto.trackTitle = releaseTitle;
    auto.reference = identityCtx.releaseIsrc || "";
    if (identityCtx.releaseCredits && identityCtx.releaseCredits.length > 0) {
      auto.splitsTable = identityCtx.releaseCredits
        .map((c) => `${c.name} | ${c.role} | ${c.share || ""} | ${c.share || ""} | ${c.pro || ""}`)
        .join("\n");
    }
  } else if (template.id === "artist-booking-proposal") {
    auto.title = `${identityCtx.displayName} — Live Appearance & Booking Profile`;
    auto.executiveSummary = identityCtx.artistBioExtended || identityCtx.bio || "";
    auto.summary = identityCtx.artistBioExtended || identityCtx.bio || "";
    if (identityCtx.highlightsList?.length) {
      auto.highlights = identityCtx.highlightsList.join("\n");
    }
    auto.scope = [
      identityCtx.soundDescription ? `Live Sonic Format: ${identityCtx.soundDescription}` : "",
      identityCtx.audienceProfile ? `Listener Community: ${identityCtx.audienceProfile}` : "",
      identityCtx.highlightsList?.length ? `Recent Highlights:\n• ${identityCtx.highlightsList.slice(0, 4).join("\n• ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  } else if (template.id === "artist-tour-rider") {
    auto.lineItems =
      "Wireless Vocal Microphone System | 2 | RF Clear / FOH Checked\nIn-Ear Monitor Mixes or Floor Wedges | 2 | Stereo Mix\nDI / Playback Interface | 1 | Balanced XLR Stereo Feed";
    auto.notes = [
      identityCtx.ownerName ? `Tour / Booking Contact: ${identityCtx.ownerName}` : "",
      identityCtx.email ? `Email: ${identityCtx.email}` : "",
      identityCtx.phone ? `Telephone: ${identityCtx.phone}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return buildResolvedDocumentValues(template, identityCtx, auto);
}

export function mergeRefreshPreservingEdits(
  existingDoc: {
    resolvedValues?: Record<string, string>;
    manuallyEditedKeys?: string[];
  },
  template: BusinessDocumentTemplate,
  freshIdentityCtx: DocumentIdentityContext,
  mode: "preserve_manual" | "overwrite_all" = "preserve_manual"
): { resolvedValues: Record<string, string>; manuallyEditedKeys: string[]; preservedKeys: string[]; updatedKeys: string[] } {
  const freshValues = buildCanonicalDocumentPrefill(template, freshIdentityCtx);
  const existingValues = existingDoc.resolvedValues || {};
  const manualSet = new Set(mode === "preserve_manual" ? existingDoc.manuallyEditedKeys || [] : []);
  const nextValues: Record<string, string> = {};
  const preservedKeys: string[] = [];
  const updatedKeys: string[] = [];

  for (const key of new Set([...Object.keys(freshValues), ...Object.keys(existingValues)])) {
    if (mode === "preserve_manual" && manualSet.has(key) && existingValues[key] !== undefined) {
      nextValues[key] = existingValues[key];
      preservedKeys.push(key);
    } else if (freshValues[key] !== undefined) {
      nextValues[key] = freshValues[key];
      if (existingValues[key] !== freshValues[key]) updatedKeys.push(key);
    } else if (existingValues[key] !== undefined) {
      nextValues[key] = existingValues[key];
    }
  }

  return {
    resolvedValues: nextValues,
    manuallyEditedKeys: mode === "preserve_manual" ? Array.from(manualSet) : [],
    preservedKeys,
    updatedKeys,
  };
}

export function buildResolvedDocumentValues(
  template: BusinessDocumentTemplate,
  identityCtx: DocumentIdentityContext,
  requestedFields: Record<string, any> = {}
): Record<string, string> {
  const out: Record<string, string> = {};
  const todayStr = new Date().toISOString().slice(0, 10);
  const ctxMap: Record<string, string | undefined> = {
    "identity.displayName": identityCtx.displayName,
    "identity.ownerName": identityCtx.ownerName,
    "identity.tagline": identityCtx.tagline,
    "identity.sector": identityCtx.sector,
    "identity.email": identityCtx.email,
    "identity.website": identityCtx.website,
    "identity.phone": identityCtx.phone,
    "identity.address": identityCtx.address,
    "identity.bio": identityCtx.bio,
    "identity.valueProposition": identityCtx.valueProposition,
    "identity.services": identityCtx.services,
    "identity.paletteSummary": identityCtx.paletteSummary,
    "identity.typographySummary": identityCtx.typographySummary,
    "identity.visualDirection": identityCtx.visualDirection,
    "identity.voiceSummary": identityCtx.voiceSummary,
    "identity.highlights": identityCtx.highlights,
    "brandCore.audience": identityCtx.sector,
    "brandCore.valueProposition": identityCtx.valueProposition,
    "artistDna.highlights": identityCtx.highlights,
    "artistDna.visualIdentity": identityCtx.visualDirection || identityCtx.paletteSummary,
    "artistDna.discography": identityCtx.discography,
    "release.title": identityCtx.releaseTitle,
    "release.releaseDate": identityCtx.releaseDate,
    "release.isrc": identityCtx.releaseIsrc,
    "identity.releaseTitle": identityCtx.releaseTitle,
    "identity.releaseDate": identityCtx.releaseDate,
    "release.narrative": identityCtx.releaseNarrative,
    "identity.releaseNarrative": identityCtx.releaseNarrative,
    "system.today": todayStr,
  };

  for (const field of template.fields || []) {
    const reqVal = requestedFields[field.key];
    const boundVal = field.binding ? ctxMap[field.binding] : undefined;
    if (field.editableByUser === false && boundVal) {
      out[field.key] = String(boundVal);
    } else if (reqVal !== undefined && reqVal !== null && String(reqVal).trim() !== "") {
      out[field.key] = String(reqVal);
    } else if (boundVal) {
      out[field.key] = String(boundVal);
    } else {
      out[field.key] = "";
    }
  }

  for (const [k, v] of Object.entries(requestedFields)) {
    if (!(k in out) && v !== undefined && v !== null) {
      out[k] = String(v);
    }
  }
  return out;
}

function renderHtmlBodyByArchetype(
  doc: any,
  template: Partial<BusinessDocumentTemplate>,
  identity: Partial<DocumentIdentityContext>,
  values: Record<string, string>,
  accent: string,
  secondary: string
): string {
  const archetype = resolveDocumentArchetype(template.id || doc.templateId, template.documentType);
  const displayName = escapeHtml(identity.displayName || values.organizationName || values.stageName || "KeedoHub Workspace");
  const ownerName = escapeHtml(identity.ownerName || values.issuedBy || "Authorized Signatory");
  const currency = values.currency || identity.currency || "USD";
  const docTitle = escapeHtml(values.title || values.trackTitle || values.headline || doc.title || template.name || "Authorized Document");
  const refNum = escapeHtml(values.reference || doc.id || "DRAFT");
  const issueDate = escapeHtml(values.date || values.effectiveDate || values.dispatchDate || String(doc.approvedAt || "").slice(0, 10) || new Date().toISOString().slice(0, 10));

  switch (archetype.layoutMode) {
    case "letterhead":
      return `
        <header class="lh-masthead">
          <div class="lh-brand">
            ${isSafeHttpOrDataImageUrl(identity.logoUrl) ? `<img class="brand-logo" src="${escapeHtml(identity.logoUrl)}" alt="${displayName} logo"/>` : `<div class="brand-monogram" style="background:${accent}">${displayName.slice(0, 2).toUpperCase()}</div>`}
            <div>
              <h1 class="lh-name">${displayName}</h1>
              <p class="lh-tagline">${escapeHtml(values.headerLine || values.tagline || identity.tagline || identity.sector || "")}</p>
            </div>
          </div>
          <div class="lh-contact-rail">
            ${identity.email ? `<div>${escapeHtml(identity.email)}</div>` : ""}
            ${identity.phone ? `<div>${escapeHtml(identity.phone)}</div>` : ""}
            ${identity.website ? `<div>${escapeHtml(identity.website)}</div>` : ""}
            ${identity.address ? `<div>${escapeHtml(identity.address)}</div>` : ""}
          </div>
        </header>
        <div class="lh-rule"></div>
        <div class="lh-meta-row">
          <span>REF: ${refNum}</span>
          <span>DATE: ${issueDate}</span>
        </div>
        <article class="lh-letter-body">
          ${values.salutation ? `<p class="salutation">${escapeHtml(values.salutation)}</p>` : ""}
          <div class="letter-copy">${formatMultilineHtml(values.body || "Official correspondence prepared on verified master stationery.")}</div>
          <div class="signoff-block">
            <p class="salutation">${escapeHtml(values.signoff || "Sincerely,")}</p>
            <div class="sig-line"></div>
            <p class="sig-name">${ownerName}</p>
            <p class="sig-sub">${displayName}</p>
          </div>
        </article>
        <div class="lh-footer-line">${escapeHtml(values.footerLine || [identity.registrationNumber ? `Reg: ${identity.registrationNumber}` : "", identity.taxId ? `Tax ID: ${identity.taxId}` : "", identity.address || ""].filter(Boolean).join(" • ") || displayName)}</div>
      `;

    case "editorial-profile":
      return `
        <header class="ed-cover-band" style="border-bottom: 2px solid ${accent}">
          <div class="eyebrow">${archetype.classificationCode} · ${escapeHtml(identity.sector || values.sector || "Enterprise Profile")}</div>
          <h1 class="ed-title">${displayName}</h1>
          <p class="ed-deck">${escapeHtml(values.tagline || identity.tagline || "")}</p>
        </header>
        <div class="two-col-editorial">
          <section class="col-main">
            <h2 class="sec-h2">Executive Overview</h2>
            <p class="prose">${formatMultilineHtml(values.overview || identity.bio || "")}</p>
            ${values.mission ? `<h2 class="sec-h2">Mission &amp; Mandate</h2><p class="prose">${formatMultilineHtml(values.mission)}</p>` : ""}
          </section>
          <aside class="col-side">
            <div class="side-box">
              <div class="side-kicker">Core Capabilities</div>
              <div class="prose-sm">${formatMultilineHtml(values.services || identity.services || "")}</div>
            </div>
            ${values.leadership ? `<div class="side-box"><div class="side-kicker">Leadership</div><div class="prose-sm">${formatMultilineHtml(values.leadership)}</div></div>` : ""}
            ${values.highlights ? `<div class="side-box"><div class="side-kicker">Selected Credentials</div><div class="prose-sm">${formatMultilineHtml(values.highlights)}</div></div>` : ""}
          </aside>
        </div>
      `;

    case "commercial-proposal":
      return `
        <div class="studio-split-shell">
          <div class="studio-accent-rail" style="background:${accent}">
            <div class="rail-code">${archetype.classificationCode}</div>
            <div class="rail-brand">${displayName}</div>
          </div>
          <div class="studio-main">
            <header class="studio-head">
              <div class="eyebrow">${archetype.classificationLabel} · VALID: ${escapeHtml(values.validity || "30 Days")}</div>
              <h1>${docTitle}</h1>
              ${values.clientName ? `<div class="prepared-for">Prepared exclusively for <strong>${escapeHtml(values.clientName)}</strong>${values.clientEmail ? ` (${escapeHtml(values.clientEmail)})` : ""}</div>` : ""}
            </header>
            <section class="clause-card">
              <h3>01 · Strategic Objective &amp; Diagnosis</h3>
              <p class="prose">${formatMultilineHtml(values.summary || identity.valueProposition || "")}</p>
            </section>
            <div class="two-col-grid">
              <section class="clause-card">
                <h3>02 · Scope &amp; Deliverables</h3>
                <p class="prose-sm">${formatMultilineHtml(values.scope || "")}</p>
              </section>
              <section class="clause-card">
                <h3>03 · Rollout &amp; Milestones</h3>
                <p class="prose-sm">${formatMultilineHtml(values.timeline || "")}</p>
              </section>
            </div>
            <section class="commercial-highlight" style="border-left: 4px solid ${accent}">
              <div class="eyebrow">04 · Commercial Investment &amp; Terms</div>
              <div class="prose">${formatMultilineHtml(values.pricing || "As itemized in approved scope schedule.")}</div>
            </section>
            <div class="dual-sign-grid">
              <div class="sign-box">
                <div class="sig-line"></div>
                <div class="sig-name">${ownerName}</div>
                <div class="sig-sub">For ${displayName}</div>
              </div>
              <div class="sign-box">
                <div class="sig-line"></div>
                <div class="sig-name">${escapeHtml(values.clientName || "Client Authorized Signatory")}</div>
                <div class="sig-sub">Acceptance Date: _______________</div>
              </div>
            </div>
          </div>
        </div>
      `;

    case "financial-table": {
      const summary = computeFinancialSummary(values.lineItems, values.taxRate, currency);
      const isInvoice = archetype.id === "brand-invoice";
      const isPo = archetype.id === "brand-purchase-order";
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode}</div>
            <h1 class="fin-brand">${displayName}</h1>
            <div class="fin-sub">${[identity.address, identity.email, identity.phone].filter(Boolean).map(escapeHtml).join(" · ")}</div>
            ${identity.taxId ? `<div class="fin-sub">Tax ID: ${escapeHtml(identity.taxId)}</div>` : ""}
          </div>
          <div class="fin-doc-badge">
            <div class="fin-type" style="color:${accent}">${archetype.defaultBadge}</div>
            <div class="fin-meta-kv"><span>Reference</span><strong>${refNum}</strong></div>
            <div class="fin-meta-kv"><span>Issued</span><strong>${issueDate}</strong></div>
            ${(values.dueDate || values.validUntil) ? `<div class="fin-meta-kv"><span>${isInvoice ? "Due Date" : "Valid Until"}</span><strong>${escapeHtml(values.dueDate || values.validUntil)}</strong></div>` : ""}
          </div>
        </header>
        <div class="party-band">
          <div class="party-box">
            <div class="side-kicker">${isPo ? "Vendor / Supplier" : "Billed / Quoted To"}</div>
            <div class="party-name">${escapeHtml(values.clientName || "Client Organization")}</div>
            ${values.clientEmail ? `<div class="fin-sub">${escapeHtml(values.clientEmail)}</div>` : ""}
          </div>
          <div class="party-box">
            <div class="side-kicker">${isPo ? "Ship / Deliver To" : "Issuing Account"}</div>
            <div class="party-name">${displayName}</div>
            <div class="fin-sub">${escapeHtml(identity.website || identity.email || "")}</div>
          </div>
        </div>
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Description</th>
              <th class="num">Qty</th>
              <th class="num">Unit Rate</th>
              <th class="num">Line Total</th>
            </tr>
          </thead>
          <tbody>
            ${summary.rows
              .map(
                (r) => `
              <tr>
                <td>${escapeHtml(r.description)}</td>
                <td class="num">${r.qty}</td>
                <td class="num">${formatMoney(r.unitPrice, summary.currency)}</td>
                <td class="num">${formatMoney(r.lineTotal, summary.currency)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
        <div class="totals-row">
          <div class="notes-col">
            ${values.bankDetails || identity.bankSummary ? `<div class="side-kicker">Remittance / Bank Instructions</div><p class="prose-sm">${formatMultilineHtml(values.bankDetails || identity.bankSummary)}</p>` : ""}
            ${(values.notes || values.deliveryTerms) ? `<div class="side-kicker" style="margin-top:10px">${isPo ? "Delivery & Inspection Terms" : "Commercial Notes"}</div><p class="prose-sm">${formatMultilineHtml(values.notes || values.deliveryTerms)}</p>` : ""}
          </div>
          <div class="totals-box">
            <div class="tot-line"><span>Subtotal</span><span>${formatMoney(summary.subtotal, summary.currency)}</span></div>
            <div class="tot-line"><span>Tax / VAT (${summary.taxRatePct}%)</span><span>${formatMoney(summary.taxAmount, summary.currency)}</span></div>
            <div class="tot-grand" style="background:${accent};color:#ffffff"><span>Total ${isInvoice ? "Due" : ""}</span><span>${formatMoney(summary.grandTotal, summary.currency)}</span></div>
          </div>
        </div>
      `;
    }

    case "settlement-voucher":
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · OFFICIAL SETTLEMENT VOUCHER</div>
            <h1 class="fin-brand">${displayName}</h1>
            <div class="fin-sub">${[identity.address, identity.email].filter(Boolean).map(escapeHtml).join(" · ")}</div>
          </div>
          <div class="paid-stamp">PAID · VERIFIED</div>
        </header>
        <div class="receipt-card">
          <div class="receipt-amount-band" style="border-left: 5px solid ${accent}">
            <div>
              <div class="side-kicker">Amount Received</div>
              <div class="receipt-amount">${escapeHtml(values.amountPaid || formatMoney(0, currency))}</div>
            </div>
            <div class="fin-doc-badge">
              <div class="fin-meta-kv"><span>Receipt #</span><strong>${refNum}</strong></div>
              <div class="fin-meta-kv"><span>Date</span><strong>${issueDate}</strong></div>
              <div class="fin-meta-kv"><span>Channel</span><strong>${escapeHtml(values.paymentMethod || "Verified Transfer")}</strong></div>
            </div>
          </div>
          <div class="two-col-grid" style="margin-top:18px">
            <div class="clause-card">
              <h3>Received From</h3>
              <p class="prose">${escapeHtml(values.clientName || "Payer")}${values.clientEmail ? `<br/>${escapeHtml(values.clientEmail)}` : ""}</p>
            </div>
            <div class="clause-card">
              <h3>Settlement Purpose</h3>
              <p class="prose">${formatMultilineHtml(values.paymentPurpose || "Authorized settlement of services rendered.")}</p>
            </div>
          </div>
          <div class="dual-sign-grid" style="margin-top:26px">
            <div class="sign-box">
              <div class="sig-line"></div>
              <div class="sig-name">${escapeHtml(values.issuedBy || ownerName)}</div>
              <div class="sig-sub">Authorized Issuing Officer · ${displayName}</div>
            </div>
          </div>
        </div>
      `;

    case "legal-covenant": {
      const clauses: Array<{ num: string; title: string; body: string }> = [];
      if (archetype.id === "brand-nda") {
        clauses.push(
          { num: "Clause 1", title: "Permitted Confidential Purpose", body: values.purpose || "Evaluation and execution of prospective creative and commercial collaboration." },
          { num: "Clause 2", title: "Non-Disclosure & Standard of Care", body: "Receiving Party shall hold Confidential Information in strict confidence using at least the same degree of care it applies to its own proprietary assets, and shall not disclose, publish, or reverse-engineer unreleased works, masters, pitch materials, or pricing structures." },
          { num: "Clause 3", title: "Confidentiality Term & Survival", body: `Obligations shall remain binding for ${escapeHtml(values.termYears || "3 Years")} from the Effective Date of ${issueDate}, surviving completion or termination of discussions.` },
          { num: "Clause 4", title: "Governing Law & Jurisdiction", body: `This Agreement shall be governed by and construed in accordance with the laws of ${escapeHtml(values.jurisdiction || "the agreed governing jurisdiction")}.` }
        );
      } else if (archetype.id === "artist-collaboration-agreement") {
        clauses.push(
          { num: "Clause 1", title: "Creative Contributions & Deliverables", body: values.deliverables || "Collaborating parties agree to deliver vocal, production, engineering, and/or visual deliverables per project brief." },
          { num: "Clause 2", title: "Fees, Royalties & Consideration", body: values.fees || "Financial compensation, royalty participation, and recoupment structure as agreed by both parties." },
          { num: "Clause 3", title: "Intellectual Property & Credit", body: values.ipTerms || "Master and publishing ownership shares and credit attribution remain governed by executed Split Sheet schedules." },
          { num: "Clause 4", title: "Dispute Resolution", body: `All disputes arising out of this Agreement shall be resolved in ${escapeHtml(values.disputeVenue || "good-faith mediation / binding arbitration")}.` }
        );
      } else {
        clauses.push(
          { num: "Clause 1", title: "Scope & Mandate", body: values.scope || "Engagement of services and representative creative responsibilities as detailed in approved briefs." },
          { num: "Clause 2", title: "Consideration, Commission & Payment Schedule", body: values.paymentTerms || "Commercial fee milestones, commission accounting, and settlement windows." },
          { num: "Clause 3", title: "Intellectual Property & Authority", body: values.ipClause || "Upon full settlement, agreed usage rights or assignments transfer as specified herein; underlying background methodologies remain protected." },
          { num: "Clause 4", title: "Term, Notice & Termination", body: values.termination || "Either party may terminate upon written notice period subject to settlement of accrued milestones." }
        );
      }
      return `
        <header class="prestige-head">
          <div class="eyebrow">${archetype.classificationCode} · ${archetype.classificationLabel}</div>
          <h1 class="prestige-title">${escapeHtml(template.name || "Legal Agreement")}</h1>
          <div class="prestige-meta">Reference ${refNum} · Effective ${issueDate}</div>
        </header>
        <div class="double-rule" style="border-top-color:${accent};border-bottom-color:${secondary}"></div>
        <p class="legal-preamble">
          This Agreement is entered into as of <strong>${issueDate}</strong> between <strong>${displayName}</strong> ("First Party") and <strong>${escapeHtml(values.clientName || "Counterparty")}</strong>${values.clientEmail ? ` (${escapeHtml(values.clientEmail)})` : ""} ("Counterparty").
        </p>
        <div class="clauses-stack">
          ${clauses
            .map(
              (c) => `
            <section class="legal-clause">
              <h3><span class="clause-num" style="color:${accent}">${c.num}</span> — ${c.title}</h3>
              <p class="prose-sm">${formatMultilineHtml(c.body)}</p>
            </section>`
            )
            .join("")}
        </div>
        <div class="dual-sign-grid" style="margin-top:24px">
          <div class="sign-box">
            <div class="side-kicker">Executed By First Party</div>
            <div class="sig-line"></div>
            <div class="sig-name">${ownerName}</div>
            <div class="sig-sub">${displayName} · Date: ______________</div>
          </div>
          <div class="sign-box">
            <div class="side-kicker">Executed By Counterparty</div>
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.clientName || "Authorized Counterparty")}</div>
            <div class="sig-sub">Title / Role · Date: ______________</div>
          </div>
        </div>
      `;
    }

    case "stationery-suite":
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · PRINT &amp; DIGITAL IDENTITY SUITE</div>
            <h1 class="fin-brand">${displayName} — Identity Stationery</h1>
          </div>
        </header>
        <div class="stationery-cards-grid">
          <div class="biz-card card-front" style="background:${secondary};color:#FFFFFF;border-top:5px solid ${accent}">
            <div class="card-brand-top">
              <div class="card-logo-mark" style="background:${accent}">${displayName.slice(0, 2).toUpperCase()}</div>
              <div>
                <div class="card-org">${displayName}</div>
                <div class="card-sector">${escapeHtml(identity.sector || values.sector || "")}</div>
              </div>
            </div>
            <div class="card-tagline">${escapeHtml(identity.tagline || values.tagline || "")}</div>
            <div class="card-dims">FRONT SPEC · 3.5" × 2.0" (89 × 51 mm)</div>
          </div>
          <div class="biz-card card-back" style="border-left:5px solid ${accent}">
            <div>
              <div class="card-holder">${escapeHtml(values.contactName || ownerName)}</div>
              <div class="card-role" style="color:${accent}">${escapeHtml(values.jobTitle || "Director")}</div>
            </div>
            <div class="card-details">
              ${identity.email ? `<div>E: ${escapeHtml(identity.email)}</div>` : ""}
              ${identity.phone ? `<div>T: ${escapeHtml(identity.phone)}</div>` : ""}
              ${identity.website ? `<div>W: ${escapeHtml(identity.website)}</div>` : ""}
              ${values.socialLinks ? `<div>S: ${escapeHtml(values.socialLinks)}</div>` : ""}
            </div>
            <div class="card-dims-light">REVERSE SPEC · 300 DPI CMYK + BLEED</div>
          </div>
        </div>
        <div class="email-sig-preview">
          <div class="side-kicker">Email Signature Block Specification</div>
          <div class="esig-box" style="border-left:3px solid ${accent}">
            <div class="esig-name">${escapeHtml(values.contactName || ownerName)}</div>
            <div class="esig-role">${escapeHtml(values.jobTitle || "Director")} · <strong>${displayName}</strong></div>
            <div class="esig-links">${[identity.email, identity.phone, identity.website, values.socialLinks].filter(Boolean).map(escapeHtml).join("  |  ")}</div>
          </div>
        </div>
      `;

    case "artist-epk-spread":
      return `
        <div class="epk-dark-sheet">
          <header class="epk-hero" style="border-bottom:2px solid ${accent}">
            <div class="epk-badge" style="color:${accent}">${archetype.classificationCode} · ELECTRONIC PRESS KIT</div>
            <h1 class="epk-name">${escapeHtml(values.stageName || displayName)}</h1>
            <p class="epk-headline">${escapeHtml(values.headline || identity.tagline || "Official Artist Dossier")}</p>
            <div class="epk-tags">
              <span>${escapeHtml(values.genre || identity.sector || "Recording Artist")}</span>
              ${values.location ? `<span>${escapeHtml(values.location)}</span>` : ""}
              ${identity.releaseTitle ? `<span>Focus Release: ${escapeHtml(identity.releaseTitle)}</span>` : ""}
            </div>
          </header>
          <div class="epk-cols">
            <div class="epk-col-main">
              <div class="epk-sec-title" style="color:${accent}">PRESS BIOGRAPHY</div>
              <p class="epk-prose">${formatMultilineHtml(values.bio || identity.bio || "")}</p>
              ${values.trackFocus ? `<div class="epk-sec-title" style="color:${accent};margin-top:16px">FOCUS RECORD &amp; CREDITS</div><p class="epk-prose">${formatMultilineHtml(values.trackFocus)}</p>` : ""}
            </div>
            <aside class="epk-col-side">
              <div class="epk-card">
                <div class="epk-sec-title" style="color:${accent}">PRESS &amp; MILESTONES</div>
                <p class="epk-prose-sm">${formatMultilineHtml(values.highlights || identity.highlights || "Verified streaming, radio & editorial milestones.")}</p>
              </div>
              <div class="epk-card">
                <div class="epk-sec-title" style="color:${accent}">PALETTE &amp; VISUAL DNA</div>
                <div class="swatch-row">
                  <span class="swatch-dot" style="background:${accent}"></span>
                  <span class="swatch-dot" style="background:${secondary}"></span>
                  <span class="epk-prose-sm">${escapeHtml(identity.paletteSummary || `${accent} · ${secondary}`)}</span>
                </div>
              </div>
              <div class="epk-card">
                <div class="epk-sec-title" style="color:${accent}">BOOKING &amp; PRESS DESK</div>
                <p class="epk-prose-sm">${escapeHtml(values.bookingContact || ownerName)}<br/>${escapeHtml(identity.email || "")}</p>
              </div>
            </aside>
          </div>
        </div>
      `;

    case "editorial-monograph":
      return `
        <header class="ed-cover-band" style="border-bottom: 2px solid ${accent}">
          <div class="eyebrow">${archetype.classificationCode} · ${escapeHtml(values.genre || identity.sector || "ARTIST PROFILE")}</div>
          <h1 class="ed-title">${escapeHtml(values.stageName || displayName)}</h1>
          <p class="ed-deck">${escapeHtml(identity.tagline || "Official Artistic Monograph & Biography")}</p>
        </header>
        <div class="two-col-editorial">
          <section class="col-main">
            <h2 class="sec-h2">Artistic Narrative</h2>
            <p class="prose drop-cap">${formatMultilineHtml(values.bio || identity.bio || "")}</p>
            ${values.sonicSignature ? `<h2 class="sec-h2">Sonic &amp; Visual Worldbuilding</h2><p class="prose">${formatMultilineHtml(values.sonicSignature)}</p>` : ""}
          </section>
          <aside class="col-side">
            <div class="side-box">
              <div class="side-kicker">Discography &amp; Releases</div>
              <div class="prose-sm">${formatMultilineHtml(values.discography || identity.discography || "Selected master recordings")}</div>
            </div>
            <div class="side-box">
              <div class="side-kicker">Representation</div>
              <div class="prose-sm">${escapeHtml(values.bookingContact || identity.email || ownerName)}</div>
            </div>
          </aside>
        </div>
      `;

    case "press-wire":
      return `
        <header class="wire-head">
          <div class="wire-kicker" style="background:${accent};color:#fff">FOR IMMEDIATE RELEASE</div>
          <div class="wire-meta">${issueDate} · ${escapeHtml(values.genre || identity.sector || "MUSIC WIRE")} · ${escapeHtml(values.stageName || displayName)}</div>
        </header>
        <h1 class="wire-headline">${escapeHtml(values.headline || values.title || "Official Announcement")}</h1>
        ${values.subheadline ? `<p class="wire-deck">${escapeHtml(values.subheadline)}</p>` : ""}
        <div class="wire-body prose">${formatMultilineHtml(values.pressBody || "")}</div>
        ${values.mediaAssets ? `<div class="wire-assets"><div class="side-kicker">Approved Streaming, Artwork &amp; Press Kit Links</div><div class="prose-sm">${formatMultilineHtml(values.mediaAssets)}</div></div>` : ""}
        <footer class="wire-footer">### — Press Liaison: ${escapeHtml(identity.email || ownerName)} · ${displayName}</footer>
      `;

    case "rollout-matrix": {
      const milestones = parseRolloutMilestones(values.milestones);
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · ${escapeHtml(values.campaignWindow || "CAMPAIGN TIMELINE")}</div>
            <h1 class="fin-brand">${escapeHtml(values.stageName || displayName)} — Release Rollout One-Sheet</h1>
            ${identity.releaseTitle ? `<div class="fin-sub">Active Project: ${escapeHtml(identity.releaseTitle)}${identity.releaseDate ? ` · Target ${escapeHtml(identity.releaseDate)}` : ""}</div>` : ""}
          </div>
        </header>
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Rollout Phase</th>
              <th>Timing Window</th>
              <th>Primary Deliverable &amp; Channel</th>
            </tr>
          </thead>
          <tbody>
            ${
              milestones.length > 0
                ? milestones
                    .map(
                      (m) => `<tr><td><strong>${escapeHtml(m.phase)}</strong></td><td>${escapeHtml(m.timing)}</td><td>${escapeHtml(m.deliverable)}</td></tr>`
                    )
                    .join("")
                : `<tr><td colspan="3">No rollout milestones supplied yet.</td></tr>`
            }
          </tbody>
        </table>
        <div class="two-col-grid" style="margin-top:16px">
          <div class="clause-card">
            <h3>DSP &amp; Editorial Pitch Priorities</h3>
            <p class="prose-sm">${formatMultilineHtml(values.dspStrategy || "Spotify for Artists, Apple Music editorial pitch & pre-save activation.")}</p>
          </div>
          <div class="clause-card">
            <h3>Production &amp; Visual Credits</h3>
            <p class="prose-sm">${formatMultilineHtml(values.teamCredits || ownerName)}</p>
          </div>
        </div>
      `;
    }

    case "split-ledger": {
      const splits = parseSplitSheet(values.splitsTable, ownerName);
      return `
        <header class="prestige-head">
          <div class="eyebrow">${archetype.classificationCode} · SONGWRITER &amp; MASTER SPLIT SHEET</div>
          <h1 class="prestige-title">${escapeHtml(values.trackTitle || identity.releaseTitle || "Musical Work")}</h1>
          <div class="prestige-meta">ISRC / Catalog Ref: ${refNum} · Execution Date: ${issueDate} · ${escapeHtml(values.stageName || displayName)}</div>
        </header>
        <div class="double-rule" style="border-top-color:${accent};border-bottom-color:${secondary}"></div>
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Contributor Legal Name</th>
              <th>Creative Role</th>
              <th class="num">Publishing %</th>
              <th class="num">Master %</th>
              <th>PRO</th>
            </tr>
          </thead>
          <tbody>
            ${splits.rows
              .map(
                (r) => `
              <tr>
                <td><strong>${escapeHtml(r.name)}</strong></td>
                <td>${escapeHtml(r.role)}</td>
                <td class="num">${r.publishingPct}%</td>
                <td class="num">${r.masterPct}%</td>
                <td>${escapeHtml(r.pro)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr>
              <th colspan="2">Verified Ownership Totals (${splits.isBalanced ? "100% Balanced" : "Check Imbalance"})</th>
              <th class="num">${splits.totalPublishingPct}%</th>
              <th class="num">${splits.totalMasterPct}%</th>
              <th></th>
            </tr>
          </tfoot>
        </table>
        ${values.ipTerms ? `<section class="clause-card" style="margin-top:14px"><h3>Master &amp; Publishing Administration</h3><p class="prose-sm">${formatMultilineHtml(values.ipTerms)}</p></section>` : ""}
        <div class="dual-sign-grid" style="margin-top:20px">
          ${splits.rows
            .slice(0, 4)
            .map(
              (r) => `
            <div class="sign-box">
              <div class="sig-line"></div>
              <div class="sig-name">${escapeHtml(r.name)}</div>
              <div class="sig-sub">${escapeHtml(r.role)} (${r.publishingPct}% Pub / ${r.masterPct}% Master)</div>
            </div>`
            )
            .join("")}
        </div>
      `;
    }

    case "performance-contract":
      return `
        <header class="prestige-head">
          <div class="eyebrow">${archetype.classificationCode} · LIVE PERFORMANCE AGREEMENT</div>
          <h1 class="prestige-title">Live Appearance &amp; Booking Contract</h1>
          <div class="prestige-meta">Booking #${refNum} · Artist: ${escapeHtml(values.stageName || displayName)} · Promoter: ${escapeHtml(values.clientName || "Promoter")}</div>
        </header>
        <div class="double-rule" style="border-top-color:${accent};border-bottom-color:${secondary}"></div>
        <div class="two-col-grid">
          <div class="clause-card">
            <h3>Performance Date &amp; Call Time</h3>
            <p class="prose">${escapeHtml(values.eventDate || "TBA")}</p>
          </div>
          <div class="clause-card">
            <h3>Venue &amp; Territory</h3>
            <p class="prose">${escapeHtml(values.venue || "TBA")}</p>
          </div>
        </div>
        <section class="clause-card" style="margin-top:12px">
          <h3>Performance Fee, Deposit &amp; Travel Rider</h3>
          <p class="prose-sm">${formatMultilineHtml(values.feeAndTerms || "")}</p>
        </section>
        ${values.techRider ? `<section class="clause-card" style="margin-top:12px"><h3>Stage, Audio &amp; Hospitality Provisions</h3><p class="prose-sm">${formatMultilineHtml(values.techRider)}</p></section>` : ""}
        <div class="dual-sign-grid" style="margin-top:22px">
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.stageName || ownerName)}</div>
            <div class="sig-sub">Artist / Authorized Agent</div>
          </div>
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.clientName || "Promoter / Venue")}</div>
            <div class="sig-sub">Authorized Promoter</div>
          </div>
        </div>
      `;

    case "technical-rider":
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · TOUR &amp; TECHNICAL RIDER</div>
            <h1 class="fin-brand">${escapeHtml(values.stageName || displayName)} — Stage &amp; Technical Rider</h1>
            <div class="fin-sub">Ref ${refNum} · Effective ${issueDate} · Venue/Promoter: ${escapeHtml(values.clientName || "Production Contact")}</div>
          </div>
        </header>
        <section class="clause-card">
          <h3>Technical, Sound, Lighting &amp; Stage Checklist</h3>
          <div class="rider-list">
            ${String(values.manifest || "FOH Console, In-Ear Monitors, Stage Plot & Hospitality Requirements")
              .split(/\r?\n/)
              .filter(Boolean)
              .map((line) => `<div class="rider-item"><span class="rider-box"></span><span>${escapeHtml(line)}</span></div>`)
              .join("")}
          </div>
        </section>
        <div class="dual-sign-grid" style="margin-top:22px">
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${ownerName}</div>
            <div class="sig-sub">Tour / Production Manager</div>
          </div>
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.receivedBy || values.clientName || "Venue Technical Lead")}</div>
            <div class="sig-sub">Site Confirmation Sign-off</div>
          </div>
        </div>
      `;
  }
}

function buildEditorialLinksHtml(links: DocumentLinkItem[] | undefined, dark: boolean): string {
  if (!links || links.length === 0) return "";
  return links
    .map((l) => {
      const safe = sanitizeHref(l.url);
      if (!safe) return "";
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer" style="color:${dark ? "#F1EEE7" : "#080808"};text-decoration:none;border-bottom:1px solid #FF1E1E;padding-bottom:2px;font-family:'JetBrains Mono',monospace;font-size:11px;">${escapeHtml(l.label)} ↗</a>`;
    })
    .filter(Boolean)
    .join(" ");
}

function generateArtistEpkHtml(doc: any): string {
  const identity = (doc.identitySnapshot || {}) as Partial<DocumentIdentityContext>;
  const values = (doc.resolvedValues || {}) as Record<string, string>;
  const displayName = String(values.stageName || identity.displayName || "Artist").trim();
  const genre = String(values.genre || identity.sector || "Recording Artist").trim();
  const location = String(values.location || identity.address || "").trim();
  const headline = String(values.headline || identity.tagline || "Official Electronic Press Kit").trim();
  const bioExtended = String(values.bio || identity.artistBioExtended || identity.bio || "").trim();
  const bioShort = String(identity.artistBioShort || buildShortBio(bioExtended)).trim();
  const highlightsList =
    values.highlights && values.highlights.trim()
      ? values.highlights.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      : identity.highlightsList || [];
  const discography = Array.isArray(identity.discographyItems) ? identity.discographyItems : [];
  const press = Array.isArray(identity.pressCoverage) ? identity.pressCoverage : [];
  const images = Array.isArray(identity.approvedImages) ? identity.approvedImages.filter((im) => isSafeHttpOrDataImageUrl(im.url)) : [];
  const heroImg = images[0]?.url || identity.releaseCoverUrl;
  const socials = Array.isArray(identity.socialLinksList) ? identity.socialLinksList : [];
  const accent = /^#[0-9a-f]{3,8}$/i.test(String(identity.primaryColor || "")) ? String(identity.primaryColor) : "#FF1E1E";
  const secondary = /^#[0-9a-f]{3,8}$/i.test(String(identity.secondaryColor || "")) ? String(identity.secondaryColor) : "#0B0B0B";
  const issueDate = String(doc.approvedAt || doc.updatedAt || new Date().toISOString()).slice(0, 10);
  const showWatermark = !doc.approvedAt && !doc.isSelfGenerated && !doc.downloadAllowed;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(displayName)} — Official Artist EPK</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=JetBrains+Mono:wght@400;500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" />
  <style>
    @page { size: A4 portrait; margin: 0; @bottom-right { content: counter(page) " / " counter(pages); font-family: 'JetBrains Mono', monospace; font-size: 8px; } }
    * { box-sizing: border-box; }
    body { margin: 0; background: #141414; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .epk-page { width: 210mm; min-height: 297mm; margin: 0 auto 24px; padding: 18mm 16mm; position: relative; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; overflow: hidden; }
    .epk-page:last-child { page-break-after: auto; }
    .watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 999; font-family: 'JetBrains Mono', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: rgba(255,30,30,0.16); transform: rotate(-28deg); text-transform: uppercase; }
    .dark { background: #080808; color: #F1EEE7; }
    .dark-alt { background: #0B0B0B; color: #F1EEE7; }
    .dark-soft { background: #0C0C0C; color: #F1EEE7; }
    .paper { background: #F1EEE7; color: #0B0B0B; }
    .serif { font-family: 'Cormorant Garamond', Georgia, serif; }
    .mono { font-family: 'JetBrains Mono', monospace; }
    .red { color: #FF1E1E; }
    .rule-red { height: 2px; background: #FF1E1E; width: 100%; border: 0; margin: 14px 0; }
    .rule-dark { height: 1px; background: rgba(11,11,11,0.18); border: 0; margin: 16px 0; }
    .rule-light { height: 1px; background: rgba(241,238,231,0.16); border: 0; margin: 16px 0; }
    .folio { display: flex; justify-content: space-between; font-family: 'JetBrains Mono', monospace; font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.65; padding-top: 12px; border-top: 1px solid currentColor; }
    .kicker { font-family: 'JetBrains Mono', monospace; font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; color: #FF1E1E; margin-bottom: 10px; }
    .drop-cap::first-letter { float: left; font-family: 'Cormorant Garamond', Georgia, serif; font-size: 54px; line-height: 0.82; padding-right: 10px; font-weight: 700; color: #FF1E1E; }
    @media print { body { background: #080808; } .epk-page { margin: 0; } }
  </style>
</head>
<body>
  ${showWatermark ? `<div class="watermark">PREVIEW · WATERMARKED</div>` : ""}
  <!-- PAGE 1: COVER -->
  <section class="epk-page dark">
    <div style="display:flex;justify-content:space-between;align-items:center;" class="mono">
      <span style="font-size:10px;letter-spacing:0.2em;color:#FF1E1E;font-weight:700;">OFFICIAL ARTIST PRESS KIT</span>
      <span style="font-size:9.5px;letter-spacing:0.14em;opacity:0.7;">EDITION ${escapeHtml(issueDate.slice(0, 4))} · KEEDOHUB</span>
    </div>
    <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:28px;align-items:end;margin:auto 0;">
      <div>
        <div class="mono" style="font-size:10px;letter-spacing:0.14em;opacity:0.72;margin-bottom:14px;">${escapeHtml(genre)}${location ? ` · ${escapeHtml(location)}` : ""}</div>
        <h1 class="serif" style="font-size:66px;line-height:0.92;font-weight:600;margin:0;letter-spacing:-0.02em;">${escapeHtml(displayName)}</h1>
        <hr class="rule-red" style="max-width:120px;margin:22px 0;" />
        <p style="font-size:15px;line-height:1.6;color:rgba(241,238,231,0.82);max-width:340px;margin:0;">${escapeHtml(headline)}</p>
      </div>
      <div>
        ${heroImg && isSafeHttpOrDataImageUrl(heroImg)
          ? `<img src="${escapeHtml(heroImg)}" alt="${escapeHtml(displayName)}" style="width:100%;aspect-ratio:3/4;object-fit:cover;display:block;border:1px solid rgba(241,238,231,0.18);" />`
          : `<div style="width:100%;aspect-ratio:3/4;background:linear-gradient(155deg,#151515 0%,#080808 65%,#220707 100%);border:1px solid rgba(241,238,231,0.18);display:flex;align-items:flex-end;padding:20px;"><span class="serif" style="font-size:96px;line-height:0.8;color:rgba(255,30,30,0.28);font-weight:700;">${escapeHtml(displayName.slice(0, 2).toUpperCase())}</span></div>`}
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Electronic Press Kit</span><span>01 / 08</span></div>
  </section>

  <!-- PAGE 2: ARTIST INTRODUCTION -->
  <section class="epk-page paper">
    <div>
      <div class="kicker">01 · Artist Introduction &amp; Positioning</div>
      <div style="display:grid;grid-template-columns:1.4fr 0.6fr;gap:34px;margin-top:24px;align-items:start;">
        <div>
          <h2 class="serif" style="font-size:40px;line-height:1.1;font-weight:600;margin:0 0 24px;">${escapeHtml(identity.positioning || headline)}</h2>
          <hr class="rule-dark" />
          ${identity.soundDescription ? `<div class="kicker" style="color:#0B0B0B;opacity:0.6;">Sonic Profile</div><p style="font-size:14px;line-height:1.7;margin:0 0 22px;">${formatMultilineHtml(identity.soundDescription)}</p>` : ""}
          ${identity.audienceProfile ? `<div class="kicker" style="color:#0B0B0B;opacity:0.6;">Audience Positioning</div><p style="font-size:13.5px;line-height:1.7;margin:0;">${formatMultilineHtml(identity.audienceProfile)}</p>` : ""}
        </div>
        <aside style="border-left:1px solid rgba(11,11,11,0.18);padding-left:18px;">
          <div class="mono" style="font-size:9px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:6px;">GENRE</div>
          <div style="font-size:12.5px;font-weight:600;margin-bottom:18px;">${escapeHtml(genre)}</div>
          ${location ? `<div class="mono" style="font-size:9px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:6px;">BASE</div><div style="font-size:12.5px;font-weight:600;margin-bottom:18px;">${escapeHtml(location)}</div>` : ""}
          ${identity.voiceSummary ? `<div class="mono" style="font-size:9px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:6px;">ARTISTIC VOICE</div><div style="font-size:12px;line-height:1.5;margin-bottom:18px;">${escapeHtml(identity.voiceSummary)}</div>` : ""}
          <div class="mono" style="font-size:9px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:6px;">RELEASES RECORDED</div>
          <div class="serif" style="font-size:32px;font-weight:600;line-height:1;">${discography.length}</div>
        </aside>
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Introduction</span><span>02 / 08</span></div>
  </section>

  <!-- PAGE 3: BIOGRAPHY -->
  <section class="epk-page dark-alt">
    <div>
      <div class="kicker">02 · Official Biography</div>
      <h2 class="serif" style="font-size:48px;font-weight:600;line-height:1;margin:0 0 28px;">Biography</h2>
      ${bioShort ? `<div style="padding:18px 22px;border:1px solid rgba(241,238,231,0.16);background:#111111;margin-bottom:28px;"><div class="mono" style="font-size:9px;letter-spacing:0.16em;color:#FF1E1E;margin-bottom:8px;">SHORT PRESS BIO (RADIO &amp; LISTINGS)</div><p style="font-size:13.5px;line-height:1.68;margin:0;color:#F1EEE7;">${escapeHtml(bioShort)}</p></div>` : ""}
      <div class="mono" style="font-size:9px;letter-spacing:0.16em;opacity:0.65;margin-bottom:10px;">EXTENDED EDITORIAL BIOGRAPHY</div>
      <p class="drop-cap" style="font-size:14.5px;line-height:1.85;max-width:600px;color:rgba(241,238,231,0.9);margin:0;">${formatMultilineHtml(bioExtended || "Add your biography in Artist DNA to populate this page automatically.")}</p>
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Biography</span><span>03 / 08</span></div>
  </section>

  <!-- PAGE 4: MUSIC & DISCOGRAPHY -->
  <section class="epk-page dark">
    <div>
      <div class="kicker">03 · Music &amp; Discography</div>
      <h2 class="serif" style="font-size:48px;font-weight:600;line-height:1;margin:0 0 28px;">Selected Works</h2>
      ${discography.length > 0
        ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;">${discography
            .slice(0, 4)
            .map(
              (r) => `<article style="border-top:1px solid rgba(241,238,231,0.2);padding-top:14px;">
                ${r.coverUrl && isSafeHttpOrDataImageUrl(r.coverUrl) ? `<img src="${escapeHtml(r.coverUrl)}" alt="${escapeHtml(r.title)}" style="width:100%;aspect-ratio:1/1;object-fit:cover;margin-bottom:12px;display:block;" />` : ""}
                <div class="mono" style="font-size:9px;letter-spacing:0.14em;color:#FF1E1E;">${escapeHtml(r.releaseType)}${r.releaseDate ? ` · ${escapeHtml(r.releaseDate)}` : ""}</div>
                <h3 class="serif" style="font-size:26px;font-weight:600;margin:4px 0 6px;">${escapeHtml(r.title)}</h3>
                <div style="font-size:11.5px;opacity:0.75;">${escapeHtml(r.genre)}${r.trackCount ? ` · ${r.trackCount} ${r.trackCount === 1 ? "Track" : "Tracks"}` : ""}</div>
                ${r.narrative ? `<p style="font-size:11.5px;line-height:1.55;opacity:0.78;margin:8px 0 0;">${escapeHtml(r.narrative)}</p>` : ""}
                ${r.dspLinks.length ? `<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:10px;">${buildEditorialLinksHtml(r.dspLinks.map((d) => ({ label: d.platform, url: d.url })), true)}</div>` : ""}
              </article>`
            )
            .join("")}</div>`
        : `<p style="font-size:14px;opacity:0.7;">No releases recorded in this workspace yet. Add releases in Creative Dept to populate this discography spread automatically.</p>`}
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Discography</span><span>04 / 08</span></div>
  </section>

  <!-- PAGE 5: ARTIST HIGHLIGHTS -->
  <section class="epk-page paper">
    <div>
      <div class="kicker">04 · Artist Highlights &amp; Milestones</div>
      <h2 class="serif" style="font-size:48px;font-weight:600;line-height:1;margin:0 0 28px;">Highlights</h2>
      ${highlightsList.length > 0
        ? `<div>${highlightsList
            .map(
              (h, idx) => `<div style="display:grid;grid-template-columns:48px 1fr;gap:16px;padding:16px 0;border-bottom:1px solid rgba(11,11,11,0.16);align-items:baseline;">
                <span class="mono" style="font-size:11px;color:#FF1E1E;font-weight:700;">${String(idx + 1).padStart(2, "0")}</span>
                <p style="margin:0;font-size:15px;line-height:1.6;">${escapeHtml(h)}</p>
              </div>`
            )
            .join("")}</div>`
        : `<div style="padding:28px;border:1px solid rgba(11,11,11,0.2);"><p style="margin:0;font-size:14px;line-height:1.7;">No verified career highlights or performance milestones are recorded yet. Update Artist DNA or edit this EPK directly to add confirmed facts — KeedoHub never fabricates achievements or numbers.</p></div>`}
      ${identity.careerGoals ? `<div style="margin-top:34px;"><div class="kicker" style="color:#0B0B0B;opacity:0.65;">Current Career Direction</div><p style="font-size:14px;line-height:1.7;margin:0;">${formatMultilineHtml(identity.careerGoals)}</p></div>` : ""}
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Highlights</span><span>05 / 08</span></div>
  </section>

  <!-- PAGE 6: PRESS & RECOGNITION -->
  <section class="epk-page dark-soft">
    <div>
      <div class="kicker">05 · Press &amp; Recognition</div>
      <h2 class="serif" style="font-size:48px;font-weight:600;line-height:1;margin:0 0 28px;">Selected Press</h2>
      ${press.length > 0
        ? `<div style="display:flex;flex-direction:column;gap:22px;">${press
            .map(
              (p) => `<article style="border-top:1px solid rgba(241,238,231,0.18);padding-top:16px;">
                <div class="mono" style="font-size:9.5px;letter-spacing:0.16em;color:#FF1E1E;">${escapeHtml(p.publication)}${p.date ? ` · ${escapeHtml(p.date)}` : ""}</div>
                <h3 class="serif" style="font-size:26px;font-weight:600;margin:6px 0;">${escapeHtml(p.headline)}</h3>
                ${p.quote ? `<blockquote class="serif" style="font-style:italic;font-size:18px;line-height:1.5;margin:8px 0 0;opacity:0.88;">"${escapeHtml(p.quote)}"</blockquote>` : ""}
              </article>`
            )
            .join("")}</div>`
        : `<div style="padding:28px;border:1px solid rgba(241,238,231,0.18);"><p style="margin:0;font-size:14px;line-height:1.7;opacity:0.8;">No verified press features have been logged yet. When coverage is confirmed, add publications and approved pull quotes here.</p></div>`}
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Press</span><span>06 / 08</span></div>
  </section>

  <!-- PAGE 7: VISUAL IDENTITY -->
  <section class="epk-page dark">
    <div>
      <div class="kicker">06 · Visual Identity &amp; Imagery</div>
      <h2 class="serif" style="font-size:46px;font-weight:600;line-height:1;margin:0 0 22px;">Visual World</h2>
      ${identity.visualDirection ? `<p style="font-size:14px;line-height:1.7;max-width:560px;opacity:0.86;margin:0 0 22px;">${formatMultilineHtml(identity.visualDirection)}</p>` : ""}
      <div style="display:flex;align-items:center;gap:18px;margin-bottom:24px;">
        <div style="display:flex;align-items:center;gap:8px;"><span style="width:26px;height:26px;background:${accent};border:1px solid rgba(255,255,255,0.25);display:inline-block;"></span><span class="mono" style="font-size:10px;">${escapeHtml(accent)}</span></div>
        <div style="display:flex;align-items:center;gap:8px;"><span style="width:26px;height:26px;background:${secondary};border:1px solid rgba(255,255,255,0.25);display:inline-block;"></span><span class="mono" style="font-size:10px;">${escapeHtml(secondary)}</span></div>
        <div class="mono" style="font-size:10px;opacity:0.7;">${escapeHtml(identity.typographySummary || "Cormorant Garamond + Plus Jakarta Sans")}</div>
      </div>
      ${images.length > 0
        ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">${images
            .slice(0, 4)
            .map(
              (img, idx) => `<figure style="margin:0;">
                <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.caption)}" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;border:1px solid rgba(241,238,231,0.16);" />
                <figcaption class="serif" style="font-style:italic;font-size:11px;opacity:0.72;margin-top:6px;">Fig. 0${idx + 1} — ${escapeHtml(img.caption)}</figcaption>
              </figure>`
            )
            .join("")}</div>`
        : `<div style="padding:28px;border:1px solid rgba(241,238,231,0.18);"><p style="margin:0;font-size:13.5px;opacity:0.78;">Upload approved press photography or release artwork to populate your visual gallery plates.</p></div>`}
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Visual Identity</span><span>07 / 08</span></div>
  </section>

  <!-- PAGE 8: CONTACT & BOOKING -->
  <section class="epk-page paper">
    <div style="margin:auto 0;">
      <div class="kicker">07 · Contact &amp; Booking</div>
      <h2 class="serif" style="font-size:54px;line-height:0.98;font-weight:600;margin:0 0 18px;">Representing<br/>${escapeHtml(displayName)}</h2>
      <hr class="rule-red" style="max-width:110px;margin:24px 0;" />
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:26px;">
        <div>
          <div class="mono" style="font-size:9.5px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:6px;">BOOKING &amp; PRESS DESK</div>
          <div style="font-size:16px;font-weight:600;margin-bottom:6px;">${escapeHtml(values.bookingContact || identity.ownerName || displayName)}</div>
          ${identity.email ? `<div style="font-size:14px;margin-bottom:4px;"><a href="mailto:${escapeHtml(identity.email)}" style="color:#0B0B0B;text-decoration:none;border-bottom:1px solid #FF1E1E;">${escapeHtml(identity.email)}</a></div>` : `<div style="font-size:13px;opacity:0.65;">Add booking email in Artist DNA</div>`}
          ${identity.phone ? `<div style="font-size:13.5px;margin-top:4px;">${escapeHtml(identity.phone)}</div>` : ""}
          ${location ? `<div style="font-size:13.5px;opacity:0.75;margin-top:4px;">${escapeHtml(location)}</div>` : ""}
        </div>
        <div>
          <div class="mono" style="font-size:9.5px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:8px;">OFFICIAL CHANNELS</div>
          ${identity.website && sanitizeHref(identity.website) ? `<div style="margin-bottom:8px;"><a href="${escapeHtml(sanitizeHref(identity.website))}" target="_blank" rel="noopener noreferrer" style="color:#0B0B0B;border-bottom:1px solid #FF1E1E;text-decoration:none;font-size:13px;">${escapeHtml(identity.website)} ↗</a></div>` : ""}
          <div style="display:flex;flex-direction:column;gap:8px;">${buildEditorialLinksHtml(socials, false) || `<span style="font-size:12.5px;opacity:0.65;">Add verified links in Artist DNA.</span>`}</div>
        </div>
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(displayName)} · Contact &amp; Booking</span><span>08 / 08</span></div>
  </section>
</body>
</html>`;
}

function generateReleaseEpkHtml(doc: any): string {
  const identity = (doc.identitySnapshot || {}) as Partial<DocumentIdentityContext>;
  const values = (doc.resolvedValues || {}) as Record<string, string>;
  const artistName = String(identity.releaseArtistName || identity.displayName || "Artist").trim();
  const releaseTitle = String(doc.releaseTitle || identity.releaseTitle || values.title || "Untitled Release").trim();
  const releaseType = String(identity.releaseType || "Release").trim();
  const releaseDate = String(identity.releaseDate || "TBA").trim();
  const genre = String(identity.releaseGenre || identity.sector || "Recording Artist").trim();
  const narrative = String(identity.releaseNarrative || "").trim();
  const coverUrl = identity.releaseCoverUrl && isSafeHttpOrDataImageUrl(identity.releaseCoverUrl) ? identity.releaseCoverUrl : undefined;
  const tracks = Array.isArray(identity.releaseTracks) ? identity.releaseTracks : [];
  const credits = Array.isArray(identity.releaseCredits) ? identity.releaseCredits : [];
  const dspLinks = Array.isArray(identity.releaseDspLinks) ? identity.releaseDspLinks : [];
  const smartLinks = Array.isArray(identity.releaseSmartLinks) ? identity.releaseSmartLinks : [];
  const featured = Array.isArray(identity.releaseFeaturedArtists) ? identity.releaseFeaturedArtists : [];
  const bioShort = String(identity.artistBioShort || identity.bio || "").trim();
  const showWatermark = !doc.approvedAt && !doc.isSelfGenerated && !doc.downloadAllowed;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(artistName)} — ${escapeHtml(releaseTitle)} · Release Press Kit</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" />
  <style>
    @page { size: A4 portrait; margin: 0; @bottom-right { content: counter(page) " / " counter(pages); font-family: 'JetBrains Mono', monospace; font-size: 8px; } }
    * { box-sizing: border-box; }
    body { margin: 0; background: #141414; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .epk-page { width: 210mm; min-height: 297mm; margin: 0 auto 24px; padding: 18mm 16mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; overflow: hidden; }
    .epk-page:last-child { page-break-after: auto; }
    .watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 999; font-family: 'JetBrains Mono', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: rgba(255,30,30,0.16); transform: rotate(-28deg); text-transform: uppercase; }
    .dark { background: #080808; color: #F1EEE7; }
    .dark-alt { background: #0B0B0B; color: #F1EEE7; }
    .paper { background: #F1EEE7; color: #0B0B0B; }
    .serif { font-family: 'Cormorant Garamond', Georgia, serif; }
    .mono { font-family: 'JetBrains Mono', monospace; }
    .kicker { font-family: 'JetBrains Mono', monospace; font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; color: #FF1E1E; margin-bottom: 10px; }
    .folio { display: flex; justify-content: space-between; font-family: 'JetBrains Mono', monospace; font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.65; padding-top: 12px; border-top: 1px solid currentColor; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid rgba(241,238,231,0.16); font-size: 12.5px; }
    th { font-family: 'JetBrains Mono', monospace; font-size: 9.5px; letter-spacing: 0.14em; text-transform: uppercase; color: #FF1E1E; }
    @media print { body { background: #080808; } .epk-page { margin: 0; } }
  </style>
</head>
<body>
  ${showWatermark ? `<div class="watermark">PREVIEW · WATERMARKED</div>` : ""}
  <section class="epk-page dark">
    <div style="display:flex;justify-content:space-between;" class="mono"><span style="font-size:10px;letter-spacing:0.2em;color:#FF1E1E;font-weight:700;">OFFICIAL RELEASE PRESS KIT</span><span style="font-size:9.5px;opacity:0.7;">${escapeHtml(releaseType)} · ${escapeHtml(releaseDate)}</span></div>
    <div style="margin:auto 0;display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:center;">
      <div>
        ${coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(releaseTitle)} cover" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;border:1px solid rgba(241,238,231,0.2);" />` : `<div style="width:100%;aspect-ratio:1/1;background:#121212;border:1px solid rgba(241,238,231,0.2);display:flex;align-items:center;justify-content:center;padding:24px;"><span class="mono" style="font-size:10px;opacity:0.5;">COVER ART PENDING</span></div>`}
      </div>
      <div>
        <div class="mono" style="font-size:10px;letter-spacing:0.16em;opacity:0.75;margin-bottom:10px;">${escapeHtml(artistName)}</div>
        <h1 class="serif" style="font-size:56px;line-height:0.94;font-weight:600;margin:0;">${escapeHtml(releaseTitle)}</h1>
        <div style="height:2px;width:90px;background:#FF1E1E;margin:20px 0;"></div>
        <div style="font-size:12.5px;opacity:0.8;">${escapeHtml(genre)}${featured.length ? ` · feat. ${escapeHtml(featured.join(", "))}` : ""}</div>
        <div style="font-size:12.5px;opacity:0.65;margin-top:6px;">Release Date: ${escapeHtml(releaseDate)}</div>
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(artistName)} — ${escapeHtml(releaseTitle)}</span><span>01 / 04</span></div>
  </section>

  <section class="epk-page paper">
    <div>
      <div class="kicker">01 · Release Fact Sheet &amp; Story</div>
      <div style="display:grid;grid-template-columns:1.25fr 0.75fr;gap:32px;margin-top:20px;">
        <div>
          <h2 class="serif" style="font-size:40px;line-height:1.05;margin:0 0 18px;">About This Release</h2>
          <p style="font-size:14.5px;line-height:1.8;margin:0;">${formatMultilineHtml(narrative || "Add a song story or release description on the canonical release record to enrich this press sheet automatically.")}</p>
        </div>
        <dl style="margin:0;border-top:1px solid rgba(11,11,11,0.2);">
          ${[
            ["Title", releaseTitle],
            ["Primary Artist", artistName],
            ["Format", releaseType],
            ["Release Date", releaseDate],
            ["Genre", genre],
            ["ISRC", identity.releaseIsrc || "Pending"],
            ["Tracks", String(tracks.length || 0)],
          ]
            .map(
              ([k, v]) => `<div style="padding:10px 0;border-bottom:1px solid rgba(11,11,11,0.16);"><dt class="mono" style="font-size:9px;letter-spacing:0.14em;color:#FF1E1E;">${escapeHtml(k)}</dt><dd style="margin:3px 0 0;font-size:13px;font-weight:600;">${escapeHtml(v)}</dd></div>`
            )
            .join("")}
        </dl>
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(releaseTitle)} · Fact Sheet</span><span>02 / 04</span></div>
  </section>

  <section class="epk-page dark-alt">
    <div>
      <div class="kicker">02 · Tracklist, Credits &amp; Official Links</div>
      <h2 class="serif" style="font-size:44px;margin:0 0 22px;">Tracklist &amp; Credits</h2>
      <table>
        <thead><tr><th style="width:42px;">#</th><th>Title</th><th>Featured</th><th style="text-align:right;">Format / ISRC</th></tr></thead>
        <tbody>
          ${tracks.length > 0
            ? tracks
                .map(
                  (t) => `<tr><td class="mono">${String(t.trackNumber).padStart(2, "0")}</td><td style="font-weight:600;">${escapeHtml(t.title)}</td><td>${escapeHtml(t.featuredArtists?.join(", ") || "—")}</td><td class="mono" style="text-align:right;font-size:11px;">${escapeHtml(t.isrc || t.format || "—")}</td></tr>`
                )
                .join("")
            : `<tr><td colspan="4" style="opacity:0.65;">No track entries recorded for this release yet.</td></tr>`}
        </tbody>
      </table>
      <div style="margin-top:32px;display:grid;grid-template-columns:1fr 1fr;gap:26px;">
        <div>
          <div class="kicker">Verified Credits</div>
          ${credits.length > 0
            ? credits.map((c) => `<div style="padding:7px 0;border-bottom:1px solid rgba(241,238,231,0.12);font-size:12.5px;"><strong>${escapeHtml(c.name)}</strong> — ${escapeHtml(c.role)}</div>`).join("")
            : `<p style="font-size:12.5px;opacity:0.65;margin:0;">No collaborator credits recorded yet. Add confirmed credits directly on the release.</p>`}
        </div>
        <div>
          <div class="kicker">Streaming &amp; Smart Links</div>
          <div style="display:flex;flex-direction:column;gap:8px;">${buildEditorialLinksHtml([...dspLinks, ...smartLinks], true) || `<p style="font-size:12.5px;opacity:0.65;margin:0;">Add official DSP links on the release once live.</p>`}</div>
        </div>
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(releaseTitle)} · Tracklist &amp; Credits</span><span>03 / 04</span></div>
  </section>

  <section class="epk-page paper">
    <div>
      <div class="kicker">03 · About the Artist &amp; Press Desk</div>
      <h2 class="serif" style="font-size:44px;margin:0 0 18px;">${escapeHtml(identity.displayName || artistName)}</h2>
      <p style="font-size:14.5px;line-height:1.8;max-width:600px;margin:0 0 32px;">${formatMultilineHtml(bioShort || "Add your biography in Artist DNA to populate this section automatically.")}</p>
      <div style="border-top:2px solid #FF1E1E;padding-top:18px;">
        <div class="mono" style="font-size:9.5px;letter-spacing:0.14em;color:#FF1E1E;margin-bottom:6px;">MEDIA &amp; BOOKING INQUIRIES</div>
        <div style="font-size:15px;font-weight:600;">${escapeHtml(identity.ownerName || artistName)}</div>
        ${identity.email ? `<div style="font-size:14px;margin-top:4px;"><a href="mailto:${escapeHtml(identity.email)}" style="color:#0B0B0B;border-bottom:1px solid #FF1E1E;text-decoration:none;">${escapeHtml(identity.email)}</a></div>` : ""}
        ${identity.website && sanitizeHref(identity.website) ? `<div style="font-size:13px;margin-top:6px;">${escapeHtml(identity.website)}</div>` : ""}
      </div>
    </div>
    <div class="folio"><span>${escapeHtml(artistName)} — ${escapeHtml(releaseTitle)}</span><span>04 / 04</span></div>
  </section>
</body>
</html>`;
}

export function generateAuthorizedDocumentHtml(doc: any): string {
  const identity = (doc.identitySnapshot || {}) as Partial<DocumentIdentityContext>;
  const values = (doc.resolvedValues || {}) as Record<string, string>;
  const template = (doc.templateSnapshot || {}) as Partial<BusinessDocumentTemplate>;
  const tokens = resolveVisualTokens(template, identity, doc.designFamily);
  const archetype = resolveDocumentArchetype(template.id || doc.templateId, template.documentType);

  if (archetype.id === "artist-epk") {
    return generateArtistEpkHtml(doc);
  }
  if (archetype.id === "artist-release-onesheet") {
    return generateReleaseEpkHtml(doc);
  }

  const accent = tokens.accent;
  const secondary = tokens.secondary;
  const isApproved = Boolean(doc.approvedAt) || doc.downloadAllowed === true;

  const pageSizeCss =
    doc.pageFormat === "Letter"
      ? "letter portrait"
      : doc.pageFormat === "Card"
      ? "89mm 51mm"
      : "A4 portrait";

  const bodyHtml = renderHtmlBodyByArchetype(doc, template, identity, values, accent, secondary);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title || template.name || "Authorized Document")}</title>
  <style>
    @page {
      size: ${pageSizeCss};
      margin: ${doc.pageFormat === "Card" ? "8mm" : "18mm 16mm 20mm 16mm"};
      @bottom-left { content: "${escapeHtml(identity.displayName || "KeedoHub")} · ${escapeHtml(archetype.classificationCode)}"; font-size: 9px; color: #64748b; }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 9px; color: #64748b; }
    }
    * { box-sizing: border-box; }
    body {
      font-family: '${escapeHtml(tokens.bodyFont)}', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      margin: 0;
      padding: 28px;
      color: #111827;
      background: #f3f4f6;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      position: relative;
      max-width: 820px;
      margin: 0 auto;
      background: ${archetype.isDarkTheme ? "#0F1014" : tokens.family.surfaceTint};
      color: ${archetype.isDarkTheme ? "#F8FAFC" : tokens.family.inkColor};
      padding: 40px 44px;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
      border-top: 4px solid ${accent};
    }
    .watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      font-family: monospace;
      font-size: 42px;
      font-weight: 800;
      letter-spacing: 0.25em;
      transform: rotate(-28deg);
      color: rgba(15, 23, 42, 0.08);
    }
    h1, h2, h3 { font-family: '${escapeHtml(tokens.headingFont)}', Georgia, serif; margin: 0; }
    .eyebrow { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: ${accent}; margin-bottom: 6px; }
    .prose { font-size: 13px; line-height: 1.65; margin: 0; }
    .prose-sm { font-size: 12px; line-height: 1.55; margin: 0; }
    .side-kicker { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: ${accent}; margin-bottom: 5px; }
    /* Letterhead */
    .lh-masthead { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
    .lh-brand { display: flex; align-items: center; gap: 14px; }
    .brand-logo { width: 46px; height: 46px; object-fit: contain; border-radius: 6px; }
    .brand-monogram { width: 44px; height: 44px; border-radius: 8px; color: #fff; font-weight: 800; font-size: 16px; display: flex; align-items: center; justify-content: center; }
    .lh-name { font-size: 22px; font-weight: 700; }
    .lh-tagline { font-size: 11px; color: #64748b; margin: 3px 0 0; }
    .lh-contact-rail { text-align: right; font-size: 11px; color: #475569; line-height: 1.5; }
    .lh-rule { height: 2px; background: linear-gradient(90deg, ${accent}, ${secondary}); margin: 18px 0 12px; }
    .lh-meta-row { display: flex; justify-content: space-between; font-family: monospace; font-size: 10px; color: #64748b; margin-bottom: 24px; }
    .lh-letter-body { min-height: 360px; font-size: 13.5px; line-height: 1.7; }
    .salutation { font-weight: 600; margin: 0 0 14px; }
    .letter-copy { margin-bottom: 28px; }
    .signoff-block { margin-top: 32px; page-break-inside: avoid; }
    .lh-footer-line { margin-top: 36px; padding-top: 12px; border-top: 1px solid #cbd5e1; font-size: 10px; text-align: center; color: #64748b; letter-spacing: 0.05em; }
    /* Editorial & Monograph */
    .ed-cover-band { padding-bottom: 18px; margin-bottom: 24px; }
    .ed-title { font-size: 32px; letter-spacing: -0.02em; }
    .ed-deck { font-size: 14px; color: #475569; margin: 8px 0 0; }
    .two-col-editorial { display: grid; grid-template-columns: 1.5fr 1fr; gap: 26px; }
    .sec-h2 { font-size: 15px; margin: 16px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #e2e8f0; }
    .side-box { background: rgba(15, 23, 42, 0.03); border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-bottom: 12px; }
    .drop-cap::first-letter { float: left; font-size: 40px; line-height: 0.85; padding-right: 8px; font-weight: 700; color: ${accent}; }
    /* Commercial Proposal */
    .studio-split-shell { display: grid; grid-template-columns: 28px 1fr; gap: 24px; }
    .studio-accent-rail { color: #fff; border-radius: 4px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 14px 4px; }
    .rail-code, .rail-brand { writing-mode: vertical-rl; transform: rotate(180deg); font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
    .studio-head h1 { font-size: 26px; margin-bottom: 6px; }
    .prepared-for { font-size: 12.5px; color: #475569; margin-bottom: 18px; }
    .two-col-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .clause-card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; background: rgba(255,255,255,0.65); margin-bottom: 10px; page-break-inside: avoid; }
    .clause-card h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: ${accent}; margin-bottom: 6px; font-family: monospace; }
    .commercial-highlight { background: rgba(15, 23, 42, 0.04); padding: 14px 16px; border-radius: 6px; margin: 12px 0 18px; page-break-inside: avoid; }
    /* Financial tables */
    .fin-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 18px; }
    .fin-brand { font-size: 22px; }
    .fin-sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .fin-doc-badge { text-align: right; min-width: 190px; }
    .fin-type { font-size: 18px; font-weight: 800; letter-spacing: 0.08em; margin-bottom: 6px; }
    .fin-meta-kv { display: flex; justify-content: space-between; gap: 16px; font-size: 11px; padding: 2px 0; }
    .fin-meta-kv span { color: #64748b; }
    .party-band { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    .party-box { border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; }
    .party-name { font-weight: 700; font-size: 13px; }
    .ledger-table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 12px; }
    .ledger-table th { background: #0f172a; color: #fff; text-align: left; padding: 8px 10px; font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; }
    .ledger-table td { border-bottom: 1px solid #e2e8f0; padding: 9px 10px; vertical-align: top; }
    .ledger-table tfoot th { background: #f1f5f9; color: #0f172a; }
    .ledger-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .totals-row { display: grid; grid-template-columns: 1.3fr 1fr; gap: 24px; align-items: start; margin-top: 12px; page-break-inside: avoid; }
    .totals-box { border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; }
    .tot-line { display: flex; justify-content: space-between; padding: 8px 12px; font-size: 12px; border-bottom: 1px solid #e2e8f0; }
    .tot-grand { display: flex; justify-content: space-between; padding: 11px 12px; font-size: 14px; font-weight: 800; }
    /* Receipt */
    .paid-stamp { border: 3px solid #059669; color: #059669; font-family: monospace; font-weight: 800; font-size: 14px; padding: 6px 14px; border-radius: 6px; transform: rotate(-6deg); }
    .receipt-amount-band { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; padding: 16px 20px; border-radius: 6px; }
    .receipt-amount { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; }
    /* Legal */
    .prestige-head { text-align: center; padding-bottom: 14px; }
    .prestige-title { font-size: 26px; margin-bottom: 6px; }
    .prestige-meta { font-family: monospace; font-size: 11px; color: #64748b; }
    .double-rule { border-top: 2px solid ${accent}; border-bottom: 1px solid ${secondary}; height: 5px; margin: 12px 0 18px; }
    .legal-preamble { font-size: 13px; line-height: 1.6; margin-bottom: 16px; }
    .legal-clause { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; }
    .legal-clause h3 { font-size: 13px; margin-bottom: 5px; }
    .dual-sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 18px; page-break-inside: avoid; }
    .sign-box { padding-top: 8px; }
    .sig-line { border-bottom: 1px solid #334155; height: 28px; margin-bottom: 6px; }
    .sig-name { font-size: 12px; font-weight: 700; }
    .sig-sub { font-size: 10.5px; color: #64748b; }
    /* Stationery */
    .stationery-cards-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 18px 0 24px; }
    .biz-card { border-radius: 8px; padding: 20px; min-height: 190px; display: flex; flex-direction: column; justify-content: space-between; border: 1px solid #cbd5e1; }
    .card-brand-top { display: flex; align-items: center; gap: 10px; }
    .card-logo-mark { width: 32px; height: 32px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 12px; color: #fff; }
    .card-org { font-weight: 700; font-size: 15px; }
    .card-sector { font-size: 10px; opacity: 0.75; text-transform: uppercase; letter-spacing: 0.08em; }
    .card-tagline { font-size: 11px; opacity: 0.85; line-height: 1.5; }
    .card-dims, .card-dims-light { font-family: monospace; font-size: 9px; opacity: 0.65; }
    .card-holder { font-size: 16px; font-weight: 700; }
    .card-role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
    .card-details { font-size: 11px; line-height: 1.6; color: #334155; }
    .esig-box { background: #fff; border: 1px solid #e2e8f0; padding: 14px 16px; border-radius: 6px; }
    .esig-name { font-weight: 700; font-size: 14px; }
    .esig-role { font-size: 12px; color: #475569; margin: 2px 0 6px; }
    .esig-links { font-size: 11px; color: ${accent}; }
    /* Artist EPK Dark */
    .epk-hero { padding-bottom: 18px; margin-bottom: 20px; }
    .epk-badge { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.16em; }
    .epk-name { font-size: 34px; color: #ffffff; margin: 6px 0; }
    .epk-headline { font-size: 14px; color: #cbd5e1; margin: 0 0 12px; }
    .epk-tags { display: flex; flex-wrap: wrap; gap: 10px; font-family: monospace; font-size: 10px; color: #94a3b8; }
    .epk-cols { display: grid; grid-template-columns: 1.4fr 1fr; gap: 22px; }
    .epk-sec-title { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; margin-bottom: 8px; }
    .epk-prose { font-size: 13px; line-height: 1.65; color: #e2e8f0; margin: 0; }
    .epk-prose-sm { font-size: 11.5px; line-height: 1.55; color: #cbd5e1; margin: 0; }
    .epk-card { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; padding: 12px; margin-bottom: 12px; }
    .swatch-row { display: flex; align-items: center; gap: 8px; }
    .swatch-dot { width: 14px; height: 14px; border-radius: 3px; display: inline-block; border: 1px solid rgba(255,255,255,0.25); }
    /* Press Wire */
    .wire-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px; }
    .wire-kicker { padding: 4px 10px; font-family: monospace; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; }
    .wire-meta { font-family: monospace; font-size: 10.5px; color: #475569; }
    .wire-headline { font-size: 28px; line-height: 1.2; margin-bottom: 10px; }
    .wire-deck { font-size: 15px; color: #334155; font-style: italic; margin: 0 0 18px; }
    .wire-assets { margin-top: 20px; padding: 12px; background: #f8fafc; border-left: 3px solid ${accent}; }
    .wire-footer { margin-top: 24px; text-align: center; font-family: monospace; font-size: 10.5px; color: #64748b; }
    /* Technical Rider */
    .rider-item { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; border-bottom: 1px solid #e2e8f0; font-size: 12.5px; }
    .rider-box { width: 13px; height: 13px; border: 1.5px solid ${accent}; border-radius: 2px; margin-top: 2px; flex-shrink: 0; }
    .doc-footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid ${archetype.isDarkTheme ? "rgba(255,255,255,0.14)" : "#e2e8f0"};
      font-size: 10px;
      font-family: monospace;
      color: ${archetype.isDarkTheme ? "#94a3b8" : "#64748b"};
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    @media print {
      body { background: transparent; padding: 0; }
      .sheet { box-shadow: none; max-width: none; margin: 0; }
    }
  </style>
</head>
<body>
  ${!isApproved ? `<div class="watermark">PREVIEW · WATERMARKED</div>` : ""}
  <main class="sheet">
    ${bodyHtml}
    <footer class="doc-footer">
      <span>${escapeHtml(identity.displayName || "KeedoHub")} · ${escapeHtml(archetype.classificationCode)}</span>
      <span>${isApproved ? `Verified &amp; Approved ${escapeHtml(String(doc.approvedAt || "").slice(0, 10))}` : "Pre-Approval Draft"}</span>
    </footer>
  </main>
</body>
</html>`;
}
