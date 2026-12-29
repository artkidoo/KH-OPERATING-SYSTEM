import React, { useEffect, useState } from "react";
import { ActiveTab, CultureResourceDrop } from "../../types";
import { api } from "../../services/api";
import {
  ArrowRight,
  Download,
  FileText,
  Sparkles,
} from "lucide-react";
import { NativePromotionSlot } from "../culture/NativePromotionSlot";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";
import { exportCultureDropPdf } from "../../utils/cultureDropPdfExport";

interface PageProps {
  onNavigateTab: (tab: ActiveTab, section?: any) => void;
  openBriefModal: () => void;
}

export const ResourcesPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  const [drops, setDrops] = useState<CultureResourceDrop[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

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
      await api.publicContent.downloadCultureDrop(drop.id);
      exportCultureDropPdf(drop);
    } catch {
      // fallback if api call fails
      exportCultureDropPdf(drop);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Resources · Release Playbooks"
        title="Creative Resources & Playbooks."
        description="Downloadable PDF checklists, DSP technical specs, split guides, and post-release rollout playbooks ready for your next drop."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="px-4 py-2 min-h-10 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Tools Lab &amp; Culture</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={openBriefModal}
              className="workspace-os-panel min-h-10 px-4 py-2 rounded-xl text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Studio Brief
            </button>
          </>
        }
      />

      {/* Playbook Overview + Vector Graphic */}
      <section className="workspace-os-glass p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-7 space-y-1.5">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            Structured Checklists
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            Practical studio playbooks built to save you days of release prep.
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            Every PDF guide turns KeedoHub&apos;s release engineering standards—from audio loudness ceilings to cover art typography and rollout pacing—into printable checklists.
          </p>
        </div>
        <div className="lg:col-span-5 flex items-center justify-center">
          <VectorArtwork kind="resources" className="w-full max-w-[235px] h-auto select-none" />
        </div>
      </section>

      {/* Downloadable Pro PDF Playbooks & Checklists */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
              Pro PDF Playbooks
            </h2>
            <span className="hidden sm:inline font-mono text-[10px] text-[var(--bento-muted)]">
              · Vector Guides
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("journal")}
            className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
          >
            KH / CULTURE →
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {drops.map((drop) => (
            <div
              key={drop.id}
              className="workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 transition-transform hover:-translate-y-0.5 min-w-0"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--bento-elevated)] text-[var(--accent-pill-text)] border border-[var(--bento-border)] truncate max-w-full">
                    {drop.category}
                  </span>
                  <span className="font-mono text-[9px] sm:text-[10px] text-[var(--bento-subtle)] hidden sm:inline-flex items-center gap-1 shrink-0">
                    <FileText className="w-3 h-3" />
                    <span>PDF</span>
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug break-words">
                  {drop.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug line-clamp-2">
                  {drop.summary}
                </p>

                {Array.isArray(drop.deliverableItems) && drop.deliverableItems.length > 0 && (
                  <ul className="hidden sm:block space-y-1 pt-1 border-t border-[var(--bento-border)]/60">
                    {drop.deliverableItems.slice(0, 2).map((item, idx) => (
                      <li key={idx} className="text-[11px] text-[var(--bento-subtle)] flex items-center gap-1.5 truncate">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span className="truncate">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-3 sm:pt-4 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                <span className="font-mono text-[10px] sm:text-[11px] text-[var(--bento-subtle)] tabular-nums truncate">
                  {drop.downloadCount.toLocaleString()} downloads
                </span>
                <button
                  type="button"
                  disabled={downloadingId === drop.id}
                  onClick={() => handleDownloadDrop(drop)}
                  className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-[11px] sm:text-xs cursor-pointer hover:opacity-95 whitespace-nowrap shadow-xs disabled:opacity-50 w-full sm:w-auto"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{downloadingId === drop.id ? "Generating..." : "Download PDF"}</span>
                </button>
              </div>
            </div>
          ))}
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
