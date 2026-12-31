import React, { useState, useEffect, useRef, useCallback } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  User,
  Music2,
  BookOpen,
  Palette,
  Globe,
  Save,
  CheckCircle2,
  Copy,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Loader2,
  Check,
  Camera,
  Award,
  Newspaper,
  Plus,
  Trash2,
  Star,
  Upload,
  ShieldCheck,
  MessageSquare,
  XCircle,
  AlertCircle,
  History,
  RefreshCw,
} from "lucide-react";
import {
  ArtistDNA,
  ArtistDnaCorrectionRequest,
  ArtistPressMention,
  ArtistVisualIdentitySpec,
  Asset,
  CreativeIdentityRevisionEvent,
  CreativeIdentityStatus,
  MusicIntelligenceIdentityView,
  MusicProviderId,
} from "../../types";
import { GenreSelector } from "./GenreSelector";
import {
  ArtistVisualIdentityStudio,
  VisualIdentityPalette,
} from "./ArtistVisualIdentityStudio";

async function compressPressImageFile(
  file: File,
  maxDimension = 1280
): Promise<{ dataUrl: string; width: number; height: number }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  if (typeof Image === "undefined") {
    return { dataUrl: rawDataUrl, width: 1200, height: 1200 };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 1) * scale));
      const h = Math.max(1, Math.round((img.height || 1) * scale));
      try {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl: rawDataUrl, width: w, height: h });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ dataUrl: compressed || rawDataUrl, width: w, height: h });
      } catch {
        resolve({ dataUrl: rawDataUrl, width: w, height: h });
      }
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, width: 1200, height: 1200 });
    img.src = rawDataUrl;
  });
}

const IDENTITY_STATUS_META: Record<
  CreativeIdentityStatus,
  { label: string; badgeClass: string; helper: string }
> = {
  unassigned: {
    label: "Not Started",
    badgeClass: "border-white/15 bg-white/[0.04] text-[var(--bento-muted)]",
    helper:
      "KeedoHub's Creative Department uses your Artist DNA, music releases, and approved photography to develop a tailored Creative Identity for your review.",
  },
  draft_internal: {
    label: "In Development",
    badgeClass: "border-white/15 bg-white/[0.04] text-[var(--bento-muted)]",
    helper:
      "KeedoHub's Creative Department is developing your Creative Identity direction. You will be asked to review and approve it before it becomes active.",
  },
  internal_review: {
    label: "In Development",
    badgeClass: "border-white/15 bg-white/[0.04] text-[var(--bento-muted)]",
    helper:
      "KeedoHub's Creative Department is finalizing your Creative Identity proposal. You will be notified when it is ready for your approval.",
  },
  pending_artist_approval: {
    label: "Awaiting Artist Approval",
    badgeClass: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    helper:
      "KeedoHub Studio published a Creative Identity proposal. Review the visual direction below and approve it or request revisions.",
  },
  changes_requested: {
    label: "Revision Requested",
    badgeClass: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    helper:
      "Your revision feedback has been sent to KeedoHub's Creative Department. Your active approved identity (if any) stays in place until you approve an update.",
  },
  approved: {
    label: "Approved",
    badgeClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    helper:
      "Your approved Creative Identity guides creative production across your workspace as a flexible creative reference.",
  },
  superseded: {
    label: "Superseded",
    badgeClass: "border-white/15 bg-white/[0.04] text-[var(--bento-subtle)]",
    helper: "This archived version remains preserved for historical release campaigns.",
  },
};

function isSafeReferencePreviewUrl(raw?: string): boolean {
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

function formatIdentityDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

type IdentitySection = "profile" | "identity" | "approval";

function resolveDefaultIdentitySection(
  viewMode: "dna" | "identity" | "both",
  defaultSection?: IdentitySection
): IdentitySection {
  if (defaultSection) return defaultSection;
  if (viewMode === "identity") return "identity";
  return "profile";
}

export function ArtistProfileView({
  onNotify,
  viewMode = "both",
  defaultSection,
  onNavigateSection,
  onActiveSectionChange,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  viewMode?: "dna" | "identity" | "both";
  defaultSection?: IdentitySection;
  onNavigateSection?: (sec: string) => void;
  onActiveSectionChange?: (sec: IdentitySection) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { loadArtistDNA, saveArtistDNA } = useWorkspace();
  const [activeSection, setActiveSection] = useState<IdentitySection>(() =>
    resolveDefaultIdentitySection(viewMode, defaultSection)
  );

  useEffect(() => {
    if (defaultSection) {
      setActiveSection(defaultSection);
    } else if (viewMode === "identity") {
      setActiveSection("identity");
    } else if (viewMode === "dna") {
      setActiveSection("profile");
    }
  }, [defaultSection, viewMode]);

  const handleSelectSection = (next: IdentitySection) => {
    setActiveSection(next);
    onActiveSectionChange?.(next);
  };

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Progressive disclosure toggles
  const [showMoreLinks, setShowMoreLinks] = useState(false);
  const [showShowcasePanel, setShowShowcasePanel] = useState(false);
  const [showEpkDetails, setShowEpkDetails] = useState(false);
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);

  // Required Core Fields (5): Stage/Artist Name, Bio, Primary Genre (max 3 total), Country/Location, Profile Photo
  const [stageName, setStageName] = useState("");
  const [artistName, setArtistName] = useState("");
  const [location, setLocation] = useState("");
  const [genre, setGenre] = useState("");
  const [secondaryGenres, setSecondaryGenres] = useState<string[]>([]);
  const [syncGenresToReleases, setSyncGenresToReleases] = useState(true);
  const [subgenre, setSubgenre] = useState("");
  const [pressPhotoUrl, setPressPhotoUrl] = useState("");

  // Artist Biography + Grounded SEO Bio Assistant
  const [bio, setBio] = useState("");
  const [bioTone, setBioTone] = useState<"editorial" | "press" | "warm" | "minimal">("editorial");
  const [bioFocusNotes, setBioFocusNotes] = useState("");
  const [generatingBio, setGeneratingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState<{
    shortBio: string;
    fullBio: string;
    seoDescription: string;
    groundedFactsUsed: string[];
    source: string;
  } | null>(null);
  const [musicIdentities, setMusicIdentities] = useState<MusicIntelligenceIdentityView[]>([]);
  const [matchingIdentities, setMatchingIdentities] = useState(false);
  const [respondingProvider, setRespondingProvider] = useState<MusicProviderId | null>(null);

  // Optional Streaming, Social Links & Career Goals
  const [spotify, setSpotify] = useState("");
  const [appleMusic, setAppleMusic] = useState("");
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [website, setWebsite] = useState("");
  const [youtube, setYoutube] = useState("");
  const [youtubeMusic, setYoutubeMusic] = useState("");
  const [audiomack, setAudiomack] = useState("");
  const [soundcloud, setSoundcloud] = useState("");
  const [twitter, setTwitter] = useState("");
  const [goals, setGoals] = useState("");

  // Public Artist Showcase
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState("");
  const [openToCollaborations, setOpenToCollaborations] = useState(false);

  // EPK Press Details & Highlights (synced to DocumentsHub EPK)
  const [tagline, setTagline] = useState("");
  const [shortBio, setShortBio] = useState("");
  const [bookingContact, setBookingContact] = useState("");
  const [pressEmail, setPressEmail] = useState("");
  const [pressPhone, setPressPhone] = useState("");
  const [highlights, setHighlights] = useState<string[]>([]);
  const [newHighlightInput, setNewHighlightInput] = useState("");
  const [pressCoverage, setPressCoverage] = useState<ArtistPressMention[]>([]);
  const [pressFormOpen, setPressFormOpen] = useState(false);
  const [pressDraft, setPressDraft] = useState({
    publication: "",
    headline: "",
    date: "",
    quote: "",
    url: "",
  });
  const [pressAssets, setPressAssets] = useState<Asset[]>([]);
  const [uploadingPressPhoto, setUploadingPressPhoto] = useState(false);
  const pressFileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin-Managed Creative Identity & Likeness Consent + Factual Corrections
  const [creativeIdentityStatus, setCreativeIdentityStatus] =
    useState<CreativeIdentityStatus>("unassigned");
  const [approvedVisualIdentity, setApprovedVisualIdentity] =
    useState<ArtistVisualIdentitySpec | null>(null);
  const [proposedVisualIdentity, setProposedVisualIdentity] =
    useState<ArtistVisualIdentitySpec | null>(null);
  const [artistIdentityFeedback, setArtistIdentityFeedback] = useState<string>("");
  const [brandBriefPendingReview, setBrandBriefPendingReview] = useState(false);
  const [brandBriefSubmittedAt, setBrandBriefSubmittedAt] = useState<string>("");
  const [submittingBrief, setSubmittingBrief] = useState(false);
  const [likenessConsentApproved, setLikenessConsentApproved] = useState(false);
  const [savingLikeness, setSavingLikeness] = useState(false);
  const [respondingIdentity, setRespondingIdentity] = useState(false);
  const [identityFeedbackDraft, setIdentityFeedbackDraft] = useState("");
  const [showRevisionInput, setShowRevisionInput] = useState(false);
  const [identityHistory, setIdentityHistory] = useState<ArtistVisualIdentitySpec[]>([]);
  const [identityRevisionEvents, setIdentityRevisionEvents] = useState<
    CreativeIdentityRevisionEvent[]
  >([]);
  const [showIdentityHistory, setShowIdentityHistory] = useState(false);

  const [correctionRequests, setCorrectionRequests] = useState<ArtistDnaCorrectionRequest[]>([]);
  const [correctionField, setCorrectionField] = useState("stageName");
  const [correctionValue, setCorrectionValue] = useState("");
  const [correctionNote, setCorrectionNote] = useState("");
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  // Artist Personal Brand System & Seed Palette / Typography (3D Branding + Artist ID Card)
  const [preferredColours, setPreferredColours] = useState<VisualIdentityPalette>({
    primary: "#171717",
    secondary: "#262626",
    accent: "#FF1E1E",
    canvas: "#F1EEE7",
    ink: "#080808",
  });
  const [typographyHeading, setTypographyHeading] = useState("Space Grotesk");
  const [typographyBody, setTypographyBody] = useState("Plus Jakarta Sans");
  const [typographyNotes, setTypographyNotes] = useState("");
  const [personalBrand, setPersonalBrand] = useState({
    humanBeing: {
      archetype: "",
      coreValues: "",
      brandMyth: "",
      tagline: "",
    },
    artist: {
      manifesto: "",
      livePromise: "",
      brandVoice: "",
      sonicAesthetic: "",
      visualDirectionId: "",
    },
    citizen: {
      missionStatement: "",
      listenerCommunity: "",
      brandPromise: "",
      partnerCollabs: "",
    },
  });

  const loadedDnaRef = useRef<ArtistDNA | null>(null);
  const hydratedRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);

  const hydrateFromDna = useCallback(
    (dna: ArtistDNA) => {
      loadedDnaRef.current = dna;
      setArtistName(dna.artistName || dna.artistIdentity || activeWorkspace?.name || "");
      setStageName(dna.stageName || "");
      setBio(dna.bio || dna.story || "");
      setGenre(dna.primaryGenre || dna.genre || activeWorkspace?.genreOrNiche || "");
      const sec = Array.isArray(dna.secondaryGenres)
        ? dna.secondaryGenres
        : Array.isArray(dna.subgenres)
        ? dna.subgenres
        : [];
      setSecondaryGenres(sec.slice(0, 2));
      setSubgenre(dna.subgenre || dna.soundDescription || "");
      setLocation(dna.location || "");
      setGoals(dna.goals || dna.preferences?.primaryGoal || "");
      setWebsite(dna.website || "");

      const sl = dna.socialLinks || {};
      const st = dna.streamingLinks || {};
      setInstagram(sl.instagram || "");
      setTiktok(sl.tiktok || "");
      setTwitter(sl.twitter || "");
      setYoutube(sl.youtube || "");
      setSpotify(st.spotify || "");
      setAppleMusic(st.appleMusic || "");
      setAudiomack(st.audiomack || "");
      setSoundcloud(st.soundcloud || "");
      setYoutubeMusic(st.youtubeMusic || "");

      if (st.audiomack || st.soundcloud || st.youtubeMusic || sl.twitter) {
        setShowMoreLinks(true);
      }

      setPublicEnabled(Boolean(dna.publicEnabled));
      setPublicSlug(dna.publicSlug || "");
      setOpenToCollaborations(Boolean(dna.openToCollaborations));
      if (dna.publicEnabled || dna.openToCollaborations) {
        setShowShowcasePanel(true);
      }

      setTagline(dna.tagline || dna.preferences?.tagline || "");
      setShortBio(dna.shortBio || dna.preferences?.shortBio || "");
      setBookingContact(dna.bookingContact || dna.preferences?.bookingContact || "");
      setPressEmail(dna.pressEmail || dna.preferences?.pressEmail || dna.preferences?.email || "");
      setPressPhone(dna.pressPhone || dna.preferences?.pressPhone || dna.preferences?.phone || "");
      setPressPhotoUrl(
        dna.pressPhotoUrl || dna.preferences?.pressPhotoUrl || dna.preferences?.portraitUrl || dna.logoUrl || ""
      );
      setHighlights(
        Array.isArray(dna.highlights)
          ? dna.highlights
          : Array.isArray(dna.preferences?.highlights)
          ? dna.preferences.highlights
          : []
      );
      setPressCoverage(
        Array.isArray(dna.pressCoverage)
          ? dna.pressCoverage
          : Array.isArray(dna.preferences?.pressCoverage)
          ? dna.preferences.pressCoverage
          : []
      );

      setCreativeIdentityStatus(
        dna.creativeIdentityStatus ||
          (dna.visualIdentity?.status === "approved"
            ? "approved"
            : dna.proposedVisualIdentity
            ? "pending_artist_approval"
            : "unassigned")
      );
      setApprovedVisualIdentity(dna.visualIdentity || null);
      setProposedVisualIdentity(dna.proposedVisualIdentity || null);
      setIdentityHistory(
        Array.isArray(dna.creativeIdentityHistory) ? dna.creativeIdentityHistory : []
      );
      setIdentityRevisionEvents(
        Array.isArray(dna.creativeIdentityRevisionHistory)
          ? dna.creativeIdentityRevisionHistory
          : []
      );
      setArtistIdentityFeedback(dna.artistIdentityFeedback || "");
      setBrandBriefPendingReview(Boolean(dna.brandBriefPendingReview));
      setBrandBriefSubmittedAt(dna.brandBriefSubmittedAt || "");
      setLikenessConsentApproved(Boolean(dna.likenessConsentApproved));
      setCorrectionRequests(Array.isArray(dna.factualCorrectionRequests) ? dna.factualCorrectionRequests : []);

      const pc = dna.preferredColours || {};
      setPreferredColours({
        primary: pc.primary || "#171717",
        secondary: pc.secondary || "#262626",
        accent: pc.accent || "#FF1E1E",
        canvas: pc.canvas || "#F1EEE7",
        ink: pc.ink || "#080808",
      });
      setTypographyHeading(dna.typographyPreferences?.heading || "Space Grotesk");
      setTypographyBody(dna.typographyPreferences?.body || "Plus Jakarta Sans");
      setTypographyNotes(dna.typographyPreferences?.notes || "");
      const pbs = dna.personalBrandSystem || {};
      setPersonalBrand({
        humanBeing: {
          archetype: pbs.humanBeing?.archetype || "",
          coreValues: pbs.humanBeing?.coreValues || "",
          brandMyth: pbs.humanBeing?.brandMyth || "",
          tagline: pbs.humanBeing?.tagline || dna.tagline || dna.preferences?.tagline || "",
        },
        artist: {
          manifesto: pbs.artist?.manifesto || "",
          livePromise: pbs.artist?.livePromise || "",
          brandVoice: pbs.artist?.brandVoice || dna.voiceAndLanguage || "",
          sonicAesthetic:
            pbs.artist?.sonicAesthetic ||
            dna.visualPersonality ||
            dna.soundDescription ||
            "",
          visualDirectionId: pbs.artist?.visualDirectionId || "",
        },
        citizen: {
          missionStatement: pbs.citizen?.missionStatement || "",
          listenerCommunity: pbs.citizen?.listenerCommunity || "",
          brandPromise: pbs.citizen?.brandPromise || "",
          partnerCollabs: pbs.citizen?.partnerCollabs || "",
        },
      });
    },
    [activeWorkspace?.genreOrNiche, activeWorkspace?.name]
  );

  useEffect(() => {
    let mounted = true;
    hydratedRef.current = false;

    const fetchDNA = async () => {
      setIsLoading(true);
      try {
        const dna = await loadArtistDNA();
        if (dna && mounted) {
          hydrateFromDna(dna);
        } else if (mounted) {
          setArtistName(activeWorkspace?.name || "");
          setGenre(activeWorkspace?.genreOrNiche || "");
        }

        if (activeWorkspace?.id && mounted) {
          try {
            const assetsRes = await api.assets.list(activeWorkspace.id, { scope: "non_release" });
            if (mounted && Array.isArray(assetsRes.assets)) {
              const photos = assetsRes.assets.filter((a) => {
                const cat = String(a.category || "").toLowerCase();
                return (
                  ["press", "portrait", "photo", "visual", "image"].some((k) => cat.includes(k)) &&
                  Boolean(a.url)
                );
              });
              setPressAssets(photos);
            }
          } catch {
            // optional press gallery fetch
          }
        }
      } catch {
        // fallback defaults
      } finally {
        if (mounted) {
          setIsLoading(false);
          window.setTimeout(() => {
            hydratedRef.current = true;
          }, 50);
        }
      }
    };

    void fetchDNA();
    if (activeWorkspace?.id) {
      api.musicIntelligence
        .getSummary(activeWorkspace.id)
        .then((res) => setMusicIdentities(res.identities || []))
        .catch(() => {});
    }
    return () => {
      mounted = false;
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [activeWorkspace?.id, hydrateFromDna, loadArtistDNA, activeWorkspace?.genreOrNiche, activeWorkspace?.name]);

  const handleDetectStreamingProfiles = async () => {
    if (!activeWorkspace?.id) return;
    setMatchingIdentities(true);
    try {
      const res = await api.musicIntelligence.matchArtist(activeWorkspace.id, {
        forceRefresh: true,
      });
      setMusicIdentities(res.identities || []);
      if (res.identities.length > 0) {
        onNotify?.("Checked official streaming platforms for matching artist profiles.", "success");
      } else {
        onNotify?.(
          res.notices?.[0]?.message ||
            "No automatic artist profile matches found yet — paste your Spotify, Apple Music, or YouTube URL above.",
          "info"
        );
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to check streaming platforms.", "error");
    } finally {
      setMatchingIdentities(false);
    }
  };

  const handleRespondIdentity = async (
    provider: MusicProviderId,
    action: "confirm" | "flag_mismatch"
  ) => {
    if (!activeWorkspace?.id) return;
    setRespondingProvider(provider);
    try {
      const res = await api.musicIntelligence.respondIdentity(activeWorkspace.id, provider, {
        action,
        reason: action === "flag_mismatch" ? "Flagged wrong artist profile in Artist DNA." : undefined,
      });
      setMusicIdentities((prev) =>
        prev.map((item) => (item.provider === provider ? res.identity : item))
      );
      if (action === "confirm") {
        if (provider === "spotify" && !spotify) setSpotify(res.identity.externalUrl);
        if (provider === "apple_music" && !appleMusic) setAppleMusic(res.identity.externalUrl);
        if (provider === "youtube_music" && !youtubeMusic) setYoutubeMusic(res.identity.externalUrl);
        onNotify?.(`Confirmed ${res.identity.displayName} for EPKs and release verification.`, "success");
      } else {
        onNotify?.("Flagged mismatch — sent to review queue so it won't auto-link.", "info");
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Could not update streaming profile match.", "error");
    } finally {
      setRespondingProvider(null);
    }
  };

  const buildPayload = useCallback((): ArtistDNA => {
    const existing = loadedDnaRef.current || {};
    const cappedSecondary = secondaryGenres.slice(0, 2);

    return {
      ...existing,
      artistName: artistName.trim(),
      stageName: stageName.trim(),
      bio: bio.trim(),
      story: bio.trim() || existing.story || "",
      genre: genre.trim(),
      primaryGenre: genre.trim(),
      secondaryGenres: cappedSecondary,
      subgenres: cappedSecondary,
      subgenre: subgenre.trim() || cappedSecondary.join(", "),
      soundDescription: subgenre.trim() || existing.soundDescription || "",
      location: location.trim(),
      goals: goals.trim(),
      website: website.trim(),
      socialLinks: {
        instagram: instagram.trim(),
        tiktok: tiktok.trim(),
        twitter: twitter.trim(),
        youtube: youtube.trim(),
      },
      streamingLinks: {
        spotify: spotify.trim(),
        appleMusic: appleMusic.trim(),
        audiomack: audiomack.trim(),
        soundcloud: soundcloud.trim(),
        youtubeMusic: youtubeMusic.trim(),
      },
      publicEnabled,
      publicSlug: publicSlug.trim(),
      openToCollaborations,
      tagline: tagline.trim() || undefined,
      shortBio: shortBio.trim() || undefined,
      bookingContact: bookingContact.trim() || undefined,
      pressEmail: pressEmail.trim() || undefined,
      pressPhone: pressPhone.trim() || undefined,
      pressPhotoUrl: pressPhotoUrl.trim() || undefined,
      logoUrl: pressPhotoUrl.trim() || existing.logoUrl || undefined,
      highlights,
      pressCoverage,
      preferredColours,
      typographyPreferences: {
        heading: typographyHeading,
        body: typographyBody,
        notes: typographyNotes,
      },
      personalBrandSystem: personalBrand,
    };
  }, [
    artistName,
    stageName,
    bio,
    genre,
    secondaryGenres,
    subgenre,
    location,
    goals,
    website,
    instagram,
    tiktok,
    twitter,
    youtube,
    spotify,
    appleMusic,
    audiomack,
    soundcloud,
    youtubeMusic,
    publicEnabled,
    publicSlug,
    openToCollaborations,
    tagline,
    shortBio,
    bookingContact,
    pressEmail,
    pressPhone,
    pressPhotoUrl,
    highlights,
    pressCoverage,
    preferredColours,
    typographyHeading,
    typographyBody,
    typographyNotes,
    personalBrand,
  ]);

  const persistDNA = useCallback(
    async (silent: boolean) => {
      if (!activeWorkspace?.id) return;
      if (silent) {
        setSaveStatus("saving");
      } else {
        setIsSaving(true);
      }
      try {
        const payload = buildPayload();
        const saved = await saveArtistDNA({
          ...payload,
          ...(syncGenresToReleases ? { syncGenreToActiveReleases: true } : {}),
        } as ArtistDNA);
        loadedDnaRef.current = saved;
        if (saved?.publicSlug && !publicSlug) {
          setPublicSlug(saved.publicSlug);
        }
        setSaveStatus("saved");
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        if (!silent) {
          onNotify("Artist DNA saved and synced across your workspace.", "success");
        }
      } catch (err: any) {
        setSaveStatus("error");
        if (!silent) {
          onNotify(err?.message || "Failed to save Artist DNA.", "error");
        }
      } finally {
        if (!silent) setIsSaving(false);
      }
    },
    [activeWorkspace?.id, buildPayload, onNotify, publicSlug, saveArtistDNA, syncGenresToReleases]
  );

  useEffect(() => {
    if (!hydratedRef.current || isLoading) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void persistDNA(true);
    }, 1200);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [
    artistName,
    stageName,
    bio,
    genre,
    secondaryGenres,
    subgenre,
    location,
    goals,
    website,
    instagram,
    tiktok,
    twitter,
    youtube,
    spotify,
    appleMusic,
    audiomack,
    soundcloud,
    youtubeMusic,
    publicEnabled,
    publicSlug,
    openToCollaborations,
    tagline,
    shortBio,
    bookingContact,
    pressEmail,
    pressPhone,
    pressPhotoUrl,
    highlights,
    pressCoverage,
    preferredColours,
    typographyHeading,
    typographyBody,
    typographyNotes,
    personalBrand,
    isLoading,
    persistDNA,
  ]);

  // 5 Required Essentials Check
  const requiredSignals = [
    { name: "Artist / Stage Name", filled: Boolean((stageName || artistName).trim()) },
    { name: "Country / Location", filled: Boolean(location.trim()) },
    { name: "Artist Profile Photo", filled: Boolean(pressPhotoUrl.trim()) },
    { name: "Primary Genre", filled: Boolean(genre.trim()) },
    { name: "Artist Biography", filled: Boolean(bio.trim().length >= 20) },
  ];
  const requiredDone = requiredSignals.filter((s) => s.filled).length;
  const completionPct = Math.round((requiredDone / requiredSignals.length) * 100);
  const missingRequired = requiredSignals.filter((s) => !s.filled).map((s) => s.name);

  const resolvedSlug =
    publicSlug.trim() ||
    (stageName || artistName || activeWorkspace?.name || "artist")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/artist/${resolvedSlug}`
      : `/artist/${resolvedSlug}`;

  const copyPublicUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      onNotify("Public Artist Showcase link copied.", "success");
    }
  };

  const handleGenerateSeoBio = async () => {
    if (!activeWorkspace?.id) return;
    setGeneratingBio(true);
    try {
      const res = await api.artistDNA.generateBio(activeWorkspace.id, {
        artistName: (stageName || artistName).trim() || undefined,
        genre: genre.trim() || undefined,
        subgenre: subgenre.trim() || undefined,
        location: location.trim() || undefined,
        currentBio: bio.trim() || undefined,
        goals: goals.trim() || undefined,
        focusNotes: bioFocusNotes.trim() || undefined,
        tone: bioTone,
      });
      setBioDraft({
        shortBio: res.shortBio,
        fullBio: res.fullBio,
        seoDescription: res.seoDescription,
        groundedFactsUsed: res.groundedFactsUsed || [],
        source: res.source,
      });
    } catch (err: any) {
      onNotify(err?.message || "Unable to draft artist bio right now.", "error");
    } finally {
      setGeneratingBio(false);
    }
  };

  const handleToggleLikenessConsent = async (next: boolean) => {
    if (!activeWorkspace?.id) return;
    setSavingLikeness(true);
    try {
      const res = await api.artistDNA.updateLikenessConsent(activeWorkspace.id, next);
      if (res.artistDNA) hydrateFromDna(res.artistDNA);
      await loadArtistDNA();
      onNotify(
        next
          ? "Likeness consent granted for KeedoHub Studio productions."
          : "Likeness consent withdrawn.",
        "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to update likeness consent.", "error");
    } finally {
      setSavingLikeness(false);
    }
  };

  const handleSubmitIdentityBrief = async (note?: string) => {
    if (!activeWorkspace?.id) return;
    setSubmittingBrief(true);
    try {
      await persistDNA(true);
      const res = await api.artistDNA.submitVisualIdentityBrief(activeWorkspace.id, {
        note: note?.trim() || undefined,
      });
      if (res.artistDNA) hydrateFromDna(res.artistDNA);
      await loadArtistDNA();
      onNotify(
        "Your Creative Identity request is queued for KeedoHub Studio review.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit identity brief right now.", "error");
    } finally {
      setSubmittingBrief(false);
    }
  };

  const handleRespondCreativeIdentity = async (
    action: "approve" | "request_changes" | "reject"
  ) => {
    if (!activeWorkspace?.id) return;
    const feedback = identityFeedbackDraft.trim();
    if ((action === "request_changes" || action === "reject") && !feedback) {
      onNotify("Add feedback notes explaining what should be changed.", "error");
      return;
    }
    setRespondingIdentity(true);
    try {
      const res = await api.artistDNA.respondCreativeIdentity(activeWorkspace.id, {
        action,
        feedback: feedback || undefined,
        likenessConsentApproved,
      });
      if (res.artistDNA) hydrateFromDna(res.artistDNA);
      await loadArtistDNA();
      setIdentityFeedbackDraft("");
      setShowRevisionInput(false);
      onNotify(
        action === "approve"
          ? "Creative Identity approved and active across your workspace."
          : action === "request_changes"
          ? "Revision feedback sent to KeedoHub Studio."
          : "Creative Identity proposal declined.",
        action === "reject" ? "info" : "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not submit Creative Identity response.", "error");
    } finally {
      setRespondingIdentity(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !correctionValue.trim()) {
      onNotify("Enter the corrected value you are requesting.", "error");
      return;
    }
    setSubmittingCorrection(true);
    try {
      const currentMap: Record<string, string> = {
        stageName: stageName || artistName,
        location,
        primaryGenre: genre,
        bio,
        goals,
      };
      const res = await api.artistDNA.submitCorrectionRequest(activeWorkspace.id, {
        field: correctionField,
        currentValue: currentMap[correctionField] || undefined,
        requestedValue: correctionValue.trim(),
        note: correctionNote.trim() || undefined,
      });
      if (res.artistDNA) hydrateFromDna(res.artistDNA);
      setCorrectionValue("");
      setCorrectionNote("");
      setShowCorrectionForm(false);
      onNotify("Factual correction request sent to KeedoHub Studio.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to send factual correction request.", "error");
    } finally {
      setSubmittingCorrection(false);
    }
  };

  const activeDisplayIdentity = proposedVisualIdentity || approvedVisualIdentity;
  const statusMeta = IDENTITY_STATUS_META[creativeIdentityStatus] || IDENTITY_STATUS_META.unassigned;
  const hasPendingProposal = Boolean(
    proposedVisualIdentity && creativeIdentityStatus === "pending_artist_approval"
  );
  const safeReferenceUrls = Array.isArray(activeDisplayIdentity?.referenceArtworkUrls)
    ? activeDisplayIdentity!.referenceArtworkUrls!.filter((u) => isSafeReferencePreviewUrl(u))
    : [];

  const showDnaSections = activeSection === "profile";
  const showIdentitySection = activeSection === "identity" || activeSection === "approval";

  const identitySections: {
    id: IdentitySection;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    attention?: boolean;
  }[] = [
    {
      id: "profile",
      label: "Artist Profile",
      subtitle: "Who you are (DNA)",
      icon: <User className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: "identity",
      label: "Creative Identity",
      subtitle: "Visual direction",
      icon: <Palette className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: "approval",
      label: "Approval",
      subtitle: statusMeta.label,
      icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
      attention: hasPendingProposal,
    },
  ];

  return (
    <div className="workspace-page space-y-6 mx-auto max-w-6xl">
      {/* Unified Artist Profile & Creative Identity Header + 3-Section Switcher */}
      <header className="bento-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              Artist Profile &amp; Creative Identity
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight truncate">
              {stageName.trim() || artistName.trim() || "Your Artist Profile"}
            </h1>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              Manage your Artist DNA and approve Creative Dept visual direction.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
              {saveStatus === "saving"
                ? "Autosaving..."
                : saveStatus === "saved" && lastSavedAt
                ? `Saved ${lastSavedAt}`
                : saveStatus === "error"
                ? "Save paused"
                : "Autosave on"}
            </span>
            {activeSection !== "approval" && (
              <button
                type="button"
                onClick={() => void persistDNA(false)}
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? "Saving..." : "Save Artist DNA"}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Logical Sections inside ONE destination */}
        <div
          role="tablist"
          aria-label="Artist Profile and Creative Identity Sections"
          className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-3 border-t border-[var(--bento-border)]"
        >
          {identitySections.map((tab) => {
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectSection(tab.id)}
                className={`relative flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  isActive
                    ? "bg-theme-accent border-transparent text-white"
                    : "bg-[var(--bento-bg)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)]"
                }`}
              >
                <span className={isActive ? "text-white" : "text-[var(--accent-pill-text)]"}>
                  {tab.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold truncate">{tab.label}</span>
                  <span
                    className={`block text-[10px] truncate ${
                      isActive ? "text-white/80" : "text-[var(--bento-subtle)]"
                    }`}
                  >
                    {tab.subtitle}
                  </span>
                </span>
                {tab.attention && (
                  <span
                    className="inline-block w-2 h-2 rounded-full bg-amber-400 shrink-0"
                    title="Proposal awaiting your approval"
                  />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* SECTION 1: ARTIST PROFILE (FACTUAL ARTIST DNA) */}
      {showDnaSections && (
      <>
      <section className="bento-card p-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--bento-text)]">
            5 Required Artist Essentials
          </span>
          <span className="font-mono font-bold tabular-nums text-[var(--accent-pill-text)]">
            {completionPct}% ({requiredDone}/{requiredSignals.length} complete)
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              completionPct === 100
                ? "bg-emerald-500"
                : completionPct >= 60
                ? "bg-amber-500"
                : "bg-[var(--accent-color)]"
            }`}
            style={{ width: `${completionPct}%` }}
          />
        </div>
        {missingRequired.length > 0 ? (
          <p className="text-[11px] text-[var(--bento-muted)]">
            Missing: {missingRequired.join(" · ")}.
          </p>
        ) : (
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>All 5 Artist DNA essentials complete.</span>
          </p>
        )}
      </section>

      {/* SECTION 1: ARTIST ESSENTIALS & PROFILE PHOTO (REQUIRED) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                1. Artist Essentials &amp; Profile Photograph
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Stage name, location, and official artist portrait.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)] shrink-0">
            Required
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Portrait Upload / Preview */}
          <div className="md:col-span-4 space-y-2.5">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Artist Profile Photograph *
            </label>
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-3">
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-black/40 border border-[var(--bento-border)] flex items-center justify-center relative">
                {pressPhotoUrl ? (
                  <img
                    src={pressPhotoUrl}
                    alt={stageName || artistName || "Artist portrait"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-4 space-y-1.5 text-[var(--bento-subtle)]">
                    <Camera className="w-7 h-7 mx-auto opacity-70" />
                    <p className="text-[11px]">Upload an artist portrait (PNG/JPEG/WebP)</p>
                  </div>
                )}
              </div>

              <input
                ref={pressFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (!files.length || !activeWorkspace?.id) return;
                  setUploadingPressPhoto(true);
                  let uploadedCount = 0;
                  let latestUrl = "";
                  try {
                    for (const file of files.slice(0, 6)) {
                      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) continue;
                      const { dataUrl, width, height } = await compressPressImageFile(file);
                      const created = await api.assets.create(activeWorkspace.id, {
                        name: file.name.replace(/\.[^.]+$/, "") || "Artist Portrait",
                        category: "image",
                        url: dataUrl,
                        size: file.size,
                        mimeType: "image/jpeg",
                        dimensions: `${width}x${height}`,
                        tags: ["epk", "press"],
                      });
                      if (created?.asset) {
                        setPressAssets((prev) => [created.asset, ...prev]);
                        latestUrl = created.asset.url || dataUrl;
                        uploadedCount++;
                      }
                    }
                    if (uploadedCount > 0 && latestUrl) {
                      setPressPhotoUrl(latestUrl);
                      onNotify("Artist profile photograph updated.", "success");
                    }
                  } catch (err: any) {
                    onNotify(err?.message || "Failed to upload artist photo.", "error");
                  } finally {
                    setUploadingPressPhoto(false);
                  }
                }}
              />
              <button
                type="button"
                disabled={uploadingPressPhoto}
                onClick={() => pressFileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-50"
              >
                {uploadingPressPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{pressPhotoUrl ? "Change Profile Photo" : "Upload Profile Photo"}</span>
              </button>
            </div>
          </div>

          {/* Core Identity Fields */}
          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                Artist / Stage Name *
              </label>
              <input
                type="text"
                value={stageName || artistName}
                onChange={(e) => {
                  setStageName(e.target.value);
                  if (!artistName || artistName === stageName) {
                    setArtistName(e.target.value);
                  }
                }}
                placeholder="e.g. Ziko Lomoyen"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                Country / City *
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Nigeria · Lagos / UK · London"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                Credit / Legal Name <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                placeholder="e.g. Samuel Adeyemi"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                Career Goals or Assistance Needed <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="e.g. Debut single rollout, cover art, playlist pitching, press kit setup"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: MUSIC GENRES (REQUIRED — MAX 3) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Music2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                2. Music Genre &amp; Sound
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Select 1 primary genre and up to 2 secondary genres.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)] shrink-0">
            Max 3 Genres
          </span>
        </div>

        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
          <GenreSelector
            primaryGenre={genre}
            onPrimaryGenreChange={setGenre}
            secondaryGenres={secondaryGenres}
            onSecondaryGenresChange={(next) => setSecondaryGenres(next.slice(0, 2))}
            maxTotalGenres={3}
            primaryLabel="Primary Genre *"
            secondaryLabel="Secondary Genres"
          />
          <label className="inline-flex items-center gap-2 text-[11px] text-[var(--bento-muted)] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={syncGenresToReleases}
              onChange={(e) => setSyncGenresToReleases(e.target.checked)}
              className="rounded border-[var(--bento-border)]"
            />
            <span>Sync primary genre default to active releases and opportunity matching</span>
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
            Sonic Character <span className="text-[var(--bento-subtle)] font-normal">(optional short note)</span>
          </label>
          <input
            type="text"
            value={subgenre}
            onChange={(e) => setSubgenre(e.target.value)}
            placeholder="e.g. Warm Afro-Fusion guitars, analog synths, polyrhythmic percussion"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          />
        </div>
      </section>

      {/* SECTION 3: ARTIST BIOGRAPHY & FACTUAL CORRECTIONS (REQUIRED) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                3. Artist Biography
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Factual artist bio for press kits, EPKs, and rollouts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCorrectionForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
          >
            <AlertCircle className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Request Factual Correction</span>
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Short Artist Bio *
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bioTone}
                onChange={(e) => setBioTone(e.target.value as typeof bioTone)}
                aria-label="Bio writing tone"
                className="rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1 text-[11px] text-[var(--bento-text)] cursor-pointer"
              >
                <option value="editorial">Editorial tone</option>
                <option value="press">Press kit tone</option>
                <option value="warm">Warm &amp; personal</option>
                <option value="minimal">Minimal</option>
              </select>
              <button
                type="button"
                disabled={generatingBio}
                onClick={() => void handleGenerateSeoBio()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1 text-[11px] font-bold text-[var(--accent-pill-text)] hover:brightness-110 cursor-pointer disabled:opacity-50"
              >
                {generatingBio ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{generatingBio ? "Drafting Bio..." : "Polish Bio"}</span>
              </button>
            </div>
          </div>

          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Write a concise factual artist bio—your sound, origin, and confirmed milestones."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
          />

          <input
            type="text"
            value={bioFocusNotes}
            onChange={(e) => setBioFocusNotes(e.target.value)}
            placeholder="Optional note to highlight when polishing your bio (e.g. debut EP or acoustic roots)"
            className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-[11px] text-[var(--bento-text)]"
          />

          {bioDraft && (
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bento-elevated)] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  <span className="font-bold text-[var(--bento-text)]">Polished Bio Draft</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBioDraft(null)}
                  className="text-[11px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-xs text-[var(--bento-text)] leading-relaxed">{bioDraft.fullBio}</p>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setBio(bioDraft.fullBio);
                    if (!shortBio.trim()) setShortBio(bioDraft.shortBio);
                    setBioDraft(null);
                    onNotify("Applied polished artist bio.", "success");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Use Full Bio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBio(bioDraft.shortBio);
                    setBioDraft(null);
                    onNotify("Applied short bio.", "success");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                >
                  <span>Use Short Bio</span>
                </button>
              </div>
            </div>
          )}

          {showCorrectionForm && (
            <form
              onSubmit={handleSubmitCorrection}
              className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] p-4 space-y-3"
            >
              <div className="text-xs font-bold text-[var(--bento-text)]">
                Submit Factual Correction Request to KeedoHub Studio
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={correctionField}
                  onChange={(e) => setCorrectionField(e.target.value)}
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                >
                  <option value="stageName">Artist / Stage Name</option>
                  <option value="location">Country / Location</option>
                  <option value="primaryGenre">Primary Genre</option>
                  <option value="bio">Biography Fact</option>
                  <option value="goals">Career Goals</option>
                </select>
                <input
                  type="text"
                  value={correctionValue}
                  onChange={(e) => setCorrectionValue(e.target.value)}
                  placeholder="Exact corrected value *"
                  className="sm:col-span-2 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
              <input
                type="text"
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                placeholder="Context or reason (optional)"
                className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCorrectionForm(false)}
                  className="px-3 py-1.5 text-xs text-[var(--bento-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCorrection}
                  className="rounded-lg bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {submittingCorrection ? "Submitting..." : "Send Correction Request"}
                </button>
              </div>
            </form>
          )}

          {correctionRequests.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                Factual Correction Requests
              </p>
              {correctionRequests.slice(0, 5).map((cr) => (
                <div
                  key={cr.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-[11px]"
                >
                  <span className="text-[var(--bento-text)]">
                    <strong className="font-mono">{cr.field}:</strong> {cr.requestedValue}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-[var(--bento-muted)]">
                    {cr.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: PRIMARY LINKS (SIMPLIFIED — RELEASE LINKS LIVE ON EACH RELEASE) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                4. Artist Links <span className="text-xs font-normal text-[var(--bento-subtle)]">(Optional)</span>
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Primary music and social links. Release links live on each release.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Primary Music Link
            </label>
            <input
              type="url"
              value={spotify || appleMusic || youtubeMusic || audiomack || soundcloud || website}
              onChange={(e) => {
                const v = e.target.value;
                setSpotify(v);
              }}
              placeholder="Spotify, Apple Music, or artist smart link"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Primary Social Link
            </label>
            <input
              type="text"
              value={instagram || tiktok || twitter || youtube}
              onChange={(e) => {
                const v = e.target.value;
                setInstagram(v);
              }}
              placeholder="Instagram, TikTok, X, or YouTube URL"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
        </div>

        {/* Streaming Identity Verification (no personal platform OAuth required) */}
        <div className="pt-3 border-t border-[var(--bento-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--bento-text)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Verified Streaming Identities</span>
              </h3>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Detect and confirm your Spotify, Apple Music, and YouTube profiles without logging into third-party accounts.
              </p>
            </div>
            <button
              type="button"
              disabled={matchingIdentities}
              onClick={() => void handleDetectStreamingProfiles()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-color)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
            >
              {matchingIdentities ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3 text-emerald-400" />
              )}
              <span>{matchingIdentities ? "Detecting..." : "Detect Profiles"}</span>
            </button>
          </div>

          {musicIdentities.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {musicIdentities.map((ident) => {
                const isConfirmed =
                  ident.status === "artist_confirmed" || ident.status === "admin_verified";
                const isRejected = ident.status === "rejected";
                const providerLabel =
                  ident.provider === "spotify"
                    ? "Spotify"
                    : ident.provider === "apple_music"
                    ? "Apple Music"
                    : "YouTube";
                return (
                  <div
                    key={ident.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase font-bold text-[var(--bento-muted)]">
                        {providerLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold uppercase ${
                          isConfirmed
                            ? "bg-emerald-500/15 text-emerald-400"
                            : isRejected
                            ? "bg-rose-500/15 text-rose-400"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {ident.status.replace(/_/g, " ")} · {ident.confidenceScore}%
                      </span>
                    </div>
                    <div className="font-semibold text-[var(--bento-text)] truncate">
                      {ident.displayName}
                    </div>
                    <a
                      href={ident.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-pill-text)] hover:underline truncate max-w-full"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">Open Profile</span>
                    </a>
                    {ident.matchBasis?.length > 0 && (
                      <p className="text-[10px] text-[var(--bento-subtle)] truncate">
                        {ident.matchBasis.join(" · ")}
                      </p>
                    )}
                    {!isConfirmed && !isRejected && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={respondingProvider === ident.provider}
                          onClick={() => void handleRespondIdentity(ident.provider, "confirm")}
                          className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[10px] font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={respondingProvider === ident.provider}
                          onClick={() => void handleRespondIdentity(ident.provider, "flag_mismatch")}
                          className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-1 text-[10px] font-semibold text-[var(--bento-muted)] hover:text-rose-400 cursor-pointer disabled:opacity-50"
                        >
                          Wrong Artist
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Optional Public Artist Showcase */}
        <div className="pt-3 border-t border-[var(--bento-border)] space-y-4">
          <button
            type="button"
            onClick={() => setShowShowcasePanel((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Public Artist Showcase <span className="text-xs font-normal text-[var(--bento-subtle)]">(optional)</span>
              </h3>
              <p className="text-xs text-[var(--bento-muted)] truncate">
                {publicEnabled
                  ? `Live at ${publicUrl}`
                  : "Shareable public artist & press page."}
              </p>
            </div>
            {showShowcasePanel ? (
              <ChevronUp className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
            )}
          </button>

          {showShowcasePanel && (
            <div className="space-y-4 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publicEnabled}
                    onChange={(e) => setPublicEnabled(e.target.checked)}
                    className="rounded border-[var(--bento-border)]"
                  />
                  <span>Publish public artist showcase page</span>
                </label>

                {publicEnabled && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={copyPublicUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </button>
                    <a
                      href={`/artist/${resolvedSlug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-pill-text)]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View Page</span>
                    </a>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Public URL Slug
                  </label>
                  <input
                    type="text"
                    value={publicSlug}
                    onChange={(e) => setPublicSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                    placeholder={resolvedSlug}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div className="flex items-end">
                  <label className="inline-flex items-center gap-2.5 text-xs text-[var(--bento-text)] cursor-pointer pb-2">
                    <input
                      type="checkbox"
                      checked={openToCollaborations}
                      onChange={(e) => setOpenToCollaborations(e.target.checked)}
                      className="rounded border-[var(--bento-border)]"
                    />
                    <span>Open to verified music collaborations</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* EPK Contact/Highlights/Press Coverage moved out of Artist Profile to admin-managed Documents prep */}
        <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--bento-muted)]">
          <span>
            Official EPKs and press kits are prepared from your Artist DNA and published in Documents once approved by KeedoHub Studio.
          </span>
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection("documents")}
              className="font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Documents
            </button>
          )}
        </div>
      </section>
      </>
      )}

      {/* SECTION 2 & SECTION 3: CREATIVE IDENTITY & APPROVAL (UNIFIED STUDIO) */}
      {showIdentitySection && (
        <>
          <ArtistVisualIdentityStudio
            displayMode={activeSection === "approval" ? "approval" : "identity"}
            onSelectSection={handleSelectSection}
            workspaceId={activeWorkspace?.id || ""}
            artistName={artistName}
            stageName={stageName}
            location={location}
            primaryGenre={genre}
            secondaryGenres={secondaryGenres}
            pressPhotoUrl={pressPhotoUrl}
            website={website}
            publicSlug={resolvedSlug}
            publicEnabled={publicEnabled}
            preferredColours={preferredColours}
            onChangePreferredColours={setPreferredColours}
            typographyHeading={typographyHeading}
            typographyBody={typographyBody}
            typographyNotes={typographyNotes}
            onChangeTypography={(next) => {
              setTypographyHeading(next.heading);
              setTypographyBody(next.body);
              setTypographyNotes(next.notes);
            }}
            personalBrand={personalBrand}
            onChangePersonalBrand={(dimension, field, value) => {
              setPersonalBrand((prev) => ({
                ...prev,
                [dimension]: {
                  ...prev[dimension],
                  [field]: value,
                },
              }));
              if (dimension === "humanBeing" && field === "tagline") {
                setTagline(value);
              }
            }}
            onSaveIdentityChanges={() => persistDNA(false)}
            brandBriefPendingReview={brandBriefPendingReview}
            brandBriefSubmittedAt={brandBriefSubmittedAt}
            submittingBrief={submittingBrief}
            onSubmitIdentityBrief={(note) => void handleSubmitIdentityBrief(note)}
            isSaving={isSaving}
            saveStatus={saveStatus}
            lastSavedAt={lastSavedAt}
            creativeIdentityStatus={creativeIdentityStatus}
            statusMeta={{ label: statusMeta.label, helper: statusMeta.helper }}
            approvedVisualIdentity={approvedVisualIdentity}
            proposedVisualIdentity={proposedVisualIdentity}
            activeDisplayIdentity={activeDisplayIdentity}
            hasPendingProposal={hasPendingProposal}
            artistIdentityFeedback={artistIdentityFeedback}
            likenessConsentApproved={likenessConsentApproved}
            savingLikeness={savingLikeness}
            onToggleLikenessConsent={(next) => void handleToggleLikenessConsent(next)}
            respondingIdentity={respondingIdentity}
            identityFeedbackDraft={identityFeedbackDraft}
            onChangeIdentityFeedbackDraft={setIdentityFeedbackDraft}
            showRevisionInput={showRevisionInput}
            onToggleRevisionInput={(next) =>
              setShowRevisionInput((prev) => (typeof next === "boolean" ? next : !prev))
            }
            onRespondCreativeIdentity={(action) => void handleRespondCreativeIdentity(action)}
            identityHistory={identityHistory}
            identityRevisionEvents={identityRevisionEvents}
            safeReferenceUrls={safeReferenceUrls}
            formatIdentityDate={formatIdentityDate}
            onNavigateSection={onNavigateSection}
            onNotify={onNotify}
          />
        </>
      )}
    </div>
  );
}
