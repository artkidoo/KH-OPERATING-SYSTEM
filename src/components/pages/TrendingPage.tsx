import React from "react";
import { ActiveTab } from "../../types";
import { 
  TrendingUp, 
  Radio, 
  Sparkles, 
  ArrowRight, 
  Disc3, 
  Activity, 
  Flame, 
  Globe2 
} from "lucide-react";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const TrendingPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  return (
    <div className="space-y-10 sm:space-y-14 py-3 sm:py-8 animate-fade-in text-left">
      {/* Page Hero */}
      <section className="relative overflow-hidden rounded-3xl bento-card p-6 sm:p-10 md:p-14 border border-[var(--bento-border)] bg-gradient-to-b from-[var(--bento-card)] to-[var(--bento-bg)]">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] text-xs font-mono font-bold uppercase tracking-wider">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            <span>KH Cultural Velocity Radar</span>
          </div>
          <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl md:text-5xl font-extrabold text-[var(--bento-text)] tracking-tight leading-tight">
            KH Trending & Sonic Velocity.
          </h1>
          <p className="text-base sm:text-lg text-[var(--bento-muted)] leading-relaxed font-normal">
            Real-time tracking of emerging African diaspora rhythms, TikTok sound spikes, Spotify editorial movements, and high-impact visual trends.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigateTab("command-center")}
              className="px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] flex items-center gap-2 shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Explore Creative Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Trending Matrices */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        <div className="bento-card p-3 sm:p-5 rounded-2xl border border-[var(--bento-border)] space-y-2 sm:space-y-3 transition-all hover:border-red-500/40 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[9px] sm:text-[10px] font-mono uppercase text-red-600 dark:text-red-400 font-bold truncate">Sonic Subgenre</span>
              <span className="text-[9px] sm:text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold truncate">Audio Format</span>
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
              <span className="text-[9px] sm:text-[10px] font-mono uppercase text-blue-600 dark:text-blue-400 font-bold truncate">Visual Aesthetic</span>
              <span className="text-[9px] sm:text-[11px] font-mono text-blue-700 dark:text-blue-300 font-semibold truncate">Design System</span>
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
              <span className="text-[9px] sm:text-[10px] font-mono uppercase text-purple-600 dark:text-purple-400 font-bold truncate">Marketing Hook</span>
              <span className="text-[9px] sm:text-[11px] font-mono text-purple-700 dark:text-purple-300 font-semibold truncate">Short-Form Format</span>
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
