import React from "react";
import { ActiveTab } from "../../types";
import { Disc3, Eye, Fingerprint, FolderCheck, Send } from "lucide-react";
import { PageTitleBar } from "./PageVectorHero";
import {
  PipelineStageSpec,
  ReleaseAnatomyVector,
  ReleasePipelineFlowVector,
} from "./CreativeVisualExplainers";

interface HowItWorksPageProps {
  onNavigateTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist") => void;
}

const WORKFLOW_STAGES: readonly PipelineStageSpec[] = [
  {
    step: "01",
    tag: "DNA",
    title: "Anchor Artist DNA",
    shortLine: "Define your sonic mood, visual palette, and press bio once so every future release stays cohesive.",
    outputs: ["Artist Identity", "Palette & Mood", "Reusable Bio"],
  },
  {
    step: "02",
    tag: "BRIEF",
    title: "Brief Release & Specs",
    shortLine: "Upload your master WAV, set your release date, and queue DSP-ready artwork or rollout requests cleanly.",
    outputs: ["Audio Intake", "3000px Spec", "Rollout Dates"],
  },
  {
    step: "03",
    tag: "PROOF",
    title: "Director Proof & Review",
    shortLine: "Compare visual proofs side by side, request tracked revisions, and approve final direction in one room.",
    outputs: ["Concept Proofs", "Version Diffs", "Direct Sign-Off"],
  },
  {
    step: "04",
    tag: "VAULT",
    title: "Lock & Export Masters",
    shortLine: "Download verified 3000×3000px covers, companion loops, split sheets, and your 30-day promotion plan.",
    outputs: ["PNG 3000×3000", "Motion Loops", "Permanent Vault"],
  },
];

const QUICK_STAGE_ICONS = [
  {
    step: "01",
    label: "Identity",
    desc: "Palette, sound bio, and creative rules set once.",
    icon: Fingerprint,
  },
  {
    step: "02",
    label: "Brief",
    desc: "Master track, date, and release deliverables queued.",
    icon: Disc3,
  },
  {
    step: "03",
    label: "Review",
    desc: "Visual proofs, team comments, and final sign-off.",
    icon: Eye,
  },
  {
    step: "04",
    label: "Vault",
    desc: "Export DSP-ready PNGs, loops, splits, and EPKs.",
    icon: FolderCheck,
  },
] as const;

export const HowItWorksPage: React.FC<HowItWorksPageProps> = ({
  onNavigateTab,
  openBriefModal,
}) => {
  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="How KeedoHub Works · Pipeline"
        title="Four connected stages from brief to permanent master vault."
        description="Follow one structured release workflow from the moment you record a song through cover direction, collaborator sign-off, and post-release promotion."
        actions={
          <>
            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>Start Brief</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("for-artists")}
              className="workspace-os-panel inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>For Artists</span>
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

      {/* Interactive 4-Node Visual Pipeline */}
      <ReleasePipelineFlowVector
        stages={WORKFLOW_STAGES}
        onOpenWorkspace={() => onNavigateTab("command-center")}
        onStartBrief={() => openBriefModal("artist")}
      />

      {/* 4-Stage Summary Cards with Clear Text + Icons */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {QUICK_STAGE_ICONS.map(({ step, label, desc, icon: Icon }) => (
          <div
            key={step}
            className="workspace-os-glass p-3.5 sm:p-5 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-9 h-9 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] tabular-nums">
                {step}
              </span>
            </div>
            <div className="space-y-1">
              <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                {label}
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                {desc}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* Annotated 7-Point Release Anatomy */}
      <ReleaseAnatomyVector />
    </div>
  );
};

export default HowItWorksPage;
