import React, { useState } from "react";
import { ActiveTab } from "../../types";
import { 
  MessageSquare, 
  Sparkles, 
  ArrowRight, 
  TrendingUp, 
  Users, 
  CheckCircle2, 
  Send,
  MessageCircle,
  Clock
} from "lucide-react";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

interface PlaybookPrompt {
  id: string;
  category: string;
  title: string;
  summary: string;
  formatTag: string;
  isFeatured?: boolean;
}

const FORUM_PROMPTS: PlaybookPrompt[] = [
  {
    id: "th-1",
    category: "Release Strategy",
    title: "Structuring a 21-day DSP editorial pitch lead time",
    summary: "How to align master audio delivery, cover artwork sign-off, and metadata locking prior to release week.",
    formatTag: "Artist Playbook",
    isFeatured: true,
  },
  {
    id: "th-2",
    category: "Cover Art",
    title: "Designing 3000×3000px artwork that reads on mobile lock screens",
    summary: "Balancing focal contrast, clean typographic hierarchy, and companion canvas aspect ratios.",
    formatTag: "Visual Direction",
    isFeatured: true,
  },
  {
    id: "th-3",
    category: "Mastering QA",
    title: "Protecting dynamic range around -14 LUFS normalization targets",
    summary: "Practical pre-master checks for clean headroom, true peak limits (-1.0 dBTP), and mono compatibility.",
    formatTag: "Audio Standard",
  },
  {
    id: "th-4",
    category: "Brand Architecture",
    title: "Keeping brand guidelines usable across campaigns and pitch decks",
    summary: "Turning color tokens, logos, and layout rules into repeatable studio assets.",
    formatTag: "Brand Playbook",
  },
  {
    id: "th-5",
    category: "Legal & Splits",
    title: "Documenting producer master and publishing splits early",
    summary: "Checklist for recording collaborator percentages and clearance notes before distribution.",
    formatTag: "Rights Checklist",
  },
];

export const ForumPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  const [activeCategory, setActiveCategory] = useState("All");

  return (
    <div className="space-y-12 sm:space-y-16 py-4 sm:py-8 animate-fade-in text-left">
      {/* Page Hero */}
      <section className="relative overflow-hidden rounded-3xl bento-card p-6 sm:p-10 md:p-14 border border-[var(--bento-border)] bg-gradient-to-b from-[var(--bento-card)] to-[var(--bento-bg)]">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] text-xs font-mono font-bold uppercase tracking-wider">
            <MessageSquare className="w-3.5 h-3.5 text-red-500" />
            <span>Curated Playbook Topics</span>
          </div>
          <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl md:text-5xl font-extrabold text-[var(--bento-text)] tracking-tight leading-tight">
            KeedoHub Creator &amp; Brand Playbooks.
          </h1>
          <p className="text-base sm:text-lg text-[var(--bento-muted)] leading-relaxed font-normal">
            Curated operational prompts covering release preparation, mastering benchmarks, visual identity consistency, and rights documentation.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigateTab("command-center")}
              className="px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] flex items-center gap-2 shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Open Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Playbook Prompts Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {["All", "Release Strategy", "Cover Art", "Mastering QA", "Brand Architecture", "Legal & Splits"].map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeCategory === cat
                    ? "bg-theme-accent text-white font-bold shadow-xs"
                    : "bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <button
            onClick={openBriefModal}
            className="px-3.5 py-1.5 rounded-xl bg-theme-accent text-white font-bold text-xs font-['Space_Grotesk'] flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Send className="w-3 h-3" />
            <span>Submit Topic or Brief</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {FORUM_PROMPTS.filter((t) => activeCategory === "All" || t.category === activeCategory).map((prompt) => (
            <div
              key={prompt.id}
              className="bento-card p-4 sm:p-5 rounded-2xl border border-[var(--bento-border)] flex flex-col justify-between gap-3 hover:border-red-500/40 transition-colors cursor-pointer group"
              onClick={() => onNavigateTab("command-center")}
            >
              <div className="space-y-2 min-w-0">
                <div className="flex items-center flex-wrap gap-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--accent-pill-text)] uppercase">
                    {prompt.category}
                  </span>
                  {prompt.isFeatured && (
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                      FEATURED
                    </span>
                  )}
                </div>
                <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors">
                  {prompt.title}
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  {prompt.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)] text-[11px] font-mono text-[var(--bento-muted)]">
                <span className="flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-red-500" />
                  <span>Discussion Prompt · {prompt.formatTag}</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
