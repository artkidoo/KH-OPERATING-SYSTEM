import React, { useState, useEffect, useRef, useCallback } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import {
  User,
  Palette,
  Sliders,
  Save,
  Sparkles,
  CheckCircle2,
  Globe,
  Copy,
  ExternalLink,
  ChevronDown,
  ChevronUp,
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
  const [showExtraVisualDetails, setShowExtraVisualDetails] = useState(false);

  // Section 1: Identity & Links
  const [artistName, setArtistName] = useState("");
  const [stageName, setStageName] = useState("");
  const [bio, setBio] = useState("");
  const [genre, setGenre] = useState("");
  const [subgenre, setSubgenre] = useState("");
  const [location, setLocation] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [twitter, setTwitter] = useState("");
  const [youtube, setYoutube] = useState("");
  const [spotify, setSpotify] = useState("");
  const [appleMusic, setAppleMusic] = useState("");
  const [audiomack, setAudiomack] = useState("");
  const [soundcloud, setSoundcloud] = useState("");
  const [youtubeMusic, setYoutubeMusic] = useState("");

  // Section 2: Creative Identity & Visuals (artist-centered direction, no mandatory colors)
  const [visualMood, setVisualMood] = useState("Minimalist Noir");
  const [preferredImagery, setPreferredImagery] = useState("");
  const [typographyCharacter, setTypographyCharacter] = useState("Bold Grotesk Display");
  const [referencesText, setReferencesText] = useState("");
  const [directionNotes, setDirectionNotes] = useState("");
  const [photography, setPhotography] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [toneDos, setToneDos] = useState("");
  const [toneDonts, setToneDonts] = useState("");

  // Section 3: Release Information & Preferences
  const [preferredReleaseStyle, setPreferredReleaseStyle] = useState("Single-Driven Rollout");
  const [rolloutPace, setRolloutPace] = useState<"measured" | "standard" | "rapid">("standard");
  const [allowPerReleaseVisualOverride, setAllowPerReleaseVisualOverride] = useState(true);
  const [recurringCreativePreferences, setRecurringCreativePreferences] = useState("");
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState("");
  const [upcomingShows, setUpcomingShows] = useState<Array<{ id: string; title: string; venue: string; date: string; city: string; ticketUrl?: string }>>([]);
  const [announcements, setAnnouncements] = useState<Array<{ id: string; title: string; body: string; linkUrl?: string; createdAt: string }>>([]);
  const [featuredLinks, setFeaturedLinks] = useState<Array<{ id: string; label: string; url: string }>>([]);
  const [supportLabel, setSupportLabel] = useState("");
  const [supportUrl, setSupportUrl] = useState("");
  const [openToCollaborations, setOpenToCollaborations] = useState(false);
  const [collaborationRoles, setCollaborationRoles] = useState("");
  const [collaborationNote, setCollaborationNote] = useState("");

  const [newShowTitle, setNewShowTitle] = useState("");
  const [newShowVenue, setNewShowVenue] = useState("");
  const [newShowDate, setNewShowDate] = useState("");
  const [newShowCity, setNewShowCity] = useState("");
  const [newShowTicket, setNewShowTicket] = useState("");
  const [newAnnTitle, setNewAnnTitle] = useState("");
  const [newAnnMsg, setNewAnnMsg] = useState("");
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");

  // Preserve legacy hidden fields untouched if present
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
          setGenre(dna.genre || "");
          setSubgenre(dna.subgenre || dna.soundDescription || "");
          setLocation(dna.location || "");
          setWebsite(dna.website || "");

          if (dna.socialLinks) {
            setInstagram(dna.socialLinks.instagram || "");
            setTiktok(dna.socialLinks.tiktok || "");
            setTwitter(dna.socialLinks.twitter || "");
            setYoutube(dna.socialLinks.youtube || "");
          }
          if (dna.streamingLinks) {
            setSpotify(dna.streamingLinks.spotify || "");
            setAppleMusic(dna.streamingLinks.appleMusic || "");
            setAudiomack(dna.streamingLinks.audiomack || "");
            setSoundcloud(dna.streamingLinks.soundcloud || "");
            setYoutubeMusic(dna.streamingLinks.youtubeMusic || "");
          }

          const cd = dna.creativeDirection || {};
          setVisualMood(
            cd.visualMood ||
              dna.visualPersonality ||
              dna.visualDirection ||
              "Minimalist Noir"
          );
          setPreferredImagery(
            cd.preferredImagery ||
              dna.preferredVisualDirection ||
              dna.designDirection ||
              ""
          );
          setTypographyCharacter(
            cd.typographyCharacter ||
              dna.typographyPreferences?.heading ||
              "Bold Grotesk Display"
          );
          const mergedRefs =
            cd.references ||
            (Array.isArray(dna.visualReferences) ? dna.visualReferences : []);
          setReferencesText(Array.isArray(mergedRefs) ? mergedRefs.join("\n") : "");
          setDirectionNotes(cd.directionNotes || dna.preferredVisualDirection || "");

          if (dna.photography) {
            setPhotography(Array.isArray(dna.photography) ? dna.photography.join("\n") : dna.photography);
          }
          setLogoUrl(dna.logoUrl || "");
          if (dna.contentTone) {
            if (dna.contentTone.dos) setToneDos(dna.contentTone.dos.join("\n"));
            if (dna.contentTone.donts) setToneDonts(dna.contentTone.donts.join("\n"));
          }

          setPreferredReleaseStyle(dna.preferredReleaseStyle || "Single-Driven Rollout");
          setRolloutPace((dna.rolloutPace as "measured" | "standard" | "rapid") || "standard");
          setAllowPerReleaseVisualOverride(dna.allowPerReleaseVisualOverride !== false);
          setRecurringCreativePreferences(
            dna.recurringCreativePreferences ||
              (Array.isArray(dna.recurringThemes) ? dna.recurringThemes.join("\n") : "")
          );
          setPublicEnabled(Boolean(dna.publicEnabled));
          setPublicSlug(dna.publicSlug || "");
          setUpcomingShows(
            Array.isArray(dna.upcomingShows)
              ? dna.upcomingShows.map((s) => ({ ...s, venue: s.venue || "" }))
              : []
          );
          setAnnouncements(
            Array.isArray(dna.announcements)
              ? dna.announcements.map((a) => ({
                  ...a,
                  body: a.body || (a as any).message || "",
                }))
              : []
          );
          setFeaturedLinks(Array.isArray(dna.featuredLinks) ? dna.featuredLinks : []);
          setSupportLabel(dna.supportCta?.label || "");
          setSupportUrl(dna.supportCta?.url || "");
          setOpenToCollaborations(Boolean(dna.openToCollaborations));
          setCollaborationRoles(Array.isArray(dna.collaborationRoles) ? dna.collaborationRoles.join(", ") : "");
          setCollaborationNote(dna.collaborationNote || "");
        } else if (mounted) {
          setArtistName(activeWorkspace?.name || "");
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

    fetchDNA();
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

    const existing = loadedDnaRef.current || {};
    return {
      ...existing,
      artistName: artistName.trim(),
      stageName: stageName.trim(),
      bio: bio.trim(),
      story: bio.trim() || existing.story || "",
      genre: genre.trim(),
      subgenre: subgenre.trim(),
      location: location.trim(),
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
        preferredImagery: preferredImagery.trim(),
        typographyCharacter: typographyCharacter.trim(),
        references: refs,
        directionNotes: directionNotes.trim(),
      },
      visualPersonality: visualMood.trim(),
      preferredVisualDirection: directionNotes.trim() || preferredImagery.trim(),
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
      publicSlug: publicSlug.trim() || undefined,
      upcomingShows,
      announcements,
      featuredLinks,
      supportCta: supportLabel.trim() && supportUrl.trim() ? { label: supportLabel.trim(), url: supportUrl.trim() } : undefined,
      openToCollaborations,
      collaborationRoles: collaborationRoles.split(",").map((s) => s.trim()).filter(Boolean),
      collaborationNote: collaborationNote.trim() || undefined,
    };
  }, [
    artistName,
    stageName,
    bio,
    genre,
    subgenre,
    location,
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
    preferredImagery,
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
          onNotify("Artist DNA saved cleanly across your release ecosystem.", "success");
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

  // Debounced progressive autosave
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
    preferredImagery,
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
    isLoading,
    persistDNA,
  ]);

  const fields = [
    { name: "Artist / Stage Name", filled: Boolean(artistName || stageName) },
    { name: "Genre", filled: Boolean(genre) },
    { name: "Artist Bio", filled: Boolean(bio) },
    { name: "Streaming or Social Link", filled: Boolean(spotify || appleMusic || audiomack || soundcloud || instagram || tiktok || youtube) },
    { name: "Visual Mood", filled: Boolean(visualMood) },
    { name: "Imagery & Aesthetic Notes", filled: Boolean(preferredImagery || directionNotes || referencesText) },
    { name: "Typography Character", filled: Boolean(typographyCharacter) },
    { name: "Release Preferences", filled: Boolean(preferredReleaseStyle) },
  ];

  const filledCount = fields.filter((f) => f.filled).length;
  const completionPct = Math.round((filledCount / fields.length) * 100);
  const resolvedSlug =
    publicSlug.trim() ||
    (stageName || artistName || activeWorkspace?.name || "artist")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const publicUrl =
    typeof window !== "undefined" ? `${window.location.origin}/artist/${resolvedSlug}` : `/artist/${resolvedSlug}`;

  const copyPublicUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      onNotify("Public Artist Profile link copied.", "success");
    }
  };

  return (
    <div className="workspace-page space-y-6 max-w-5xl mx-auto">
      {/* Header Summary */}
      <div className="workspace-os-stage rounded-3xl p-6 md:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Artist Creative Profile</span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-2xl md:text-3xl font-bold text-[var(--bento-text)]">
              {stageName || artistName || "Artist DNA"}
            </h1>
            <p className="text-xs md:text-sm text-[var(--bento-muted)] max-w-2xl">
              Your persistent creative profile for artwork direction, rollout strategy, and press assets—while keeping every release free to explore its own visual world.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="text-[11px] font-mono text-[var(--bento-subtle)]">
              {saveStatus === "saving"
                ? "Autosaving..."
                : saveStatus === "saved" && lastSavedAt
                ? `Saved ${lastSavedAt}`
                : saveStatus === "error"
                ? "Autosave paused"
                : "Autosave ready"}
            </span>
            <button
              type="button"
              onClick={() => void persistDNA(false)}
              disabled={isSaving}
              className="flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : "Save Artist DNA"}</span>
            </button>
          </div>
        </div>

        {/* Readiness Bar */}
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-bold text-[var(--bento-text)]">Creative Context Readiness</span>
            <span className="font-bold tabular-nums text-[var(--accent-pill-text)]">
              {completionPct}% Complete
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                completionPct >= 80 ? "bg-emerald-500" : completionPct >= 50 ? "bg-amber-500" : "bg-[var(--accent-color)]"
              }`}
              style={{ width: `${completionPct}%` }}
            />
          </div>
          {completionPct < 100 && (
            <p className="mt-2 text-[11px] text-[var(--bento-muted)]">
              Next helpful context: {fields.filter((f) => !f.filled).slice(0, 3).map((f) => f.name).join(" · ")}
            </p>
          )}
        </div>
      </div>

      {/* SECTION 1: IDENTITY & LINKS */}
      <section className="bento-card rounded-3xl p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)]">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)]">1. Identity &amp; Links</h2>
            <p className="text-xs text-[var(--bento-muted)]">
              How listeners, curators, and KeedoHub Studio recognize your music identity.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Artist Name
            </label>
            <input
              type="text"
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              placeholder="e.g. Samuel Adeyemi"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Stage Name / Moniker
            </label>
            <input
              type="text"
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              placeholder="e.g. KAYDO"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Primary Genre
            </label>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="e.g. Afrobeats, Alté, R&B"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Subgenre / Sound Character
            </label>
            <input
              type="text"
              value={subgenre}
              onChange={(e) => setSubgenre(e.target.value)}
              placeholder="e.g. Warm Afro-Fusion, Nocturnal Soul"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              City / Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Lagos, NG / London, UK"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
            Artist Bio &amp; Narrative
          </label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your sound, influences, and story in a concise paragraph."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[var(--bento-border)]">
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Streaming Profiles
            </h3>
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
              value={youtubeMusic}
              onChange={(e) => setYoutubeMusic(e.target.value)}
              placeholder="YouTube Music Artist / Channel URL"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <div className="grid grid-cols-2 gap-2">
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
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Social Channels &amp; Website
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Instagram (@handle)"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={tiktok}
                onChange={(e) => setTiktok(e.target.value)}
                placeholder="TikTok (@handle)"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={twitter}
                onChange={(e) => setTwitter(e.target.value)}
                placeholder="X / Twitter (@handle)"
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
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="Official Website / Link Hub URL"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: CREATIVE IDENTITY & VISUALS */}
      <section className="bento-card rounded-3xl p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)]">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)]">
              2. Creative Identity &amp; Visuals
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Compact visual mood, imagery character, and typography tone—never locking you into fixed business colors.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--bento-text)] mb-2">
            Visual Mood
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {VISUAL_MOOD_PRESETS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => setVisualMood(mood)}
                className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-all cursor-pointer ${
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
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Preferred Imagery
            </label>
            <input
              type="text"
              value={preferredImagery}
              onChange={(e) => setPreferredImagery(e.target.value)}
              placeholder="e.g. Night street portraiture, tactile vinyl sleeves, dramatic studio shadow"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Typography Character
            </label>
            <select
              value={TYPOGRAPHY_CHARACTER_PRESETS.includes(typographyCharacter) ? typographyCharacter : "__custom"}
              onChange={(e) => {
                if (e.target.value !== "__custom") setTypographyCharacter(e.target.value);
              }}
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] mb-2"
            >
              {TYPOGRAPHY_CHARACTER_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
              {!TYPOGRAPHY_CHARACTER_PRESETS.includes(typographyCharacter) && (
                <option value="__custom">{typographyCharacter}</option>
              )}
            </select>
            <input
              type="text"
              value={typographyCharacter}
              onChange={(e) => setTypographyCharacter(e.target.value)}
              placeholder="Custom typography character..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Artistic Direction Notes
            </label>
            <textarea
              rows={3}
              value={directionNotes}
              onChange={(e) => setDirectionNotes(e.target.value)}
              placeholder="Textures, camera feel, pacing, or lighting notes you return to across eras."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
              Optional Visual References (URLs, one per line)
            </label>
            <textarea
              rows={3}
              value={referencesText}
              onChange={(e) => setReferencesText(e.target.value)}
              placeholder="Pinterest moodboard, photography portfolio, or sleeve inspiration URLs"
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>
        </div>

        {/* Collapsible Extra Visual Assets & Guardrails */}
        <div className="pt-2 border-t border-[var(--bento-border)]">
          <button
            type="button"
            onClick={() => setShowExtraVisualDetails((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            {showExtraVisualDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>Optional Press Photos, Wordmark &amp; Visual Guardrails</span>
          </button>

          {showExtraVisualDetails && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Press Photography Folder / Asset URLs
                  </label>
                  <textarea
                    rows={2}
                    value={photography}
                    onChange={(e) => setPhotography(e.target.value)}
                    placeholder="Cloud folder or press photo URLs"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Artist Wordmark / Monogram URL
                  </label>
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://... SVG or PNG monogram"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-1">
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
                  <label className="block text-xs font-bold text-rose-600 dark:text-rose-400 mb-1">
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

      {/* SECTION 3: RELEASE INFORMATION & PREFERENCES */}
      <section className="bento-card rounded-3xl p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)]">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)]">
              3. Release Information &amp; Preferences
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Default rollout cadence, per-release visual freedom, and optional public artist showcase.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              title: "Single-Driven Rollout",
              desc: "Lead with focused singles before an EP or project era.",
            },
            {
              title: "Conceptual EP / Album",
              desc: "Multi-stage visual world with cohesive storytelling.",
            },
            {
              title: "Rapid Surprise Drop",
              desc: "Tight teaser window leading into launch week momentum.",
            },
          ].map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => setPreferredReleaseStyle(item.title)}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                preferredReleaseStyle === item.title
                  ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                  : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              <p className="text-xs font-bold text-[var(--bento-text)]">{item.title}</p>
              <p className="text-[11px] text-[var(--bento-muted)] mt-1">{item.desc}</p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div>
            <label className="block text-xs font-bold text-[var(--bento-text)] mb-1.5">
              Preferred Rollout Pace
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["measured", "standard", "rapid"] as const).map((pace) => (
                <button
                  key={pace}
                  type="button"
                  onClick={() => setRolloutPace(pace)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize cursor-pointer ${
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

          <label className="flex items-start gap-3 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={allowPerReleaseVisualOverride}
              onChange={(e) => setAllowPerReleaseVisualOverride(e.target.checked)}
              className="mt-1 rounded border-[var(--bento-border)]"
            />
            <span className="text-xs">
              <span className="font-bold text-[var(--bento-text)] block">
                Allow each release to define its own visual direction
              </span>
              <span className="text-[11px] text-[var(--bento-muted)]">
                Artist DNA guides baseline consistency while every single, EP, or album can shift palette, typography, and mood.
              </span>
            </span>
          </label>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
            Recurring Themes &amp; Release Notes
          </label>
          <textarea
            rows={2}
            value={recurringCreativePreferences}
            onChange={(e) => setRecurringCreativePreferences(e.target.value)}
            placeholder="e.g. Late-night Lagos warmth, lyric-first teasers, analog acoustic sessions"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-xs text-[var(--bento-text)]"
          />
        </div>

        {/* Public Artist Profile Opt-in */}
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Globe className="w-4 h-4 text-[var(--accent-pill-text)] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  Public Artist Showcase Page (Optional)
                </p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Publish your bio, links, and opted-in public releases at a shareable KeedoHub URL. Private master audio stays strictly hidden.
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={publicEnabled}
                onChange={(e) => setPublicEnabled(e.target.checked)}
              />
              <span>{publicEnabled ? "Public Enabled" : "Private Only"}</span>
            </label>
          </div>

          {publicEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--bento-border)] items-center">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                  Public Artist Slug
                </label>
                <input
                  type="text"
                  value={publicSlug}
                  onChange={(e) =>
                    setPublicSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")
                    )
                  }
                  placeholder={resolvedSlug || "artist-slug"}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs font-mono text-[var(--bento-text)]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end pt-3 sm:pt-0">
                <button
                  type="button"
                  onClick={copyPublicUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Public URL</span>
                </button>
                <a
                  href={`/artist/${resolvedSlug}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Page</span>
                </a>
              </div>
            </div>
          )}

          {/* Fan Hub Extensions: Shows, Announcements, Featured Links, Support CTA & Collab Opt-In */}
          <div className="space-y-4 pt-3 border-t border-[var(--bento-border)] text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Support / Merch CTA Label (Optional)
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
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Support CTA URL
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
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-2">
              <p className="font-bold text-[var(--bento-text)]">Upcoming Shows &amp; Listening Sessions</p>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                <input type="text" value={newShowTitle} onChange={(e) => setNewShowTitle(e.target.value)} placeholder="Show title" className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <input type="text" value={newShowVenue} onChange={(e) => setNewShowVenue(e.target.value)} placeholder="Venue (optional)" className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <input type="date" value={newShowDate} onChange={(e) => setNewShowDate(e.target.value)} className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <input type="text" value={newShowCity} onChange={(e) => setNewShowCity(e.target.value)} placeholder="City" className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <input type="url" value={newShowTicket} onChange={(e) => setNewShowTicket(e.target.value)} placeholder="Ticket URL" className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newShowTitle.trim() || !newShowDate) return;
                    setUpcomingShows((p) => [...p, { id: `shw_${Date.now()}`, title: newShowTitle.trim(), venue: newShowVenue.trim() || "TBA", date: newShowDate, city: newShowCity.trim() || "TBA", ticketUrl: newShowTicket.trim() || undefined }]);
                    setNewShowTitle(""); setNewShowVenue(""); setNewShowCity(""); setNewShowTicket("");
                  }}
                  className="rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-2.5 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                >
                  + Add Show
                </button>
              </div>
              {upcomingShows.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-[11px] bg-[var(--bento-elevated)] rounded-lg px-2.5 py-1.5">
                  <span>{s.date} · {s.title}{s.venue ? ` @ ${s.venue}` : ""} ({s.city})</span>
                  <button type="button" onClick={() => setUpcomingShows((p) => p.filter((x) => x.id !== s.id))} className="text-rose-500 cursor-pointer">Remove</button>
                </div>
              ))}
            </div>

            {/* Announcements & Featured Links */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-2">
                <p className="font-bold text-[var(--bento-text)]">Fan Announcements</p>
                <input type="text" value={newAnnTitle} onChange={(e) => setNewAnnTitle(e.target.value)} placeholder="Headline" className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <div className="flex gap-2">
                  <input type="text" value={newAnnMsg} onChange={(e) => setNewAnnMsg(e.target.value)} placeholder="Message to fans" className="flex-1 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAnnTitle.trim() || !newAnnMsg.trim()) return;
                      setAnnouncements((p) => [{ id: `ann_${Date.now()}`, title: newAnnTitle.trim(), body: newAnnMsg.trim(), createdAt: new Date().toISOString() }, ...p]);
                      setNewAnnTitle(""); setNewAnnMsg("");
                    }}
                    className="rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                  >
                    Post
                  </button>
                </div>
                {announcements.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-[11px] bg-[var(--bento-elevated)] rounded-lg px-2.5 py-1.5">
                    <span className="truncate">{a.title}</span>
                    <button type="button" onClick={() => setAnnouncements((p) => p.filter((x) => x.id !== a.id))} className="text-rose-500 cursor-pointer shrink-0 ml-2">Remove</button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-2">
                <p className="font-bold text-[var(--bento-text)]">Featured Links</p>
                <input type="text" value={newLinkLabel} onChange={(e) => setNewLinkLabel(e.target.value)} placeholder="Link label (e.g. Colors Session)" className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                <div className="flex gap-2">
                  <input type="url" value={newLinkUrl} onChange={(e) => setNewLinkUrl(e.target.value)} placeholder="https://..." className="flex-1 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newLinkLabel.trim() || !newLinkUrl.trim()) return;
                      setFeaturedLinks((p) => [...p, { id: `lnk_${Date.now()}`, label: newLinkLabel.trim(), url: newLinkUrl.trim() }]);
                      setNewLinkLabel(""); setNewLinkUrl("");
                    }}
                    className="rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {featuredLinks.map((l) => (
                  <div key={l.id} className="flex items-center justify-between text-[11px] bg-[var(--bento-elevated)] rounded-lg px-2.5 py-1.5">
                    <span className="truncate">{l.label}</span>
                    <button type="button" onClick={() => setFeaturedLinks((p) => p.filter((x) => x.id !== l.id))} className="text-rose-500 cursor-pointer shrink-0 ml-2">Remove</button>
                  </div>
                ))}
              </div>
            </div>

            {/* Collaboration Discovery Opt-in */}
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-2">
              <label className="inline-flex items-center gap-2 font-bold text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={openToCollaborations}
                  onChange={(e) => setOpenToCollaborations(e.target.checked)}
                />
                <span>List my artist profile in KeedoHub Collaboration Discovery (requires Public Profile enabled)</span>
              </label>
              {openToCollaborations && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <input
                    type="text"
                    value={collaborationRoles}
                    onChange={(e) => setCollaborationRoles(e.target.value)}
                    placeholder="Roles seeking (e.g. Producer, Feature Vocalist, Mixing)"
                    className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                  />
                  <input
                    type="text"
                    value={collaborationNote}
                    onChange={(e) => setCollaborationNote(e.target.value)}
                    placeholder="Short collaboration note"
                    className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs text-[var(--bento-subtle)]">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Changes automatically sync across Releases, Promotion &amp; Deliverables, and Documents.</span>
          </div>
          <button
            type="button"
            onClick={() => void persistDNA(false)}
            disabled={isSaving}
            className="flex items-center gap-2 rounded-xl bg-theme-accent px-6 py-2.5 text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Saving..." : "Save Artist DNA"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
