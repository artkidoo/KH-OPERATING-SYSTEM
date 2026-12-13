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
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const HORIZONS = [
  {
    number: "01",
    title: "Make the work legible",
    copy: "Unify briefs, assets, rights, and release signals so every collaborator sees what ships next.",
    icon: Layers3,
    tone: "text-theme-accent border-[var(--accent-border)] bg-[var(--accent-light)]",
  },
  {
    number: "02",
    title: "Make the system intelligent",
    copy: "Move from passive folders to a studio engine that highlights gaps and turns them into concrete tasks.",
    icon: Workflow,
    tone: "text-purple-500 border-purple-500/25 bg-purple-500/10",
  },
  {
    number: "03",
    title: "Make independence scalable",
    copy: "Equip cultural builders everywhere with the operational depth to grow enduring creative brands.",
    icon: Orbit,
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
  },
] as const;

const PRINCIPLES = [
  {
    title: "Useful over noisy",
    copy: "Every module must shorten a production cycle, protect a right, or raise deliverable quality.",
  },
  {
    title: "Simple outside, deep inside",
    copy: "A calm public surface backed by structured operational readiness underneath.",
  },
  {
    title: "Sovereignty is a feature",
    copy: "Your masters, press kits, catalog metadata, and creative decisions stay yours.",
  },
  {
    title: "Velocity creates options",
    copy: "The cleaner you can organize and ship, the bolder your creative ambitions can become.",
  },
] as const;

export const VisionPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="vision"
        eyebrow="Vision · North Star"
        title={
          <>
            The creative economy, <span className="text-theme-accent">properly equipped.</span>
          </>
        }
        description="Giving independent music artists studio-grade structure from release day through ongoing promotion without losing their point of view."
        actions={
          <>
            <button
              onClick={() => onNavigateTab("command-center")}
              className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              Explore the OS <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={openBriefModal}
              className="workspace-os-panel px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] transition-colors hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
            >
              Start with a brief
            </button>
          </>
        }
      />

      <section className="grid gap-6 lg:grid-cols-[.75fr_1.25fr] lg:gap-10 items-start">
        <div className="space-y-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
            The long view
          </div>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold leading-tight text-[var(--bento-text)] [text-wrap:balance]">
            A better system is built in layers.
          </h2>
          <p className="max-w-sm text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
            Our roadmap focuses less on adding clutter and more on removing the operational tax on creative ambition.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
          {HORIZONS.map(({ number, title, copy, icon: Icon, tone }) => (
            <article
              key={number}
              className="workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
            >
              <div className="flex items-center justify-between">
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-mono text-[10px] font-bold text-[var(--bento-subtle)] tabular-nums">
                  {number}
                </span>
              </div>
              <div>
                <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--bento-muted)]">{copy}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="workspace-os-stage bg-bento-grid p-5 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr] lg:gap-10 items-start">
          <div className="space-y-3">
            <Sparkles className="h-5 w-5 text-theme-accent" />
            <h2 className="font-['Space_Grotesk'] text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
              What we refuse to compromise.
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
              Four filters guiding every workspace feature, studio brief, and technical decision we ship.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {PRINCIPLES.map((item) => (
              <div
                key={item.title}
                className="workspace-os-panel p-3 sm:p-4 flex flex-col sm:flex-row items-start gap-2 sm:gap-3"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--bento-muted)]">
                    {item.copy}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="workspace-os-glass p-6 sm:p-8 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
            Build toward it
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            The future is waiting on your next release.
          </h2>
        </div>
        <button
          onClick={() => onNavigateTab("story")}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs sm:text-sm font-bold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          Read our story <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
};
