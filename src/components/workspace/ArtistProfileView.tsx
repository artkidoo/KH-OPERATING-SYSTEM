import React, { useState, useEffect, useRef, useCallback } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  User,
  Save,
  CheckCircle2,
  Globe,
  Copy,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Loader2,
  Check,
  Palette,
} from "lucide-react";
import { ArtistDNA } from "../../types";
import { GenreSelector } from "./GenreSelector";
import { COMMON_TIMEZONES } from "../../utils/releaseOperations";

const CAREER_STAGE_OPTIONS = [
  "Building Foundations",
  "Emerging & Active",
  "Scaling & Professional",
];

const VISUAL_VIBE_PRESETS = [
  { id: "", label: "Auto (Matched to Genre & Song Story)", mode: "auto" as const },
  { id: "Lagos Sunset Terracotta", label: "Lagos Sunset Terracotta (Dark · Warm Analog)", mode: "dark" as const },
  { id: "Ivory Vinyl Editorial", label: "Ivory Vinyl Editorial (Light Paper · Editorial Serif)", mode: "light" as const },
  { id: "Cream Paper Zine", label: "Cream Paper Zine (Light Paper · Brutalist Narrow)", mode: "light" as const },
  { id: "Warm Linen Acoustic", label: "Warm Linen Acoustic (Light Paper · Warm Analog)", mode: "light" as const },
  { id: "Silver Gallery Swiss", label: "Silver Gallery Swiss (Light Paper · Swiss Clean)", mode: "light" as const },
  { id: "Midnight Cobalt Chrome", label: "Midnight Cobalt Chrome (Dark · Kinetic Club)", mode: "dark" as const },
  { id: "Warm Amber Film Noir", label: "Warm Amber Film Noir (Dark · Editorial Serif)", mode: "dark" as const },
  { id: "Emerald Studio Luxe", label: "Emerald Studio Luxe (Dark · Swiss Clean)", mode: "dark" as const },
  { id: "Ultraviolet Club Pulse", label: "Ultraviolet Club Pulse (Dark · Kinetic Club)", mode: "dark" as const },
  { id: "Obsidian Crimson Editorial", label: "Obsidian Crimson Editorial (Dark · Brutalist Narrow)", mode: "dark" as const },
  { id: "Indigo Highlife Gold", label: "Indigo Highlife Gold (Dark · Editorial Serif)", mode: "dark" as const },
  { id: "Teal Lagoon Coastal", label: "Teal Lagoon Coastal (Dark · Swiss Clean)", mode: "dark" as const },
];

const TYPOGRAPHY_MOOD_OPTIONS = [
  { value: "", label: "Auto (Matched to Archetype)" },
  { value: "editorial_serif", label: "Editorial Serif (Classic · Magazine)" },
  { value: "brutalist_narrow", label: "Brutalist Narrow (Bold · High Impact)" },
  { value: "swiss_clean", label: "Swiss Clean (Architectural · Modern)" },
  { value: "kinetic_club", label: "Kinetic Club (Wide · Nightlife)" },
  { value: "warm_analog", label: "Warm Analog (Vinyl · Soulful)" },
];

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
  const [showOptionalIdentity, setShowOptionalIdentity] = useState(false);
  const [showMoreLinks, setShowMoreLinks] = useState(false);
  const [showShowcasePanel, setShowShowcasePanel] = useState(false);

  // Grounded AI SEO Bio Assistant state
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

  // 1. Identity, Sound & Career Context
  const [stageName, setStageName] = useState("");
  const [artistName, setArtistName] = useState("");
  const [genre, setGenre] = useState("");
  const [secondaryGenres, setSecondaryGenres] = useState<string[]>([]);
  const [syncGenresToReleases, setSyncGenresToReleases] = useState(true);
  const [subgenre, setSubgenre] = useState("");
  const [location, setLocation] = useState("");
  const [timezone, setTimezone] = useState("");
  const [careerStage, setCareerStage] = useState("");
  const [audienceDemographics, setAudienceDemographics] = useState("");
  const [goals, setGoals] = useState("");
  const [bio, setBio] = useState("");

  // Links (primary upfront + optional expanded)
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

  // 2. Public Showcase & Discovery (Optional)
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

  // Visual Identity & Aesthetic Controls (synced into Campaign & Promo Engines)
  const [visualVibe, setVisualVibe] = useState("");
  const [themeMode, setThemeMode] = useState<"auto" | "dark" | "light">("auto");
  const [typographyMood, setTypographyMood] = useState("");
  const [brandPrimaryColor, setBrandPrimaryColor] = useState("");
  const [brandSecondaryColor, setBrandSecondaryColor] = useState("");
  const [brandAccentColor, setBrandAccentColor] = useState("");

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

          const prefs = (dna.preferences || {}) as Record<string, any>;
          const cols = (prefs.preferredColours || dna.preferredColours || {}) as Record<string, any>;
          setVisualVibe(typeof prefs.visualVibe === "string" ? prefs.visualVibe : "");
          setThemeMode(
            prefs.themeMode === "light" || prefs.themeMode === "dark" ? prefs.themeMode : "auto"
          );
          setTypographyMood(typeof prefs.typographyMood === "string" ? prefs.typographyMood : "");
          setBrandPrimaryColor(typeof cols.primary === "string" ? cols.primary : "");
          setBrandSecondaryColor(typeof cols.secondary === "string" ? cols.secondary : "");
          setBrandAccentColor(typeof cols.accent === "string" ? cols.accent : "");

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
        } else if (mounted) {
          setArtistName(activeWorkspace?.name || "");
          setGenre(activeWorkspace?.genreOrNiche || "");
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
      preferredColours:
        brandPrimaryColor || brandSecondaryColor || brandAccentColor
          ? {
              ...(existing.preferredColours || {}),
              ...(brandPrimaryColor ? { primary: brandPrimaryColor } : {}),
              ...(brandSecondaryColor ? { secondary: brandSecondaryColor } : {}),
              ...(brandAccentColor ? { accent: brandAccentColor } : {}),
            }
          : existing.preferredColours,
      preferences: {
        ...(existing.preferences || {}),
        visualVibe: visualVibe.trim() || undefined,
        themeMode: themeMode === "auto" ? undefined : themeMode,
        typographyMood: typographyMood.trim() || undefined,
        preferredColours:
          brandPrimaryColor || brandSecondaryColor || brandAccentColor
            ? {
                ...(existing.preferences?.preferredColours || {}),
                ...(brandPrimaryColor ? { primary: brandPrimaryColor } : {}),
                ...(brandSecondaryColor ? { secondary: brandSecondaryColor } : {}),
                ...(brandAccentColor ? { accent: brandAccentColor } : {}),
              }
            : undefined,
      },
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
    visualVibe,
    themeMode,
    typographyMood,
    brandPrimaryColor,
    brandSecondaryColor,
    brandAccentColor,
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
    [activeWorkspace?.id, buildPayload, onNotify, publicSlug, saveArtistDNA]
  );

  // Debounced autosave covering all profile fields including showcase lists & collaboration settings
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
    visualVibe,
    themeMode,
    typographyMood,
    brandPrimaryColor,
    brandSecondaryColor,
    brandAccentColor,
    isLoading,
    persistDNA,
  ]);

  const coreSignals = [
    { name: "Stage or Artist Name", filled: Boolean((stageName || artistName).trim()) },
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
              One central profile powering your releases, press kits, opportunities, and studio direction—set once and reuse everywhere.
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
              className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold shadow-sm transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? "Saving..." : "Save Artist DNA"}</span>
            </button>
          </div>
        </div>

        {/* Essential Profile Completeness (optional fields never penalize readiness) */}
        <div className="pt-4 border-t border-[var(--bento-border)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--bento-text)]">
              Core Identity Readiness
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
              To unlock full release &amp; press automation, add: {missingCore.join(" · ")}. Everything else is optional.
            </p>
          ) : (
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Core identity ready—auto-fills Releases, Documents, and Opportunities.</span>
            </p>
          )}
        </div>
      </header>

      {/* SECTION 1: CORE IDENTITY & GROUNDED BIO */}
      <section className="bento-card p-5 sm:p-7 space-y-6">
        <div className="flex items-center gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)]">
              1. Core Identity &amp; Bio
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Three essentials power your Releases, Documents, and Opportunities. Everything else is optional.
            </p>
          </div>
        </div>

        {/* 3 Essential Core Fields */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Stage / Artist Name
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
              placeholder="e.g. KAYDO"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
            <GenreSelector
              primaryGenre={genre}
              onPrimaryGenreChange={setGenre}
              secondaryGenres={secondaryGenres}
              onSecondaryGenresChange={setSecondaryGenres}
              primaryLabel="Primary Genre"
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
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Artist Bio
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
            placeholder="A clear paragraph about your sound, story, and verified releases—reused across press kits, EPKs, and opportunities."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
          />

          <input
            type="text"
            value={bioFocusNotes}
            onChange={(e) => setBioFocusNotes(e.target.value)}
            placeholder="Optional prompt note for AI bio draft (e.g. highlight analog synth production or upcoming tour)"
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
                <p className="text-xs text-[var(--bento-text)] leading-relaxed">
                  {bioDraft.fullBio}
                </p>
              </div>

              <div className="space-y-1 pt-2 border-t border-[var(--bento-border)]">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                  Short One-Liner &amp; Search Summary
                </p>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  {bioDraft.shortBio}
                </p>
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
                    setBioDraft(null);
                    onNotify("Applied full SEO bio draft.", "success");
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

        {/* Collapsible Optional Identity Details & Streaming/Social Channels */}
        <div className="pt-3 border-t border-[var(--bento-border)] space-y-4">
          <button
            type="button"
            onClick={() => setShowOptionalIdentity((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            {showOptionalIdentity ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            <span>Optional Identity Details &amp; Channels (Location, Credits, Streaming Links)</span>
          </button>

          {showOptionalIdentity && (
            <div className="space-y-5 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Credit / Legal Name <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="e.g. Samuel Adeyemi or Kaelo Sound"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Subgenre / Sound <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={subgenre}
                    onChange={(e) => setSubgenre(e.target.value)}
                    placeholder="e.g. Warm Afro-Fusion, Analog Soul"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    City / Location <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Lagos / London"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Timezone <span className="text-[var(--bento-subtle)] font-normal">(optional · used by Rollout Scheduler)</span>
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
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

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Career Stage <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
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
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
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
                    Listener Audience <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={audienceDemographics}
                    onChange={(e) => setAudienceDemographics(e.target.value)}
                    placeholder="e.g. Late-night R&B & Afro-fusion fans"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Primary Career Goal <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    placeholder="e.g. Build pre-release momentum & playlists"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              {/* Visual Identity, Vibe Preset & Palette */}
              <div className="pt-3 border-t border-[var(--bento-border)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Palette className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                      Visual Identity, Vibe &amp; Palette <span className="normal-case font-normal">(powers Campaign Kits &amp; Promo Packs)</span>
                    </h3>
                  </div>
                  {(visualVibe || themeMode !== "auto" || typographyMood || brandPrimaryColor || brandSecondaryColor || brandAccentColor) && (
                    <button
                      type="button"
                      onClick={() => {
                        setVisualVibe("");
                        setThemeMode("auto");
                        setTypographyMood("");
                        setBrandPrimaryColor("");
                        setBrandSecondaryColor("");
                        setBrandAccentColor("");
                      }}
                      className="text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                    >
                      Reset to Auto
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Visual Vibe Archetype
                    </label>
                    <select
                      value={visualVibe}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVisualVibe(val);
                        const match = VISUAL_VIBE_PRESETS.find((p) => p.id === val);
                        if (match && match.mode !== "auto") {
                          setThemeMode(match.mode);
                        }
                      }}
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                    >
                      {VISUAL_VIBE_PRESETS.map((preset) => (
                        <option key={preset.id || "auto"} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Theme Mode
                    </label>
                    <select
                      value={themeMode}
                      onChange={(e) => setThemeMode(e.target.value as "auto" | "dark" | "light")}
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                    >
                      <option value="auto">Auto (Matched to Archetype)</option>
                      <option value="dark">Dark Studio</option>
                      <option value="light">Light Editorial Paper</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Typography Feel
                    </label>
                    <select
                      value={typographyMood}
                      onChange={(e) => setTypographyMood(e.target.value)}
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                    >
                      {TYPOGRAPHY_MOOD_OPTIONS.map((opt) => (
                        <option key={opt.value || "auto"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 max-w-md">
                  <label className="flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-[11px] text-[var(--bento-text)] cursor-pointer">
                    <input
                      type="color"
                      value={brandPrimaryColor || "#18181B"}
                      onChange={(e) => setBrandPrimaryColor(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="truncate">Primary</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-[11px] text-[var(--bento-text)] cursor-pointer">
                    <input
                      type="color"
                      value={brandSecondaryColor || "#27272A"}
                      onChange={(e) => setBrandSecondaryColor(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="truncate">Secondary</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-[11px] text-[var(--bento-text)] cursor-pointer">
                    <input
                      type="color"
                      value={brandAccentColor || "#FF1E1E"}
                      onChange={(e) => setBrandAccentColor(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="truncate">Accent</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--bento-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Links &amp; Channels <span className="normal-case font-normal">(optional)</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowMoreLinks((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                  >
                    {showMoreLinks ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>{showMoreLinks ? "Fewer platforms" : "More platforms (YouTube, SoundCloud, X)"}</span>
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
                    placeholder="Website / Link Hub URL"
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
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2 (OPTIONAL): PUBLIC ARTIST SHOWCASE */}
      <section className="bento-card p-5 sm:p-6 space-y-4">
        <button
          type="button"
          onClick={() => setShowShowcasePanel((v) => !v)}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[var(--bento-text)]">
                Public Artist Showcase <span className="text-xs font-normal text-[var(--bento-subtle)]">(optional)</span>
              </h2>
              <p className="text-xs text-[var(--bento-muted)] truncate">
                {publicEnabled
                  ? `Live at ${publicUrl}`
                  : "Share a clean public artist page and press link when ready."}
              </p>
            </div>
          </div>
          {showShowcasePanel ? (
            <ChevronUp className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          )}
        </button>

        {showShowcasePanel && (
          <div className="pt-4 border-t border-[var(--bento-border)] space-y-4">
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
      </section>
    </div>
  );
}
