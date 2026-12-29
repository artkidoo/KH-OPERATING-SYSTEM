import React from "react";
import { ActiveTab } from "../../types";
import {
  ArrowRight,
  Disc3,
  Globe2,
  Layers,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";
import { LayeredSystemStackVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const CORE_COMMITMENTS = [
  {
    icon: Disc3,
    index: "01",
    label: "Release Readiness",
    desc: "Every single, EP, or album is checked across audio mastering, 3000px artwork, lyrics, splits, and press kits before release day.",
    tone: "text-theme-accent border-[var(--accent-border)] bg-[var(--accent-light)]",
  },
  {
    icon: Layers,
    index: "02",
    label: "100% Ownership",
    desc: "Artists retain unconditional rights to all master tracks, compositions, split agreements, cover art, and promotional assets.",
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
  },
  {
    icon: Zap,
    index: "03",
    label: "Proactive Gap Signals",
    desc: "Workspace intelligence catches missing splits, loudness deviations, or late pitch windows early and routes clear fixes.",
    tone: "text-amber-500 border-amber-500/25 bg-amber-500/10",
  },
  {
    icon: Globe2,
    index: "04",
    label: "Built for Global Drops",
    desc: "Rooted in Lagos and engineered for worldwide DSP standards so independent talent competes at flagship level anywhere.",
    tone: "text-emerald-500 border-emerald-500/25 bg-emerald-500/10",
  },
] as const;

export const AboutPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="About KeedoHub"
        title={
          <>
            The creative operating system behind{" "}
            <span className="text-theme-accent">independent music careers.</span>
          </>
        }
        description="KeedoHub brings Artist DNA, release preparation, visual production, and ongoing campaign momentum into one clear workspace—so artists ship studio-caliber releases without losing ownership."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("command-center")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Enter Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={openBriefModal}
              className="workspace-os-panel min-h-10 px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] transition-colors hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
            >
              Start Brief
            </button>
          </>
        }
      />

      {/* Who We Are: Clear Explanatory Narrative + Embedded Vector Artwork */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            What KeedoHub Solves
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            Independent artists create brilliant music inside fragmented tools.
          </h2>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            Too often, great songs lose momentum because audio masters live in email threads, split sheets stay unsigned, cover art misses DSP specs, and release week arrives with no structured rollout plan.
          </p>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            KeedoHub fixes the workflow behind the music. Inside one connected Artist Workspace, musicians anchor their visual and sonic identity, prepare 7-pillar release assets, collaborate with producers and designers, and turn every drop into an organized catalog asset.
          </p>
        </div>

        <div className="lg:col-span-5 workspace-os-glass p-4 sm:p-5 flex flex-col items-center justify-center gap-3">
          <VectorArtwork kind="about" className="w-full max-w-[280px] h-auto select-none" />
          <div className="w-full pt-2 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
            <span>Unified Artist Workspace</span>
            <span className="text-theme-accent font-semibold">Zero Fragmentation</span>
          </div>
        </div>
      </section>

      {/* Visual 3-Layer Stack Architecture with Narrative Context */}
      <LayeredSystemStackVector
        eyebrow="System Architecture"
        headline="Studio leverage without giving up ownership."
        description="KeedoHub is structured in three calm layers: your permanent ownership vault at the base, our studio visual engine in the middle, and an organized release surface on top."
        layers={[
          { code: "03", label: "Artist Surface", tag: "Releases · EPKs · Promo" },
          { code: "02", label: "Visual Engine", tag: "Covers · Motion · QA" },
          { code: "01", label: "Ownership Vault", tag: "100% Masters & Splits" },
        ]}
      />

      {/* 4 Core Commitments: Combined Clear Writing & Icons */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            How we show up for artists
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)]">
            Four clear standards behind every workspace, cover commission, and rollout calendar.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {CORE_COMMITMENTS.map(({ icon: Icon, index, label, desc, tone }) => (
            <div
              key={label}
              className="workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                  {index}
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)]">
                  {label}
                </h3>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                  {desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="workspace-os-glass p-5 sm:p-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start sm:items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5 text-theme-accent" />
          </div>
          <div className="space-y-0.5">
            <div className="text-xs font-mono font-semibold text-theme-accent">
              Creator-First Control
            </div>
            <h2 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)]">
              Clean operational rails for your next release.
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Want to talk through a release schedule, studio brief, or team workspace?
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("contact")}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          <span>Meet the team</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
};
