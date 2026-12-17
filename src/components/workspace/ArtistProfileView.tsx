import React, { useState, useEffect, useRef, useCallback } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  User,
  Palette,
  Save,
  CheckCircle2,
  Globe,
  Copy,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Sparkles,
  Loader2,
  Check,
} from "lucide-react";
import { ArtistDNA } from "../../types";

const VISUAL_MOOD_PRESETS = [
  "Minimalist Noir",
  "Warm 35mm Analog",
  "High-Contrast Editorial",
  "Afrofuturistic Neon",
  "Vintage Soul & Vinyl",
  "Soft Ethereal Film",
  "Raw Street Documentary",
  "Monochrome Studio",
];

const TYPOGRAPHY_CHARACTER_PRESETS = [
  "Bold Grotesk Display",
  "Editorial High-Contrast Serif",
  "Brutalist Condensed Sans",
  "Classic Monospace Credits",
  "Handwritten Personal Script",
];

const CAREER_STAGE_OPTIONS = [
  "Building Foundations",
  "Emerging & Active",
  "Scaling & Professional",
];

const RELEASE_STYLES = [
  {
    title: "Single-Driven Rollout",
    desc: "Lead with focused singles before a larger project era.",
  },
  {
    title: "Conceptual EP / Album",
    desc: "Multi-stage visual world with cohesive storytelling.",
  },
  {
    title: "Rapid Surprise Drop",
    desc: "Tight teaser window leading into launch week momentum.",
  },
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
  const [showVisualAssets, setShowVisualAssets] = useState(false);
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
  const [subgenre, setSubgenre] = useState("");
  const [location, setLocation] = useState("");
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

  // 2. Creative & Release Direction
  const [visualMood, setVisualMood] = useState("Minimalist Noir");
  const [typographyCharacter, setTypographyCharacter] = useState("Bold Grotesk Display");
  const [customTypographyMode, setCustomTypographyMode] = useState(false);
  const [directionNotes, setDirectionNotes] = useState("");
  const [preferredReleaseStyle, setPreferredReleaseStyle] = useState("Single-Driven Rollout");
  const [rolloutPace, setRolloutPace] = useState<"measured" | "standard" | "rapid">("standard");
  const [allowPerReleaseVisualOverride, setAllowPerReleaseVisualOverride] = useState(true);

  // Optional Visual Assets & Guardrails
  const [referencesText, setReferencesText] = useState("");
  const [photography, setPhotography] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [recurringCreativePreferences, setRecurringCreativePreferences] = useState("");
  const [toneDos, setToneDos] = useState("");
  const [toneDonts, setToneDonts] = useState("");

  // 3. Public Showcase & Discovery (Optional)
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

  // Draft row inputs for Showcase lists
  const [newShowTitle, setNewShowTitle] = useState("");
  const [newShowVenue, setNewShowVenue] = useState("");
  const [newShowDate, setNewShowDate] = useState("");
  const [newShowCity, setNewShowCity] = useState("");
  const [newShowTicket, setNewShowTicket] = useState("");
  const [newAnnTitle, setNewAnnTitle] = useState("");
  const [newAnnMsg, setNewAnnMsg] = useState("");
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");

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
          setGenre(dna.genre || activeWorkspace?.genreOrNiche || "");
          setSubgenre(dna.subgenre || dna.soundDescription || "");
          setLocation(dna.location || "");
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

          const cd = dna.creativeDirection || {};
          setVisualMood(
            cd.visualMood || dna.visualPersonality || dna.visualDirection || "Minimalist Noir"
          );

          const resolvedTypo =
            cd.typographyCharacter ||
            dna.typographyPreferences?.heading ||
            "Bold Grotesk Display";
          setTypographyCharacter(resolvedTypo);
          setCustomTypographyMode(!TYPOGRAPHY_CHARACTER_PRESETS.includes(resolvedTypo));

          const combinedNotes = [cd.directionNotes, cd.preferredImagery]
            .map((v) => String(v || "").trim())
            .filter(Boolean);
          const uniqueNotes = Array.from(new Set(combinedNotes)).join("\n\n");
          setDirectionNotes(
            uniqueNotes || dna.preferredVisualDirection || dna.designDirection || ""
          );

          const mergedRefs =
            cd.references ||
            (Array.isArray(dna.visualReferences) ? dna.visualReferences : []);
          const refsVal = Array.isArray(mergedRefs) ? mergedRefs.join("\n") : "";
          setReferencesText(refsVal);

          const photoVal = dna.photography
            ? Array.isArray(dna.photography)
              ? dna.photography.join("\n")
              : String(dna.photography)
            : "";
          setPhotography(photoVal);
          setLogoUrl(dna.logoUrl || "");

          const dosVal = dna.contentTone?.dos?.join("\n") || "";
          const dontsVal =
            dna.contentTone?.donts?.join("\n") ||
            (Array.isArray(dna.thingsToAvoid) ? dna.thingsToAvoid.join("\n") : "");
          setToneDos(dosVal);
          setToneDonts(dontsVal);

          const recVal =
            dna.recurringCreativePreferences ||
            (Array.isArray(dna.recurringThemes) ? dna.recurringThemes.join("\n") : "");
          setRecurringCreativePreferences(recVal);

          if (refsVal || photoVal || dna.logoUrl || dosVal || dontsVal || recVal) {
            setShowVisualAssets(true);
          }

          setPreferredReleaseStyle(dna.preferredReleaseStyle || "Single-Driven Rollout");
          setRolloutPace((dna.rolloutPace as "measured" | "standard" | "rapid") || "standard");
          setAllowPerReleaseVisualOverride(dna.allowPerReleaseVisualOverride !== false);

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
    const refs = referencesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const trimmedNotes = directionNotes.trim();
    const existing = loadedDnaRef.current || {};

    return {
      ...existing,
      artistName: artistName.trim(),
      stageName: stageName.trim(),
      bio: bio.trim(),
      story: bio.trim() || existing.story || "",
      genre: genre.trim(),
      subgenre: subgenre.trim(),
      soundDescription: subgenre.trim() || existing.soundDescription || "",
      location: location.trim(),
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
      creativeDirection: {
        visualMood: visualMood.trim(),
        preferredImagery: trimmedNotes || existing.creativeDirection?.preferredImagery || "",
        typographyCharacter: typographyCharacter.trim(),
        references: refs,
        directionNotes: trimmedNotes,
      },
      visualPersonality: visualMood.trim(),
      preferredVisualDirection: trimmedNotes,
      visualReferences: refs,
      photography: photography
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      logoUrl: logoUrl.trim(),
      typographyPreferences: {
        ...(existing.typographyPreferences || {}),
        heading: typographyCharacter.trim() || existing.typographyPreferences?.heading,
      },
      contentTone: {
        ...(existing.contentTone || {}),
        dos: toneDos
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        donts: toneDonts
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      },
      preferredReleaseStyle: preferredReleaseStyle.trim(),
      rolloutPace,
      allowPerReleaseVisualOverride,
      recurringCreativePreferences: recurringCreativePreferences.trim(),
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
    };
  }, [
    artistName,
    stageName,
    bio,
    genre,
    subgenre,
    location,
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
    visualMood,
    typographyCharacter,
    referencesText,
    directionNotes,
    photography,
    logoUrl,
    toneDos,
    toneDonts,
    preferredReleaseStyle,
    rolloutPace,
    allowPerReleaseVisualOverride,
    recurringCreativePreferences,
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
        const saved = await saveArtistDNA(buildPayload());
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
    subgenre,
    location,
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
    visualMood,
    typographyCharacter,
    referencesText,
    directionNotes,
    photography,
    logoUrl,
    toneDos,
    toneDonts,
    preferredReleaseStyle,
    rolloutPace,
    allowPerReleaseVisualOverride,
    recurringCreativePreferences,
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
    isLoading,
    persistDNA,
  ]);

  const coreSignals = [
    { name: "Stage or Artist Name", filled: Boolean((stageName || artistName).trim()) },
    { name: "Primary Genre", filled: Boolean(genre.trim()) },
    { name: "Artist Bio", filled: Boolean(bio.trim().length >= 20) },
    { name: "Visual Mood", filled: Boolean(visualMood.trim()) },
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Primary Genre
            </label>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="e.g. Afrobeats, Alt-R&B"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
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

      {/* SECTION 2: CREATIVE & RELEASE DIRECTION */}
      <section className="bento-card p-5 sm:p-7 space-y-6">
        <div className="flex items-center gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)]">
              2. Creative &amp; Release Direction
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Baseline aesthetic and rollout defaults for studio briefs—individual releases can always override these.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--bento-text)] mb-2">
            Visual Mood
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {VISUAL_MOOD_PRESETS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => setVisualMood(mood)}
                className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                  visualMood === mood
                    ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)] font-bold"
                    : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {mood}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Typography Character
            </label>
            <select
              value={
                customTypographyMode || !TYPOGRAPHY_CHARACTER_PRESETS.includes(typographyCharacter)
                  ? "__custom"
                  : typographyCharacter
              }
              onChange={(e) => {
                if (e.target.value === "__custom") {
                  setCustomTypographyMode(true);
                } else {
                  setCustomTypographyMode(false);
                  setTypographyCharacter(e.target.value);
                }
              }}
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] cursor-pointer"
            >
              {TYPOGRAPHY_CHARACTER_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
              <option value="__custom">Custom typography character...</option>
            </select>
            {(customTypographyMode || !TYPOGRAPHY_CHARACTER_PRESETS.includes(typographyCharacter)) && (
              <input
                type="text"
                value={typographyCharacter}
                onChange={(e) => setTypographyCharacter(e.target.value)}
                placeholder="Describe your custom typography style..."
                className="mt-2 w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
              Preferred Rollout Pace
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["measured", "standard", "rapid"] as const).map((pace) => (
                <button
                  key={pace}
                  type="button"
                  onClick={() => setRolloutPace(pace)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold capitalize cursor-pointer ${
                    rolloutPace === pace
                      ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-input)] text-[var(--bento-muted)]"
                  }`}
                >
                  {pace}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
            Aesthetic &amp; Imagery Direction <span className="text-[var(--bento-subtle)] font-normal">(optional)</span>
          </label>
          <textarea
            rows={2}
            value={directionNotes}
            onChange={(e) => setDirectionNotes(e.target.value)}
            placeholder="Describe recurring textures, photography lighting, or visual motifs across your releases (e.g. night street portraiture, tactile vinyl grain)."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
          />
        </div>

        {/* Release Style & Per-Release Override */}
        <div className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
          <label className="block text-xs font-semibold text-[var(--bento-text)]">
            Default Release Approach
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {RELEASE_STYLES.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => setPreferredReleaseStyle(item.title)}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  preferredReleaseStyle === item.title
                    ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                    : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <p className="text-xs font-bold text-[var(--bento-text)]">{item.title}</p>
                <p className="text-[11px] text-[var(--bento-muted)] mt-1 leading-snug">{item.desc}</p>
              </button>
            ))}
          </div>

          <label className="flex items-start gap-2.5 pt-1 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={allowPerReleaseVisualOverride}
              onChange={(e) => setAllowPerReleaseVisualOverride(e.target.checked)}
              className="mt-0.5 rounded border-[var(--bento-border)]"
            />
            <span>
              <span className="font-semibold text-[var(--bento-text)]">
                Allow each release to define its own visual direction
              </span>
              <span className="block text-[11px] text-[var(--bento-muted)]">
                Artist DNA sets your baseline while singles, EPs, or albums stay free to shift palette and mood.
              </span>
            </span>
          </label>
        </div>

        {/* Collapsible Optional Visual Assets & Guardrails */}
        <div className="pt-3 border-t border-[var(--bento-border)]">
          <button
            type="button"
            onClick={() => setShowVisualAssets((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            {showVisualAssets ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>Optional References, Wordmark &amp; Visual Guardrails</span>
          </button>

          {showVisualAssets && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Visual Reference URLs (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={referencesText}
                    onChange={(e) => setReferencesText(e.target.value)}
                    placeholder="Moodboard, photography, or sleeve inspiration URLs"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Press Photography URLs (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={photography}
                    onChange={(e) => setPhotography(e.target.value)}
                    placeholder="Cloud folder or press photo URLs"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Artist Wordmark / Logo URL
                  </label>
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://... SVG or PNG monogram"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Recurring Themes &amp; Release Notes
                  </label>
                  <input
                    type="text"
                    value={recurringCreativePreferences}
                    onChange={(e) => setRecurringCreativePreferences(e.target.value)}
                    placeholder="e.g. Lyric-first teasers, analog acoustic sessions"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                    Always Lean Into (Dos)
                  </label>
                  <textarea
                    rows={2}
                    value={toneDos}
                    onChange={(e) => setToneDos(e.target.value)}
                    placeholder="e.g. Tactile grain, generous negative space"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-rose-600 dark:text-rose-400 mb-1">
                    Things to Avoid (Don&apos;ts)
                  </label>
                  <textarea
                    rows={2}
                    value={toneDonts}
                    onChange={(e) => setToneDonts(e.target.value)}
                    placeholder="e.g. Stock 3D renders, neon pastel gradients"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: PUBLIC SHOWCASE & DISCOVERY (OPTIONAL) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                3. Public Showcase &amp; Discovery <span className="text-xs font-normal text-[var(--bento-subtle)]">(Optional)</span>
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Share your public bio, links, shows, and opted-in releases at a KeedoHub link. Private master audio stays hidden.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={publicEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setPublicEnabled(next);
                  if (next) setShowShowcasePanel(true);
                }}
              />
              <span>{publicEnabled ? "Public Live" : "Private Only"}</span>
            </label>
            <button
              type="button"
              onClick={() => setShowShowcasePanel((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              {showShowcasePanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>{showShowcasePanel ? "Hide details" : "Configure"}</span>
            </button>
          </div>
        </div>

        {showShowcasePanel && (
          <div className="space-y-5 pt-4 border-t border-[var(--bento-border)] text-xs">
            {/* Public URL & Slug */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                  Public Artist Slug
                </label>
                <input
                  type="text"
                  value={publicSlug}
                  onChange={(e) =>
                    setPublicSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))
                  }
                  placeholder={resolvedSlug || "artist-slug"}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-mono text-[var(--bento-text)]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={copyPublicUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Public URL</span>
                </button>
                {publicEnabled && (
                  <a
                    href={`/artist/${resolvedSlug}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Page</span>
                  </a>
                )}
              </div>
            </div>

            {/* Collaboration Discovery */}
            <div className="pt-3 border-t border-[var(--bento-border)] space-y-2.5">
              <label className="inline-flex items-center gap-2 font-semibold text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={openToCollaborations}
                  onChange={(e) => setOpenToCollaborations(e.target.checked)}
                />
                <span>List my profile in KeedoHub Collaboration Discovery (requires Public Live)</span>
              </label>
              {openToCollaborations && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={collaborationRoles}
                    onChange={(e) => setCollaborationRoles(e.target.value)}
                    placeholder="Roles seeking (e.g. Producer, Feature Vocalist, Mixing)"
                    className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                  <input
                    type="text"
                    value={collaborationNote}
                    onChange={(e) => setCollaborationNote(e.target.value)}
                    placeholder="Short collaboration note"
                    className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
              )}
            </div>

            {/* Support / Merch CTA */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[var(--bento-border)]">
              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Support / Merch Button Label
                </label>
                <input
                  type="text"
                  value={supportLabel}
                  onChange={(e) => setSupportLabel(e.target.value)}
                  placeholder="e.g. Support Vinyl & Merch Store"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Support / Merch URL
                </label>
                <input
                  type="url"
                  value={supportUrl}
                  onChange={(e) => setSupportUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            {/* Upcoming Shows */}
            <div className="pt-3 border-t border-[var(--bento-border)] space-y-2.5">
              <p className="font-semibold text-[var(--bento-text)]">Upcoming Shows &amp; Listening Sessions</p>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                <input
                  type="text"
                  value={newShowTitle}
                  onChange={(e) => setNewShowTitle(e.target.value)}
                  placeholder="Show title"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={newShowVenue}
                  onChange={(e) => setNewShowVenue(e.target.value)}
                  placeholder="Venue"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="date"
                  value={newShowDate}
                  onChange={(e) => setNewShowDate(e.target.value)}
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={newShowCity}
                  onChange={(e) => setNewShowCity(e.target.value)}
                  placeholder="City"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="url"
                  value={newShowTicket}
                  onChange={(e) => setNewShowTicket(e.target.value)}
                  placeholder="Ticket URL"
                  className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newShowTitle.trim() || !newShowDate) return;
                    setUpcomingShows((p) => [
                      ...p,
                      {
                        id: `shw_${Date.now()}`,
                        title: newShowTitle.trim(),
                        venue: newShowVenue.trim() || "TBA",
                        date: newShowDate,
                        city: newShowCity.trim() || "TBA",
                        ticketUrl: newShowTicket.trim() || undefined,
                      },
                    ]);
                    setNewShowTitle("");
                    setNewShowVenue("");
                    setNewShowCity("");
                    setNewShowTicket("");
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-2.5 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Show</span>
                </button>
              </div>
              {upcomingShows.length > 0 && (
                <div className="divide-y divide-[var(--bento-border)] border-t border-[var(--bento-border)]">
                  {upcomingShows.map((s) => (
                    <div key={s.id} className="flex items-center justify-between py-2 text-[11px]">
                      <span className="text-[var(--bento-text)]">
                        {s.date} · {s.title}
                        {s.venue ? ` @ ${s.venue}` : ""} ({s.city})
                      </span>
                      <button
                        type="button"
                        onClick={() => setUpcomingShows((p) => p.filter((x) => x.id !== s.id))}
                        aria-label={`Remove ${s.title}`}
                        className="text-rose-500 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fan Announcements & Featured Links */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--bento-border)]">
              <div className="space-y-2">
                <p className="font-semibold text-[var(--bento-text)]">Fan Announcements</p>
                <input
                  type="text"
                  value={newAnnTitle}
                  onChange={(e) => setNewAnnTitle(e.target.value)}
                  placeholder="Headline"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAnnMsg}
                    onChange={(e) => setNewAnnMsg(e.target.value)}
                    placeholder="Message to fans"
                    className="flex-1 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAnnTitle.trim() || !newAnnMsg.trim()) return;
                      setAnnouncements((p) => [
                        {
                          id: `ann_${Date.now()}`,
                          title: newAnnTitle.trim(),
                          body: newAnnMsg.trim(),
                          createdAt: new Date().toISOString(),
                        },
                        ...p,
                      ]);
                      setNewAnnTitle("");
                      setNewAnnMsg("");
                    }}
                    className="rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                  >
                    Post
                  </button>
                </div>
                {announcements.length > 0 && (
                  <div className="divide-y divide-[var(--bento-border)] border-t border-[var(--bento-border)]">
                    {announcements.map((a) => (
                      <div key={a.id} className="flex items-center justify-between py-1.5 text-[11px]">
                        <span className="truncate text-[var(--bento-text)]">{a.title}</span>
                        <button
                          type="button"
                          onClick={() => setAnnouncements((p) => p.filter((x) => x.id !== a.id))}
                          className="text-rose-500 hover:underline cursor-pointer shrink-0 ml-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-[var(--bento-text)]">Featured Links</p>
                <input
                  type="text"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  placeholder="Link label (e.g. Colors Session)"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newLinkLabel.trim() || !newLinkUrl.trim()) return;
                      setFeaturedLinks((p) => [
                        ...p,
                        { id: `lnk_${Date.now()}`, label: newLinkLabel.trim(), url: newLinkUrl.trim() },
                      ]);
                      setNewLinkLabel("");
                      setNewLinkUrl("");
                    }}
                    className="rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {featuredLinks.length > 0 && (
                  <div className="divide-y divide-[var(--bento-border)] border-t border-[var(--bento-border)]">
                    {featuredLinks.map((l) => (
                      <div key={l.id} className="flex items-center justify-between py-1.5 text-[11px]">
                        <span className="truncate text-[var(--bento-text)]">{l.label}</span>
                        <button
                          type="button"
                          onClick={() => setFeaturedLinks((p) => p.filter((x) => x.id !== l.id))}
                          className="text-rose-500 hover:underline cursor-pointer shrink-0 ml-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
