import React, { useState } from "react";
import { ActiveTab } from "../../types";
import { ArrowRight, Send } from "lucide-react";
import { PageVectorHero } from "./PageVectorHero";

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
    category: "Visual Identity",
    title: "Keeping visual identity guidelines consistent across releases and press kits",
    summary: "Turning color tokens, logos, and layout rules into repeatable artist studio assets.",
    formatTag: "Visual Playbook",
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
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="forum"
        eyebrow="Curated Playbook Topics"
        title="Artist & Release Playbooks."
        description="Operational guides covering release prep, mastering targets, visual identity, and rights documentation."
        actions={
          <button
            onClick={() => onNavigateTab("command-center")}
            className="px-4 py-2 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <span>Open Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        }
      />

      {/* Playbook Prompts Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {["All", "Release Strategy", "Cover Art", "Mastering QA", "Visual Identity", "Legal & Splits"].map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeCategory === cat
                    ? "bg-theme-accent text-white font-bold shadow-xs"
                    : "workspace-os-panel text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <button
            onClick={openBriefModal}
            className="px-3.5 py-1.5 rounded-xl bg-theme-accent text-white font-bold text-xs font-['Space_Grotesk'] flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
          >
            <Send className="w-3 h-3" />
            <span>Submit Topic or Brief</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 pt-2">
          {FORUM_PROMPTS.filter((t) => activeCategory === "All" || t.category === activeCategory).map((prompt) => (
            <div
              key={prompt.id}
              className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 cursor-pointer group"
              onClick={() => onNavigateTab("command-center")}
            >
              <div className="space-y-2 min-w-0">
                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="text-[10px] font-mono font-bold text-[var(--accent-pill-text)] uppercase truncate">
                    {prompt.category}
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors line-clamp-2">
                  {prompt.title}
                </h3>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-3">
                  {prompt.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-3 border-t border-[var(--bento-border)] text-[11px] font-mono text-[var(--bento-muted)]">
                <span className="truncate">{prompt.formatTag}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
