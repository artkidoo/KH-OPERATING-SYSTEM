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
import { PageVectorHero } from "./PageVectorHero";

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
    desc: "Mastering LUFS targets, 3000px DSP cover specs, split sheets, and editorial pitch timing.",
    links: ["Loudness & Ceiling (-14 LUFS)", "14-Day DSP Pitch Window"],
    spanFullOnMobile: false,
  },
  {
    index: "02",
    icon: Briefcase,
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
    title: "Post-Release Promo & Career Kits",
    desc: "Release rollout campaigns, post-drop visual packs, press kits, and promo calendar workflows.",
    links: ["Release Rollout Blueprint", "Post-Drop Promo Kits"],
    spanFullOnMobile: false,
  },
  {
    index: "03",
    icon: Users,
    tone: "text-purple-500 border-purple-500/25 bg-purple-500/10",
    title: "Collaboration & Roles",
    desc: "Inviting team members, client approvals, revision tracking, and split sign-offs.",
    links: ["Role & Member Permissions", "Digital Asset Sign-Offs"],
    spanFullOnMobile: true,
  },
] as const;

export const HelpCenterPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const publicContact = usePublicBrandContact();

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="help"
        eyebrow="KeedoHub Help Center"
        title="How can we assist your workflow?"
        description="Guides, release checklists, mastering specs, and troubleshooting paths for your Creative OS workspace."
        actions={
          <>
            <button
              onClick={() => onNavigateTab("docs")}
              className="px-4 py-2 rounded-xl bg-theme-accent font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Browse Docs</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigateTab("faq")}
              className="workspace-os-panel px-4 py-2 text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              View FAQs
            </button>
          </>
        }
      />

      {/* Support Categories */}
      <section className="space-y-5">
        <div className="space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--bento-muted)]">
            Browse By Topic
          </div>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)]">
            Support Categories
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {HELP_CATEGORIES.map(({ index, icon: Icon, tone, title, desc, links, spanFullOnMobile }) => (
            <div
              key={title}
              className={`workspace-os-glass p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                spanFullOnMobile ? "col-span-2 lg:col-span-1" : ""
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${tone}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                    {index}
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)]">
                  {title}
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{desc}</p>
              </div>

              <div className="divide-y divide-[var(--bento-border)] border-t border-[var(--bento-border)] pt-2">
                {links.map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onNavigateTab("docs")}
                    className="workspace-os-row w-full py-2 px-1 text-left text-[11px] sm:text-xs font-medium text-[var(--bento-text)] hover:text-theme-accent flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-theme-accent shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live Human Support Bar */}
      <section className="workspace-os-stage bg-bento-grid p-6 sm:p-8 grid grid-cols-1 md:grid-cols-[1.2fr_.8fr] gap-6 items-center">
        <div className="space-y-2">
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-500">
            Live Human Support
          </div>
          <h3 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
            Need Direct Studio Assistance?
          </h3>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            Our technical and release operations producers are available on WhatsApp and dispatch for priority workspace setup or troubleshooting.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 md:justify-end">
          <a
            href={publicContact.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Chat on WhatsApp</span>
          </a>

          <button
            onClick={() => onNavigateTab("contact")}
            className="workspace-os-panel px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mail className="w-4 h-4" />
            <span>Submit Dispatch Ticket</span>
          </button>
        </div>
      </section>
    </div>
  );
};
