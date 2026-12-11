import React from "react";
import { ActiveTab } from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  Check,
  Cpu,
  FileText,
  Layers,
  Send,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";

interface HowItWorksPageProps {
  onNavigateTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
}

const WORKFLOW_STAGES = [
  {
    step: "01",
    meta: "Identity & Calibration",
    title: "Anchor Your Sonic & Brand DNA",
    desc: "Set your aesthetic rules, genre markers, palette tokens, and press bios once inside your dedicated Artist or Brand operating system.",
  },
  {
    step: "02",
    meta: "Brief & Commission",
    title: "Submit Single, EP, or Campaign Briefs",
    desc: "Request 3000x3000px cover artwork, Spotify Canvas loops, executive proposals, or marketing kits with targeted deliverables.",
  },
  {
    step: "03",
    meta: "Studio Production & QA",
    title: "Human Director Proofing & Revisions",
    desc: "KeedoHub creative directors craft professional assets tailored to your active milestone with side-by-side proofing and version history.",
  },
  {
    step: "04",
    meta: "Permanent Asset Vault",
    title: "Approve, Export & Distribute",
    desc: "Lock master files, download distribution-ready PNG, SVG, PDF, and motion assets, and retain everything permanently in My Work.",
  },
] as const;

export const HowItWorksPage: React.FC<HowItWorksPageProps> = ({
  onNavigateTab,
  openBriefModal,
}) => {
  const { user } = useAuth();

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-8 animate-fade-in text-left">
      {/* Editorial Hero Split */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span>How KeedoHub Works</span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">Operating Architecture</span>
              </div>

              <h1
                className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.06]"
                style={{ textWrap: "balance" }}
              >
                Creative production powered by governed systems and human directors.
              </h1>

              <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                KeedoHub replaces scattered chat threads, expired file links, and off-brand freelancers
                with a unified creative operating system. Discover how your artist releases and business campaigns
                flow seamlessly from brief to delivery.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => openBriefModal("artist")}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>Start Artist Brief</span>
              </button>

              <button
                type="button"
                onClick={() => openBriefModal("brand")}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Start Brand Brief</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("portfolio")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-4 py-2.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>View Portfolio</span>
              </button>
            </div>
          </div>

          {/* Transparent Animated Vector Workflow Showcase */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-transparent text-[var(--bento-text)] p-5 sm:p-6 flex flex-col justify-between items-center relative overflow-hidden min-h-[300px]">
            <div className="absolute top-3 left-3 flex items-center gap-1.5 font-mono text-[10px] text-[var(--bento-muted)] uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-red-500 kh-green-blink" />
              <span>Pipeline OS · Live Workflow</span>
            </div>

            <div className="w-full max-w-[260px] aspect-square flex items-center justify-center relative my-auto">
              <svg viewBox="0 0 240 240" fill="none" className="w-full h-full drop-shadow-xl" aria-label="Animated Workflow Pipeline Vector">
                {/* Orbital Rings */}
                <circle cx="120" cy="120" r="85" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="6 6" className="kh-vec-orbit" />
                <circle cx="120" cy="120" r="62" stroke="rgba(255,30,30,0.25)" strokeWidth="1.2" className="kh-vec-orbit" style={{ animationDirection: "reverse", animationDuration: "18s" }} />

                {/* Central Studio Core / Processor */}
                <rect x="95" y="95" width="50" height="50" rx="10" fill="rgba(24,24,27,0.9)" stroke="#FF1E1E" strokeWidth="2.5" className="kh-vec-layer-pulse" />
                <circle cx="120" cy="120" r="10" fill="#FF1E1E" className="kh-vec-orbit" style={{ animationDuration: "8s" }} />

                {/* Nodes & Pipeline Paths */}
                <rect x="60" y="60" width="30" height="25" rx="6" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
                <rect x="150" y="60" width="30" height="25" rx="6" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
                <rect x="60" y="155" width="30" height="25" rx="6" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
                <rect x="150" y="155" width="30" height="25" rx="6" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />

                {/* Animated Data Connections */}
                <path d="M75 85 V120 H95" stroke="#FF1E1E" strokeWidth="2" strokeDasharray="4 4" className="kh-vec-draw" />
                <path d="M165 85 V120 H145" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
                <path d="M75 155 V120 H95" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
                <path d="M165 155 V120 H145" stroke="#FF1E1E" strokeWidth="2" strokeDasharray="4 4" className="kh-vec-draw" />
              </svg>
            </div>

            <div className="w-full pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
              <span>Pipeline Architecture</span>
              <span className="text-[var(--bento-text)] font-bold">Transparent Vector</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Workflow Grid */}
      <section className="space-y-4 sm:space-y-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Operational Stages</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            From Initial Brief to Permanent Asset Vault
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {WORKFLOW_STAGES.map((item) => (
            <article
              key={item.step}
              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-6 flex flex-col justify-between gap-4 hover:border-[var(--accent-border)] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)]">
                    STAGE {item.step}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    {item.meta}
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)] leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                  {item.desc}
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--bento-border)] flex items-center gap-1.5 text-xs text-[var(--bento-subtle)]">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Fully Governed &amp; Secured</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};

export default HowItWorksPage;
