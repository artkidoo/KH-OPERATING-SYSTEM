import React, { useEffect, useMemo, useState } from "react";
import { Edit3, Save, X, Globe, Music2, Palette, Sparkles, Lock, ExternalLink } from "lucide-react";
import { api } from "../../services/api";
import { COMMON_TIMEZONES } from "../../utils/releaseOperations";

export interface AdminArtistDnaPanelProps {
  workspaceId: string;
  workspaceName?: string;
  artistDna: Record<string, any> | null;
  canEdit: boolean;
  compact?: boolean;
  onUpdated?: (updatedDna: Record<string, any>) => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

const CAREER_STAGE_OPTIONS = [
  "",
  "Building Foundations",
  "Emerging & Active",
  "Growing Fanbase",
  "Scaling & Professional",
  "Established Independent",
];

const RELEASE_STYLES = [
  "Single-Driven Rollout",
  "Conceptual EP / Album",
  "Rapid Surprise Drop",
];

export const AdminArtistDnaPanel: React.FC<AdminArtistDnaPanelProps> = ({
  workspaceId,
  workspaceName,
  artistDna,
  canEdit,
  compact = false,
  onUpdated,
  onNotify,
}) => {
  const [dna, setDna] = useState<Record<string, any> | null>(artistDna);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Consolidated editable fields matching ArtistProfileView & ArtistDNARecord
  const [stageName, setStageName] = useState("");
  const [artistName, setArtistName] = useState("");
  const [genre, setGenre] = useState("");
  const [subgenre, setSubgenre] = useState("");
  const [location, setLocation] = useState("");
  const [timezone, setTimezone] = useState("");
  const [careerStage, setCareerStage] = useState("");
  const [audienceDemographics, setAudienceDemographics] = useState("");
  const [goals, setGoals] = useState("");
  const [bio, setBio] = useState("");

  const [website, setWebsite] = useState("");
  const [spotify, setSpotify] = useState("");
  const [appleMusic, setAppleMusic] = useState("");
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [youtube, setYoutube] = useState("");

  const [visualMood, setVisualMood] = useState("");
  const [typographyCharacter, setTypographyCharacter] = useState("");
  const [directionNotes, setDirectionNotes] = useState("");
  const [preferredReleaseStyle, setPreferredReleaseStyle] = useState("Single-Driven Rollout");
  const [rolloutPace, setRolloutPace] = useState("standard");
  const [allowPerReleaseVisualOverride, setAllowPerReleaseVisualOverride] = useState(true);
  const [toneDonts, setToneDonts] = useState("");

  const [publicEnabled, setPublicEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState("");
  const [openToCollaborations, setOpenToCollaborations] = useState(false);
  const [collaborationRoles, setCollaborationRoles] = useState("");
  const [collaborationNote, setCollaborationNote] = useState("");

  useEffect(() => {
    setDna(artistDna);
  }, [artistDna]);

  const hydrateForm = (source: Record<string, any> | null) => {
    const s = source || {};
    const cd = (s.creativeDirection && typeof s.creativeDirection === "object" ? s.creativeDirection : {}) as Record<string, any>;
    const sl = (s.socialLinks && typeof s.socialLinks === "object" ? s.socialLinks : {}) as Record<string, any>;
    const st = (s.streamingLinks && typeof s.streamingLinks === "object" ? s.streamingLinks : {}) as Record<string, any>;

    setStageName(s.stageName || "");
    setArtistName(s.artistName || s.artistIdentity || workspaceName || "");
    setGenre(s.genre || "");
    setSubgenre(s.subgenre || s.soundDescription || "");
    setLocation(s.location || "");
    setTimezone(s.timezone || "");
    setCareerStage(s.careerStage || s.preferences?.careerStage || "");
    setAudienceDemographics(s.audienceDemographics || "");
    setGoals(s.goals || "");
    setBio(s.bio || s.story || "");

    setWebsite(s.website || "");
    setSpotify(st.spotify || "");
    setAppleMusic(st.appleMusic || "");
    setInstagram(sl.instagram || "");
    setTiktok(sl.tiktok || "");
    setYoutube(sl.youtube || "");

    setVisualMood(cd.visualMood || s.visualPersonality || s.visualDirection || "");
    setTypographyCharacter(cd.typographyCharacter || s.typographyPreferences?.heading || "");
    setDirectionNotes(cd.directionNotes || cd.preferredImagery || s.preferredVisualDirection || "");
    setPreferredReleaseStyle(s.preferredReleaseStyle || "Single-Driven Rollout");
    setRolloutPace(s.rolloutPace || "standard");
    setAllowPerReleaseVisualOverride(s.allowPerReleaseVisualOverride !== false);
    const donts = Array.isArray(s.contentTone?.donts)
      ? s.contentTone.donts
      : Array.isArray(s.thingsToAvoid)
      ? s.thingsToAvoid
      : [];
    setToneDonts(donts.join(", "));

    setPublicEnabled(Boolean(s.publicEnabled));
    setPublicSlug(s.publicSlug || "");
    setOpenToCollaborations(Boolean(s.openToCollaborations));
    setCollaborationRoles(Array.isArray(s.collaborationRoles) ? s.collaborationRoles.join(", ") : "");
    setCollaborationNote(s.collaborationNote || "");
  };

  useEffect(() => {
    if (!editing) {
      hydrateForm(dna);
    }
  }, [dna, editing, workspaceName]);

  const summary = useMemo(() => {
    const s = dna || {};
    const cd = (s.creativeDirection && typeof s.creativeDirection === "object" ? s.creativeDirection : {}) as Record<string, any>;
    const sl = (s.socialLinks && typeof s.socialLinks === "object" ? s.socialLinks : {}) as Record<string, any>;
    const st = (s.streamingLinks && typeof s.streamingLinks === "object" ? s.streamingLinks : {}) as Record<string, any>;
    const activeLinks = [
      s.website ? { label: "Website", val: s.website } : null,
      st.spotify ? { label: "Spotify", val: st.spotify } : null,
      st.appleMusic ? { label: "Apple Music", val: st.appleMusic } : null,
      sl.instagram ? { label: "Instagram", val: sl.instagram } : null,
      sl.tiktok ? { label: "TikTok", val: sl.tiktok } : null,
      sl.youtube ? { label: "YouTube", val: sl.youtube } : null,
      st.audiomack ? { label: "Audiomack", val: st.audiomack } : null,
      st.soundcloud ? { label: "SoundCloud", val: st.soundcloud } : null,
    ].filter(Boolean) as Array<{ label: string; val: string }>;

    const populatedCount = [
      s.stageName || s.artistName || s.artistIdentity,
      s.genre,
      s.location,
      s.careerStage,
      s.bio || s.story,
      s.goals,
      cd.visualMood || s.visualDirection,
      activeLinks.length > 0 ? "links" : "",
    ].filter(Boolean).length;

    return { s, cd, activeLinks, completeness: Math.round((populatedCount / 8) * 100) };
  }, [dna]);

  const handleStartEdit = () => {
    if (!canEdit) return;
    setError(null);
    setStatusMsg(null);
    hydrateForm(dna);
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const prev = dna || {};
      const parsedDonts = toneDonts
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      const parsedRoles = collaborationRoles
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

      const payload: Record<string, any> = {
        stageName: stageName.trim(),
        artistName: artistName.trim(),
        artistIdentity: artistName.trim() || stageName.trim(),
        genre: genre.trim(),
        subgenre: subgenre.trim(),
        soundDescription: subgenre.trim(),
        location: location.trim(),
        timezone: timezone.trim(),
        careerStage: careerStage.trim(),
        audienceDemographics: audienceDemographics.trim(),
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
        creativeDirection: {
          ...(prev.creativeDirection || {}),
          visualMood: visualMood.trim(),
          typographyCharacter: typographyCharacter.trim(),
          directionNotes: directionNotes.trim(),
          preferredImagery: directionNotes.trim() || prev.creativeDirection?.preferredImagery || "",
        },
        preferredVisualDirection: directionNotes.trim(),
        preferredReleaseStyle: preferredReleaseStyle.trim(),
        rolloutPace: rolloutPace.trim() || "standard",
        allowPerReleaseVisualOverride,
        contentTone: {
          ...(prev.contentTone || {}),
          donts: parsedDonts,
        },
        thingsToAvoid: parsedDonts,
        publicEnabled,
        publicSlug: publicSlug.trim(),
        openToCollaborations,
        collaborationRoles: parsedRoles,
        collaborationNote: collaborationNote.trim(),
      };

      const res = await api.admin.updateWorkspaceArtistDna(workspaceId, payload);
      const updated = res.artistDNA || payload;
      setDna(updated);
      setEditing(false);
      setStatusMsg("Artist DNA updated and audited.");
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

  if (!dna && !editing) {
    return (
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 p-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-[var(--bento-text)]">No Artist DNA record saved yet</p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              This workspace has not completed its Artist DNA identity profile.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={handleStartEdit}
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
    <div className="space-y-3 text-xs">
      {/* Header / Role-Aware Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--accent-pill-text)]">
            {summary.completeness}% Profile Complete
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
              onClick={handleStartEdit}
              className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] hover:border-[var(--accent-border)] bg-[var(--bento-card)] text-[11px] font-bold text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              Edit Artist DNA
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

      {editing ? (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-4">
          {/* 1. Identity & Career */}
          <div className="space-y-2.5">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
              <Music2 className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              Identity &amp; Career Context
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Stage / Performing Name</label>
                <input
                  type="text"
                  value={stageName}
                  onChange={(e) => setStageName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Artist / Project Identity</label>
                <input
                  type="text"
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Primary Genre</label>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Subgenre / Sound</label>
                <input
                  type="text"
                  value={subgenre}
                  onChange={(e) => setSubgenre(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Location / City</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                >
                  <option value="">Auto / Browser default</option>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>{tz.label}</option>
                  ))}
                  {timezone && !COMMON_TIMEZONES.some((tz) => tz.value === timezone) && (
                    <option value={timezone}>{timezone}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Career Stage</label>
                <select
                  value={careerStage}
                  onChange={(e) => setCareerStage(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                >
                  {CAREER_STAGE_OPTIONS.map((opt) => (
                    <option key={opt || "__empty"} value={opt}>
                      {opt || "Not specified"}
                    </option>
                  ))}
                  {careerStage && !CAREER_STAGE_OPTIONS.includes(careerStage) && (
                    <option value={careerStage}>{careerStage}</option>
                  )}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Audience &amp; Listeners</label>
                <input
                  type="text"
                  value={audienceDemographics}
                  onChange={(e) => setAudienceDemographics(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Primary Career Goals</label>
                <input
                  type="text"
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Artist Bio &amp; Story</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          {/* 2. Digital & Streaming Links */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--bento-border)]">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              Streaming &amp; Social Links
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
              <input type="text" value={spotify} onChange={(e) => setSpotify(e.target.value)} placeholder="Spotify URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
              <input type="text" value={appleMusic} onChange={(e) => setAppleMusic(e.target.value)} placeholder="Apple Music URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
              <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="Instagram handle / URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
              <input type="text" value={tiktok} onChange={(e) => setTiktok(e.target.value)} placeholder="TikTok handle / URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
              <input type="text" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="YouTube URL" className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]" />
            </div>
          </div>

          {/* 3. Creative & Release Direction */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--bento-border)]">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              Creative &amp; Release Direction
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Visual Mood</label>
                <input
                  type="text"
                  value={visualMood}
                  onChange={(e) => setVisualMood(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Typography Character</label>
                <input
                  type="text"
                  value={typographyCharacter}
                  onChange={(e) => setTypographyCharacter(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Preferred Release Style</label>
                <select
                  value={preferredReleaseStyle}
                  onChange={(e) => setPreferredReleaseStyle(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                >
                  {RELEASE_STYLES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                  {preferredReleaseStyle && !RELEASE_STYLES.includes(preferredReleaseStyle) && (
                    <option value={preferredReleaseStyle}>{preferredReleaseStyle}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Rollout Pace</label>
                <select
                  value={rolloutPace}
                  onChange={(e) => setRolloutPace(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                >
                  <option value="measured">Measured</option>
                  <option value="standard">Standard</option>
                  <option value="rapid">Rapid</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Art Direction Notes</label>
              <textarea
                rows={2}
                value={directionNotes}
                onChange={(e) => setDirectionNotes(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Guardrails / Things to Avoid (comma-separated)</label>
                <input
                  type="text"
                  value={toneDonts}
                  onChange={(e) => setToneDonts(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={allowPerReleaseVisualOverride}
                  onChange={(e) => setAllowPerReleaseVisualOverride(e.target.checked)}
                />
                <span>Allow per-release visual direction overrides</span>
              </label>
            </div>
          </div>

          {/* 4. Public Showcase & Collaboration */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--bento-border)]">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              Public Showcase &amp; Collaborations
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicEnabled}
                  onChange={(e) => setPublicEnabled(e.target.checked)}
                />
                <span>Public Showcase Page Enabled</span>
              </label>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Public Slug</label>
                <input
                  type="text"
                  value={publicSlug}
                  onChange={(e) => setPublicSlug(e.target.value)}
                  placeholder="artist-slug"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs font-mono text-[var(--bento-text)]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={openToCollaborations}
                  onChange={(e) => setOpenToCollaborations(e.target.checked)}
                />
                <span>Open to Collaborations</span>
              </label>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Collaboration Roles (comma-separated)</label>
                <input
                  type="text"
                  value={collaborationRoles}
                  onChange={(e) => setCollaborationRoles(e.target.value)}
                  placeholder="Producer, Mixer, Director"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--bento-muted)] mb-1">Collaboration Note</label>
              <input
                type="text"
                value={collaborationNote}
                onChange={(e) => setCollaborationNote(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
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
          {/* Identity & Sound */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Identity &amp; Career
            </p>
            <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
              <dt className="text-[var(--bento-subtle)]">Artist</dt>
              <dd className="font-semibold text-[var(--bento-text)]">
                {summary.s.stageName || summary.s.artistName || summary.s.artistIdentity || "—"}
                {summary.s.stageName && summary.s.artistName && summary.s.stageName !== summary.s.artistName
                  ? ` (${summary.s.artistName})`
                  : ""}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Genre</dt>
              <dd className="text-[var(--bento-text)]">
                {[summary.s.genre, summary.s.subgenre || summary.s.soundDescription].filter(Boolean).join(" · ") || "—"}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Location</dt>
              <dd className="text-[var(--bento-text)]">
                {[summary.s.location, summary.s.timezone].filter(Boolean).join(" · ") || "—"}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Career Stage</dt>
              <dd className="text-[var(--bento-text)]">{summary.s.careerStage || "—"}</dd>
              <dt className="text-[var(--bento-subtle)]">Audience</dt>
              <dd className="text-[var(--bento-text)]">{summary.s.audienceDemographics || "—"}</dd>
              <dt className="text-[var(--bento-subtle)]">Goals</dt>
              <dd className="text-[var(--bento-text)]">{summary.s.goals || "—"}</dd>
            </dl>
            {(summary.s.bio || summary.s.story) && (
              <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed pt-1 border-t border-[var(--bento-border)]/60">
                {summary.s.bio || summary.s.story}
              </p>
            )}
          </div>

          {/* Creative Direction */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Creative &amp; Release Direction
            </p>
            <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
              <dt className="text-[var(--bento-subtle)]">Visual Mood</dt>
              <dd className="font-semibold text-[var(--bento-text)]">
                {summary.cd.visualMood || summary.s.visualPersonality || summary.s.visualDirection || "—"}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Typography</dt>
              <dd className="text-[var(--bento-text)]">
                {summary.cd.typographyCharacter || summary.s.typographyPreferences?.heading || "—"}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Release Style</dt>
              <dd className="text-[var(--bento-text)]">
                {[summary.s.preferredReleaseStyle, summary.s.rolloutPace].filter(Boolean).join(" · ") || "—"}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Per-Release Visual</dt>
              <dd className="text-[var(--bento-text)]">
                {summary.s.allowPerReleaseVisualOverride !== false ? "Overrides allowed" : "Locked to Artist DNA"}
              </dd>
              <dt className="text-[var(--bento-subtle)]">Avoid / Don&apos;ts</dt>
              <dd className="text-[var(--bento-text)]">
                {(summary.s.contentTone?.donts || summary.s.thingsToAvoid || []).join(", ") || "—"}
              </dd>
            </dl>
            {(summary.cd.directionNotes || summary.cd.preferredImagery || summary.s.preferredVisualDirection) && (
              <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed pt-1 border-t border-[var(--bento-border)]/60">
                {summary.cd.directionNotes || summary.cd.preferredImagery || summary.s.preferredVisualDirection}
              </p>
            )}
          </div>

          {/* Links & Public Showcase */}
          <div className={`rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 space-y-2 ${compact ? "" : "md:col-span-2"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                Presence, Showcase &amp; Collaboration
              </p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--bento-muted)]">
                <span>
                  Showcase:{" "}
                  <strong className={summary.s.publicEnabled ? "text-emerald-500" : "text-[var(--bento-text)]"}>
                    {summary.s.publicEnabled ? "Live" : "Private"}
                  </strong>
                </span>
                <span>
                  Collabs:{" "}
                  <strong className="text-[var(--bento-text)]">
                    {summary.s.openToCollaborations ? "Open" : "Closed"}
                  </strong>
                </span>
                <span>Shows: {Array.isArray(summary.s.upcomingShows) ? summary.s.upcomingShows.length : 0}</span>
              </div>
            </div>

            {summary.activeLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {summary.activeLinks.map((lnk) => (
                  <span
                    key={lnk.label}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-0.5 text-[11px] text-[var(--bento-text)]"
                  >
                    <span className="text-[var(--bento-muted)]">{lnk.label}:</span>
                    <span className="truncate max-w-[180px] font-mono">{lnk.val}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--bento-subtle)]">No streaming or social links recorded yet.</p>
            )}

            {summary.s.openToCollaborations && (
              <p className="text-[11px] text-[var(--bento-muted)]">
                <strong className="text-[var(--bento-text)]">Collab roles:</strong>{" "}
                {(summary.s.collaborationRoles || []).join(", ") || "General"}
                {summary.s.collaborationNote ? ` — ${summary.s.collaborationNote}` : ""}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
