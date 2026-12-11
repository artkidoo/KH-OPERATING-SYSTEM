import React, { useEffect, useState } from "react";
import { ActiveTab, CultureRadarItem } from "../../types";
import { api } from "../../services/api";
import { ArrowRight, ExternalLink, Radar, ShieldCheck } from "lucide-react";
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const TrendingPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const [liveRadar, setLiveRadar] = useState<CultureRadarItem[]>([]);

  useEffect(() => {
    let active = true;
    api.publicContent
      .getCultureRadar()
      .then((res) => {
        if (active && Array.isArray(res.items)) {
          setLiveRadar(res.items.slice(0, 6));
        }
      })
      .catch(() => {
        // non-blocking fallback to baseline matrices
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="trending"
        eyebrow="KH Cultural Velocity Radar"
        title="Trending & Creative Radar."
        description="Verified grants, emerging sonic and visual shifts, and live industry signals synced with KH / CULTURE."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="px-4 py-2 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Radar className="w-4 h-4" />
              <span>Open KH / CULTURE</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("command-center")}
              className="workspace-os-panel px-4 py-2 rounded-xl text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Creative Workspace
            </button>
          </>
        }
      />

      {/* Live Verified Radar Signals */}
      {liveRadar.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent-pill-text)]">
                Live Verified Intelligence
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                Active Grants, Spotlights &amp; Industry Signals
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              Filter All in KH / CULTURE
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
            {liveRadar.map((sig) => (
              <div
                key={sig.id}
                className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="font-bold text-[var(--accent-pill-text)]">
                      {sig.category.replace(/_/g, " ")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-500">
                      <ShieldCheck className="w-3 h-3" />
                      {(sig.freshness || "verified_fresh").replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] leading-snug">
                    {sig.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{sig.summary}</p>
                </div>
                <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[var(--bento-subtle)] truncate">
                    {sig.sourceName}
                  </span>
                  <a
                    href={sig.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] hover:underline shrink-0"
                  >
                    <span>{sig.actionLabel || "Source"}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cultural Matrices */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="workspace-os-glass p-3 sm:p-5 space-y-2.5 sm:space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <span className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold truncate">
                Sonic Subgenre
              </span>
              <span className="text-[10px] sm:text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                Audio Format
              </span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)]">
              Amapiano-Gqom Fusion
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed mt-1.5">
              Fast syncopated basslines with dark atmospheric pads shaping club and diaspora rotations.
            </p>
          </div>
          <div className="pt-2.5 border-t border-[var(--bento-border)] text-[11px] sm:text-xs font-mono text-[var(--bento-muted)] truncate">
            DSP Target: African Heat
          </div>
        </div>

        <div className="workspace-os-glass p-3 sm:p-5 space-y-2.5 sm:space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <span className="text-[10px] font-mono uppercase text-blue-600 dark:text-blue-400 font-bold truncate">
                Visual Aesthetic
              </span>
              <span className="text-[10px] sm:text-[11px] font-mono text-blue-700 dark:text-blue-300 font-semibold truncate">
                Design System
              </span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)]">
              Neo-Brutalist Chrome Vector
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed mt-1.5">
              High-contrast metallic textures with clean monospace typography for covers and tour posters.
            </p>
          </div>
          <div className="pt-2.5 border-t border-[var(--bento-border)] text-[11px] sm:text-xs font-mono text-[var(--bento-muted)] truncate">
            KeedoHub: Cover Artwork
          </div>
        </div>

        <div className="workspace-os-glass p-3 sm:p-5 space-y-2.5 sm:space-y-3 flex flex-col justify-between col-span-2 lg:col-span-1">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <span className="text-[10px] font-mono uppercase text-purple-600 dark:text-purple-400 font-bold truncate">
                Marketing Hook
              </span>
              <span className="text-[11px] font-mono text-purple-700 dark:text-purple-300 font-semibold truncate">
                Short-Form Format
              </span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-base text-[var(--bento-text)]">
              Studio POV Micro-Dockets
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed mt-1.5">
              Raw studio recordings with subtitles capturing the vocal booth moment before the drop.
            </p>
          </div>
          <div className="pt-2.5 border-t border-[var(--bento-border)] text-xs font-mono text-[var(--bento-muted)] truncate">
            Platform: Reels &amp; TikTok
          </div>
        </div>
      </div>
    </div>
  );
};
