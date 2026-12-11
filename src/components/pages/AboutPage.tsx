import React from "react";
import { ActiveTab } from "../../types";
import {
  ArrowRight,
  BriefcaseBusiness,
  Disc3,
  Globe2,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const FOUNDATIONS = [
  {
    number: "01",
    title: "One source of truth",
    copy: "Every brief, master file, release spec, and brand decision lives inside one structured workspace.",
  },
  {
    number: "02",
    title: "Built for velocity",
    copy: "Turn a raw concept into a DSP-ready release or cohesive brand system without stitching tools together.",
  },
  {
    number: "03",
    title: "Ownership by default",
    copy: "Your creative work, rights splits, and catalog data remain 100% yours from day one.",
  },
] as const;

const PILLARS = [
  {
    icon: Disc3,
    index: "01",
    label: "Release readiness",
    copy: "Audio masters, cover specs, split sheets, metadata, and rollout momentum in one view.",
    tone: "text-theme-accent border-[var(--accent-border)] bg-[var(--accent-light)]",
  },
  {
    icon: BriefcaseBusiness,
    index: "02",
    label: "Commercial ownership",
    copy: "Your masters, stems, strategy docs, and visual brand systems stay unconditionally yours.",
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
  },
  {
    icon: Zap,
    index: "03",
    label: "Proactive intelligence",
    copy: "Workspace guidance flags missing rollout assets before deadlines cost you placement.",
    tone: "text-amber-500 border-amber-500/25 bg-amber-500/10",
  },
  {
    icon: Globe2,
    index: "04",
    label: "Global by design",
    copy: "Engineered in Lagos for independent founders, labels, and creative teams everywhere.",
    tone: "text-emerald-500 border-emerald-500/25 bg-emerald-500/10",
  },
] as const;

export const AboutPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="about"
        eyebrow="About KeedoHub"
        title={
          <>
            The infrastructure behind <span className="text-theme-accent">better work.</span>
          </>
        }
        description="A unified creative operating system helping artists and brands move from scattered output to intentional momentum."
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

      <section className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        {FOUNDATIONS.map((item) => (
          <div
            key={item.number}
            className="workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
          >
            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-theme-accent tabular-nums">
              {item.number} · Core Principle
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                {item.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--bento-muted)]">
                {item.copy}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="workspace-os-stage bg-bento-grid p-5 sm:p-8 grid gap-6 lg:grid-cols-[.85fr_1.15fr] lg:gap-10 items-start">
        <div className="space-y-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
            Why we exist
          </div>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold leading-tight text-[var(--bento-text)] [text-wrap:balance]">
            Talent should not have to become an operations department.
          </h2>
        </div>

        <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
          <p>
            Great work is often slowed by the invisible layer around it: version control, rights splits, deadlines, studio handoffs, and disconnected tools. KeedoHub brings that entire layer into a transparent workspace.
          </p>
          <p>
            We give independent creators and growth-stage brands the same operational leverage as an elite studio, without asking anyone to trade away voice or ownership.
          </p>
          <div className="workspace-os-panel p-4 flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-theme-accent" />
            </div>
            <span className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
              Enterprise-grade rails. Creator-first control.
            </span>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-[var(--bento-muted)]">
              The KeedoHub standard
            </div>
            <h2 className="mt-1.5 font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
              A system with a point of view.
            </h2>
          </div>
          <p className="max-w-xs text-xs leading-relaxed text-[var(--bento-muted)]">
            Four foundational standards built into every workspace workflow we ship.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {PILLARS.map(({ icon: Icon, index, label, copy, tone }) => (
            <div
              key={label}
              className="workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                  {index}
                </span>
              </div>
              <div>
                <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)]">
                  {label}
                </h3>
                <p className="mt-1.5 text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)]">
                  {copy}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="workspace-os-glass p-6 sm:p-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div className="max-w-2xl space-y-1.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[.2em] text-theme-accent">
            Make room for the work
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            Your next chapter deserves cleaner infrastructure.
          </h2>
        </div>
        <button
          onClick={() => onNavigateTab("contact")}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs sm:text-sm font-bold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          Meet the team <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
};
