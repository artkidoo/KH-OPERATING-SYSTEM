import React, { useEffect, useState } from "react";
import { ActiveTab, CultureRadarItem } from "../../types";
import { api } from "../../services/api";
import { ArrowRight, ExternalLink, Flame, Radar, ShieldCheck } from "lucide-react";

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
    <div className="space-y-10 sm:space-y-14 py-3 sm:py-8 animate-fade-in text-left">
      {/* Page Hero */}
      <section className="relative overflow-hidden rounded-3xl bento-card p-6 sm:p-10 md:p-14 border border-[var(--bento-border)] bg-gradient-to-b from-[var(--bento-card)] to-[var(--bento-bg)]">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            <span>KH Cultural Velocity Radar</span>
          </div>
          <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl md:text-5xl font-extrabold text-[var(--bento-text)] tracking-tight leading-tight">
            KH Trending &amp; Creative Radar.
          </h1>
          <p className="text-base sm:text-lg text-[var(--bento-muted)] leading-relaxed font-normal">
            Verified opportunities, emerging diaspora sonic and visual movements, editorial shifts, and actionable studio trends synced directly with KH / CULTURE.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] flex items-center gap-2 shadow-md hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Radar className="w-4 h-4" />
              <span>Open Full KH / CULTURE Hub</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("command-center")}
              className="px-5 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] font-bold text-xs sm:text-sm font-['Space_Grotesk'] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
            >
              Explore Creative Workspace
            </button>
          </div>
        </div>
      </section>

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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveRadar.map((sig) => (
              <div
                key={sig.id}
                className="bento-card p-5 rounded-2xl border border-[var(--bento-border)] flex flex-col justify-between gap-4 hover:border-[var(--accent-border)] transition-colors"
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
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-red-500/40 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[9px] sm:text-[10px] font-mono uppercase text-red-600 dark:text-red-400 font-bold truncate">
                Sonic Subgenre
              </span>
              <span className="text-[9px] sm:text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                Audio Format
              </span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)] line-clamp-1 sm:line-clamp-none">
              Amapiano-Gqom Fusion
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed mt-1 line-clamp-2 sm:line-clamp-none">
              Fast syncopated basslines with dark atmospheric pads shaping club and diaspora rotations.
            </p>
          </div>
          <div className="pt-2 border-t border-[var(--bento-border)] text-[10px] sm:text-xs font-mono text-[var(--bento-muted)] truncate">
            DSP Target: African Heat
          </div>
        </div>

        <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-blue-500/40 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[9px] sm:text-[10px] font-mono uppercase text-blue-600 dark:text-blue-400 font-bold truncate">
                Visual Aesthetic
              </span>
              <span className="text-[9px] sm:text-[11px] font-mono text-blue-700 dark:text-blue-300 font-semibold truncate">
                Design System
              </span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)] line-clamp-1 sm:line-clamp-none">
              Neo-Brutalist Chrome Vector
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed mt-1 line-clamp-2 sm:line-clamp-none">
              High-contrast metallic textures with clean monospace typography for covers and tour posters.
            </p>
          </div>
          <div className="pt-2 border-t border-[var(--bento-border)] text-[10px] sm:text-xs font-mono text-[var(--bento-muted)] truncate">
            KeedoHub: Cover Artwork
          </div>
        </div>

        <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-purple-500/40 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[9px] sm:text-[10px] font-mono uppercase text-purple-600 dark:text-purple-400 font-bold truncate">
                Marketing Hook
              </span>
              <span className="text-[9px] sm:text-[11px] font-mono text-purple-700 dark:text-purple-300 font-semibold truncate">
                Short-Form Format
              </span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)] line-clamp-1 sm:line-clamp-none">
              Studio POV Micro-Dockets
            </h3>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed mt-1 line-clamp-2 sm:line-clamp-none">
              Raw studio recordings with subtitles capturing the vocal booth moment before the drop.
            </p>
          </div>
          <div className="pt-2 border-t border-[var(--bento-border)] text-[10px] sm:text-xs font-mono text-[var(--bento-muted)] truncate">
            Platform: Reels &amp; TikTok
          </div>
        </div>
      </div>
    </div>
  );
};
