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
  Target,
  Save,
  CheckCircle2,
  Copy,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Loader2,
  Check,
  RefreshCw,
  Camera,
  Award,
  Newspaper,
  Plus,
  Trash2,
  Star,
  Upload,
} from "lucide-react";
import { ArtistDNA, ArtistPressMention, ArtistVisualIdentitySpec, Asset } from "../../types";
import { GenreSelector } from "./GenreSelector";
import { COMMON_TIMEZONES } from "../../utils/releaseOperations";

const CAREER_STAGE_OPTIONS = [
  "Building Foundations",
  "Emerging & Active",
  "Scaling & Professional",
];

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

export function ArtistProfileView({
  onNotify,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const { activeWorkspace } = useAuth();
  const { loadArtistDNA, saveArtistDNA } = useWorkspace();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Progressive disclosure toggles
  const [showMoreLinks, setShowMoreLinks] = useState(false);
  const [showShowcasePanel, setShowShowcasePanel] = useState(false);

  // 1. Artist Profile
  const [stageName, setStageName] = useState("");
  const [artistName, setArtistName] = useState("");
  const [location, setLocation] = useState("");
  const [timezone, setTimezone] = useState("");
  const [careerStage, setCareerStage] = useState("");

  // 2. Sound & Genre
  const [genre, setGenre] = useState("");
  const [secondaryGenres, setSecondaryGenres] = useState<string[]>([]);
  const [syncGenresToReleases, setSyncGenresToReleases] = useState(true);
  const [subgenre, setSubgenre] = useState("");

  // 3. Artist Story & Grounded AI SEO Bio Assistant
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

  // 4. Creative Brain Connected Visual Identity
  const [viReferencesInput, setViReferencesInput] = useState("");
  const [viEvolutionNotes, setViEvolutionNotes] = useState("");
  const [generatingVisualIdentity, setGeneratingVisualIdentity] = useState(false);
  const [approvingVisualIdentity, setApprovingVisualIdentity] = useState(false);
  const [visualIdentityError, setVisualIdentityError] = useState<string | null>(null);
  const [savedVisualIdentity, setSavedVisualIdentity] = useState<ArtistVisualIdentitySpec | null>(null);
  const [draftVisualIdentity, setDraftVisualIdentity] = useState<ArtistVisualIdentitySpec | null>(null);
  const [viGenerateCount, setViGenerateCount] = useState(0);

  // 5. Public Links & Showcase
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
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState("");
  const [upcomingShows, setUpcomingShows] = useState<
    Array<{ id: string; title: string; venue: string; date: string; city: string; ticketUrl?: string }>
  >([]);
  const [announcements, setAnnouncements] = useState<
    Array<{ id: string; title: string; body: string; linkUrl?: string; createdAt: string }>
  >([]);
  const [featuredLinks, setFeaturedLinks] = useState<
    Array<{ id: string; label: string; url: string }>
  >([]);
  const [supportLabel, setSupportLabel] = useState("");
  const [supportUrl, setSupportUrl] = useState("");
  const [openToCollaborations, setOpenToCollaborations] = useState(false);
  const [collaborationRoles, setCollaborationRoles] = useState("");
  const [collaborationNote, setCollaborationNote] = useState("");

  // 6. Career Goals
  const [goals, setGoals] = useState("");
  const [audienceDemographics, setAudienceDemographics] = useState("");
  const [thingsToAvoidText, setThingsToAvoidText] = useState("");

  // 7. Press Kit Assets: Press Coverage, Career Highlights, Press Desk Contact & Photos
  const [tagline, setTagline] = useState("");
  const [shortBio, setShortBio] = useState("");
  const [bookingContact, setBookingContact] = useState("");
  const [pressEmail, setPressEmail] = useState("");
  const [pressPhone, setPressPhone] = useState("");
  const [pressPhotoUrl, setPressPhotoUrl] = useState("");
  const [highlights, setHighlights] = useState<string[]>([]);
  const [newHighlightInput, setNewHighlightInput] = useState("");
  const [pressCoverage, setPressCoverage] = useState<ArtistPressMention[]>([]);
  const [pressFormOpen, setPressFormOpen] = useState(false);
  const [pressDraft, setPressDraft] = useState<{
    publication: string;
    headline: string;
    date: string;
    quote: string;
    url: string;
  }>({ publication: "", headline: "", date: "", quote: "", url: "" });
  const [pressAssets, setPressAssets] = useState<Asset[]>([]);
  const [uploadingPressPhoto, setUploadingPressPhoto] = useState(false);
  const pressFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadedDnaRef = useRef<ArtistDNA | null>(null);
  const hydratedRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    hydratedRef.current = false;

    const fetchDNA = async () => {
      setIsLoading(true);
      try {
        const dna = await loadArtistDNA();
        if (dna && mounted) {
          loadedDnaRef.current = dna;
          setArtistName(dna.artistName || dna.artistIdentity || activeWorkspace?.name || "");
          setStageName(dna.stageName || "");
          setBio(dna.bio || dna.story || "");
          setGenre(dna.primaryGenre || dna.genre || activeWorkspace?.genreOrNiche || "");
          setSecondaryGenres(
            Array.isArray(dna.secondaryGenres)
              ? dna.secondaryGenres
              : Array.isArray(dna.subgenres)
              ? dna.subgenres
              : []
          );
          setSubgenre(dna.subgenre || dna.soundDescription || "");
          setLocation(dna.location || "");
          setTimezone(dna.timezone || "");
          setCareerStage(dna.careerStage || dna.preferences?.careerStage || dna.preferences?.stage || "");
          setAudienceDemographics(dna.audienceDemographics || "");
          setGoals(dna.goals || dna.preferences?.primaryGoal || "");
          setThingsToAvoidText(Array.isArray(dna.thingsToAvoid) ? dna.thingsToAvoid.join(", ") : "");
          setWebsite(dna.website || "");

          if (dna.visualIdentity) {
            setSavedVisualIdentity(dna.visualIdentity);
            setDraftVisualIdentity(dna.visualIdentity);
            setViReferencesInput(
              Array.isArray(dna.visualIdentity.referencesInput)
                ? dna.visualIdentity.referencesInput.join(", ")
                : ""
            );
            setViEvolutionNotes(dna.visualIdentity.evolutionNotes || "");
          } else {
            setSavedVisualIdentity(null);
            setDraftVisualIdentity(null);
          }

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

          if (st.audiomack || st.soundcloud || st.youtubeMusic || sl.youtube || sl.twitter) {
            setShowMoreLinks(true);
          }

          const pub = Boolean(dna.publicEnabled);
          setPublicEnabled(pub);
          setPublicSlug(dna.publicSlug || "");
          const showsArr = Array.isArray(dna.upcomingShows)
            ? dna.upcomingShows.map((s) => ({ ...s, venue: s.venue || "" }))
            : [];
          const annArr = Array.isArray(dna.announcements)
            ? dna.announcements.map((a) => ({
                ...a,
                body: a.body || (a as any).message || "",
              }))
            : [];
          const linkArr = Array.isArray(dna.featuredLinks) ? dna.featuredLinks : [];
          setUpcomingShows(showsArr);
          setAnnouncements(annArr);
          setFeaturedLinks(linkArr);
          setSupportLabel(dna.supportCta?.label || "");
          setSupportUrl(dna.supportCta?.url || "");
          setOpenToCollaborations(Boolean(dna.openToCollaborations));
          setCollaborationRoles(
            Array.isArray(dna.collaborationRoles) ? dna.collaborationRoles.join(", ") : ""
          );
          setCollaborationNote(dna.collaborationNote || "");

          if (
            pub ||
            dna.openToCollaborations ||
            showsArr.length > 0 ||
            annArr.length > 0 ||
            linkArr.length > 0 ||
            dna.supportCta?.url
          ) {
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
    return () => {
      mounted = false;
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [activeWorkspace?.id]);

  const buildPayload = useCallback((): ArtistDNA => {
    const existing = loadedDnaRef.current || {};
    const parsedAvoid = thingsToAvoidText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      ...existing,
      artistName: artistName.trim(),
      stageName: stageName.trim(),
      bio: bio.trim(),
      story: bio.trim() || existing.story || "",
      genre: genre.trim(),
      primaryGenre: genre.trim(),
      secondaryGenres,
      subgenres: secondaryGenres,
      subgenre: subgenre.trim() || secondaryGenres.join(", "),
      soundDescription: subgenre.trim() || existing.soundDescription || "",
      location: location.trim(),
      timezone: timezone.trim() || undefined,
      careerStage: careerStage.trim() || undefined,
      audienceDemographics: audienceDemographics.trim(),
      goals: goals.trim(),
      thingsToAvoid: parsedAvoid,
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
      upcomingShows,
      announcements,
      featuredLinks,
      supportCta:
        supportLabel.trim() && supportUrl.trim()
          ? { label: supportLabel.trim(), url: supportUrl.trim() }
          : null,
      openToCollaborations,
      collaborationRoles: collaborationRoles
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      collaborationNote: collaborationNote.trim() || undefined,
      tagline: tagline.trim() || undefined,
      shortBio: shortBio.trim() || undefined,
      bookingContact: bookingContact.trim() || undefined,
      pressEmail: pressEmail.trim() || undefined,
      pressPhone: pressPhone.trim() || undefined,
      pressPhotoUrl: pressPhotoUrl.trim() || undefined,
      logoUrl: pressPhotoUrl.trim() || existing.logoUrl || undefined,
      highlights,
      pressCoverage,
      // Keep previously approved Creative Brain Visual Identity untouched until explicitly approved
      visualIdentity: savedVisualIdentity || existing.visualIdentity,
    };
  }, [
    artistName,
    stageName,
    bio,
    genre,
    secondaryGenres,
    subgenre,
    location,
    timezone,
    careerStage,
    audienceDemographics,
    goals,
    thingsToAvoidText,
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
    upcomingShows,
    announcements,
    featuredLinks,
    supportLabel,
    supportUrl,
    openToCollaborations,
    collaborationRoles,
    collaborationNote,
    tagline,
    shortBio,
    bookingContact,
    pressEmail,
    pressPhone,
    pressPhotoUrl,
    highlights,
    pressCoverage,
    savedVisualIdentity,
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

  // Debounced autosave across Artist DNA fields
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
    timezone,
    careerStage,
    audienceDemographics,
    goals,
    thingsToAvoidText,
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
    upcomingShows,
    announcements,
    featuredLinks,
    supportLabel,
    supportUrl,
    openToCollaborations,
    collaborationRoles,
    collaborationNote,
    tagline,
    shortBio,
    bookingContact,
    pressEmail,
    pressPhone,
    pressPhotoUrl,
    highlights,
    pressCoverage,
    isLoading,
    persistDNA,
  ]);

  const coreSignals = [
    { name: "Stage / Performing Name", filled: Boolean((stageName || artistName).trim()) },
    { name: "Primary Genre", filled: Boolean(genre.trim()) },
    { name: "Artist Bio", filled: Boolean(bio.trim().length >= 20) },
  ];
  const coreDone = coreSignals.filter((s) => s.filled).length;
  const completionPct = Math.round((coreDone / coreSignals.length) * 100);
  const missingCore = coreSignals.filter((s) => !s.filled).map((s) => s.name);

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
        stage: careerStage.trim() || undefined,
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

  const handleGenerateVisualIdentity = async () => {
    if (!activeWorkspace?.id) return;
    setGeneratingVisualIdentity(true);
    setVisualIdentityError(null);
    const nextSeed = viGenerateCount + 1;
    setViGenerateCount(nextSeed);
    try {
      const res = await api.artistDNA.generateVisualIdentity(activeWorkspace.id, {
        references: viReferencesInput.trim() || undefined,
        evolutionNotes: viEvolutionNotes.trim() || undefined,
        seedOffset: nextSeed,
        artistDNAOverride: {
          artistName: artistName.trim() || undefined,
          stageName: stageName.trim() || undefined,
          primaryGenre: genre.trim() || undefined,
          genre: genre.trim() || undefined,
          secondaryGenres,
          soundDescription: subgenre.trim() || undefined,
          bio: bio.trim() || undefined,
          story: bio.trim() || undefined,
          location: location.trim() || undefined,
          goals: goals.trim() || undefined,
          thingsToAvoid: thingsToAvoidText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      setDraftVisualIdentity(res.visualIdentity);
      onNotify(
        res.previousApprovedPreserved
          ? "Generated new Visual Identity proposal. Your approved direction stays active until you approve this update."
          : "Generated Visual Identity proposal grounded in your Artist DNA. Review, tweak, and approve to apply across Creative Studio.",
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Unable to generate Visual Identity right now.";
      setVisualIdentityError(msg);
      onNotify(msg, "error");
    } finally {
      setGeneratingVisualIdentity(false);
    }
  };

  const handleApproveVisualIdentity = async () => {
    if (!activeWorkspace?.id || !draftVisualIdentity) return;
    setApprovingVisualIdentity(true);
    setVisualIdentityError(null);
    try {
      const res = await api.artistDNA.approveVisualIdentity(activeWorkspace.id, draftVisualIdentity);
      loadedDnaRef.current = res.artistDNA;
      setSavedVisualIdentity(res.visualIdentity);
      setDraftVisualIdentity(res.visualIdentity);
      setSaveStatus("saved");
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      onNotify(
        "Visual Identity approved and stored in Creative Brain Memory. Cover Studio, Campaign Kits, Promo Packs, and Commissions now inherit this direction.",
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Unable to approve Visual Identity.";
      setVisualIdentityError(msg);
      onNotify(msg, "error");
    } finally {
      setApprovingVisualIdentity(false);
    }
  };

  const updateDraftPalette = (key: keyof ArtistVisualIdentitySpec["colorPalette"], hex: string) => {
    setDraftVisualIdentity((prev) =>
      prev
        ? {
            ...prev,
            status: "proposed",
            colorPalette: { ...prev.colorPalette, [key]: hex },
          }
        : null
    );
  };

  const isDraftUnapproved =
    Boolean(draftVisualIdentity) &&
    (draftVisualIdentity?.status !== "approved" ||
      savedVisualIdentity?.id !== draftVisualIdentity?.id ||
      JSON.stringify(savedVisualIdentity?.colorPalette) !==
        JSON.stringify(draftVisualIdentity?.colorPalette) ||
      savedVisualIdentity?.directionName !== draftVisualIdentity?.directionName ||
      savedVisualIdentity?.themeMode !== draftVisualIdentity?.themeMode ||
      JSON.stringify(savedVisualIdentity?.imageryRules) !==
        JSON.stringify(draftVisualIdentity?.imageryRules) ||
      JSON.stringify(savedVisualIdentity?.avoidRules) !==
        JSON.stringify(draftVisualIdentity?.avoidRules));

  return (
    <div className="workspace-page space-y-6 max-w-5xl mx-auto">
      {/* Unified Header */}
      <header className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              Artist DNA
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight truncate">
              {stageName.trim() || artistName.trim() || "Your Artist Identity"}
            </h1>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              Your central identity system powering Releases, Cover Artwork Studio, Campaign Kits, Promo Packs, and Creative Brain memory.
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
            <button
              type="button"
              onClick={() => void persistDNA(false)}
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? "Saving..." : "Save Artist DNA"}</span>
            </button>
          </div>
        </div>

        {/* 3 Essentials Readiness Bar */}
        <div className="pt-4 border-t border-[var(--bento-border)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--bento-text)]">
              3 Essentials Readiness
            </span>
            <span className="font-mono font-bold tabular-nums text-[var(--accent-pill-text)]">
              {completionPct}% ({coreDone}/{coreSignals.length} essentials)
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                completionPct === 100
                  ? "bg-emerald-500"
                  : completionPct >= 50
                  ? "bg-amber-500"
                  : "bg-[var(--accent-color)]"
              }`}
              style={{ width: `${completionPct}%` }}
            />
          </div>
          {missingCore.length > 0 ? (
            <p className="text-[11px] text-[var(--bento-muted)]">
              Complete the 3 essentials first: {missingCore.join(" · ")}. Everything else enriches Creative Brain output.
            </p>
          ) : (
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>All 3 essentials ready—Releases, Documents, and Creative Brain are fully grounded.</span>
            </p>
          )}
        </div>
      </header>

      {/* SECTION 1: ARTIST PROFILE */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                1. Artist Profile
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Your performing identity, base city, timezone, and career stage.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)] shrink-0">
            Essential #1
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Stage / Performing Name *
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

          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              City / Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Lagos / London"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                Career Stage
              </label>
              <select
                value={
                  CAREER_STAGE_OPTIONS.includes(careerStage) || !careerStage
                    ? careerStage
                    : "__custom"
                }
                onChange={(e) => {
                  if (e.target.value !== "__custom") setCareerStage(e.target.value);
                }}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)] cursor-pointer"
              >
                <option value="">Select stage...</option>
                {CAREER_STAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                {careerStage && !CAREER_STAGE_OPTIONS.includes(careerStage) && (
                  <option value="__custom">{careerStage}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)] cursor-pointer"
              >
                <option value="">Use browser timezone</option>
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: SOUND & GENRE */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Music2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                2. Sound &amp; Genre
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Canonical genres and sonic texture powering releases, opportunities, and visual art direction.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)] shrink-0">
            Essential #2
          </span>
        </div>

        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
          <GenreSelector
            primaryGenre={genre}
            onPrimaryGenreChange={setGenre}
            secondaryGenres={secondaryGenres}
            onSecondaryGenresChange={setSecondaryGenres}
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
            <span>Sync genre defaults to active releases and opportunity matching</span>
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
            Sonic Identity &amp; Production Texture <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
          </label>
          <input
            type="text"
            value={subgenre}
            onChange={(e) => setSubgenre(e.target.value)}
            placeholder="e.g. Warm Afro-Fusion guitars, late-night analog synths, polyrhythmic percussion"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          />
        </div>
      </section>

      {/* SECTION 3: ARTIST STORY */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                3. Artist Story
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Your factual bio used across press kits, EPKs, pitch decks, and release messaging.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)] shrink-0">
            Essential #3
          </span>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Artist Bio *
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
                <span>{generatingBio ? "Drafting Bio..." : "Draft SEO Bio"}</span>
              </button>
            </div>
          </div>

          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Write your clear artist story—where your sound comes from, your creative world, and verified milestones."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
          />

          <input
            type="text"
            value={bioFocusNotes}
            onChange={(e) => setBioFocusNotes(e.target.value)}
            placeholder="Optional focus note for bio draft (e.g. highlight analog studio production or debut single)"
            className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-[11px] text-[var(--bento-text)]"
          />

          {bioDraft && (
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bento-elevated)] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  <span className="font-bold text-[var(--bento-text)]">
                    Grounded SEO Bio Draft
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setBioDraft(null)}
                  className="text-[11px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                  Full Press &amp; EPK Bio
                </p>
                <p className="text-xs text-[var(--bento-text)] leading-relaxed">{bioDraft.fullBio}</p>
              </div>

              <div className="space-y-1 pt-2 border-t border-[var(--bento-border)]">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                  Short One-Liner &amp; Search Summary
                </p>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{bioDraft.shortBio}</p>
                <p className="text-[11px] font-mono text-[var(--bento-subtle)]">
                  SEO Snippet: {bioDraft.seoDescription}
                </p>
              </div>

              {bioDraft.groundedFactsUsed.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-mono text-[var(--bento-subtle)]">
                    Facts used:
                  </span>
                  {bioDraft.groundedFactsUsed.map((fact) => (
                    <span
                      key={fact}
                      className="rounded border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-0.5 text-[10px] font-mono text-[var(--bento-muted)]"
                    >
                      {fact}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setBio(bioDraft.fullBio);
                    if (!shortBio.trim()) setShortBio(bioDraft.shortBio);
                    setBioDraft(null);
                    onNotify("Applied full SEO bio draft (and short press intro).", "success");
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
                    onNotify("Applied short bio draft.", "success");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                >
                  <span>Use Short Bio</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: VISUAL IDENTITY (CONNECTED TO CREATIVE BRAIN) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                4. Visual Identity
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Synthesized by KeedoHub Creative Brain from your Artist DNA, releases, and aesthetic memory—shared automatically with Cover Studio, Campaign Kits, Promo Packs, and Commissions.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={generatingVisualIdentity}
            onClick={() => void handleGenerateVisualIdentity()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 min-h-[40px] text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
          >
            {generatingVisualIdentity ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : draftVisualIdentity ? (
              <RefreshCw className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {generatingVisualIdentity
                ? "Synthesizing..."
                : draftVisualIdentity
                ? "Regenerate / Evolve"
                : "Generate Visual Identity"}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Visual References <span className="text-[var(--bento-subtle)] font-normal">(optional, comma-separated)</span>
            </label>
            <input
              type="text"
              value={viReferencesInput}
              onChange={(e) => setViReferencesInput(e.target.value)}
              placeholder="e.g. 35mm film photography, Lagos brutalist architecture, Blue Note vinyl typography"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Direction / Evolution Notes <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={viEvolutionNotes}
              onChange={(e) => setViEvolutionNotes(e.target.value)}
              placeholder="e.g. Shift toward warmer dusk tones and stark editorial serif headlines"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
        </div>

        {visualIdentityError && (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            {visualIdentityError}
          </div>
        )}

        {!draftVisualIdentity ? (
          <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 text-center space-y-2">
            <Sparkles className="w-7 h-7 mx-auto text-[var(--accent-pill-text)] opacity-85" />
            <p className="text-sm font-bold text-[var(--bento-text)]">
              No Creative Brain Visual Identity active yet
            </p>
            <p className="text-xs text-[var(--bento-muted)] max-w-lg mx-auto leading-relaxed">
              Click <strong>Generate Visual Identity</strong> above to let Creative Brain craft a tailored color system, typography direction, imagery guidelines, and composition rules grounded in your sound and story.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                  <span className={isDraftUnapproved ? "text-amber-400 font-bold" : "text-emerald-400 font-bold"}>
                    {isDraftUnapproved
                      ? savedVisualIdentity?.status === "approved"
                        ? "Proposal Draft · Previously Approved Identity Still Active"
                        : "Proposal Draft · Review & Approve"
                      : "Approved & Active in Creative Brain"}
                  </span>
                  <span className="text-[var(--bento-subtle)]">·</span>
                  <span className="text-[var(--bento-subtle)]">
                    {draftVisualIdentity.source === "gemini" ? "Creative Brain AI" : "Creative Brain Engine"}
                  </span>
                </div>
                <input
                  type="text"
                  aria-label="Visual direction name"
                  value={draftVisualIdentity.directionName}
                  onChange={(e) =>
                    setDraftVisualIdentity((prev) =>
                      prev ? { ...prev, status: "proposed", directionName: e.target.value } : null
                    )
                  }
                  className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)] bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] focus:outline-none w-full"
                />
              </div>

              <button
                type="button"
                disabled={approvingVisualIdentity}
                onClick={() => void handleApproveVisualIdentity()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 min-h-[40px] text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  isDraftUnapproved
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                    : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                }`}
              >
                {approvingVisualIdentity ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {approvingVisualIdentity
                    ? "Approving..."
                    : isDraftUnapproved
                    ? "Approve Visual Identity"
                    : "Re-Save Approved Identity"}
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                Creative Direction Summary
              </label>
              <textarea
                rows={2}
                value={draftVisualIdentity.directionSummary}
                onChange={(e) =>
                  setDraftVisualIdentity((prev) =>
                    prev ? { ...prev, status: "proposed", directionSummary: e.target.value } : null
                  )
                }
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-3 text-xs text-[var(--bento-text)] leading-relaxed"
              />
            </div>

            {/* Editable Color System + Typography Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                    Color System
                  </span>
                  <select
                    aria-label="Visual theme surface mode"
                    value={draftVisualIdentity.themeMode}
                    onChange={(e) =>
                      setDraftVisualIdentity((prev) =>
                        prev
                          ? {
                              ...prev,
                              status: "proposed",
                              themeMode: e.target.value === "light" ? "light" : "dark",
                            }
                          : null
                      )
                    }
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2 py-1 text-[11px] text-[var(--bento-text)] cursor-pointer"
                  >
                    <option value="dark">Dark Surface System</option>
                    <option value="light">Light Editorial Paper</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { key: "primary", label: "Primary" },
                      { key: "secondary", label: "Secondary" },
                      { key: "accent", label: "Accent" },
                      { key: "canvas", label: "Canvas" },
                      { key: "ink", label: "Ink" },
                    ] as const
                  ).map((swatch) => (
                    <label
                      key={swatch.key}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2 flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <input
                        type="color"
                        value={draftVisualIdentity.colorPalette[swatch.key] || "#FF1E1E"}
                        onChange={(e) => updateDraftPalette(swatch.key, e.target.value)}
                        className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="text-[10px] font-semibold text-[var(--bento-text)]">
                        {swatch.label}
                      </span>
                      <span className="text-[9px] font-mono text-[var(--bento-subtle)] uppercase">
                        {draftVisualIdentity.colorPalette[swatch.key]}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 space-y-2.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Typography &amp; Visual Mood
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[var(--bento-muted)] mb-1">
                      Display Font
                    </label>
                    <input
                      type="text"
                      value={draftVisualIdentity.typographyDirection.headingFont}
                      onChange={(e) =>
                        setDraftVisualIdentity((prev) =>
                          prev
                            ? {
                                ...prev,
                                status: "proposed",
                                typographyDirection: {
                                  ...prev.typographyDirection,
                                  headingFont: e.target.value,
                                },
                              }
                            : null
                        )
                      }
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--bento-muted)] mb-1">
                      Body Font
                    </label>
                    <input
                      type="text"
                      value={draftVisualIdentity.typographyDirection.bodyFont}
                      onChange={(e) =>
                        setDraftVisualIdentity((prev) =>
                          prev
                            ? {
                                ...prev,
                                status: "proposed",
                                typographyDirection: {
                                  ...prev.typographyDirection,
                                  bodyFont: e.target.value,
                                },
                              }
                            : null
                        )
                      }
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={draftVisualIdentity.visualMood}
                  onChange={(e) =>
                    setDraftVisualIdentity((prev) =>
                      prev ? { ...prev, status: "proposed", visualMood: e.target.value } : null
                    )
                  }
                  placeholder="Visual mood tagline"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <p className="text-[11px] text-[var(--bento-muted)]">
                  {draftVisualIdentity.typographyDirection.treatmentNotes}
                </p>
              </div>
            </div>

            {/* Editable Guidelines: Imagery, Composition & Avoid Rules */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-text)] mb-1">
                  Imagery &amp; Texture Rules
                </label>
                <textarea
                  rows={3}
                  value={joinRuleLines(draftVisualIdentity.imageryRules)}
                  onChange={(e) =>
                    setDraftVisualIdentity((prev) =>
                      prev ? { ...prev, status: "proposed", imageryRules: parseRuleLines(e.target.value) } : null
                    )
                  }
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-2.5 text-[11px] text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-text)] mb-1">
                  Composition &amp; Framing Rules
                </label>
                <textarea
                  rows={3}
                  value={joinRuleLines(draftVisualIdentity.compositionRules)}
                  onChange={(e) =>
                    setDraftVisualIdentity((prev) =>
                      prev ? { ...prev, status: "proposed", compositionRules: parseRuleLines(e.target.value) } : null
                    )
                  }
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-2.5 text-[11px] text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-text)] mb-1">
                  Creative Boundaries (Avoid)
                </label>
                <textarea
                  rows={3}
                  value={joinRuleLines(draftVisualIdentity.avoidRules)}
                  onChange={(e) =>
                    setDraftVisualIdentity((prev) =>
                      prev ? { ...prev, status: "proposed", avoidRules: parseRuleLines(e.target.value) } : null
                    )
                  }
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-2.5 text-[11px] text-[var(--bento-text)]"
                />
              </div>
            </div>

            {draftVisualIdentity.groundedSignalsUsed.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--bento-border)]">
                <span className="font-mono text-[10px] uppercase text-[var(--bento-subtle)]">
                  Grounded Workspace Signals:
                </span>
                {draftVisualIdentity.groundedSignalsUsed.map((sig) => (
                  <span
                    key={sig}
                    className="rounded border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-0.5 font-mono text-[10px] text-[var(--bento-muted)]"
                  >
                    {sig}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 5: PUBLIC LINKS */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                5. Public Links
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Streaming profiles, social destinations, and your optional public press showcase page.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreLinks((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
          >
            {showMoreLinks ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{showMoreLinks ? "Fewer platforms" : "More platforms"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            value={spotify}
            onChange={(e) => setSpotify(e.target.value)}
            placeholder="Spotify Artist URL"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
          <input
            type="text"
            value={appleMusic}
            onChange={(e) => setAppleMusic(e.target.value)}
            placeholder="Apple Music Artist URL"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
          <input
            type="text"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="Official Website / Smart Link Hub"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
          <input
            type="text"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="Instagram (@handle or URL)"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
          <input
            type="text"
            value={tiktok}
            onChange={(e) => setTiktok(e.target.value)}
            placeholder="TikTok (@handle or URL)"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
          <input
            type="text"
            value={youtube}
            onChange={(e) => setYoutube(e.target.value)}
            placeholder="YouTube Channel URL"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
        </div>

        {showMoreLinks && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <input
              type="text"
              value={youtubeMusic}
              onChange={(e) => setYoutubeMusic(e.target.value)}
              placeholder="YouTube Music Artist URL"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={audiomack}
              onChange={(e) => setAudiomack(e.target.value)}
              placeholder="Audiomack URL"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={soundcloud}
              onChange={(e) => setSoundcloud(e.target.value)}
              placeholder="SoundCloud URL"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={twitter}
              onChange={(e) => setTwitter(e.target.value)}
              placeholder="X / Twitter (@handle)"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
        )}

        {/* Public Artist Showcase Subsection */}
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
                  : "Share a clean public artist page and press link when ready."}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
      </section>

      {/* SECTION 6: CAREER GOALS */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex items-center gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)]">
              6. Career Goals
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Release priorities, target listener communities, and creative boundaries.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Primary Career Goal
            </label>
            <input
              type="text"
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              placeholder="e.g. Build editorial playlist traction and tour Lagos/London"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Listener Audience
            </label>
            <input
              type="text"
              value={audienceDemographics}
              onChange={(e) => setAudienceDemographics(e.target.value)}
              placeholder="e.g. Late-night R&B, alté & Afro-fusion listeners"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Creative Boundaries / Clichés to Avoid <span className="text-[var(--bento-subtle)] font-normal">(comma-separated)</span>
            </label>
            <input
              type="text"
              value={thingsToAvoidText}
              onChange={(e) => setThingsToAvoidText(e.target.value)}
              placeholder="e.g. Overly neon gradients, stock club flyers, generic hype language"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>
        </div>
      </section>

      {/* SECTION 7: PRESS, HIGHLIGHTS & PRESS PHOTOS */}
      <section className="bento-card p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Newspaper className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                7. Press, Highlights &amp; Press Photos
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Verified press clippings, career markers, booking contacts, and approved press portraits synced directly to your Document Centre EPKs.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)] shrink-0">
            Syncs to EPK
          </span>
        </div>

        {/* Press Desk & Cover Headline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Editorial Cover Tagline
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Lagos Alt-Soul Voice · Official EPK"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Booking / Mgmt Contact
            </label>
            <input
              type="text"
              value={bookingContact}
              onChange={(e) => setBookingContact(e.target.value)}
              placeholder="e.g. Amara Management / Artist Desk"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Press &amp; Booking Email
            </label>
            <input
              type="email"
              value={pressEmail}
              onChange={(e) => setPressEmail(e.target.value)}
              placeholder="press@yourdomain.com"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Press Desk Telephone
            </label>
            <input
              type="text"
              value={pressPhone}
              onChange={(e) => setPressPhone(e.target.value)}
              placeholder="+234 ... / +44 ..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
        </div>

        {/* Short Bio for EPK Page 2 */}
        <div>
          <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
            Short Press Bio <span className="text-[var(--bento-subtle)] font-normal">(optional 2–3 sentence opener for EPK &amp; one-sheets)</span>
          </label>
          <textarea
            rows={2}
            value={shortBio}
            onChange={(e) => setShortBio(e.target.value)}
            placeholder="Concise two-sentence editorial introduction used at the top of your EPK and release press releases."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] leading-relaxed"
          />
        </div>

        {/* Approved Press Photos Gallery */}
        <div className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <div>
                <h3 className="text-xs font-bold text-[var(--bento-text)]">
                  Approved Press Photos ({pressAssets.length})
                </h3>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Upload portraits and editorial frames. Select one as your Primary EPK Portrait.
                </p>
              </div>
            </div>
            <div>
              <input
                ref={pressFileInputRef}
                type="file"
                accept="image/*"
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
                      const { dataUrl, width, height } = await compressPressImageFile(file);
                      const created = await api.assets.create(activeWorkspace.id, {
                        name: file.name.replace(/\.[^.]+$/, "") || "Press Portrait",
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
                    if (uploadedCount > 0) {
                      if (!pressPhotoUrl && latestUrl) {
                        setPressPhotoUrl(latestUrl);
                      }
                      onNotify(
                        `Uploaded ${uploadedCount} press ${uploadedCount === 1 ? "photo" : "photos"} to Artist DNA.`,
                        "success"
                      );
                    }
                  } catch (err: any) {
                    onNotify(err?.message || "Failed to upload press photo.", "error");
                  } finally {
                    setUploadingPressPhoto(false);
                  }
                }}
              />
              <button
                type="button"
                disabled={uploadingPressPhoto}
                onClick={() => pressFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-50"
              >
                {uploadingPressPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingPressPhoto ? "Uploading..." : "Upload Press Photos"}</span>
              </button>
            </div>
          </div>

          {pressAssets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-5 text-center text-xs text-[var(--bento-muted)]">
              No press photos uploaded yet. Upload high-resolution portraits so your Artist EPK cover and photo plates populate automatically.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {pressAssets.map((asset) => {
                const isPrimary = Boolean(pressPhotoUrl && asset.url === pressPhotoUrl);
                return (
                  <div
                    key={asset.id}
                    className={`rounded-xl border overflow-hidden bg-[var(--bento-bg)] flex flex-col ${
                      isPrimary ? "border-[var(--accent-color)]" : "border-[var(--bento-border)]"
                    }`}
                  >
                    <div className="aspect-[4/3] w-full bg-black/40 relative overflow-hidden">
                      <img
                        src={asset.url}
                        alt={asset.name || "Press photo"}
                        className="w-full h-full object-cover"
                      />
                      {isPrimary && (
                        <span className="absolute top-2 left-2 rounded px-1.5 py-0.5 bg-[var(--accent-color)] text-white font-mono text-[9px] font-bold uppercase">
                          Cover Portrait
                        </span>
                      )}
                    </div>
                    <div className="p-2 flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPressPhotoUrl(asset.url || "");
                          onNotify("Primary EPK Portrait updated.", "success");
                        }}
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold truncate cursor-pointer ${
                          isPrimary ? "text-[var(--accent-pill-text)]" : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        <Star className={`w-3 h-3 shrink-0 ${isPrimary ? "fill-current" : ""}`} />
                        <span className="truncate">{isPrimary ? "Primary Cover" : "Set as Cover"}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${asset.name || "press photo"}`}
                        onClick={async () => {
                          if (!activeWorkspace?.id) return;
                          try {
                            await api.assets.delete(activeWorkspace.id, asset.id);
                            setPressAssets((prev) => prev.filter((a) => a.id !== asset.id));
                            if (pressPhotoUrl === asset.url) setPressPhotoUrl("");
                            onNotify("Press photo removed.", "info");
                          } catch (err: any) {
                            onNotify(err?.message || "Could not remove photo.", "error");
                          }
                        }}
                        className="p-1 text-[var(--bento-subtle)] hover:text-red-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Verified Career Highlights & Milestones */}
        <div className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <div>
              <h3 className="text-xs font-bold text-[var(--bento-text)]">
                Career Highlights &amp; Milestones ({highlights.length})
              </h3>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Add confirmed festival slots, playlist editorial features, residencies, or label milestones.
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newHighlightInput}
              onChange={(e) => setNewHighlightInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const clean = newHighlightInput.trim();
                  if (!clean) return;
                  setHighlights((prev) => [...prev, clean].slice(0, 15));
                  setNewHighlightInput("");
                }
              }}
              placeholder="e.g. Performed at Lagos Afro-Indie Showcase 2026"
              className="flex-1 min-w-0 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
            />
            <button
              type="button"
              onClick={() => {
                const clean = newHighlightInput.trim();
                if (!clean) return;
                setHighlights((prev) => [...prev, clean].slice(0, 15));
                setNewHighlightInput("");
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {highlights.length > 0 && (
            <ul className="space-y-1.5">
              {highlights.map((item, idx) => (
                <li
                  key={`${idx}-${item.slice(0, 16)}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] tabular-nums shrink-0">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate">{item}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove highlight"
                    onClick={() => setHighlights((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[var(--bento-subtle)] hover:text-red-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Press Coverage & Clippings */}
        <div className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--bento-text)]">
                Press &amp; Editorial Coverage ({pressCoverage.length})
              </h3>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Confirmed interviews, reviews, and editorial features displayed in your EPK Press section.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPressFormOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{pressFormOpen ? "Close Form" : "Add Press Mention"}</span>
            </button>
          </div>

          {pressFormOpen && (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={pressDraft.publication}
                  onChange={(e) => setPressDraft((p) => ({ ...p, publication: e.target.value }))}
                  placeholder="Publication * (e.g. NME, Native)"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={pressDraft.date}
                  onChange={(e) => setPressDraft((p) => ({ ...p, date: e.target.value }))}
                  placeholder="Date (e.g. Oct 2026)"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="url"
                  value={pressDraft.url}
                  onChange={(e) => setPressDraft((p) => ({ ...p, url: e.target.value }))}
                  placeholder="Article URL (https://...)"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
              <input
                type="text"
                value={pressDraft.headline}
                onChange={(e) => setPressDraft((p) => ({ ...p, headline: e.target.value }))}
                placeholder="Article Headline *"
                className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <textarea
                rows={2}
                value={pressDraft.quote}
                onChange={(e) => setPressDraft((p) => ({ ...p, quote: e.target.value }))}
                placeholder="Pull quote from article (optional)"
                className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!pressDraft.publication.trim() || !pressDraft.headline.trim()) {
                      onNotify("Publication and headline are required.", "error");
                      return;
                    }
                    setPressCoverage((prev) => [
                      ...prev,
                      {
                        id: `press_${Date.now()}`,
                        publication: pressDraft.publication.trim(),
                        headline: pressDraft.headline.trim(),
                        date: pressDraft.date.trim() || undefined,
                        quote: pressDraft.quote.trim() || undefined,
                        url: pressDraft.url.trim() || undefined,
                      },
                    ].slice(0, 15));
                    setPressDraft({ publication: "", headline: "", date: "", quote: "", url: "" });
                    setPressFormOpen(false);
                  }}
                  className="rounded-lg bg-theme-accent px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Save Press Feature
                </button>
              </div>
            </div>
          )}

          {pressCoverage.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              {pressCoverage.map((mention, idx) => (
                <div
                  key={mention.id || idx}
                  className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 sm:p-3.5 flex items-start justify-between gap-2 min-w-0"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                      <span>{mention.publication}</span>
                      {mention.date && <span className="text-[var(--bento-subtle)]">· {mention.date}</span>}
                    </div>
                    <p className="text-xs font-semibold text-[var(--bento-text)] leading-snug">
                      {mention.quote ? `“${mention.quote}”` : mention.headline}
                    </p>
                    {mention.quote && (
                      <p className="text-[11px] text-[var(--bento-muted)]">{mention.headline}</p>
                    )}
                    {mention.url && (
                      <a
                        href={mention.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--accent-pill-text)] hover:underline"
                      >
                        <span>Read feature</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Remove press mention"
                    onClick={() => setPressCoverage((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[var(--bento-subtle)] hover:text-red-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
