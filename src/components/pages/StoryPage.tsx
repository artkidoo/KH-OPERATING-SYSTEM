import React from "react";
import { ActiveTab } from "../../types";
import { ArrowRight, Award, Disc3, Sparkles } from "lucide-react";
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const MILESTONES = [
  {
    step: "01",
    phase: "The observation",
    copy: "Extraordinary records and release rollouts were consistently held back by ordinary operational chaos.",
  },
  {
    step: "02",
    phase: "The question",
    copy: "What if independent artists had the same operating leverage as a dedicated major label team?",
  },
  {
    step: "03",
    phase: "The build",
    copy: "A unified Artist Workspace aligning releases, visual direction, approvals, rights, and momentum.",
  },
  {
    step: "04",
    phase: "The invitation",
    copy: "Turn your next creative chapter into catalog and release work that ships ready for the world.",
  },
] as const;

export const StoryPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="story"
        eyebrow="Our Story · Lagos → Everywhere"
        title={
          <>
            Born from the work. <span className="text-theme-accent">Built for what’s next.</span>
          </>
        }
        description="KeedoHub started in Lagos with one clear objective: give ambitious creative movements transparent, studio-grade infrastructure."
        actions={
          <>
            <button
              onClick={() => onNavigateTab("command-center")}
              className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              Enter Workspace <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={openBriefModal}
              className="workspace-os-panel px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] transition-colors hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
            >
              Start a project
            </button>
          </>
        }
      />

      <section className="workspace-os-stage bg-bento-grid p-5 sm:p-8 grid gap-6 lg:grid-cols-[.78fr_1.22fr] lg:gap-12">
        <div className="space-y-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
            The beginning
          </div>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold leading-tight text-[var(--bento-text)] [text-wrap:balance]">
            The problem was never a lack of talent.
          </h2>
          <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
            It was the gap between the spark and the release—the invisible work that determines whether strong ideas land with clarity or fade in the noise.
          </p>
        </div>

        <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
          <p>
            In late-night studio sessions across Lagos, founder{" "}
            <strong className="text-[var(--bento-text)]">Ojo Abdulkareem</strong> watched brilliant records lose momentum to missed deadlines, rushed cover art, unsigned splits, and fragmented campaigns.
          </p>
          <p>
            Major labels and agencies had entire departments dedicated to those details. Independent artists and managers had a maze of browser tabs and sprawling group threads.
          </p>
          <p>
            KeedoHub is the answer to that imbalance: a calm operating system that makes release readiness, visual execution, and rights accountability visible and ready to ship.
          </p>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.08fr_.92fr] lg:items-start">
        <div className="workspace-os-glass p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-[var(--bento-muted)]">
              System Build Log · 01–04
            </div>
            <Disc3 className="h-4 w-4 text-theme-accent" />
          </div>

          <div className="divide-y divide-[var(--bento-border)]">
            {MILESTONES.map((item) => (
              <div
                key={item.step}
                className="workspace-os-row py-3.5 first:pt-1 last:pb-1 flex items-start gap-3.5"
              >
                <span className="font-mono text-[11px] font-bold text-theme-accent tabular-nums pt-0.5 shrink-0">
                  {item.step}
                </span>
                <div className="space-y-1 min-w-0">
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                    {item.phase}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--bento-muted)]">{item.copy}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="workspace-os-glass p-5 sm:p-6 space-y-3 border-[var(--accent-border)]">
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
                The KeedoHub promise
              </div>
              <Award className="h-5 w-5 text-theme-accent" />
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold leading-tight text-[var(--bento-text)] [text-wrap:balance]">
              We build the rails. You build the world.
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
              Every master recording, split sheet, stem, and rollout strategy organized inside your workspace remains 100% yours.
            </p>
          </div>

          <div className="workspace-os-panel p-5 flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
              <strong className="text-[var(--bento-text)]">From Lagos, with global intent.</strong>{" "}
              Crafted for the next generation of artists, managers, and cultural founders—wherever they ship from.
            </p>
          </div>
        </div>
      </section>

      <section className="workspace-os-glass p-6 sm:p-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
            Continue the story
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            What will you make with room to move?
          </h2>
        </div>
        <button
          onClick={() => onNavigateTab("contact")}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs sm:text-sm font-bold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          Talk to the team <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
};
