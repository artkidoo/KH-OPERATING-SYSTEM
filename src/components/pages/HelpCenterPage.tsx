import React from "react";
import { ActiveTab } from "../../types";
import { usePublicBrandContact } from "../../hooks/usePublicBrandContact";
import {
  ArrowRight,
  Disc3,
  Briefcase,
  Users,
  PhoneCall,
  Mail,
  CheckCircle2,
} from "lucide-react";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";
import { ReleaseAnatomyVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const HELP_CATEGORIES = [
  {
    index: "01",
    icon: Disc3,
    tone: "text-theme-accent border-[var(--accent-border)] bg-[var(--accent-light)]",
    title: "Release Readiness & Audio",
    summary: "Understand -14 LUFS loudness targets, 3000×3000 cover specs, split sheets, and pre-drop scheduling.",
    links: ["Audio & Headroom Specs", "14-Day Pitch Window", "3000px Artwork Rules"],
    spanFullOnMobile: false,
  },
  {
    index: "02",
    icon: Briefcase,
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
    title: "Promo Kits & EPKs",
    summary: "Set up your rollout schedule, companion motion canvases, smart links, and press-ready artist biographies.",
    links: ["Rollout Schedule Guide", "Post-Drop Promo Kit"],
    spanFullOnMobile: false,
  },
  {
    index: "03",
    icon: Users,
    tone: "text-purple-500 border-purple-500/25 bg-purple-500/10",
    title: "Teams, Roles & Approvals",
    summary: "Invite producers, managers, or reviewers, manage workspace permissions, and sign off on studio proofs.",
    links: ["Workspace Role Tiers", "Revision & Sign-Off Flow"],
    spanFullOnMobile: true,
  },
] as const;

export const HelpCenterPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const publicContact = usePublicBrandContact();

  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="KeedoHub Help Center"
        title="Release guidance, specs, and direct studio support."
        description="Everything you need to prepare compliant masters, collaborate with your team, run ongoing promotion, or reach our studio producers directly."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("docs")}
              className="px-4 py-2 min-h-10 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Browse Docs</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("faq")}
              className="workspace-os-panel min-h-10 px-4 py-2 text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              View FAQs
            </button>
          </>
        }
      />

      {/* Support Orientation + Vector Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            How Support Works
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            Guided documentation backed by a real studio team.
          </h2>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            Whether you are uploading your first 24-bit WAV master, inviting a manager into your workspace, or troubleshooting a cover crop, pick a workflow guide below or message our team directly on WhatsApp and email dispatch.
          </p>
        </div>

        <div className="lg:col-span-5 workspace-os-glass p-4 flex items-center justify-center">
          <VectorArtwork kind="help" className="w-full max-w-[260px] h-auto select-none" />
        </div>
      </section>

      {/* Support Categories */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        {HELP_CATEGORIES.map(({ index, icon: Icon, tone, title, summary, links, spanFullOnMobile }) => (
          <div
            key={title}
            className={`workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 ${
              spanFullOnMobile ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                  {index}
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)]">
                  {title}
                </h3>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                  {summary}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--bento-border)] border-t border-[var(--bento-border)] pt-1.5">
              {links.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onNavigateTab("docs")}
                  className="workspace-os-row w-full py-1.5 px-1 text-left text-[11px] sm:text-xs font-medium text-[var(--bento-text)] hover:text-theme-accent flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-theme-accent shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Visual Spec Diagram */}
      <ReleaseAnatomyVector />

      {/* Live Human Support Bar */}
      <section className="workspace-os-stage bg-bento-grid p-5 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="text-xs font-mono font-semibold text-emerald-500">
            Live Studio Desk
          </div>
          <h3 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            Need hands-on release support?
          </h3>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            Reach our operations team directly for urgent release checks, artwork revisions, or workspace troubleshooting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={publicContact.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 min-h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => onNavigateTab("contact")}
            className="workspace-os-panel min-h-10 px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Dispatch Ticket</span>
          </button>
        </div>
      </section>
    </div>
  );
};
