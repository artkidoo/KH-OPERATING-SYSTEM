import React from "react";
import { ActiveTab } from "../../types";
import {
  ArrowRight,
  Disc3,
  Briefcase,
  Users,
  PhoneCall,
  Mail,
  CheckCircle2,
} from "lucide-react";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const HelpCenterPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-10 sm:space-y-14 py-3 sm:py-8 animate-fade-in text-left">
      {/* Page Hero */}
      <section className="relative overflow-hidden rounded-3xl bento-card p-6 sm:p-10 md:p-14 border border-[var(--bento-border)] bg-gradient-to-b from-[var(--bento-card)] to-[var(--bento-bg)]">
        <div className="max-w-3xl space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Keedohub Help Center</span>
          </div>
          <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl md:text-5xl font-extrabold text-[var(--bento-text)] tracking-tight leading-tight">
            How Can We Assist Your Workflow?
          </h1>
          <p className="text-base sm:text-lg text-[var(--bento-muted)] leading-relaxed font-normal">
            Find guides, release checklists, mastering specifications, and troubleshooting steps to optimize your Keedohub workspace.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigateTab("docs")}
              className="px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] flex items-center gap-2 shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Browse Documentation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigateTab("faq")}
              className="px-5 py-2.5 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-text)] font-semibold text-xs sm:text-sm transition-all cursor-pointer"
            >
              View FAQs
            </button>
          </div>
        </div>
      </section>

      {/* Help Topics Grid */}
      <section className="space-y-6">
        <div className="space-y-2">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
            Browse By Topic
          </div>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)]">
            Support Categories
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
          {/* Card 1 */}
          <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-red-500/40">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500">
              <Disc3 className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)]">
              Release Readiness &amp; Audio
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-3">
              Mastering LUFS, 3000px artwork, split sheets, and Spotify pitch deadlines.
            </p>
            <ul className="space-y-1.5 text-[10.5px] sm:text-xs text-[var(--bento-text)] pt-2 border-t border-[var(--bento-border)]">
              <li className="hover:text-red-400 cursor-pointer flex items-center gap-1.5" onClick={() => onNavigateTab("docs")}>
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-red-500 shrink-0" />
                <span className="truncate">Loudness &amp; Ceiling</span>
              </li>
              <li className="hover:text-red-400 cursor-pointer flex items-center gap-1.5" onClick={() => onNavigateTab("docs")}>
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-red-500 shrink-0" />
                <span className="truncate">14-Day DSP Window</span>
              </li>
            </ul>
          </div>

          {/* Card 2 */}
          <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-blue-500/40">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500">
              <Briefcase className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)]">
              Brand Workspace &amp; Kits
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-3">
              Brand architecture, typography standards, brand kits and marketing systems.
            </p>
            <ul className="space-y-1.5 text-[10.5px] sm:text-xs text-[var(--bento-text)] pt-2 border-t border-[var(--bento-border)]">
              <li className="hover:text-blue-400 cursor-pointer flex items-center gap-1.5" onClick={() => onNavigateTab("docs")}>
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-500 shrink-0" />
                <span className="truncate">Brand Positioning</span>
              </li>
              <li className="hover:text-blue-400 cursor-pointer flex items-center gap-1.5" onClick={() => onNavigateTab("docs")}>
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-500 shrink-0" />
                <span className="truncate">30-Day Sprint Setup</span>
              </li>
            </ul>
          </div>

          {/* Card 3 */}
          <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-purple-500/40 col-span-2 lg:col-span-1">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-500">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)]">
              Collaboration &amp; Roles
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-3">
              Inviting collaborators, client approvals, revision notes, and signed split sheets.
            </p>
            <ul className="space-y-1.5 text-[10.5px] sm:text-xs text-[var(--bento-text)] pt-2 border-t border-[var(--bento-border)]">
              <li className="hover:text-purple-400 cursor-pointer flex items-center gap-1.5" onClick={() => onNavigateTab("docs")}>
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-purple-500 shrink-0" />
                <span className="truncate">Member Permissions</span>
              </li>
              <li className="hover:text-purple-400 cursor-pointer flex items-center gap-1.5" onClick={() => onNavigateTab("docs")}>
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-purple-500 shrink-0" />
                <span className="truncate">Digital Sign-Offs</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Direct Escalation Section */}
      <section className="bento-card p-6 sm:p-10 rounded-2xl border border-[var(--bento-border)] grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="space-y-3">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-500">
            Live Human Support
          </div>
          <h3 className="font-['Space_Grotesk'] text-2xl font-bold text-[var(--bento-text)]">
            Need Direct Executive Assistance?
          </h3>
          <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
            Our technical and release operations producers are available on WhatsApp and email for priority troubleshooting or workspace setups.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-end">
          <a
            href="https://wa.me/2348104465924"
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-transform hover:scale-105"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Chat on WhatsApp</span>
          </a>

          <button
            onClick={() => onNavigateTab("contact")}
            className="px-5 py-3 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] hover:bg-[var(--bento-card-hover)] text-xs sm:text-sm font-semibold text-[var(--bento-text)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            <span>Submit Dispatch Ticket</span>
          </button>
        </div>
      </section>
    </div>
  );
};
