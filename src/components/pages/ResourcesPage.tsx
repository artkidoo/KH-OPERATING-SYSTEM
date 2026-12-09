import React from "react";
import { ActiveTab } from "../../types";
import {
  ArrowRight,
  BookOpen,
  Disc3,
  FileText,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface PageProps {
  onNavigateTab: (tab: ActiveTab, section?: any) => void;
  openBriefModal: () => void;
}

export const ResourcesPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  const pathways = [
    {
      id: "release-readiness",
      icon: Disc3,
      tone: "text-red-500 bg-red-500/10 border-red-500/20 hover:border-red-500/40",
      title: "Release planning",
      desc: "Organize release details, artwork, press materials, and promo assets around your music.",
      cta: "Release OS",
      onClick: () => onNavigateTab("command-center", "releases"),
    },
    {
      id: "press-materials",
      icon: FileText,
      tone: "text-blue-500 bg-blue-500/10 border-blue-500/20 hover:border-blue-500/40",
      title: "Press & artist kits",
      desc: "Keep artist bios, press sheets, and release narratives ready inside your workspace.",
      cta: "Documents",
      onClick: () => onNavigateTab("command-center", "documents"),
    },
    {
      id: "cover-artwork",
      icon: Layers,
      tone: "text-amber-500 bg-amber-500/10 border-amber-500/20 hover:border-amber-500/40",
      title: "Cover & promo art",
      desc: "Commission DSP-ready 3000×3000 artwork and rollout visuals aligned to your brief.",
      cta: "Start Brief",
      onClick: openBriefModal,
    },
    {
      id: "brand-identity",
      icon: Sparkles,
      tone: "text-purple-500 bg-purple-500/10 border-purple-500/20 hover:border-purple-500/40",
      title: "Brand identity",
      desc: "Establish brand DNA, marks, palettes, and campaign standards for consistent output.",
      cta: "Brand OS",
      onClick: () => onNavigateTab("command-center", "brand-profile"),
    },
    {
      id: "business-docs",
      icon: ShieldCheck,
      tone: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20 hover:border-emerald-500/40",
      title: "Business documents",
      desc: "Prepare company profiles, proposals, invoices, and brand guidelines from one vault.",
      cta: "Documents",
      onClick: () => onNavigateTab("command-center", "documents"),
    },
    {
      id: "managed-studio",
      icon: BookOpen,
      tone: "text-rose-500 bg-rose-500/10 border-rose-500/20 hover:border-rose-500/40",
      title: "Managed studio",
      desc: "Share your goal and references—KeedoHub directors review scope and ship finals.",
      cta: "Start Brief",
      onClick: openBriefModal,
    },
  ];

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-8 animate-fade-in text-left">
      <section className="rounded-3xl bento-card p-5 sm:p-10 md:p-12 border border-[var(--bento-border)] bg-[var(--bento-card)]">
        <div className="max-w-3xl space-y-4">
          <div className="flex items-center gap-2 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Curated Creative Resources</span>
          </div>
          <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl md:text-5xl font-bold text-[var(--bento-text)] tracking-tight leading-tight">
            Creative Resources for Releases and Brand Growth.
          </h1>
          <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed">
            Explore the release, identity, marketing, and executive document pathways organized inside KeedoHub.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab("command-center", "library")}
              className="px-4 sm:px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              <span>Open Library</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={openBriefModal}
              className="px-4 sm:px-5 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer"
            >
              Start Brief
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-4 sm:space-y-6">
        <div className="space-y-1">
          <div className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
            Artist &amp; Business Pathways
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            Structured Creative Systems
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
          {pathways.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="bento-card p-3 sm:p-5 transition-colors text-left flex flex-col justify-between gap-3 hover:border-[var(--accent-border)]"
              >
                <div className="space-y-2">
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center ${item.tone}`}
                  >
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-3">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="w-full min-h-9 py-1.5 px-2.5 rounded-xl bg-[var(--bento-input)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[11px] sm:text-xs font-semibold text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="truncate">{item.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default ResourcesPage;
