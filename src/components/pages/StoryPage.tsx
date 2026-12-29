import React from "react";
import { ActiveTab } from "../../types";
import { ArrowRight, Award, Disc3, Sparkles } from "lucide-react";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";
import { OriginTrajectoryVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const ORIGIN_CHAPTERS = [
  {
    step: "01",
    label: "Spotting the Studio Gap",
    detail: "Recording booths in Lagos were producing world-class songs, yet artists scrambled days before drop for artwork, credits, and rollout direction.",
  },
  {
    step: "02",
    label: "Building an Operating Spine",
    detail: "We unified mastering checks, 3000×3000 artwork specs, split sheets, and editorial pitch timing into one repeatable release workflow.",
  },
  {
    step: "03",
    label: "Anchoring Artist DNA",
    detail: "Instead of generic one-off designs, every EPK, cover, and motion loop pulls from a living palette, bio, and sonic signature.",
  },
  {
    step: "04",
    label: "Built to Ship Globally",
    detail: "What began as hands-on creative direction in Lagos now powers calm, repeatable music launches for independent artists anywhere.",
  },
] as const;

export const StoryPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Our Story · Lagos to Everywhere"
        title={
          <>
            Born from real studio sessions.{" "}
            <span className="text-theme-accent">Built for what comes next.</span>
          </>
        }
        description="Founded in Lagos by Ojo Abdulkareem, KeedoHub started to stop brilliant independent records from losing momentum to rushed presentation and disorganized release workflows."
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

      {/* Founding Narrative + Trajectory Graphic Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            Why We Started
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            Great songs deserve the same care after the mic turns off.
          </h2>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            In the studio, artists pour months into melody, cadence, and mix balance—only to lose energy at the finish line searching for mismatched cover designers, lost lyric sheets, and last-minute bio updates.
          </p>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            KeedoHub was created to be the reliable bridge between recording and release: one structured environment where independent musicians define their aesthetic once, prepare every asset cleanly, and launch with ongoing promotional momentum.
          </p>
        </div>

        <div className="lg:col-span-5 workspace-os-glass p-4 sm:p-5 flex flex-col items-center justify-center gap-3">
          <VectorArtwork kind="story" className="w-full max-w-[280px] h-auto select-none" />
          <div className="w-full pt-2 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
            <span>Lagos Roots</span>
            <span className="text-theme-accent font-semibold">Global Creative Rails</span>
          </div>
        </div>
      </section>

      {/* Curved Origin Coordinate Map Vector */}
      <OriginTrajectoryVector description="Four milestones that shaped KeedoHub from a local studio solution into an operating platform for independent artists." />

      {/* 4 Narrative Chapter Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {ORIGIN_CHAPTERS.map((item) => (
          <div key={item.step} className="workspace-os-glass p-3.5 sm:p-5 space-y-2 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-theme-accent tabular-nums">
                  Chapter {item.step}
                </span>
                <Disc3 className="w-3.5 h-3.5 text-[var(--bento-subtle)]" />
              </div>
              <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                {item.label}
              </h3>
              <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                {item.detail}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div className="workspace-os-glass p-4 sm:p-6 space-y-2 border-[var(--accent-border)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-semibold text-theme-accent">
              Our Promise to Creators
            </span>
            <Award className="h-4 w-4 text-theme-accent" />
          </div>
          <h2 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)]">
            We build the rails. You own the catalog.
          </h2>
          <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
            Whether you are dropping your first single or managing a multi-release year, your masters, visuals, and rights remain unconditionally yours.
          </p>
        </div>

        <div className="workspace-os-glass p-4 sm:p-6 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--bento-text)]">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
              <span>Built in Lagos. Shipped worldwide.</span>
            </div>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Have a project coming up or want to collaborate with our production team? Start a conversation directly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("contact")}
            className="w-fit min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <span>Talk to the team</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
