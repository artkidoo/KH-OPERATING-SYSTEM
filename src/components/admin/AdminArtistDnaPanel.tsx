import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Edit3,
  ExternalLink,
  EyeOff,
  Globe,
  History,
  Layers,
  Loader2,
  Lock,
  Music2,
  Palette,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  ArtistDnaCorrectionRequest,
  ArtistVisualIdentitySpec,
  CreativeIdentityRevisionEvent,
  CreativeIdentityStatus,
} from "../../types";
import {
  DirectionSampleCover,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  VisualIdentityDirectionCatalogItem,
} from "../workspace/artworkCatalog";

export interface AdminArtistDnaPanelProps {
  workspaceId: string;
  workspaceName?: string;
  artistDna: Record<string, any> | null;
  canEdit: boolean;
  compact?: boolean;
  pendingStyleApply?: { directionId: string; nonce: number } | null;
  onUpdated?: (updatedDna: Record<string, any>) => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

const IDENTITY_STATUS_LABEL: Record<CreativeIdentityStatus, string> = {
  unassigned: "Not Started",
  draft_internal: "In Development",
  internal_review: "Internal Review",
  pending_artist_approval: "Awaiting Artist Approval",
  changes_requested: "Revision Requested",
  approved: "Approved",
  superseded: "Superseded",
};

const REVISION_EVENT_LABELS: Record<string, string> = {
  created: "Created Draft",
  updated_draft: "Updated Draft",
  brief_submitted: "Artist Submitted 3D Brand Brief",
  submitted_internal_review: "Submitted for Internal Review",
  published: "Published to Artist",
  revision_requested: "Artist Requested Revisions",
  approved: "Approved by Artist",
  superseded: "Archived as Superseded",
};

function isSafeRefUrl(raw: string): boolean {
  const value = String(raw || "").trim();
  if (!value) return false;
  if (/^\/uploads\/[a-zA-Z0-9._\-\/]+$/.test(value) && !value.includes("..")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function parseListLines(input: string, max = 10): string[] {
  return input
    .split(/\n|,|;/)
    .map((line) => line.replace(/^[-•*\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, max);
}

function formatShortDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function parseRuleLines(input: string): string[] {
  return input
    .split(/\n|;/)
    .map((line) => line.replace(/^[-•*\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 8);
}

function joinRuleLines(items?: string[]): string {
  return Array.isArray(items) ? items.join("\n") : "";
}

export const AdminArtistDnaPanel: React.FC<AdminArtistDnaPanelProps> = ({
  workspaceId,
  workspaceName,
  artistDna,
  canEdit,
  compact = false,
  pendingStyleApply,
  onUpdated,
  onNotify,
}) => {
  const [dna, setDna] = useState<Record<string, any> | null>(artistDna);
  const [workspaceContext, setWorkspaceContext] = useState<{
    releasesCount: number;
    releases: Array<{
      id: string;
      title: string;
      releaseType: string;
      releaseDate: string;
      status: string;
      coverUrl?: string;
    }>;
    approvedPhotos: Array<{ id: string; name: string; url: string; category: string }>;
  } | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Core Artist DNA editable fields
  const [stageName, setStageName] = useState("");
  const [artistName, setArtistName] = useState("");
  const [genre, setGenre] = useState("");
  const [secondaryGenresText, setSecondaryGenresText] = useState("");
  const [subgenre, setSubgenre] = useState("");
  const [location, setLocation] = useState("");
  const [goals, setGoals] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [spotify, setSpotify] = useState("");
  const [appleMusic, setAppleMusic] = useState("");
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [youtube, setYoutube] = useState("");
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState("");

  // 3D Personal Brand editable fields (Admin view/refinement — preserved non-destructively)
  const [pbArchetype, setPbArchetype] = useState("");
  const [pbTagline, setPbTagline] = useState("");
  const [pbCoreValues, setPbCoreValues] = useState("");
  const [pbBrandMyth, setPbBrandMyth] = useState("");
  const [pbManifesto, setPbManifesto] = useState("");
  const [pbLivePromise, setPbLivePromise] = useState("");
  const [pbBrandVoice, setPbBrandVoice] = useState("");
  const [pbSonicAesthetic, setPbSonicAesthetic] = useState("");
  const [pbMissionStatement, setPbMissionStatement] = useState("");
  const [pbListenerCommunity, setPbListenerCommunity] = useState("");
  const [pbBrandPromise, setPbBrandPromise] = useState("");
  const [pbPartnerCollabs, setPbPartnerCollabs] = useState("");
  const [showBrandEditFields, setShowBrandEditFields] = useState(false);

  // Admin Creative Identity Studio state
  const [ciReferences, setCiReferences] = useState("");
  const [ciFocusPrompt, setCiFocusPrompt] = useState("");
  const [internalAdminNotes, setInternalAdminNotes] = useState("");
  const [internalRationale, setInternalRationale] = useState("");
  const [draftDirection, setDraftDirection] = useState<ArtistVisualIdentitySpec | null>(null);
  const [ciBusy, setCiBusy] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [showExtendedFields, setShowExtendedFields] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  const loadFullAdminContext = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const res = await api.admin.getWorkspaceArtistDna(workspaceId);
      if (res.artistDNA) {
        setDna(res.artistDNA);
      }
      if (res.workspaceContext) {
        setWorkspaceContext(res.workspaceContext);
      }
    } catch {
      // Fall back gracefully to prop artistDna
    }
  }, [workspaceId]);

  useEffect(() => {
    setDna(artistDna);
  }, [artistDna]);

  useEffect(() => {
    void loadFullAdminContext();
  }, [loadFullAdminContext]);

  const hydrateCreativeIdentityState = useCallback((source: Record<string, any> | null) => {
    const s = source || {};
    const internal = (s.creativeIdentityInternal || {}) as Record<string, any>;
    setInternalAdminNotes(internal.internalAdminNotes || "");
    setInternalRationale(internal.internalRationale || "");
    const activeDraft =
      (internal.draftDirection as ArtistVisualIdentitySpec | undefined) ||
      (s.proposedVisualIdentity as ArtistVisualIdentitySpec | undefined) ||
      (s.visualIdentity as ArtistVisualIdentitySpec | undefined) ||
      null;
    setDraftDirection(activeDraft);
  }, []);

  const hydrateForm = useCallback(
    (source: Record<string, any> | null) => {
      const s = source || {};
      const sl = (s.socialLinks && typeof s.socialLinks === "object" ? s.socialLinks : {}) as Record<string, any>;
      const st = (s.streamingLinks && typeof s.streamingLinks === "object" ? s.streamingLinks : {}) as Record<string, any>;

      setStageName(s.stageName || "");
      setArtistName(s.artistName || s.artistIdentity || workspaceName || "");
      setGenre(s.primaryGenre || s.genre || "");
      const sec = Array.isArray(s.secondaryGenres) ? s.secondaryGenres.slice(0, 2) : [];
      setSecondaryGenresText(sec.join(", "));
      setSubgenre(s.subgenre || s.soundDescription || "");
      setLocation(s.location || "");
      setGoals(s.goals || "");
      setBio(s.bio || s.story || "");
      setWebsite(s.website || "");
      setSpotify(st.spotify || "");
      setAppleMusic(st.appleMusic || "");
      setInstagram(sl.instagram || "");
      setTiktok(sl.tiktok || "");
      setYoutube(sl.youtube || "");
      setPublicEnabled(Boolean(s.publicEnabled));
      setPublicSlug(s.publicSlug || "");

      const pbs = (s.personalBrandSystem && typeof s.personalBrandSystem === "object"
        ? s.personalBrandSystem
        : {}) as Record<string, any>;
      setPbArchetype(pbs.humanBeing?.archetype || "");
      setPbTagline(pbs.humanBeing?.tagline || s.tagline || "");
      setPbCoreValues(pbs.humanBeing?.coreValues || "");
      setPbBrandMyth(pbs.humanBeing?.brandMyth || "");
      setPbManifesto(pbs.artist?.manifesto || "");
      setPbLivePromise(pbs.artist?.livePromise || "");
      setPbBrandVoice(pbs.artist?.brandVoice || s.voiceAndLanguage || "");
      setPbSonicAesthetic(pbs.artist?.sonicAesthetic || s.soundDescription || "");
      setPbMissionStatement(pbs.citizen?.missionStatement || "");
      setPbListenerCommunity(pbs.citizen?.listenerCommunity || "");
      setPbBrandPromise(pbs.citizen?.brandPromise || "");
      setPbPartnerCollabs(pbs.citizen?.partnerCollabs || "");
    },
    [workspaceName]
  );

  useEffect(() => {
    if (!editing) hydrateForm(dna);
    hydrateCreativeIdentityState(dna);
  }, [dna, editing, hydrateForm, hydrateCreativeIdentityState]);

  const summary = useMemo(() => {
    const s = dna || {};
    const sl = (s.socialLinks && typeof s.socialLinks === "object" ? s.socialLinks : {}) as Record<string, any>;
    const st = (s.streamingLinks && typeof s.streamingLinks === "object" ? s.streamingLinks : {}) as Record<string, any>;
    const activeLinks = [
      s.website ? { label: "Website", val: s.website } : null,
      st.spotify ? { label: "Spotify", val: st.spotify } : null,
      st.appleMusic ? { label: "Apple Music", val: st.appleMusic } : null,
      sl.instagram ? { label: "Instagram", val: sl.instagram } : null,
      sl.tiktok ? { label: "TikTok", val: sl.tiktok } : null,
      sl.youtube ? { label: "YouTube", val: sl.youtube } : null,
    ].filter(Boolean) as Array<{ label: string; val: string }>;

    const populatedCount = [
      s.stageName || s.artistName || s.artistIdentity,
      s.primaryGenre || s.genre,
      s.location,
      s.pressPhotoUrl || s.logoUrl,
      s.bio || s.story,
    ].filter(Boolean).length;

    const ciStatus: CreativeIdentityStatus =
      s.creativeIdentityStatus ||
      (s.visualIdentity?.status === "approved"
        ? "approved"
        : s.proposedVisualIdentity
        ? "pending_artist_approval"
        : s.creativeIdentityInternal?.draftDirection
        ? "draft_internal"
        : "unassigned");

    const corrections: ArtistDnaCorrectionRequest[] = Array.isArray(s.factualCorrectionRequests)
      ? s.factualCorrectionRequests
      : [];

    const versionHistory: ArtistVisualIdentitySpec[] = Array.isArray(s.creativeIdentityHistory)
      ? s.creativeIdentityHistory
      : [];
    const revisionHistory: CreativeIdentityRevisionEvent[] = Array.isArray(
      s.creativeIdentityRevisionHistory
    )
      ? s.creativeIdentityRevisionHistory
      : [];

    const pbs = (s.personalBrandSystem && typeof s.personalBrandSystem === "object"
      ? s.personalBrandSystem
      : {}) as Record<string, any>;
    const seedColors = (s.preferredColours && typeof s.preferredColours === "object"
      ? s.preferredColours
      : {}) as Record<string, string>;
    const seedType = (s.typographyPreferences && typeof s.typographyPreferences === "object"
      ? s.typographyPreferences
      : {}) as Record<string, string>;

    const hasPersonalBrand = Boolean(
      pbs.humanBeing?.archetype ||
        pbs.humanBeing?.tagline ||
        pbs.humanBeing?.coreValues ||
        pbs.humanBeing?.brandMyth ||
        pbs.artist?.manifesto ||
        pbs.artist?.livePromise ||
        pbs.artist?.brandVoice ||
        pbs.artist?.sonicAesthetic ||
        pbs.citizen?.missionStatement ||
        pbs.citizen?.listenerCommunity ||
        pbs.citizen?.brandPromise ||
        pbs.citizen?.partnerCollabs
    );

    return {
      s,
      activeLinks,
      completeness: Math.round((populatedCount / 5) * 100),
      ciStatus,
      corrections,
      versionHistory,
      revisionHistory,
      personalBrand: pbs,
      seedColors,
      seedType,
      hasPersonalBrand,
      brandBriefPendingReview: Boolean(s.brandBriefPendingReview),
      brandBriefSubmittedAt: s.brandBriefSubmittedAt || "",
      brandBriefNote: s.brandBriefNote || "",
    };
  }, [dna]);

  const handleSaveDna = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const prev = dna || {};
      const secGenres = secondaryGenresText
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean)
        .slice(0, 2);

      const payload: Record<string, any> = {
        stageName: stageName.trim(),
        artistName: artistName.trim(),
        artistIdentity: artistName.trim() || stageName.trim(),
        genre: genre.trim(),
        primaryGenre: genre.trim(),
        secondaryGenres: secGenres,
        subgenres: secGenres,
        subgenre: subgenre.trim(),
        soundDescription: subgenre.trim(),
        location: location.trim(),
        goals: goals.trim(),
        bio: bio.trim(),
        story: bio.trim(),
        website: website.trim(),
        socialLinks: {
          ...(prev.socialLinks || {}),
          instagram: instagram.trim(),
          tiktok: tiktok.trim(),
          youtube: youtube.trim(),
        },
        streamingLinks: {
          ...(prev.streamingLinks || {}),
          spotify: spotify.trim(),
          appleMusic: appleMusic.trim(),
        },
        publicEnabled,
        publicSlug: publicSlug.trim(),
        personalBrandSystem: {
          ...(prev.personalBrandSystem || {}),
          humanBeing: {
            ...(prev.personalBrandSystem?.humanBeing || {}),
            archetype: pbArchetype.trim(),
            tagline: pbTagline.trim(),
            coreValues: pbCoreValues.trim(),
            brandMyth: pbBrandMyth.trim(),
          },
          artist: {
            ...(prev.personalBrandSystem?.artist || {}),
            manifesto: pbManifesto.trim(),
            livePromise: pbLivePromise.trim(),
            brandVoice: pbBrandVoice.trim(),
            sonicAesthetic: pbSonicAesthetic.trim(),
          },
          citizen: {
            ...(prev.personalBrandSystem?.citizen || {}),
            missionStatement: pbMissionStatement.trim(),
            listenerCommunity: pbListenerCommunity.trim(),
            brandPromise: pbBrandPromise.trim(),
            partnerCollabs: pbPartnerCollabs.trim(),
          },
        },
      };

      const res = await api.admin.updateWorkspaceArtistDna(workspaceId, payload);
      const updated = res.artistDNA || payload;
      setDna(updated);
      setEditing(false);
      setStatusMsg("Artist DNA factual record updated and audited.");
      onUpdated?.(updated);
      onNotify?.("Artist DNA updated across workspace and showcase.", "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to update Artist DNA";
      setError(msg);
      onNotify?.(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateProposal = async () => {
    if (!canEdit) return;
    setCiBusy(true);
    setError(null);
    try {
      const res = await api.admin.creativeIdentity.generateProposal(workspaceId, {
        references: ciReferences.trim() || undefined,
        focusPrompt: ciFocusPrompt.trim() || undefined,
      });
      setDraftDirection(res.visualIdentity);
      if (res.artistDNA) {
        setDna(res.artistDNA);
        onUpdated?.(res.artistDNA);
      }
      setStatusMsg(
        "Generated Creative Identity draft (kept strictly internal until you publish it to the artist)."
      );
      onNotify?.("Creative Identity AI proposal drafted internally.", "success");
    } catch (err: any) {
      const msg = err?.message || "Could not generate Creative Identity proposal";
      setError(msg);
      onNotify?.(msg, "error");
    } finally {
      setCiBusy(false);
    }
  };

  const handleSaveInternalDraft = async (nextStatus: "draft_internal" | "internal_review" = "draft_internal") => {
    if (!canEdit) return;
    setCiBusy(true);
    setError(null);
    try {
      const res = await api.admin.creativeIdentity.saveInternalDraft(workspaceId, {
        internalAdminNotes,
        internalRationale,
        draftDirection: draftDirection || undefined,
        status: nextStatus,
      });
      if (res.artistDNA) {
        setDna(res.artistDNA);
        onUpdated?.(res.artistDNA);
      }
      const msg =
        nextStatus === "internal_review"
          ? "Moved Creative Identity draft to Internal Review (hidden from artist)."
          : "Saved private Admin notes & internal Creative Identity draft.";
      setStatusMsg(msg);
      onNotify?.(
        nextStatus === "internal_review"
          ? "Creative Identity marked for Internal Review."
          : "Saved internal Creative Identity draft.",
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Failed to save internal draft";
      setError(msg);
      onNotify?.(msg, "error");
    } finally {
      setCiBusy(false);
    }
  };

  const handlePublishToArtist = async () => {
    if (!canEdit || !draftDirection) {
      onNotify?.("Draft or generate a Creative Identity direction before publishing.", "error");
      return;
    }
    setCiBusy(true);
    setError(null);
    try {
      const res = await api.admin.creativeIdentity.publishProposal(workspaceId, {
        direction: draftDirection,
        internalAdminNotes,
      });
      if (res.artistDNA) {
        setDna(res.artistDNA);
        onUpdated?.(res.artistDNA);
      }
      setStatusMsg(
        "Creative Identity proposal published to artist for approval (internal notes stripped)."
      );
      onNotify?.("Published Creative Identity proposal to artist.", "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to publish Creative Identity proposal";
      setError(msg);
      onNotify?.(msg, "error");
    } finally {
      setCiBusy(false);
    }
  };

  const handleResolveCorrection = async (
    requestId: string,
    status: "applied" | "dismissed"
  ) => {
    if (!canEdit) return;
    setResolvingId(requestId);
    try {
      const res = await api.admin.creativeIdentity.resolveCorrection(workspaceId, requestId, {
        status,
        applyValue: status === "applied",
      });
      if (res.artistDNA) {
        setDna(res.artistDNA);
        onUpdated?.(res.artistDNA);
      }
      onNotify?.(
        status === "applied"
          ? "Factual correction applied to Artist DNA."
          : "Correction request dismissed.",
        "success"
      );
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to resolve correction request", "error");
    } finally {
      setResolvingId(null);
    }
  };

  const handleLoadArtistSeedIntoDraft = () => {
    if (!canEdit) return;
    const pc = summary.seedColors || {};
    const tp = summary.seedType || {};
    const pbs = summary.personalBrand || {};
    const artistTitle = summary.s.stageName || summary.s.artistName || workspaceName || "Artist";
    const seedPalette = {
      primary: pc.primary || draftDirection?.colorPalette?.primary || "#171717",
      secondary: pc.secondary || draftDirection?.colorPalette?.secondary || "#262626",
      accent: pc.accent || draftDirection?.colorPalette?.accent || "#FF1E1E",
      canvas: pc.canvas || draftDirection?.colorPalette?.canvas || "#F1EEE7",
      ink: pc.ink || draftDirection?.colorPalette?.ink || "#080808",
    };
    const nextHeading = tp.heading || draftDirection?.typographyDirection?.headingFont || "Space Grotesk";
    const nextBody = tp.body || draftDirection?.typographyDirection?.bodyFont || "Plus Jakarta Sans";
    const nextMood =
      pbs.humanBeing?.archetype ||
      pbs.artist?.sonicAesthetic ||
      draftDirection?.visualMood ||
      `${summary.s.primaryGenre || summary.s.genre || "Contemporary"} Editorial Identity`;
    const nextSummary =
      draftDirection?.directionSummary ||
      [pbs.artist?.manifesto, pbs.artist?.livePromise, pbs.citizen?.missionStatement]
        .filter(Boolean)
        .join(" ")
        .slice(0, 320) ||
      `${artistTitle} visual identity grounded in Artist DNA and 3D Brand Pillars.`;

    setDraftDirection((prev) => ({
      id: prev?.id || `vi-seed-${Date.now()}`,
      status: "proposed",
      versionNumber: prev?.versionNumber || (summary.s.visualIdentity?.versionNumber || 0) + 1,
      visualDirectionId:
        prev?.visualDirectionId || pbs.artist?.visualDirectionId || undefined,
      directionName:
        prev?.directionName ||
        (pbs.humanBeing?.archetype ? `${artistTitle} · ${pbs.humanBeing.archetype}` : `${artistTitle} Visual Direction`),
      directionSummary: nextSummary,
      visualMood: nextMood,
      themeMode: prev?.themeMode || "dark",
      colorPalette: seedPalette,
      typographyDirection: {
        headingFont: nextHeading,
        bodyFont: nextBody,
        mood: prev?.typographyDirection?.mood || nextMood,
        treatmentNotes:
          tp.notes ||
          prev?.typographyDirection?.treatmentNotes ||
          "Clean architectural display hierarchy balanced with readable editorial body typography.",
      },
      imageryRules:
        prev?.imageryRules && prev.imageryRules.length > 0
          ? prev.imageryRules
          : [
              pbs.artist?.sonicAesthetic || "Match artwork atmosphere to the artist's core sound and stage identity.",
              "Maintain strong subject contrast and generous editorial breathing room.",
            ],
      compositionRules:
        prev?.compositionRules && prev.compositionRules.length > 0
          ? prev.compositionRules
          : ["Keep title and artist lockups legible at thumbnail sizes."],
      avoidRules:
        prev?.avoidRules && prev.avoidRules.length > 0
          ? prev.avoidRules
          : ["Avoid generic stock collages or clashing uncalibrated neon colors."],
      photographyTreatment: prev?.photographyTreatment || "Natural key light with cohesive palette toning.",
      graphicElements: prev?.graphicElements || ["Crisp hairline borders", "Structured registration metadata"],
      preferredVisualFamilies: prev?.preferredVisualFamilies || ["Editorial Portrait", "Minimalist Graphic Cover"],
      genreCulturalInfluences: prev?.genreCulturalInfluences || [
        summary.s.primaryGenre || summary.s.genre || "Independent Music",
      ],
      consistencyRules: prev?.consistencyRules || [
        "Carry the 60-30-10 color balance across cover art, EPK, and motion kits.",
      ],
      referenceArtworkUrls: prev?.referenceArtworkUrls || [],
      groundedSignalsUsed: [
        "Artist 3D Brand Pillars (Human · Artist · Citizen)",
        "Artist DNA Seed Palette & Typography",
      ],
      generatedAt: prev?.generatedAt || new Date().toISOString(),
    }));
    setStatusMsg("Synced Artist Seed Palette, Typography & 3D Brand cues into the Creative Identity draft. Save or Publish when ready.");
    onNotify?.("Loaded Artist Seed & 3D Brand into draft.", "success");
  };

  const applyIllustratedStyleToDraft = useCallback(
    (dir: VisualIdentityDirectionCatalogItem, syncPaletteAndRules = true) => {
      if (!canEdit) return;
      const pc = summary.seedColors || {};
      const tp = summary.seedType || {};
      const pbs = summary.personalBrand || {};
      const artistTitle = summary.s.stageName || summary.s.artistName || workspaceName || "Artist";
      const isLightPreset =
        dir.id === "editorial-panorama-line-art" || dir.id === "hand-inked-underground";
      const s3Hex = (dir.swatchHexes[3] || "").replace("#", "");
      const s3Lum =
        s3Hex.length === 6
          ? (0.2126 * parseInt(s3Hex.slice(0, 2), 16) +
              0.7152 * parseInt(s3Hex.slice(2, 4), 16) +
              0.0722 * parseInt(s3Hex.slice(4, 6), 16)) /
            255
          : 0;
      const styleFonts =
        dir.typographyPairing === "classic_serif"
          ? { headingFont: "Playfair Display", bodyFont: "Lora" }
          : dir.typographyPairing === "comic_display"
          ? { headingFont: "Bricolage Grotesque", bodyFont: "Plus Jakarta Sans" }
          : dir.typographyPairing === "mono_street"
          ? { headingFont: "Oswald", bodyFont: "DM Sans" }
          : { headingFont: "Space Grotesk", bodyFont: "Plus Jakarta Sans" };

      setDraftDirection((prev) => {
        const basePalette = prev?.colorPalette || {
          primary: pc.primary || "#171717",
          secondary: pc.secondary || "#262626",
          accent: pc.accent || "#FF1E1E",
          canvas: pc.canvas || "#F1EEE7",
          ink: pc.ink || "#080808",
        };
        const stylePalette = isLightPreset
          ? {
              primary: dir.swatchHexes[1] || basePalette.primary,
              secondary: dir.swatchHexes[2] || basePalette.secondary,
              accent: dir.swatchHexes[3] || basePalette.accent,
              canvas: dir.swatchHexes[0] || "#F8FAFC",
              ink: "#111827",
            }
          : {
              primary: dir.swatchHexes[0] || basePalette.primary,
              secondary: dir.swatchHexes[2] || basePalette.secondary,
              accent: dir.swatchHexes[1] || basePalette.accent,
              canvas: s3Lum > 0.55 ? dir.swatchHexes[3] : "#F4EFE6",
              ink: "#0B0D12",
            };
        const parsedAvoid = dir.avoidNotes
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 6);

        return {
          id: prev?.id || `vi-style-${Date.now().toString(36)}`,
          status: "proposed",
          versionNumber: prev?.versionNumber || (summary.s.visualIdentity?.versionNumber || 0) + 1,
          visualDirectionId: dir.id,
          directionName:
            prev?.directionName && !prev.directionName.includes("·")
              ? prev.directionName
              : `${artistTitle} · ${dir.name}`,
          directionSummary:
            prev?.directionSummary ||
            `${dir.visualLanguage} Calibrated specifically for ${artistTitle}.`,
          visualMood: syncPaletteAndRules || !prev?.visualMood ? dir.tagline : prev.visualMood,
          themeMode: isLightPreset ? "light" : prev?.themeMode || "dark",
          colorPalette: syncPaletteAndRules ? stylePalette : basePalette,
          typographyDirection:
            syncPaletteAndRules || !prev?.typographyDirection
              ? {
                  headingFont: styleFonts.headingFont,
                  bodyFont: styleFonts.bodyFont,
                  mood: dir.typographyPairing,
                  treatmentNotes:
                    tp.notes ||
                    `${dir.name} — ${dir.lineworkAndShading}`,
                }
              : prev.typographyDirection,
          imageryRules: syncPaletteAndRules
            ? [dir.visualLanguage, dir.lineworkAndShading]
            : prev?.imageryRules || [dir.visualLanguage],
          compositionRules: prev?.compositionRules?.length
            ? prev.compositionRules
            : ["Anchor the artist silhouette with clear foreground-background depth across press and social frames."],
          avoidRules: syncPaletteAndRules && parsedAvoid.length > 0 ? parsedAvoid : prev?.avoidRules || [],
          photographyTreatment:
            prev?.photographyTreatment ||
            "Harmonize portraits with illustrated ink lighting and palette rim tones.",
          graphicElements: syncPaletteAndRules
            ? [dir.textureNotes, dir.colorStrategy]
            : prev?.graphicElements || [dir.textureNotes],
          preferredVisualFamilies: [dir.familyLabel, dir.name],
          genreCulturalInfluences: prev?.genreCulturalInfluences?.length
            ? prev.genreCulturalInfluences
            : [summary.s.primaryGenre || summary.s.genre || "Independent Music"],
          consistencyRules: prev?.consistencyRules?.length
            ? prev.consistencyRules
            : ["Carry this illustrated visual language consistently across Artist ID, press visuals, and campaign worlds."],
          referenceArtworkUrls: prev?.referenceArtworkUrls || [],
          groundedSignalsUsed: [
            `Illustrated Visual Direction: ${dir.name}`,
            "Artist DNA & 3D Brand System",
          ],
          generatedAt: prev?.generatedAt || new Date().toISOString(),
        };
      });
      setStatusMsg(`Applied "${dir.name}" to Creative Identity draft. Review, refine notes, Save Draft or Publish to Artist.`);
      onNotify?.(`Applied "${dir.name}" to draft.`, "success");
    },
    [canEdit, onNotify, summary, workspaceName]
  );

  useEffect(() => {
    if (!pendingStyleApply?.directionId) return;
    const match = ILLUSTRATED_IDENTITY_DIRECTIONS.find(
      (d) => d.id === pendingStyleApply.directionId
    );
    if (match) {
      applyIllustratedStyleToDraft(match, true);
    }
  }, [pendingStyleApply?.nonce, pendingStyleApply?.directionId, applyIllustratedStyleToDraft]);

  if (!dna && !editing) {
    return (
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 p-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-[var(--bento-text)]">No Artist DNA record saved yet</p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              This workspace has not completed its Artist DNA profile.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                hydrateForm(null);
                setEditing(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              Initialize Artist DNA
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Header / Role Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--accent-pill-text)]">
            {summary.completeness}% Core Essentials Complete
          </span>
          <span className="border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-0.5 font-mono text-[10px] text-[var(--bento-text)]">
            Identity: {IDENTITY_STATUS_LABEL[summary.ciStatus] || summary.ciStatus}
            {summary.s.visualIdentity?.versionNumber
              ? ` · Active v${summary.s.visualIdentity.versionNumber}`
              : ""}
            {summary.s.proposedVisualIdentity?.versionNumber &&
            summary.ciStatus === "pending_artist_approval"
              ? ` · Proposed v${summary.s.proposedVisualIdentity.versionNumber}`
              : ""}
          </span>
          {summary.s.publicEnabled && summary.s.publicSlug && (
            <a
              href={`/artist/${encodeURIComponent(summary.s.publicSlug)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-500 hover:underline"
            >
              /artist/{summary.s.publicSlug}
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!canEdit ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--bento-subtle)]">
              <Lock className="w-3 h-3" /> Read-only (Support)
            </span>
          ) : !editing ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStatusMsg(null);
                hydrateForm(dna);
                setEditing(true);
              }}
              className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] hover:border-[var(--accent-border)] bg-[var(--bento-card)] text-[11px] font-bold text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              Edit Factual Artist DNA
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] text-[11px] font-semibold text-[var(--bento-muted)] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" /> Cancel
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-400 font-medium">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* Pending Artist 3D Brand Brief Submitted for Admin Studio Approval */}
      {summary.brandBriefPendingReview && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Artist Submitted 3D Brand &amp; Visual Brief for Studio Review</span>
            </div>
            <p className="text-[11px] text-white/85">
              {summary.brandBriefNote
                ? `"${summary.brandBriefNote}"`
                : "Artist updated their Human Being · Artist · Citizen pillars and requested Studio Creative Identity crafting."}
              {summary.brandBriefSubmittedAt
                ? ` · Submitted ${formatShortDate(summary.brandBriefSubmittedAt)}`
                : ""}
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={ciBusy}
                onClick={handleLoadArtistSeedIntoDraft}
                className="rounded-lg border border-amber-400/40 bg-black/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-black/50 cursor-pointer"
              >
                Load Brief to Draft
              </button>
              <button
                type="button"
                disabled={ciBusy}
                onClick={() => void handleGenerateProposal()}
                className="rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {ciBusy ? "Drafting…" : "Generate Studio Proposal"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pending Artist Factual Correction Requests */}
      {summary.corrections.filter((c) => c.status === "pending").length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Artist Factual Correction Requests
          </div>
          {summary.corrections
            .filter((c) => c.status === "pending")
            .map((reqItem) => (
              <div
                key={reqItem.id}
                className="rounded-lg border border-amber-500/25 bg-[var(--bento-bg)] p-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="text-[11px] text-[var(--bento-text)]">
                    <strong className="font-mono">{reqItem.field}:</strong>{" "}
                    <span className="text-emerald-400">{reqItem.requestedValue}</span>
                  </div>
                  {reqItem.note && (
                    <div className="text-[10px] text-[var(--bento-muted)]">{reqItem.note}</div>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={resolvingId === reqItem.id}
                      onClick={() => void handleResolveCorrection(reqItem.id, "applied")}
                      className="rounded-md bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                    >
                      Apply to DNA
                    </button>
                    <button
                      type="button"
                      disabled={resolvingId === reqItem.id}
                      onClick={() => void handleResolveCorrection(reqItem.id, "dismissed")}
                      className="rounded-md border border-[var(--bento-border)] px-2.5 py-1 text-[10px] text-[var(--bento-muted)] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
        </div>
      )}

      {/* Factual Artist DNA Summary or Edit Form */}
      {editing ? (
        <form
          onSubmit={handleSaveDna}
          className="space-y-4 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Artist / Stage Name
              </label>
              <input
                type="text"
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Credit / Project Name
              </label>
              <input
                type="text"
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Primary Genre
              </label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Secondary Genres (max 2, comma-separated)
              </label>
              <input
                type="text"
                value={secondaryGenresText}
                onChange={(e) => setSecondaryGenresText(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Country / City
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Career Goals
              </label>
              <input
                type="text"
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
              Artist Biography
            </label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" value={spotify} onChange={(e) => setSpotify(e.target.value)} placeholder="Spotify URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
            <input type="text" value={appleMusic} onChange={(e) => setAppleMusic(e.target.value)} placeholder="Apple Music URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
            <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
            <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="Instagram" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
            <input type="text" value={tiktok} onChange={(e) => setTiktok(e.target.value)} placeholder="TikTok" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
            <input type="text" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="YouTube URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
          </div>

          <div className="border-t border-[var(--bento-border)] pt-2.5">
            <button
              type="button"
              onClick={() => setShowBrandEditFields((v) => !v)}
              className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] cursor-pointer"
            >
              <span>3D Brand Pillars (Human Being · Artist · Citizen)</span>
              {showBrandEditFields ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
              )}
            </button>
            {showBrandEditFields && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input type="text" value={pbArchetype} onChange={(e) => setPbArchetype(e.target.value)} placeholder="Archetype (e.g. The Storyteller)" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <input type="text" value={pbTagline} onChange={(e) => setPbTagline(e.target.value)} placeholder="Signature Tagline" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <textarea rows={2} value={pbCoreValues} onChange={(e) => setPbCoreValues(e.target.value)} placeholder="Human Being: Core Values & Beliefs" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <textarea rows={2} value={pbBrandMyth} onChange={(e) => setPbBrandMyth(e.target.value)} placeholder="Human Being: Personal Myth / Origin Story" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <textarea rows={2} value={pbManifesto} onChange={(e) => setPbManifesto(e.target.value)} placeholder="Artist: Art Manifesto" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <textarea rows={2} value={pbLivePromise} onChange={(e) => setPbLivePromise(e.target.value)} placeholder="Artist: Live & Release Promise" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <input type="text" value={pbBrandVoice} onChange={(e) => setPbBrandVoice(e.target.value)} placeholder="Artist: Brand Voice & Language" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <input type="text" value={pbSonicAesthetic} onChange={(e) => setPbSonicAesthetic(e.target.value)} placeholder="Artist: Sonic & Stage Aesthetic" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <textarea rows={2} value={pbMissionStatement} onChange={(e) => setPbMissionStatement(e.target.value)} placeholder="Citizen: Mission & Cultural Purpose" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <textarea rows={2} value={pbListenerCommunity} onChange={(e) => setPbListenerCommunity(e.target.value)} placeholder="Citizen: Core Listener Community" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <input type="text" value={pbBrandPromise} onChange={(e) => setPbBrandPromise(e.target.value)} placeholder="Citizen: Brand Promise to Fans" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
                <input type="text" value={pbPartnerCollabs} onChange={(e) => setPbPartnerCollabs(e.target.value)} placeholder="Citizen: Aligned Partners & Collabs" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving…" : "Save Artist DNA"}
            </button>
          </div>
        </form>
      ) : (
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
                <Music2 className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                Artist Profile &amp; Sound
              </p>
              <span className="text-[10px] font-mono text-[var(--bento-subtle)]">
                Likeness Consent: {summary.s.likenessConsentApproved ? "Granted" : "Not Granted"}
              </span>
            </div>
            <div className="flex items-start gap-3">
              {(summary.s.pressPhotoUrl || summary.s.logoUrl) && (
                <img
                  src={summary.s.pressPhotoUrl || summary.s.logoUrl}
                  alt="Artist portrait"
                  className="w-14 h-14 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                />
              )}
              <dl className="grid grid-cols-[90px_1fr] gap-y-1 gap-x-2 text-[11px] flex-1">
                <dt className="text-[var(--bento-subtle)]">Artist</dt>
                <dd className="font-semibold text-[var(--bento-text)]">
                  {summary.s.stageName || summary.s.artistName || "—"}
                </dd>
                <dt className="text-[var(--bento-subtle)]">Genres</dt>
                <dd className="text-[var(--bento-text)]">
                  {[summary.s.primaryGenre || summary.s.genre, ...(summary.s.secondaryGenres || [])]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
                <dt className="text-[var(--bento-subtle)]">Location</dt>
                <dd className="text-[var(--bento-text)]">{summary.s.location || "—"}</dd>
                <dt className="text-[var(--bento-subtle)]">Goals</dt>
                <dd className="text-[var(--bento-text)]">{summary.s.goals || "—"}</dd>
              </dl>
            </div>
            {(summary.s.bio || summary.s.story) && (
              <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed pt-1 border-t border-[var(--bento-border)]/60">
                {summary.s.bio || summary.s.story}
              </p>
            )}
          </div>

          {/* Workspace Context: Releases, Approved Photos & Links */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              Studio Context ({workspaceContext?.releasesCount ?? 0} Releases · {workspaceContext?.approvedPhotos?.length ?? 0} Photos)
            </p>
            {workspaceContext && workspaceContext.releases.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {workspaceContext.releases.slice(0, 4).map((r) => (
                  <span
                    key={r.id}
                    className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-0.5 text-[10px] text-[var(--bento-text)]"
                  >
                    {r.title} ({r.releaseType})
                  </span>
                ))}
              </div>
            )}
            {summary.activeLinks.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {summary.activeLinks.map((lnk) => (
                  <span
                    key={lnk.label}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-0.5 text-[10px] text-[var(--bento-text)]"
                  >
                    <span className="text-[var(--bento-muted)]">{lnk.label}:</span>
                    <span className="truncate max-w-[140px] font-mono">{lnk.val}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--bento-subtle)]">No streaming or social links saved yet.</p>
            )}
          </div>

          {/* Artist-Authored 3D Personal Brand & Visual Seed (Synced from Visual Identity Page) */}
          <div className={`rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/20 p-3.5 space-y-3 ${compact ? "" : "md:col-span-2"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                Artist 3D Brand Identity &amp; Seed Aesthetics (Human · Artist · Citizen)
              </p>
              <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--bento-subtle)]">
                {(() => {
                  const artistPickedDir = ILLUSTRATED_IDENTITY_DIRECTIONS.find(
                    (d) => d.id === summary.personalBrand.artist?.visualDirectionId
                  );
                  return artistPickedDir ? (
                    <span className="text-[var(--accent-pill-text)] font-bold">
                      Style Pick: {artistPickedDir.name} ·
                    </span>
                  ) : null;
                })()}
                <span>
                  Type: {summary.seedType.heading || "Space Grotesk"} / {summary.seedType.body || "Plus Jakarta Sans"}
                </span>
              </div>
            </div>

            {summary.personalBrand.artist?.visualDirectionId && (() => {
              const artistPickedDir = ILLUSTRATED_IDENTITY_DIRECTIONS.find(
                (d) => d.id === summary.personalBrand.artist?.visualDirectionId
              );
              if (!artistPickedDir) return null;
              return (
                <div className="rounded-lg border border-[var(--accent-border)]/40 bg-[var(--bento-bg)] p-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-md overflow-hidden shrink-0 border border-white/10">
                      <DirectionSampleCover
                        directionId={artistPickedDir.id}
                        swatches={artistPickedDir.swatchHexes}
                        directionName={artistPickedDir.name}
                        releaseTitle={summary.s.stageName || summary.s.artistName || "SAMPLE"}
                        artistName="Keedohub"
                        typographyPairing={artistPickedDir.typographyPairing}
                        sampleMode="visual_identity"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent-pill-text)]">
                        Artist Selected Illustrated Identity
                      </p>
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {artistPickedDir.name} · {artistPickedDir.familyLabel}
                      </p>
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => applyIllustratedStyleToDraft(artistPickedDir, true)}
                      className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Apply Style to Draft
                    </button>
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
              <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 space-y-1">
                <div className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  <Compass className="w-3 h-3" /> 01 · Human Being
                </div>
                <div className="font-semibold text-[var(--bento-text)]">
                  {summary.personalBrand.humanBeing?.archetype || "Archetype unset"}
                </div>
                {summary.personalBrand.humanBeing?.tagline && (
                  <p className="text-[11px] italic text-[var(--bento-muted)]">
                    “{summary.personalBrand.humanBeing.tagline}”
                  </p>
                )}
                <p className="text-[10px] text-[var(--bento-subtle)] line-clamp-2">
                  {summary.personalBrand.humanBeing?.coreValues ||
                    summary.personalBrand.humanBeing?.brandMyth ||
                    "No personal values or myth added yet."}
                </p>
              </div>

              <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 space-y-1">
                <div className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  <Music2 className="w-3 h-3" /> 02 · Artist
                </div>
                <div className="font-semibold text-[var(--bento-text)]">
                  {summary.personalBrand.artist?.brandVoice || "Voice & Craft"}
                </div>
                <p className="text-[10px] text-[var(--bento-subtle)] line-clamp-3">
                  {summary.personalBrand.artist?.manifesto ||
                    summary.personalBrand.artist?.sonicAesthetic ||
                    summary.personalBrand.artist?.livePromise ||
                    "No art manifesto or sonic aesthetic saved yet."}
                </p>
              </div>

              <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 space-y-1">
                <div className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  <Users className="w-3 h-3" /> 03 · Citizen
                </div>
                <div className="font-semibold text-[var(--bento-text)] truncate">
                  {summary.personalBrand.citizen?.listenerCommunity || "Listener Community"}
                </div>
                <p className="text-[10px] text-[var(--bento-subtle)] line-clamp-3">
                  {summary.personalBrand.citizen?.missionStatement ||
                    summary.personalBrand.citizen?.brandPromise ||
                    "No cultural mission or fan promise saved yet."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--bento-border)]/60">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)] mr-1">
                  Artist Seed Palette:
                </span>
                {(["primary", "secondary", "accent", "canvas", "ink"] as const).map((k) => {
                  const hex = summary.seedColors?.[k];
                  if (!hex) return null;
                  return (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1 rounded border border-[var(--bento-border)] bg-[var(--bento-bg)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--bento-text)]"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-white/15"
                        style={{ backgroundColor: hex }}
                      />
                      <span>{k}: {hex}</span>
                    </span>
                  );
                })}
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleLoadArtistSeedIntoDraft}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1 text-[10px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-[var(--accent-pill-text)]" />
                  <span>Sync Seed &amp; Type to Draft</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADMIN-CONTROLLED CREATIVE IDENTITY STUDIO */}
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              <Palette className="w-3.5 h-3.5" />
              <span>Admin Creative Identity Studio</span>
            </div>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Craft visual direction as a flexible creative reference, keep private notes strictly internal, and publish a versioned proposal for artist approval.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(summary.versionHistory.length > 0 || summary.revisionHistory.length > 0 || summary.s.visualIdentity) && (
              <button
                type="button"
                onClick={() => setShowHistoryDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer tabular-nums"
              >
                <History className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                <span>
                  History ({summary.versionHistory.length + (summary.s.visualIdentity ? 1 : 0)})
                </span>
              </button>
            )}
            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={ciBusy}
                  onClick={handleLoadArtistSeedIntoDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Sync Seed</span>
                </button>
                <button
                  type="button"
                  disabled={ciBusy}
                  onClick={() => void handleGenerateProposal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {ciBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Generate AI Proposal</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4-Stage Approval & Governance Pipeline Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
          {[
            {
              step: "01",
              label: "Artist DNA & 3D Brief",
              active: summary.ciStatus === "unassigned" || summary.brandBriefPendingReview,
              done: summary.completeness >= 60 || summary.hasPersonalBrand || summary.ciStatus !== "unassigned",
            },
            {
              step: "02",
              label: "Studio Craft & Review",
              active: summary.ciStatus === "draft_internal" || summary.ciStatus === "internal_review",
              done:
                summary.ciStatus === "pending_artist_approval" ||
                summary.ciStatus === "approved" ||
                summary.ciStatus === "changes_requested",
            },
            {
              step: "03",
              label: "Artist Sign-Off Gate",
              active:
                summary.ciStatus === "pending_artist_approval" ||
                summary.ciStatus === "changes_requested",
              done: summary.ciStatus === "approved",
            },
            {
              step: "04",
              label: "Active Synced Live",
              active: summary.ciStatus === "approved",
              done: Boolean(summary.s.visualIdentity?.status === "approved"),
            },
          ].map((stage) => (
            <div
              key={stage.step}
              className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-1.5 ${
                stage.active
                  ? "border-[var(--accent-color)]/60 bg-[var(--accent-light)] text-[var(--bento-text)] font-bold"
                  : stage.done
                  ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300"
                  : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-subtle)]"
              }`}
            >
              <span className="truncate font-mono">
                {stage.step}. {stage.label}
              </span>
              {stage.done && <Check className="w-3 h-3 shrink-0 text-emerald-400" />}
            </div>
          ))}
        </div>

        {/* Active vs Proposal Preservation Notice */}
        {summary.s.visualIdentity?.status === "approved" && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-emerald-500/70 bg-emerald-500/[0.04] px-3 py-2 text-[11px]">
            <span className="text-[var(--bento-text)]">
              <strong className="text-emerald-400 tabular-nums">
                Active v{summary.s.visualIdentity.versionNumber || 1}:
              </strong>{" "}
              {summary.s.visualIdentity.directionName}
              {summary.s.visualIdentity.approvedAt
                ? ` · Approved ${formatShortDate(summary.s.visualIdentity.approvedAt)}`
                : ""}
            </span>
            <span className="text-[10px] font-mono text-[var(--bento-muted)]">
              Protected until a newer proposal is approved
            </span>
          </div>
        )}

        {summary.s.artistIdentityFeedback && (
          <div className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
            <strong>Artist Feedback:</strong> {summary.s.artistIdentityFeedback}
          </div>
        )}

        {canEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={ciReferences}
              onChange={(e) => setCiReferences(e.target.value)}
              placeholder="Visual references (comma-separated)..."
              className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={ciFocusPrompt}
              onChange={(e) => setCiFocusPrompt(e.target.value)}
              placeholder="Creative direction focus notes for AI proposal..."
              className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
            />
          </div>
        )}

        {/* Illustrated Visual Identity Style Picker (15 Canonical Styles) */}
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                Illustrated Visual Identity Style (15 Directions)
              </p>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Assign a signature illustrated &amp; hand-inked aesthetic universe to shape this artist&apos;s Creative Identity and Visual Credential.
              </p>
            </div>
            {draftDirection?.visualDirectionId && (
              <span className="text-[10px] font-mono text-emerald-400">
                Active Style:{" "}
                {ILLUSTRATED_IDENTITY_DIRECTIONS.find((d) => d.id === draftDirection.visualDirectionId)?.name ||
                  draftDirection.visualDirectionId}
              </span>
            )}
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1.5">
            {ILLUSTRATED_IDENTITY_DIRECTIONS.map((dir) => {
              const isSelected = draftDirection?.visualDirectionId === dir.id;
              return (
                <button
                  key={dir.id}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => applyIllustratedStyleToDraft(dir, true)}
                  className={`w-28 shrink-0 rounded-lg border p-1.5 text-left transition-colors cursor-pointer disabled:opacity-60 space-y-1.5 ${
                    isSelected
                      ? "border-[var(--accent-color)] bg-[var(--accent-light)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-white/25"
                  }`}
                >
                  <div className="rounded overflow-hidden">
                    <DirectionSampleCover
                      directionId={dir.id}
                      swatches={dir.swatchHexes}
                      directionName={dir.name}
                      releaseTitle={summary.s.stageName || summary.s.artistName || "SAMPLE"}
                      artistName="Keedohub"
                      typographyPairing={dir.typographyPairing}
                      sampleMode="visual_identity"
                    />
                  </div>
                  <div className="text-[10px] font-bold text-[var(--bento-text)] truncate">
                    {dir.name}
                  </div>
                  <div className="text-[9px] text-[var(--bento-subtle)] truncate">
                    {dir.familyLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {draftDirection ? (
          <div className="space-y-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5">
            {draftDirection.visualDirectionId && (() => {
              const activeDir = ILLUSTRATED_IDENTITY_DIRECTIONS.find(
                (d) => d.id === draftDirection.visualDirectionId
              );
              if (!activeDir) return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--bento-border)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-white/15">
                      <DirectionSampleCover
                        directionId={activeDir.id}
                        swatches={[
                          draftDirection.colorPalette?.primary || activeDir.swatchHexes[0],
                          draftDirection.colorPalette?.accent || activeDir.swatchHexes[1],
                          draftDirection.colorPalette?.secondary || activeDir.swatchHexes[2],
                          draftDirection.colorPalette?.canvas || activeDir.swatchHexes[3],
                        ]}
                        directionName={activeDir.name}
                        releaseTitle={summary.s.stageName || summary.s.artistName || "SAMPLE"}
                        artistName="Keedohub"
                        typographyPairing={activeDir.typographyPairing}
                        sampleMode="visual_identity"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                        Anchored Illustrated Direction · {activeDir.familyLabel}
                      </div>
                      <div className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {activeDir.name}
                      </div>
                      <p className="text-[11px] text-[var(--bento-muted)] line-clamp-1">
                        {activeDir.tagline}
                      </p>
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftDirection((p) => (p ? { ...p, visualDirectionId: undefined } : null))
                      }
                      className="rounded-md border border-[var(--bento-border)] px-2.5 py-1 text-[10px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                    >
                      Clear Style Pin
                    </button>
                  )}
                </div>
              );
            })()}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                  Direction Name
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={draftDirection.directionName}
                  onChange={(e) =>
                    setDraftDirection((p) => (p ? { ...p, directionName: e.target.value } : null))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                  Visual Mood
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={draftDirection.visualMood}
                  onChange={(e) =>
                    setDraftDirection((p) => (p ? { ...p, visualMood: e.target.value } : null))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                Creative Positioning / Direction Summary (Visible to Artist when Published)
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draftDirection.directionSummary}
                onChange={(e) =>
                  setDraftDirection((p) => (p ? { ...p, directionSummary: e.target.value } : null))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)]"
              />
            </div>

            <div className="grid grid-cols-5 gap-2">
              {(["primary", "secondary", "accent", "canvas", "ink"] as const).map((k) => (
                <label
                  key={k}
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={draftDirection.colorPalette[k] || "#FF1E1E"}
                    onChange={(e) =>
                      setDraftDirection((p) =>
                        p
                          ? {
                              ...p,
                              colorPalette: { ...p.colorPalette, [k]: e.target.value },
                            }
                          : null
                      )
                    }
                    className="w-6 h-6 rounded border-0 bg-transparent p-0"
                  />
                  <span className="text-[9px] font-mono uppercase text-[var(--bento-muted)]">{k}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                disabled={!canEdit}
                value={draftDirection.typographyDirection.headingFont}
                onChange={(e) =>
                  setDraftDirection((p) =>
                    p
                      ? {
                          ...p,
                          typographyDirection: {
                            ...p.typographyDirection,
                            headingFont: e.target.value,
                          },
                        }
                      : null
                  )
                }
                placeholder="Display font"
                className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                disabled={!canEdit}
                value={draftDirection.typographyDirection.bodyFont}
                onChange={(e) =>
                  setDraftDirection((p) =>
                    p
                      ? {
                          ...p,
                          typographyDirection: {
                            ...p.typographyDirection,
                            bodyFont: e.target.value,
                          },
                        }
                      : null
                  )
                }
                placeholder="Body font"
                className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <textarea
                rows={2}
                disabled={!canEdit}
                value={joinRuleLines(draftDirection.imageryRules)}
                onChange={(e) =>
                  setDraftDirection((p) =>
                    p ? { ...p, imageryRules: parseRuleLines(e.target.value) } : null
                  )
                }
                placeholder="Imagery rules (one per line)..."
                className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
              />
              <textarea
                rows={2}
                disabled={!canEdit}
                value={joinRuleLines(draftDirection.avoidRules)}
                onChange={(e) =>
                  setDraftDirection((p) =>
                    p ? { ...p, avoidRules: parseRuleLines(e.target.value) } : null
                  )
                }
                placeholder="Styles to avoid (one per line)..."
                className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
              />
            </div>

            {/* Extended Identity Guidelines (Remaining Required Governance Components) */}
            <div className="border-t border-[var(--bento-border)] pt-2.5">
              <button
                type="button"
                onClick={() => setShowExtendedFields((v) => !v)}
                className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] cursor-pointer"
              >
                <span>
                  Extended Identity Guidelines (Photography, Layout, Graphics, Visual Families, References)
                </span>
                {showExtendedFields ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                )}
              </button>

              {showExtendedFields && (
                <div className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Typography Treatment Notes
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draftDirection.typographyDirection.treatmentNotes || ""}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p
                              ? {
                                  ...p,
                                  typographyDirection: {
                                    ...p.typographyDirection,
                                    treatmentNotes: e.target.value,
                                  },
                                }
                              : null
                          )
                        }
                        placeholder="Tight tracking, calm hierarchy, restrained caps..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Photography &amp; Portrait Treatment
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draftDirection.photographyTreatment || ""}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p ? { ...p, photographyTreatment: e.target.value } : null
                          )
                        }
                        placeholder="Natural key light, subtle film grain, editorial framing..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Composition &amp; Layout Rules (one per line)
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={joinRuleLines(draftDirection.compositionRules)}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p ? { ...p, compositionRules: parseRuleLines(e.target.value) } : null
                          )
                        }
                        placeholder="Leave breathing room around portrait..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Graphic Elements &amp; Visual Language (one per line)
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={joinRuleLines(draftDirection.graphicElements)}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p ? { ...p, graphicElements: parseRuleLines(e.target.value) } : null
                          )
                        }
                        placeholder="Thin hairline rules, tonal overlays, minimal stamps..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Preferred Visual Families (comma-separated)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={(draftDirection.preferredVisualFamilies || []).join(", ")}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p
                              ? {
                                  ...p,
                                  preferredVisualFamilies: parseListLines(e.target.value, 8),
                                }
                              : null
                          )
                        }
                        placeholder="editorial photography, graphic poster, collage..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Genre &amp; Cultural Influences (comma-separated)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={(draftDirection.genreCulturalInfluences || []).join(", ")}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p
                              ? {
                                  ...p,
                                  genreCulturalInfluences: parseListLines(e.target.value, 10),
                                }
                              : null
                          )
                        }
                        placeholder="Alt-R&B minimalism, Lagos contemporary art..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Visual Consistency Rules (one per line)
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={joinRuleLines(draftDirection.consistencyRules)}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p ? { ...p, consistencyRules: parseRuleLines(e.target.value) } : null
                          )
                        }
                        placeholder="Use as flexible reference, not a rigid template..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">
                        Approved Reference Artwork URLs (one per line)
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={joinRuleLines(draftDirection.referenceArtworkUrls)}
                        onChange={(e) =>
                          setDraftDirection((p) =>
                            p
                              ? {
                                  ...p,
                                  referenceArtworkUrls: e.target.value
                                    .split(/\n/)
                                    .map((u) => u.trim())
                                    .filter((u) => isSafeRefUrl(u))
                                    .slice(0, 8),
                                }
                              : null
                          )
                        }
                        placeholder="https://... or /uploads/..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] font-mono text-[var(--bento-text)]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[var(--bento-border)] p-4 text-center text-[11px] text-[var(--bento-muted)]">
            Click <strong>Generate AI Proposal</strong> above to synthesize a draft Creative Identity from this artist&apos;s DNA.
          </div>
        )}

        {/* Version & Revision History Drawer */}
        {showHistoryDrawer && (
          <div className="border-t border-[var(--bento-border)] pt-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                Version &amp; Revision History
              </span>
              <span className="text-[10px] text-[var(--bento-subtle)]">
                Archived versions stay pinned to existing release campaigns
              </span>
            </div>

            <div className="divide-y divide-[var(--bento-border)] border border-[var(--bento-border)] rounded-lg bg-[var(--bento-bg)]">
              {summary.s.visualIdentity && (
                <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[var(--bento-text)] tabular-nums">
                      v{summary.s.visualIdentity.versionNumber || 1} —{" "}
                      {summary.s.visualIdentity.directionName}
                    </div>
                    <div className="text-[10px] text-[var(--bento-muted)]">
                      Approved {formatShortDate(summary.s.visualIdentity.approvedAt)}
                      {summary.s.visualIdentity.publishedBy
                        ? ` · Published by ${summary.s.visualIdentity.publishedBy}`
                        : ""}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">Approved</span>
                </div>
              )}
              {summary.versionHistory.map((ver) => (
                <div
                  key={ver.id}
                  className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-[var(--bento-text)] tabular-nums">
                      v{ver.versionNumber || 1} — {ver.directionName}
                    </div>
                    <div className="text-[10px] text-[var(--bento-muted)]">
                      Approved {formatShortDate(ver.approvedAt)}
                      {ver.supersededAt ? ` · Superseded ${formatShortDate(ver.supersededAt)}` : ""}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    Superseded
                  </span>
                </div>
              ))}
              {!summary.s.visualIdentity && summary.versionHistory.length === 0 && (
                <div className="px-3 py-3 text-[11px] text-[var(--bento-subtle)]">
                  No approved versions recorded yet.
                </div>
              )}
            </div>

            {summary.revisionHistory.length > 0 && (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                  Audit Events
                </div>
                {summary.revisionHistory.slice(0, 12).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-[var(--bento-border)]/40 text-[10px]"
                  >
                    <span className="text-[var(--bento-text)]">
                      <strong>{REVISION_EVENT_LABELS[ev.event] || ev.event}</strong>
                      {ev.versionNumber ? ` · v${ev.versionNumber}` : ""}
                      {ev.note ? ` — ${ev.note}` : ""}
                    </span>
                    <span className="text-[var(--bento-subtle)] font-mono">
                      {ev.actorName || ev.actorRole} · {formatShortDate(ev.at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Private Internal Admin Notes (NEVER exposed to Artist or Public routes) */}
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <EyeOff className="w-3.5 h-3.5" />
              Internal Admin Notes — Hidden from Artist &amp; Public Views
            </span>
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          {canEdit ? (
            <>
              <textarea
                rows={2}
                value={internalAdminNotes}
                onChange={(e) => setInternalAdminNotes(e.target.value)}
                placeholder="Private editorial notes, studio production guidance, pricing/tier remarks..."
                className="w-full rounded-lg border border-amber-500/25 bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={internalRationale}
                onChange={(e) => setInternalRationale(e.target.value)}
                placeholder="Internal art-direction rationale (private)..."
                className="w-full rounded-lg border border-amber-500/25 bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
              />
            </>
          ) : (
            <p className="text-[11px] text-[var(--bento-muted)]">
              Private internal notes and rationale are restricted to full Admin roles.
            </p>
          )}
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={ciBusy}
              onClick={() => void handleSaveInternalDraft("draft_internal")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              disabled={ciBusy || !draftDirection}
              onClick={() => void handleSaveInternalDraft("internal_review")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Mark Internal Review</span>
            </button>
            <button
              type="button"
              disabled={ciBusy || !draftDirection}
              onClick={() => void handlePublishToArtist()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Publish Proposal to Artist</span>
            </button>
          </div>
        )}
        {/* Downstream Workspace Sync Telemetry */}
        <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--bento-subtle)]">
          <span className="font-mono uppercase tracking-wider font-semibold text-[var(--bento-muted)]">
            Synced Targets When Approved:
          </span>
          <span className="font-mono text-[var(--bento-text)]">
            Artist ID Card · Visual Identity · Artwork Studio · Campaign Kits · Content Studio · Press EPK
          </span>
        </div>
      </div>
    </div>
  );
};
