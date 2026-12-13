import React, { useEffect, useState } from "react";
import { ActiveTab, CultureResourceDrop } from "../../types";
import { api } from "../../services/api";
import {
  ArrowRight,
  BookOpen,
  Disc3,
  Download,
  FileText,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { NativePromotionSlot } from "../culture/NativePromotionSlot";
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab, section?: any) => void;
  openBriefModal: () => void;
}

export const ResourcesPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  const [drops, setDrops] = useState<CultureResourceDrop[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [trackFilter, setTrackFilter] = useState<"all" | "release" | "promo">("all");

  useEffect(() => {
    let active = true;
    api.publicContent
      .getCultureFeed("all")
      .then((res) => {
        if (active && Array.isArray(res.drops)) {
          setDrops(res.drops);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadDrop = async (drop: CultureResourceDrop) => {
    setDownloadingId(drop.id);
    try {
      const res = await api.publicContent.downloadCultureDrop(drop.id);
      setDrops((prev) => prev.map((d) => (d.id === res.drop.id ? res.drop : d)));
      const blob = new Blob([res.contentMarkdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename || `${drop.slug}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore error
    } finally {
      setDownloadingId(null);
    }
  };

  const pathways = [
    {
      id: "release-readiness",
      track: "release" as const,
      icon: Disc3,
      tone: "text-red-500 bg-red-500/10 border-red-500/20",
      title: "Release planning",
      desc: "Organize release details, audio masters, artwork, and milestones around your upcoming drop.",
      cta: "Artist Home",
      onClick: () => onNavigateTab("command-center", "home"),
    },
    {
      id: "press-materials",
      track: "promo" as const,
      icon: FileText,
      tone: "text-blue-500 bg-blue-500/10 border-blue-500/20",
      title: "Press & Electronic Press Kits",
      desc: "Keep artist bios, press sheets, lyric decks, and release schedules ready in Documents.",
      cta: "Documents",
      onClick: () => onNavigateTab("command-center", "documents"),
    },
    {
      id: "cover-artwork",
      track: "release" as const,
      icon: Layers,
      tone: "text-amber-500 bg-amber-500/10 border-amber-500/20",
      title: "Cover & promo art",
      desc: "Commission DSP-ready 3000×3000 cover artwork and rollout visuals aligned to your release brief.",
      cta: "Start Brief",
      onClick: openBriefModal,
    },
    {
      id: "artist-dna",
      track: "release" as const,
      icon: Sparkles,
      tone: "text-purple-500 bg-purple-500/10 border-purple-500/20",
      title: "Artist DNA & Sonic Identity",
      desc: "Establish genre positioning, color mood, visual direction, and bio standards for every release.",
      cta: "Artist DNA",
      onClick: () => onNavigateTab("command-center", "profile"),
    },
    {
      id: "post-release-promo",
      track: "promo" as const,
      icon: ShieldCheck,
      tone: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
      title: "Post-release content engine",
      desc: "Turn distributed songs into recurring teaser angles, lyric reels, and promotional momentum.",
      cta: "Creative Department",
      onClick: () => onNavigateTab("command-center", "creative-department"),
    },
    {
      id: "managed-studio",
      track: "promo" as const,
      icon: BookOpen,
      tone: "text-rose-500 bg-rose-500/10 border-rose-500/20",
      title: "Managed studio production",
      desc: "Share your song and creative goals—KeedoHub studio directors scope, craft, and deliver final assets.",
      cta: "Start Brief",
      onClick: openBriefModal,
    },
  ];

  const visiblePathways = pathways.filter(
    (item) => trackFilter === "all" || item.track === trackFilter
  );

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="resources"
        eyebrow="Resources · Resource Vault"
        title="Creative Resources & Playbooks."
        description="Release checklists, identity pathways, and downloadable playbooks synced from KH / CULTURE."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="px-4 py-2 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Tools Lab &amp; Culture</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={openBriefModal}
              className="workspace-os-panel px-4 py-2 rounded-xl text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Studio Brief
            </button>
          </>
        }
      />

      {/* Downloadable Creative Drops */}
      {drops.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div>
              <div className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                Creative Drops
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                Downloadable Playbooks &amp; Checklists
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              See All in KH / CULTURE
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
            {drops.slice(0, 3).map((drop) => (
              <div
                key={drop.id}
                className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
              >
                <div className="space-y-1.5 sm:space-y-2">
                  <div className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                    {drop.category} · {drop.track}
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] line-clamp-2">
                    {drop.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-3">{drop.summary}</p>
                </div>
                <div className="pt-2.5 sm:pt-3 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums truncate">
                    {drop.downloadCount} downloads
                  </span>
                  <button
                    type="button"
                    disabled={downloadingId === drop.id}
                    onClick={() => handleDownloadDrop(drop)}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-[11px] sm:text-xs cursor-pointer hover:opacity-95 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingId === drop.id ? "Preparing..." : "Download"}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Artist Release &amp; Promo Pathways
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
              Structured Creative Systems
            </h2>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            {(
              [
                { id: "all", label: "All Pathways" },
                { id: "release", label: "Release Setup" },
                { id: "promo", label: "Post-Release Promo" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTrackFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  trackFilter === tab.id
                    ? "bg-theme-accent text-white shadow-xs"
                    : "workspace-os-panel text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {visiblePathways.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="workspace-os-glass p-3 sm:p-5 text-left flex flex-col justify-between gap-3 sm:gap-4"
              >
                <div className="space-y-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center ${item.tone}`}
                  >
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="w-full min-h-9 py-1.5 px-3 rounded-xl border border-[var(--bento-border)] bg-transparent hover:border-[var(--accent-border)] hover:text-[var(--accent-pill-text)] text-xs font-semibold text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="truncate">{item.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <NativePromotionSlot
        placement="resource_drop"
        audience="all"
        surfacePath="/resources"
        onNavigateTab={onNavigateTab}
      />
    </div>
  );
};

export default ResourcesPage;
