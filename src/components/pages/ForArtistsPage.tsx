import React from "react";
import { ActiveTab } from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  Disc3,
  FileText,
  FolderLock,
  Music2,
  Send,
  Sparkles,
  Video,
} from "lucide-react";
import { PageTitleBar } from "./PageVectorHero";
import {
  ArtistSystemArchitectureVector,
  ReleaseAnatomyVector,
} from "./CreativeVisualExplainers";

interface ForArtistsPageProps {
  onNavigateTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist") => void;
  openSignup: (identity: "artist", destination?: "membership") => void;
}

const ARTIST_MODULES = [
  {
    number: "01",
    icon: Music2,
    meta: "Sound · Palette · Bio",
    title: "Artist DNA",
    summary: "Lock in your visual palette, sonic identity, and press biography once so every release looks unmistakably yours.",
    actionLabel: "Open DNA",
    section: "profile",
  },
  {
    number: "02",
    icon: Disc3,
    meta: "3000×3000 · sRGB",
    title: "Cover & Sleeves",
    summary: "Commission and approve DSP-compliant 3000×3000px sleeves calibrated to stand out cleanly at thumbnail size.",
    actionLabel: "Releases",
    section: "releases",
  },
  {
    number: "03",
    icon: Video,
    meta: "8s Loops · Social",
    title: "Motion & Rollout",
    summary: "Generate 30-day rollout prompts, vertical motion loops, lyric teaser frames, and countdown assets after drop day.",
    actionLabel: "Creative Dept",
    section: "creative-department",
  },
  {
    number: "04",
    icon: FolderLock,
    meta: "WAV · Stems · PDFs",
    title: "Asset Vault",
    summary: "Store 24-bit WAV masters, time-synced lyrics, split agreements, and press kits inside one organized artist vault.",
    actionLabel: "Library",
    section: "library",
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
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="For Artists · Artist Workspace"
        title="Release architecture built for independent musicians."
        description="Bring your Artist DNA, 3000×3000 cover direction, 7-pillar release readiness checks, and ongoing promotional kits into one connected artist workspace."
        actions={
          <>
            <button
              id="for-artists-primary-cta"
              type="button"
              onClick={() => handleArtistWorkspace("releases")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{user ? "Open Workspace" : "Start Workspace"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              id="for-artists-brief-cta"
              type="button"
              onClick={() => openBriefModal("artist")}
              className="workspace-os-panel inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
              <span>Start Brief</span>
            </button>
          </>
        }
      />

      {/* Interactive Visual Circuit: Artist DNA -> 4 Deliverables */}
      <ArtistSystemArchitectureVector onBrief={() => openBriefModal("artist")} />

      {/* 4 Workspace Modules (icon + clear explanation) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {ARTIST_MODULES.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.number}
              type="button"
              onClick={() => handleArtistWorkspace(item.section)}
              className="workspace-os-glass p-3.5 sm:p-5 text-left flex flex-col justify-between gap-3 hover:border-[var(--accent-border)] transition-colors cursor-pointer group"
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
                <div className="space-y-1">
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors">
                    {item.title}
                  </h3>
                  <div className="font-mono text-[10px] text-[var(--accent-pill-text)]">
                    {item.meta}
                  </div>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                    {item.summary}
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-pill-text)] pt-1">
                <span>{item.actionLabel}</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Visual 7-Point Release Anatomy Diagram */}
      <ReleaseAnatomyVector />

      {/* Two-Column Action Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div className="workspace-os-glass p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Press Docs &amp; Split Sheets</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
              Clean EPKs and verified split agreements ready for partners.
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Generate exportable press dossiers, artist bios, and collaborator split records inside your Documents room.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleArtistWorkspace("documents")}
            className="w-fit min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3.5 py-1.5 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
          >
            <span>Open Documents</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        <div className="workspace-os-glass border-[var(--accent-border)] bg-[var(--accent-light)] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Managed Studio Production</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
              Brief your next single, EP, or rollout kit.
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Submit your release brief directly to KeedoHub producers for custom cover artwork, loops, and press direction.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <span>Start Brief</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("portfolio")}
              className="workspace-os-panel min-h-9 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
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
