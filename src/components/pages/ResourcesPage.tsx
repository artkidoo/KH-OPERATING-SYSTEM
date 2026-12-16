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
import { PageVectorHero } from "./PageVectorHero";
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
      <PageVectorHero
        kind="resources"
        eyebrow="Resources · Resource Vault"
        title="Creative Resources & Playbooks."
        description="Comprehensive release checklists, rights guides, and pro PDF playbooks owned by KeedoHub and built for independent music artists."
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

      {/* Downloadable Pro PDF Playbooks & Checklists */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div>
            <div className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Creative Drops · Pro PDF Edition</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)] mt-1">
              Downloadable Playbooks &amp; Checklists
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] mt-1 max-w-2xl">
              Original, high-detail professional playbooks owned by KeedoHub and formatted in vector PDF style for independent artists.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("journal")}
            className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
          >
            Explore KH / CULTURE Articles
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {drops.map((drop) => (
            <div
              key={drop.id}
              className="workspace-os-glass p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform hover:-translate-y-0.5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[var(--bento-elevated)] text-[var(--accent-pill-text)] border border-[var(--bento-border)] truncate">
                    {drop.category}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)] flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    <span>Pro PDF</span>
                  </span>
                </div>
                <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)] leading-snug">
                  {drop.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                  {drop.summary}
                </p>

                {Array.isArray(drop.deliverableItems) && drop.deliverableItems.length > 0 && (
                  <ul className="space-y-1 pt-1 border-t border-[var(--bento-border)]/60">
                    {drop.deliverableItems.map((item, idx) => (
                      <li key={idx} className="text-[11px] text-[var(--bento-subtle)] flex items-center gap-1.5 truncate">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span className="truncate">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-4 border-t border-[var(--bento-border)] flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-[var(--bento-subtle)] tabular-nums">
                  {drop.downloadCount.toLocaleString()} downloads
                </span>
                <button
                  type="button"
                  disabled={downloadingId === drop.id}
                  onClick={() => handleDownloadDrop(drop)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95 whitespace-nowrap shadow-xs disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingId === drop.id ? "Generating PDF..." : "Download Pro PDF"}</span>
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
