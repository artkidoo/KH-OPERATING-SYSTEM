import React from "react";
import { ActiveTab } from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  Check,
  Disc3,
  FileText,
  FolderLock,
  Layers,
  Music2,
  Send,
  Sparkles,
  Video,
} from "lucide-react";

interface ForArtistsPageProps {
  onNavigateTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
}

const ARTIST_PILLARS = [
  {
    number: "01",
    icon: Music2,
    meta: "Identity · Positioning",
    title: "Artist DNA & Aesthetic Direction",
    desc: "Store your sonic profile, visual references, palette rules, and press bio so every release shares one coherent voice.",
    actionLabel: "Open Artist Profile",
    section: "profile",
  },
  {
    number: "02",
    icon: Disc3,
    meta: "3000×3000 · DSP Ready",
    title: "Cover Artwork & Sleeve Systems",
    desc: "Commission single, EP, and album cover art formatted cleanly for Spotify, Apple Music, Tidal, and physical vinyl sleeves.",
    actionLabel: "Release Workspace",
    section: "releases",
  },
  {
    number: "03",
    icon: Video,
    meta: "Motion · Social Suites",
    title: "Rollout & Canvas Deliverables",
    desc: "Coordinate Spotify Canvas visualizers, countdown teasers, lyric cards, and vertical launch assets timed to release week.",
    actionLabel: "Creative Dept",
    section: "creative-department",
  },
  {
    number: "04",
    icon: FolderLock,
    meta: "Masters · Vault",
    title: "Permanent Asset Library",
    desc: "Keep approved masters, alternate crops, stems, and press portraits organized in one clean archive without expired links.",
    actionLabel: "Asset Library",
    section: "library",
  },
] as const;

const RELEASE_FORMATS = [
  {
    tag: "DSP Primary · 1:1",
    title: "Master Cover Art",
    spec: "3000×3000px sRGB · Clean typography & safe-zone variants",
  },
  {
    tag: "Streaming Motion · 9:16",
    title: "Spotify Canvas & Loops",
    spec: "8-second seamless vertical motion loops for DSP playback",
  },
  {
    tag: "Press & Booking · PDF",
    title: "EPK & Release Dossier",
    spec: "Artist biography, streaming highlights, and press-ready photography",
  },
  {
    tag: "Social Rollout · 4:5 / 9:16",
    title: "Countdown & Teaser Kits",
    spec: "Pre-save cards, tracklist announcements, and listening party visuals",
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Capture Artist DNA",
    desc: "Set your sound descriptors, audience context, and visual references once inside your dedicated Artist workspace.",
  },
  {
    step: "02",
    title: "Brief Your Next Milestone",
    desc: "Submit a single, EP, or album brief with target release dates, mood references, and required formats.",
  },
  {
    step: "03",
    title: "Studio Production & Review",
    desc: "KeedoHub directors craft tailored cover concepts and motion variants ready for side-by-side proofing.",
  },
  {
    step: "04",
    title: "Approve & Lock Masters",
    desc: "Sign off on final artwork, export DSP-ready files, and retain every deliverable permanently in My Work.",
  },
] as const;

export const ForArtistsPage: React.FC<ForArtistsPageProps> = ({
  onNavigateTab,
  openBriefModal,
  openSignup,
}) => {
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();

  const handleArtistWorkspace = (section?: string) => {
    if (!user) {
      openSignup("artist");
      return;
    }
    const artistWs = workspaces.find((w) => w.identityType === "artist");
    if (!artistWs && activeWorkspace && activeWorkspace.identityType !== "artist") {
      openBriefModal("artist");
      return;
    }
    if (artistWs) {
      switchWorkspace(artistWs.id);
    }
    onNavigateTab("command-center", section);
  };

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-8 animate-fade-in text-left">
      {/* Editorial Light-Friendly Hero Split */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span>For Artists</span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">Artist Release OS</span>
              </div>

              <h1
                className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.06]"
                style={{ textWrap: "balance" }}
              >
                Release architecture built for independent musicians.
              </h1>

              <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                Stop scattering cover drafts, press bios, and rollout visuals across chat threads.
                KeedoHub unifies your artist identity, release milestones, and managed studio
                production inside one calm operating workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                id="for-artists-primary-cta"
                type="button"
                onClick={() => handleArtistWorkspace("releases")}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>{user ? "Open Artist Workspace" : "Launch Artist OS"}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                id="for-artists-brief-cta"
                type="button"
                onClick={() => openBriefModal("artist")}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                <span>Start Release Brief</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("for-businesses")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-4 py-2.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Explore For Businesses</span>
              </button>
            </div>
          </div>

          {/* Transparent Animated Vector Artist Micro-Studio Showcase */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-transparent text-[var(--bento-text)] p-5 sm:p-6 flex flex-col justify-between items-center relative overflow-hidden min-h-[300px]">
            <div className="absolute top-3 left-3 flex items-center gap-1.5 font-mono text-[10px] text-[var(--bento-muted)] uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-red-500 kh-green-blink" />
              <span>Artist Release OS · Live Stage</span>
            </div>

            <div className="w-full max-w-[260px] aspect-square flex items-center justify-center relative my-auto">
              <svg viewBox="0 0 240 240" fill="none" className="w-full h-full drop-shadow-xl" aria-label="Animated Artist Microphone Vector">
                {/* Orbital Sound Waves */}
                <circle cx="120" cy="120" r="85" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="6 6" className="kh-vec-orbit" />
                <circle cx="120" cy="120" r="62" stroke="rgba(255,30,30,0.25)" strokeWidth="1.2" className="kh-vec-orbit" style={{ animationDuration: "16s" }} />

                {/* Studio Acoustic Equalizer Bars */}
                <rect x="55" y="90" width="6" height="60" rx="3" fill="#FF1E1E" fillOpacity="0.85" className="kh-vec-layer-pulse" />
                <rect x="68" y="70" width="6" height="80" rx="3" fill="rgba(255,255,255,0.25)" />
                <rect x="81" y="80" width="6" height="70" rx="3" fill="rgba(255,255,255,0.4)" className="kh-vec-layer-pulse" style={{ animationDelay: "0.4s" }} />
                
                <rect x="153" y="75" width="6" height="75" rx="3" fill="rgba(255,255,255,0.3)" />
                <rect x="166" y="85" width="6" height="65" rx="3" fill="#FF1E1E" fillOpacity="0.7" className="kh-vec-layer-pulse" style={{ animationDelay: "0.8s" }} />
                <rect x="179" y="95" width="6" height="55" rx="3" fill="rgba(255,255,255,0.2)" />

                {/* Microphone Stand & Vintage Capsule */}
                <path d="M120 145 V195" stroke="rgba(255,255,255,0.4)" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M95 195 H145" stroke="rgba(255,255,255,0.4)" strokeWidth="3.5" strokeLinecap="round" />
                
                {/* U-Yoke */}
                <path d="M96 95 V115 C96 132 104 140 120 140 C136 140 144 132 144 115 V95" stroke="#FF1E1E" strokeWidth="2.5" fill="none" />

                {/* Studio Mic Capsule */}
                <rect x="105" y="65" width="30" height="48" rx="15" fill="rgba(24,24,27,0.9)" stroke="rgba(255,255,255,0.8)" strokeWidth="2" />
                <line x1="105" y1="77" x2="135" y2="77" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                <line x1="105" y1="89" x2="135" y2="89" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                <line x1="105" y1="101" x2="135" y2="101" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />

                {/* Animated Vocal Wave / Signal Path */}
                <path d="M30 120 Q 60 80, 90 120 T 150 120 T 210 120" stroke="#FF1E1E" strokeWidth="2.5" fill="none" className="kh-vec-draw" />
              </svg>
            </div>

            <div className="w-full pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
              <span>Dynamic Artist Stage</span>
              <span className="text-[var(--bento-text)] font-bold">Transparent Vector</span>
            </div>
          </div>
        </div>
      </section>

      {/* Grid-Normalized Core Pillars (2-col mobile -> 4-col desktop) */}
      <section className="space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
              <span>Artist Capabilities</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
              Four Pillars of Release Readiness
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {ARTIST_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.number}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-border)] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-[var(--accent-pill-text)] shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--bento-subtle)] tabular-nums">
                      {item.number}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono text-[var(--bento-muted)]">
                    {item.meta}
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleArtistWorkspace(item.section)}
                  className="w-full min-h-9 py-1.5 px-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[11px] sm:text-xs font-semibold text-[var(--bento-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span className="truncate">{item.actionLabel}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Grid-Normalized Release Formats & Press Materials (2-col mobile -> 4-col desktop) */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
              <span>Deliverable Specifications</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
              Built for DSPs, Press &amp; Rollout Weeks
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("resources")}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
            <span>View Resources</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {RELEASE_FORMATS.map((fmt) => (
            <div
              key={fmt.title}
              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono text-[var(--accent-pill-text)] font-bold">
                  {fmt.tag}
                </div>
                <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                  {fmt.title}
                </h3>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug">
                {fmt.spec}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Grid-Normalized Workflow (2-col mobile -> 4-col desktop) */}
      <section className="space-y-4 sm:space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Artist Workflow</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            From Studio Concept to Final Master
          </h2>
        </div>

        <ol className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {WORKFLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 flex flex-col justify-between gap-2"
            >
              <div>
                <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)] tabular-nums">
                  {item.step}.
                </span>
                <h3 className="mt-1.5 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                  {item.title}
                </h3>
                <p className="mt-1 text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)]">
                  {item.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Bottom Two-Column Conversion Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5">
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--bento-muted)] uppercase">
              <FileText className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <span>Press &amp; Release Docs</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
              Clean EPKs, release schedules, and liner credits.
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--bento-muted)]">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Artist-only document templates separated from corporate packs</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Export clean printable PDFs for managers, press, and labels</span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => handleArtistWorkspace("documents")}
            className="w-fit min-h-10 inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Open Press Documents</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--accent-pill-text)] uppercase">
              <Sparkles className="w-4 h-4" />
              <span>Managed Studio Production</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
              Ready to brief your next single or project?
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Share your track mood, target platforms, and deadline. Review concepts inside your
              workspace and approve clean masters.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Start Artist Brief</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("portfolio")}
              className="min-h-10 inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>View Portfolio</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ForArtistsPage;
