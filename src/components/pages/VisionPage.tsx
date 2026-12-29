import React from "react";
import { ActiveTab } from "../../types";
import {
  ArrowRight,
  CheckCircle2,
  Layers3,
  Orbit,
  Sparkles,
  Workflow,
} from "lucide-react";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";
import { LayeredSystemStackVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const HORIZONS = [
  {
    number: "01",
    title: "Legible Creative Work",
    desc: "Replace scattered WhatsApp links and forgotten cloud folders with one home where audio, visuals, splits, and timelines stay organized.",
    icon: Layers3,
    tone: "text-theme-accent border-[var(--accent-border)] bg-[var(--accent-light)]",
  },
  {
    number: "02",
    title: "Proactive Release Signals",
    desc: "Help artists catch missing press assets, audio clipping, or late playlist pitch deadlines before drop week—not after momentum stalls.",
    icon: Workflow,
    tone: "text-purple-500 border-purple-500/25 bg-purple-500/10",
  },
  {
    number: "03",
    title: "Independent Scale",
    desc: "Equip emerging and independent musicians with the operational backbone of a full label department while charging zero middleman royalties.",
    icon: Orbit,
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
  },
] as const;

const PRINCIPLES = [
  {
    title: "Useful over noisy",
    detail: "No inflated hype or vanity dashboards—every module moves a real release milestone forward.",
  },
  {
    title: "Calm outside, deep inside",
    detail: "Fast, uncluttered rooms on the surface backed by structured specs, briefs, and approvals underneath.",
  },
  {
    title: "Ownership by default",
    detail: "Infrastructure should serve your catalog, never take publishing shares or master rights away from you.",
  },
  {
    title: "Speed creates leverage",
    detail: "When visual identity and assets are ready on time, you can pitch DSPs, press, and sync with confidence.",
  },
] as const;

export const VisionPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Our Vision · North Star"
        title={
          <>
            An independent music economy{" "}
            <span className="text-theme-accent">properly equipped.</span>
          </>
        }
        description="Talent is everywhere, yet structured creative operations are often gated behind major label budgets. Our vision is to give every serious artist clean release infrastructure from day one."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("command-center")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Explore OS</span>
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

      {/* Core Vision Explanation + Orbital Vector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            Where We Are Going
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            Turning fleeting drops into lasting artist catalogs.
          </h2>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            Releasing a song should not feel like scrambling the night before upload. We envision a creative landscape where independent artists build recognizable visual worlds, verify every release standard automatically, and nurture audiences weeks and months after drop day.
          </p>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            Instead of forcing musicians to master five disconnected apps or sign away master rights just to look cohesive, KeedoHub builds the operational rails that let artists focus on making great records.
          </p>
        </div>

        <div className="lg:col-span-5 workspace-os-glass p-4 sm:p-5 flex flex-col items-center justify-center gap-3">
          <VectorArtwork kind="vision" className="w-full max-w-[280px] h-auto select-none" />
          <div className="w-full pt-2 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
            <span>Long-Horizon Roadmap</span>
            <span className="text-theme-accent font-semibold">Artist Sovereignty</span>
          </div>
        </div>
      </section>

      {/* 3-Layer Visual Roadmap Stack */}
      <LayeredSystemStackVector
        eyebrow="The Long View"
        headline="Built in calm layers that remove operational friction."
        description="Each horizon deepens what an independent artist can execute from a single workspace—moving from clean file hygiene to proactive campaign intelligence and global reach."
        layers={[
          { code: "03", label: "Scale Independence", tag: "Global Artist OS" },
          { code: "02", label: "Intelligent Signals", tag: "Auto Gap Checks" },
          { code: "01", label: "Legible Work", tag: "Unified Vault" },
        ]}
      />

      {/* Horizon Cards Combining Clarity + Icons */}
      <section className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
        {HORIZONS.map(({ number, title, desc, icon: Icon, tone }, idx) => (
          <div
            key={number}
            className={`workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 ${
              idx === HORIZONS.length - 1 ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${tone}`}>
                <Icon className="h-4 w-4" />
              </div>
              <span className="font-mono text-[10px] font-bold text-[var(--bento-subtle)] tabular-nums">
                {number}
              </span>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                {title}
              </h3>
              <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                {desc}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="workspace-os-glass p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-mono font-semibold text-theme-accent">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Design &amp; Product Principles</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
          {PRINCIPLES.map((item) => (
            <div
              key={item.title}
              className="workspace-os-panel p-3.5 sm:p-4 flex items-start gap-2.5"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <div className="space-y-1 min-w-0">
                <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                  {item.title}
                </div>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="workspace-os-glass p-5 sm:p-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="text-xs font-mono font-semibold text-theme-accent">
            Next Chapter
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
            Read how KeedoHub started in Lagos.
          </h2>
          <p className="text-xs text-[var(--bento-muted)]">
            See the studio challenges that sparked the platform and where the journey is heading.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("story")}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          <span>Our Story</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
};
