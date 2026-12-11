import React, { useState } from "react";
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
import { PageVectorHero } from "./PageVectorHero";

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
    id: "cover",
    tag: "DSP Primary · 1:1",
    title: "Master Cover Art",
    spec: "3000×3000px sRGB · Clean typography & safe-zone variants",
    checklist: ["Uncompressed RGB master export", "Streaming thumbnail legibility QA", "Streaming-safe parental & title lockup"],
  },
  {
    id: "canvas",
    tag: "Streaming Motion · 9:16",
    title: "Spotify Canvas & Loops",
    spec: "8-second seamless vertical motion loops for DSP playback",
    checklist: ["9:16 vertical loop timing", "Visual continuity with sleeve palette", "Apple Motion & Reels crop variants"],
  },
  {
    id: "epk",
    tag: "Press & Booking · PDF",
    title: "EPK & Release Dossier",
    spec: "Artist biography, streaming highlights, and press-ready photography",
    checklist: ["Print-ready A4 press layout", "Curated editorial & quote framing", "Verified contact & booking routing"],
  },
  {
    id: "rollout",
    tag: "Social Rollout · 4:5 / 9:16",
    title: "Countdown & Teaser Kits",
    spec: "Pre-save cards, tracklist announcements, and listening party visuals",
    checklist: ["Pre-save announcement frames", "Lyric & tracklist sequence cards", "Launch-week countdown story pack"],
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
  const [selectedFormatId, setSelectedFormatId] = useState<(typeof RELEASE_FORMATS)[number]["id"]>("cover");

  const activeFormat =
    RELEASE_FORMATS.find((item) => item.id === selectedFormatId) || RELEASE_FORMATS[0];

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
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="artists"
        eyebrow="For Artists · Artist Release OS"
        title="Release architecture for independent musicians."
        description="Unify your artist identity, 3000×3000 cover art, and studio rollout deliverables inside one calm operating workspace."
        actions={
          <>
            <button
              id="for-artists-primary-cta"
              type="button"
              onClick={() => handleArtistWorkspace("releases")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{user ? "Open Artist Workspace" : "Launch Artist OS"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              id="for-artists-brief-cta"
              type="button"
              onClick={() => openBriefModal("artist")}
              className="workspace-os-panel inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
              <span>Start Release Brief</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("for-businesses")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-transparent px-3.5 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>For Businesses</span>
            </button>
          </>
        }
      />

      {/* Core Pillars: Transparent Frosted OS Modules */}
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
                className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)] shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--bento-subtle)] tabular-nums">
                      {item.number}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--bento-muted)]">
                    {item.meta}
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleArtistWorkspace(item.section)}
                  className="w-full min-h-9 py-1.5 px-3 rounded-xl border border-[var(--bento-border)] bg-transparent hover:border-[var(--accent-border)] hover:text-[var(--accent-pill-text)] text-xs font-semibold text-[var(--bento-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span className="truncate">{item.actionLabel}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Interactive Deliverable Specifications Stage */}
      <section className="workspace-os-stage relative overflow-hidden p-4 sm:p-7 space-y-5">
        <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-20" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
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
            className="workspace-os-panel inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
            <span>View Resources</span>
          </button>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 workspace-os-glass divide-y divide-[var(--bento-border)] overflow-hidden">
            {RELEASE_FORMATS.map((fmt) => {
              const selected = fmt.id === activeFormat.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setSelectedFormatId(fmt.id)}
                  className={`workspace-os-row w-full p-4 text-left flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                    selected ? "bg-[var(--accent-light)]" : ""
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)]">
                      {fmt.tag}
                    </div>
                    <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                      {fmt.title}
                    </div>
                    <p className="text-xs text-[var(--bento-muted)]">{fmt.spec}</p>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      selected
                        ? "text-[var(--accent-pill-text)] translate-x-0.5"
                        : "text-[var(--bento-subtle)]"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5 workspace-os-glass p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Format Inspector
                </span>
                <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                  {activeFormat.tag}
                </span>
              </div>
              <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                {activeFormat.title}
              </h3>
              <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                {activeFormat.spec}
              </p>
              <ul className="space-y-2 pt-2 border-t border-[var(--bento-border)]">
                {activeFormat.checklist.map((point) => (
                  <li key={point} className="flex items-start gap-2 text-xs text-[var(--bento-text)]">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="w-full min-h-10 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity cursor-pointer"
            >
              <span>Brief {activeFormat.title}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-Step Workflow Matrix */}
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
              className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-2"
            >
              <div>
                <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)] tabular-nums">
                  {item.step}.
                </span>
                <h3 className="mt-1.5 font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--bento-muted)]">
                  {item.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Bottom Two-Column Conversion Strip */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-5">
        <div className="workspace-os-glass p-3.5 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4">
          <div className="space-y-2 sm:space-y-2.5">
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono font-bold text-[var(--bento-muted)] uppercase">
              <FileText className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
              <span className="truncate">Press &amp; Release Docs</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-sm sm:text-lg font-bold text-[var(--bento-text)]">
              Clean EPKs, release schedules, and liner credits.
            </h3>
            <ul className="space-y-1.5 text-[11px] sm:text-xs text-[var(--bento-muted)]">
              <li className="flex items-start gap-1.5 sm:gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>Artist-only document templates separated from corporate packs</span>
              </li>
              <li className="flex items-start gap-1.5 sm:gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>Export clean printable PDFs for managers, press, and labels</span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => handleArtistWorkspace("documents")}
            className="w-full sm:w-fit min-h-9 sm:min-h-10 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-transparent px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
          >
            <span className="truncate">Open Press Docs</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        <div className="workspace-os-glass border-[var(--accent-border)] bg-[var(--accent-light)] p-3.5 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4">
          <div className="space-y-2.5">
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
              className="workspace-os-panel min-h-10 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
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
