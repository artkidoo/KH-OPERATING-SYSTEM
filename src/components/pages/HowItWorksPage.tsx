import React, { useState } from "react";
import { ActiveTab } from "../../types";
import { ArrowRight, Check, Send } from "lucide-react";
import { PageVectorHero } from "./PageVectorHero";

interface HowItWorksPageProps {
  onNavigateTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
}

const WORKFLOW_STAGES = [
  {
    step: "01",
    meta: "Identity & Calibration",
    title: "Anchor Your Artist DNA",
    desc: "Set your sonic world, visual mood, palette direction, and press bio once inside your dedicated Artist OS workspace.",
    outputs: ["Isolated Artist OS Workspace", "Verified Bio, Sound & Visual Rules", "Consistent Across Every Release"],
  },
  {
    step: "02",
    meta: "Brief & Commission",
    title: "Submit Single, EP, Album & Promo Briefs",
    desc: "Request 3000×3000px cover artwork, Spotify Canvas loops, lyric cutdowns, or EPK dossiers with clear creative goals.",
    outputs: ["Structured Scope & Audio Intake", "Release & Post-Drop Milestones", "Automatic Artist DNA Attachment"],
  },
  {
    step: "03",
    meta: "Studio Production & QA",
    title: "Human Director Proofing & Revisions",
    desc: "KeedoHub creative directors craft professional visuals tailored to your song with transparent review rooms and version history.",
    outputs: ["Director-Led Concept Execution", "Side-by-Side Review Room Proofing", "Traceable Revision Checkpoints"],
  },
  {
    step: "04",
    meta: "Permanent Asset Vault",
    title: "Approve, Export & Promote Ongoing",
    desc: "Lock master artwork, download distribution-ready PNG, PDF, and motion assets, and generate fresh post-release promo angles in My Work.",
    outputs: ["Clean Final Sign-Off & Lock", "High-Res Cover / Video / EPK Exports", "Permanent Release Library Archive"],
  },
] as const;

export const HowItWorksPage: React.FC<HowItWorksPageProps> = ({
  onNavigateTab,
  openBriefModal,
}) => {
  const [selectedStep, setSelectedStep] = useState<string>("01");
  const activeStage =
    WORKFLOW_STAGES.find((stage) => stage.step === selectedStep) || WORKFLOW_STAGES[0];

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="workflow"
        eyebrow="How KeedoHub Works · Operating Flow"
        title="Creative infrastructure from release brief to ongoing promo."
        description="Structured release readiness paired with studio directors—delivering cover art, visualizers, press kits, and post-drop momentum without scattered threads."
        actions={
          <>
            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>Start Release Brief</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("for-artists")}
              className="workspace-os-panel inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Artist OS Overview</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("portfolio")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-transparent px-3.5 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Portfolio</span>
            </button>
          </>
        }
      />

      {/* Interactive 4-Stage OS Pipeline */}
      <section className="space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Operational Stages</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            From Initial Brief to Permanent Asset Vault
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {WORKFLOW_STAGES.map((item) => {
            const isSelected = item.step === activeStage.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setSelectedStep(item.step)}
                className={`workspace-os-glass p-3 sm:p-5 text-left flex flex-col justify-between gap-3 sm:gap-4 cursor-pointer transition-colors ${
                  isSelected
                    ? "border-[var(--accent-border)] bg-[var(--accent-light)]"
                    : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)] tabular-nums">
                      STAGE {item.step}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                      {item.meta}
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-xs text-[var(--bento-subtle)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Fully Governed</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Transparent Stage Output Inspector */}
        <div className="workspace-os-stage relative overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-20" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)] tabular-nums">
                Stage {activeStage.step} · {activeStage.meta}
              </div>
              <h3 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                {activeStage.title}
              </h3>
              <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 pt-2">
                {activeStage.outputs.map((output) => (
                  <li
                    key={output}
                    className="workspace-os-glass px-3 py-2 sm:px-3.5 sm:py-2.5 text-[11px] sm:text-xs text-[var(--bento-text)] flex items-start gap-2"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{output}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab("command-center")}
              className="shrink-0 min-h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Enter Workspace OS</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HowItWorksPage;
