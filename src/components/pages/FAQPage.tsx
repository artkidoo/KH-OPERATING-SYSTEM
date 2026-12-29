import React, { useState, useMemo } from "react";
import { ActiveTab } from "../../types";
import { Search, ChevronDown, ChevronUp } from "lucide-react";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

interface FAQItem {
  id: string;
  category: "all" | "workspace" | "artist" | "promo" | "legal";
  question: string;
  answer: string;
}

const FAQ_DATA: FAQItem[] = [
  {
    id: "faq-1",
    category: "workspace",
    question: "What is KeedoHub?",
    answer:
      "KeedoHub is Creative Infrastructure built specifically for music artists. Rather than leaving you disconnected across dozens of tools after distribution, KeedoHub unifies your Artist DNA, music releases, cover artwork direction, post-release promotion ideas, press kits, and studio requests inside one workspace.",
  },
  {
    id: "faq-2",
    category: "workspace",
    question: "What is inside the Artist Workspace?",
    answer:
      "Your Artist Workspace organizes your career around five clear rooms: Home (release readiness & audio player), Creative Dept (cover art, content studio & studio requests), My Work (deliverables, approvals & asset library), Documents (EPKs, bios & release schedules), and Membership.",
  },
  {
    id: "faq-3",
    category: "artist",
    question: "What is the 7-Pillar Release Readiness standard?",
    answer:
      "Every single, EP, or album inside KeedoHub is checked across 7 pillars before release day: (1) Master Audio WAV verification, (2) Synchronized lyrics, (3) Split sheet alignment, (4) Official 3000×3000px artwork, (5) Pitch notes, (6) Smart Pre-save links, and (7) Press EPK kit.",
  },
  {
    id: "faq-4",
    category: "artist",
    question: "How does KeedoHub Studio ensure DSP-compliant cover art?",
    answer:
      "KeedoHub Studio delivers cover artwork strictly at 3000×3000px resolution in sRGB color profile, meeting Apple Music, Spotify, TIDAL, and Audiomack ingestion requirements without lossy compression or distortion.",
  },
  {
    id: "faq-5",
    category: "promo",
    question: "How does KeedoHub help artists promote music after release day?",
    answer:
      "Releasing a song to DSPs is only step one. Inside your Artist Workspace, the Post-Release Content Engine and Creative Department help you generate ongoing promotional angles, lyric hooks, teaser requests, and press kit updates so songs continue building momentum week after week.",
  },
  {
    id: "faq-6",
    category: "legal",
    question: "Who owns the intellectual property created in KeedoHub?",
    answer:
      "You do. 100% of the audio masters, split sheets, stems, cover artwork, visuals, and copy organized or produced inside KeedoHub belong unconditionally to the artist owning the workspace.",
  },
  {
    id: "faq-7",
    category: "workspace",
    question: "How does Workspace Creative Intelligence help release planning?",
    answer:
      "Workspace Creative Intelligence continuously audits your workspace for missing release assets, LUFS anomalies, or rollout bottlenecks, turning gaps into structured action checklists and next creative steps.",
  },
  {
    id: "faq-8",
    category: "legal",
    question: "Are split sheets generated in KeedoHub formatted for DSPs & PROs?",
    answer:
      "KeedoHub split sheets follow standard international publishing and master split conventions, documenting songwriter names, IPI numbers, PRO affiliations, and percentage shares totaling 100%.",
  },
  {
    id: "faq-9",
    category: "workspace",
    question: "Can I collaborate with my manager, producer, or label team?",
    answer:
      "Yes. Workspaces support role-based collaboration. You can invite managers, producers, mix engineers, or creative partners to inspect deliverables, submit revisions, and sign off on final release files.",
  },
];

const CATEGORIES = [
  { id: "all", label: "All Questions" },
  { id: "workspace", label: "Artist Workspace" },
  { id: "artist", label: "Releases & Studio" },
  { id: "promo", label: "Post-Release Promo" },
  { id: "legal", label: "Legal & IP" },
] as const;

export const FAQPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | "workspace" | "artist" | "promo" | "legal">("all");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    "faq-1": true,
    "faq-3": true,
  });

  const toggleItem = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredFaqs = useMemo(() => {
    return FAQ_DATA.filter((item) => {
      const matchesCategory = activeCategory === "all" || item.category === activeCategory;
      const matchesSearch =
        searchQuery.trim() === "" ||
        item.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.answer.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Knowledge Base & FAQs"
        title="Frequently Asked Questions."
        description="Straightforward answers about how KeedoHub works, your Artist Workspace rooms, 7-pillar release standards, ongoing promotion, and full catalog ownership."
        actions={
          <button
            type="button"
            onClick={() => onNavigateTab("help")}
            className="workspace-os-panel min-h-10 px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Open Help Center
          </button>
        }
      />

      {/* Combined Visual + Quick Orientation */}
      <section className="workspace-os-glass p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-7 space-y-1.5">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            Artist Answers Index
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            Explore how releases, artwork, rights, and studio collaboration fit together.
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            Filter by topic or search any keyword below to inspect mastering specs, EPK rules, split sheet formatting, and workspace roles.
          </p>
        </div>
        <div className="lg:col-span-5 flex items-center justify-center">
          <VectorArtwork kind="faq" className="w-full max-w-[230px] h-auto select-none" />
        </div>
      </section>

      {/* Search & Category Controls */}
      <section className="space-y-4">
        <div className="workspace-os-panel p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[var(--bento-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search answers..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs sm:text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-theme-accent font-bold shadow-xs"
                      : "workspace-os-row border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Frosted Accordion List */}
        {filteredFaqs.length === 0 ? (
          <div className="workspace-os-glass p-8 text-center text-sm text-[var(--bento-muted)]">
            No questions found matching &ldquo;{searchQuery}&rdquo;. Try a different keyword or reach out to our team.
          </div>
        ) : (
          <div className="workspace-os-glass divide-y divide-[var(--bento-border)] overflow-hidden">
            {filteredFaqs.map((item, idx) => {
              const isOpen = Boolean(openIds[item.id]);
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="workspace-os-row w-full px-4 py-4 sm:px-6 sm:py-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="font-mono text-[11px] font-bold text-theme-accent tabular-nums pt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)]">
                        {item.question}
                      </span>
                    </div>
                    <div className="w-7 h-7 rounded-lg border border-[var(--bento-border)] flex items-center justify-center text-[var(--bento-muted)] shrink-0">
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-5 pl-11 sm:px-6 sm:pb-6 sm:pl-14 text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed animate-fade-in">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Contact CTA */}
      <section className="workspace-os-stage bg-bento-grid p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
        <div className="space-y-1">
          <h3 className="font-['Space_Grotesk'] font-bold text-base sm:text-lg text-[var(--bento-text)]">
            Still have a question?
          </h3>
          <p className="text-xs text-[var(--bento-muted)]">
            Our studio operations team is available on WhatsApp and email dispatch.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab("contact")}
            className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold font-['Space_Grotesk'] shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            Contact Team
          </button>
          <button
            onClick={() => onNavigateTab("help")}
            className="workspace-os-panel px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Open Help Center
          </button>
        </div>
      </section>
    </div>
  );
};
