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
} from "lucide-react";
import {
  ArtistDNA,
  ArtistDnaCorrectionRequest,
  ArtistPressMention,
  ArtistVisualIdentitySpec,
  Asset,
  CreativeIdentityRevisionEvent,
  CreativeIdentityStatus,
} from "../../types";
import { GenreSelector } from "./GenreSelector";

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

export function ArtistProfileView({
  onNotify,
  viewMode = "both",
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  viewMode?: "dna" | "identity" | "both";
  onNavigateSection?: (sec: string) => void;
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
      setLikenessConsentApproved(Boolean(dna.likenessConsentApproved));
      setCorrectionRequests(Array.isArray(dna.factualCorrectionRequests) ? dna.factualCorrectionRequests : []);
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
    return () => {
      mounted = false;
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [activeWorkspace?.id, hydrateFromDna, loadArtistDNA, activeWorkspace?.genreOrNiche, activeWorkspace?.name]);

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

  const showDnaSections = viewMode !== "identity";
  const showIdentitySection = viewMode !== "dna";

  return (
    <div className="workspace-page space-y-6 max-w-5xl mx-auto">
      {viewMode === "identity" && (
        <header className="bento-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              Creative Department · Visual Identity
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight truncate">
              {stageName.trim() || artistName.trim() || "Artist"} — Visual Identity
            </h1>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              Visual direction developed by KeedoHub Studio from your Artist DNA and approved photography. Review proposals, request changes, or inspect approved versions below.
            </p>
          </div>
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection("profile")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>Edit Artist DNA</span>
            </button>
          )}
        </header>
      )}

      {/* Header & 5 Essentials Readiness */}
      {showDnaSections && (
      <>
      <header className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              Artist DNA
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight truncate">
              {stageName.trim() || artistName.trim() || "Your Artist Profile"}
            </h1>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              Your essential factual artist profile used across Releases, EPKs, Opportunities, and KeedoHub&apos;s Creative Studio.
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

        <div className="pt-4 border-t border-[var(--bento-border)] space-y-2">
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
              Complete the required fields: {missingRequired.join(" · ")}.
            </p>
          ) : (
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>All 5 core Artist DNA essentials are complete.</span>
            </p>
          )}
        </div>
      </header>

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
                Your stage name, country/location, and official artist portrait.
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
                Select 1 primary genre and up to 2 secondary genres (maximum 3 genres total).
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
                Short factual biography used across press kits, EPKs, and release rollouts.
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

      {/* SECTION 4: STREAMING & SOCIAL LINKS (OPTIONAL) */}
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                4. Streaming &amp; Social Links <span className="text-xs font-normal text-[var(--bento-subtle)]">(Optional)</span>
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Music streaming profiles, social channels, and your optional Public Artist Showcase.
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
            placeholder="Official Website / Smart Link"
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

        {/* Collapsible EPK Press & Highlights */}
        <div className="pt-3 border-t border-[var(--bento-border)] space-y-4">
          <button
            type="button"
            onClick={() => setShowEpkDetails((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Newspaper className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  EPK Contact, Highlights &amp; Press Coverage <span className="text-xs font-normal text-[var(--bento-subtle)]">(Optional · Syncs to Documents)</span>
                </h3>
                <p className="text-xs text-[var(--bento-muted)] truncate">
                  {highlights.length} highlights · {pressCoverage.length} press clippings · {pressAssets.length} uploaded portraits
                </p>
              </div>
            </div>
            {showEpkDetails ? (
              <ChevronUp className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
            )}
          </button>

          {showEpkDetails && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="EPK Cover Tagline"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={bookingContact}
                  onChange={(e) => setBookingContact(e.target.value)}
                  placeholder="Booking / Mgmt Contact"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="email"
                  value={pressEmail}
                  onChange={(e) => setPressEmail(e.target.value)}
                  placeholder="Press & Booking Email"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={pressPhone}
                  onChange={(e) => setPressPhone(e.target.value)}
                  placeholder="Press Desk Telephone"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>

              <textarea
                rows={2}
                value={shortBio}
                onChange={(e) => setShortBio(e.target.value)}
                placeholder="Optional 2-sentence EPK opener..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)]"
              />

              {pressAssets.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--bento-text)]">
                    Uploaded Press Portraits ({pressAssets.length})
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {pressAssets.map((asset) => {
                      const isPrimary = Boolean(pressPhotoUrl && asset.url === pressPhotoUrl);
                      return (
                        <div
                          key={asset.id}
                          className={`rounded-lg border overflow-hidden bg-[var(--bento-bg)] ${
                            isPrimary ? "border-[var(--accent-color)]" : "border-[var(--bento-border)]"
                          }`}
                        >
                          <img
                            src={asset.url}
                            alt={asset.name || "Press photo"}
                            className="aspect-square w-full object-cover"
                          />
                          <div className="p-1.5 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPressPhotoUrl(asset.url || "");
                                onNotify("Primary artist portrait updated.", "success");
                              }}
                              className="text-[10px] font-semibold text-[var(--accent-pill-text)] truncate cursor-pointer"
                            >
                              <Star className={`w-3 h-3 inline mr-0.5 ${isPrimary ? "fill-current" : ""}`} />
                              {isPrimary ? "Primary" : "Select"}
                            </button>
                            <button
                              type="button"
                              aria-label="Delete photo"
                              onClick={async () => {
                                if (!activeWorkspace?.id) return;
                                await api.assets.delete(activeWorkspace.id, asset.id);
                                setPressAssets((prev) => prev.filter((a) => a.id !== asset.id));
                                if (pressPhotoUrl === asset.url) setPressPhotoUrl("");
                              }}
                              className="text-[var(--bento-subtle)] hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Highlights */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--bento-text)]">
                  <Award className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  <span>Career Highlights ({highlights.length})</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHighlightInput}
                    onChange={(e) => setNewHighlightInput(e.target.value)}
                    placeholder="e.g. Performed at Lagos Afro-Indie Showcase 2026"
                    className="flex-1 min-w-0 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newHighlightInput.trim();
                      if (!clean) return;
                      setHighlights((prev) => [...prev, clean].slice(0, 15));
                      setNewHighlightInput("");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                {highlights.map((item, idx) => (
                  <div
                    key={`${idx}-${item.slice(0, 12)}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => setHighlights((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[var(--bento-subtle)] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Press Mentions */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--bento-text)]">
                    Press Coverage ({pressCoverage.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPressFormOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{pressFormOpen ? "Close" : "Add Press Mention"}</span>
                  </button>
                </div>
                {pressFormOpen && (
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={pressDraft.publication}
                        onChange={(e) => setPressDraft((p) => ({ ...p, publication: e.target.value }))}
                        placeholder="Publication *"
                        className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={pressDraft.date}
                        onChange={(e) => setPressDraft((p) => ({ ...p, date: e.target.value }))}
                        placeholder="Date"
                        className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="url"
                        value={pressDraft.url}
                        onChange={(e) => setPressDraft((p) => ({ ...p, url: e.target.value }))}
                        placeholder="Article URL"
                        className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={pressDraft.headline}
                      onChange={(e) => setPressDraft((p) => ({ ...p, headline: e.target.value }))}
                      placeholder="Article Headline *"
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!pressDraft.publication.trim() || !pressDraft.headline.trim()) {
                          onNotify("Enter publication and headline.", "error");
                          return;
                        }
                        const item: ArtistPressMention = {
                          id: `press_${Date.now().toString(36)}`,
                          publication: pressDraft.publication.trim(),
                          headline: pressDraft.headline.trim(),
                          date: pressDraft.date.trim() || undefined,
                          quote: pressDraft.quote.trim() || undefined,
                          url: pressDraft.url.trim() || undefined,
                        };
                        setPressCoverage((prev) => [item, ...prev].slice(0, 15));
                        setPressDraft({ publication: "", headline: "", date: "", quote: "", url: "" });
                        setPressFormOpen(false);
                      }}
                      className="rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Save Press Mention
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
      </>
      )}

      {viewMode === "dna" && (
        <section className="bento-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[var(--accent-border)]/60">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                Visual Identity lives in Creative Dept
              </h2>
              <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                Status: <strong className="text-[var(--bento-text)]">{statusMeta.label}</strong>. Review proposals, approve visual direction, request revisions, and browse version history in Creative Dept.
              </p>
            </div>
          </div>
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection("visual-identity")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>{hasPendingProposal ? "Review Proposal" : "Open Visual Identity"}</span>
            </button>
          )}
        </section>
      )}

      {/* SECTION 5: KEEDOHUB CREATIVE IDENTITY (ADMIN-MANAGED, ARTIST-APPROVED) */}
      {showIdentitySection && (
      <section className="bento-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">
                5. Creative Identity (Crafted by KeedoHub Studio)
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                KeedoHub&apos;s creative directors craft your visual direction from your Artist DNA and photography. You always review and approve before anything goes live.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(identityHistory.length > 0 || identityRevisionEvents.length > 0) && (
              <button
                type="button"
                onClick={() => setShowIdentityHistory((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                <span>History</span>
              </button>
            )}
            <span
              className={`inline-flex items-center gap-1.5 border px-3 py-1 text-[11px] font-bold shrink-0 ${statusMeta.badgeClass}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{statusMeta.label}</span>
            </span>
          </div>
        </div>

        {/* Likeness Consent Control */}
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[var(--bento-text)]">
              Artist Likeness Consent
            </div>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Control whether KeedoHub Studio may reference your uploaded artist photographs in cover art and promotional artwork proposals.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={likenessConsentApproved}
              disabled={savingLikeness}
              onChange={(e) => void handleToggleLikenessConsent(e.target.checked)}
              className="rounded border-[var(--bento-border)]"
            />
            <span>{likenessConsentApproved ? "Consent Granted" : "Consent Not Granted"}</span>
          </label>
        </div>

        <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{statusMeta.helper}</p>

        {artistIdentityFeedback && (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 px-3.5 py-2.5 text-xs text-[var(--bento-text)]">
            <span className="font-semibold">Your latest feedback:</span> {artistIdentityFeedback}
          </div>
        )}

        {/* Active Identity Preservation Banner when reviewing a newer proposal */}
        {hasPendingProposal && approvedVisualIdentity && (
          <div className="border-l-2 border-emerald-500/70 bg-emerald-500/[0.04] px-3.5 py-2.5 text-xs text-[var(--bento-text)]">
            Currently active:{" "}
            <strong className="tabular-nums">
              {approvedVisualIdentity.directionName} (v{approvedVisualIdentity.versionNumber || 1})
            </strong>
            . It remains active across your workspace until you approve this new proposal.
          </div>
        )}

        {!activeDisplayIdentity ? (
          <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 text-center space-y-2">
            <Sparkles className="w-6 h-6 mx-auto text-[var(--accent-pill-text)] opacity-80" />
            <p className="text-sm font-bold text-[var(--bento-text)]">
              No Creative Identity proposal published yet
            </p>
            <p className="text-xs text-[var(--bento-muted)] max-w-lg mx-auto">
              Complete the 5 required Artist DNA essentials above so KeedoHub&apos;s Creative Department can develop and publish a Creative Identity proposal for your approval.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold tabular-nums">
                  {hasPendingProposal
                    ? `Studio Proposal Pending Approval · v${activeDisplayIdentity.versionNumber || 1}`
                    : `Approved Active Identity · v${activeDisplayIdentity.versionNumber || 1}`}
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {activeDisplayIdentity.directionName}
                </h3>
                {activeDisplayIdentity.approvedAt && !hasPendingProposal && (
                  <p className="text-[11px] text-[var(--bento-subtle)]">
                    Approved {formatIdentityDate(activeDisplayIdentity.approvedAt)}
                  </p>
                )}
              </div>

              {hasPendingProposal && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => void handleRespondCreativeIdentity("approve")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Identity</span>
                  </button>
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => setShowRevisionInput((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-bold text-sky-300 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Request Changes</span>
                  </button>
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => {
                      if (!identityFeedbackDraft.trim()) {
                        setShowRevisionInput(true);
                        onNotify("Please enter a short note explaining why you are declining.", "info");
                        return;
                      }
                      void handleRespondCreativeIdentity("reject");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>

            {showRevisionInput && hasPendingProposal && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3.5 space-y-2.5">
                <label className="block text-xs font-bold text-sky-200">
                  Feedback for KeedoHub Studio
                </label>
                <textarea
                  rows={2}
                  value={identityFeedbackDraft}
                  onChange={(e) => setIdentityFeedbackDraft(e.target.value)}
                  placeholder="Share what colors, typography, mood, or visual boundaries should change…"
                  className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRevisionInput(false)}
                    className="px-3 py-1 text-xs text-[var(--bento-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={respondingIdentity}
                    onClick={() => void handleRespondCreativeIdentity("request_changes")}
                    className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500 cursor-pointer"
                  >
                    Send Revision Notes
                  </button>
                </div>
              </div>
            )}

            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              {activeDisplayIdentity.directionSummary}
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 space-y-2.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Color Palette
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {(
                    [
                      { key: "primary", label: "Primary" },
                      { key: "secondary", label: "Secondary" },
                      { key: "accent", label: "Accent" },
                      { key: "canvas", label: "Canvas" },
                      { key: "ink", label: "Ink" },
                    ] as const
                  ).map((sw) => (
                    <div
                      key={sw.key}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2 flex flex-col items-center gap-1"
                    >
                      <span
                        className="w-7 h-7 rounded border border-white/15"
                        style={{ backgroundColor: activeDisplayIdentity.colorPalette[sw.key] }}
                      />
                      <span className="text-[10px] font-semibold text-[var(--bento-text)]">{sw.label}</span>
                      <span className="text-[9px] font-mono text-[var(--bento-subtle)] uppercase">
                        {activeDisplayIdentity.colorPalette[sw.key]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 space-y-2">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Typography &amp; Visual Mood
                </span>
                <div className="text-xs text-[var(--bento-text)]">
                  <strong>Mood:</strong> {activeDisplayIdentity.visualMood}
                </div>
                <div className="text-xs text-[var(--bento-text)]">
                  <strong>Display Font:</strong> {activeDisplayIdentity.typographyDirection.headingFont} ·{" "}
                  <strong>Body Font:</strong> {activeDisplayIdentity.typographyDirection.bodyFont}
                </div>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  {activeDisplayIdentity.typographyDirection.treatmentNotes}
                </p>
              </div>
            </div>

            {/* Artist-Safe Extended Guidelines */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border-t border-[var(--bento-border)] pt-4 text-xs">
              <div className="space-y-3">
                {activeDisplayIdentity.photographyTreatment && (
                  <div>
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                      Photography &amp; Portrait Treatment
                    </span>
                    <p className="text-[var(--bento-text)] leading-relaxed">
                      {activeDisplayIdentity.photographyTreatment}
                    </p>
                  </div>
                )}

                {Array.isArray(activeDisplayIdentity.imageryRules) &&
                  activeDisplayIdentity.imageryRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Imagery Guidance
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.imageryRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.compositionRules) &&
                  activeDisplayIdentity.compositionRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Composition &amp; Layout Principles
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.compositionRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.graphicElements) &&
                  activeDisplayIdentity.graphicElements.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Graphic Elements &amp; Visual Language
                      </span>
                      <p className="text-[var(--bento-muted)]">
                        {activeDisplayIdentity.graphicElements.join(" · ")}
                      </p>
                    </div>
                  )}
              </div>

              <div className="space-y-3">
                {Array.isArray(activeDisplayIdentity.preferredVisualFamilies) &&
                  activeDisplayIdentity.preferredVisualFamilies.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Preferred Visual Families
                      </span>
                      <p className="text-[var(--bento-text)]">
                        {activeDisplayIdentity.preferredVisualFamilies.join(" · ")}
                      </p>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.genreCulturalInfluences) &&
                  activeDisplayIdentity.genreCulturalInfluences.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Genre &amp; Cultural Influences
                      </span>
                      <p className="text-[var(--bento-muted)]">
                        {activeDisplayIdentity.genreCulturalInfluences.join(" · ")}
                      </p>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.consistencyRules) &&
                  activeDisplayIdentity.consistencyRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Visual Consistency Guide
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.consistencyRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(activeDisplayIdentity.avoidRules) &&
                  activeDisplayIdentity.avoidRules.length > 0 && (
                    <div>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                        Styles to Avoid
                      </span>
                      <ul className="space-y-1 text-[var(--bento-muted)]">
                        {activeDisplayIdentity.avoidRules.map((rule, i) => (
                          <li key={i}>— {rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            </div>

            {/* Safe Example Application Preview */}
            <div className="border-t border-[var(--bento-border)] pt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Example Application
                </span>
                <span className="text-[10px] text-[var(--bento-subtle)]">
                  Reference preview — final releases remain uniquely art-directed
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="p-5 flex flex-col justify-between min-h-[124px] border border-white/10"
                  style={{
                    backgroundColor: activeDisplayIdentity.colorPalette.canvas,
                    color: activeDisplayIdentity.colorPalette.ink,
                  }}
                >
                  <div
                    className="text-[10px] uppercase tracking-[0.18em] font-semibold"
                    style={{ color: activeDisplayIdentity.colorPalette.accent }}
                  >
                    {genre || "New Release"}
                  </div>
                  <div className="space-y-1">
                    <div
                      className="text-lg font-bold tracking-tight leading-tight"
                      style={{ fontFamily: activeDisplayIdentity.typographyDirection.headingFont }}
                    >
                      {stageName || artistName || "Artist Title"}
                    </div>
                    <div
                      className="text-[11px] opacity-80"
                      style={{ fontFamily: activeDisplayIdentity.typographyDirection.bodyFont }}
                    >
                      {activeDisplayIdentity.visualMood}
                    </div>
                  </div>
                </div>
                <div
                  className="p-5 flex flex-col justify-between min-h-[124px] border border-white/10"
                  style={{
                    backgroundColor: activeDisplayIdentity.colorPalette.primary,
                    color: activeDisplayIdentity.colorPalette.canvas,
                  }}
                >
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] opacity-85">
                    <span>Editorial Post</span>
                    <span
                      className="w-4 h-1 inline-block"
                      style={{ backgroundColor: activeDisplayIdentity.colorPalette.accent }}
                    />
                  </div>
                  <div
                    className="text-sm font-semibold leading-snug"
                    style={{ fontFamily: activeDisplayIdentity.typographyDirection.bodyFont }}
                  >
                    {activeDisplayIdentity.directionName}
                  </div>
                </div>
              </div>
            </div>

            {/* Safe Reference Artwork Previews */}
            {safeReferenceUrls.length > 0 && (
              <div className="border-t border-[var(--bento-border)] pt-4 space-y-2">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Reference Artwork &amp; Imagery
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {safeReferenceUrls.slice(0, 4).map((url, idx) => (
                    <a
                      key={`${url}-${idx}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="block border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden hover:border-[var(--accent-border)]"
                    >
                      <img
                        src={url}
                        alt={`Creative reference ${idx + 1}`}
                        className="w-full h-24 object-cover"
                        loading="lazy"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Approved Version & Revision History Drawer */}
        {showIdentityHistory && (identityHistory.length > 0 || identityRevisionEvents.length > 0) && (
          <div className="border-t border-[var(--bento-border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                Approved Version History
              </span>
              <span className="text-[10px] text-[var(--bento-subtle)]">
                Prior releases retain their original approved version
              </span>
            </div>

            {identityHistory.length > 0 && (
              <div className="divide-y divide-[var(--bento-border)] border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                {identityHistory.map((ver) => (
                  <div
                    key={ver.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[var(--bento-text)] tabular-nums">
                        v{ver.versionNumber || 1} — {ver.directionName}
                      </span>
                      <span className="ml-2 text-[11px] text-[var(--bento-muted)]">
                        {ver.approvedAt ? `Approved ${formatIdentityDate(ver.approvedAt)}` : ""}
                        {ver.supersededAt ? ` · Superseded ${formatIdentityDate(ver.supersededAt)}` : ""}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                      Superseded
                    </span>
                  </div>
                ))}
              </div>
            )}

            {identityRevisionEvents.length > 0 && (
              <div className="space-y-1">
                {identityRevisionEvents.slice(0, 8).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-[var(--bento-border)]/40 text-[11px]"
                  >
                    <span className="text-[var(--bento-muted)]">
                      {ev.note || ev.event.replace(/_/g, " ")}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                      {formatIdentityDate(ev.at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
