import React, { useEffect, useState } from "react";
import { Sparkles, Disc3, Palette, Video, FileText, PieChart, BookOpen, Music, Activity, Layers, Radio, Briefcase } from "lucide-react";

// ==========================================
// DELAYED LOADING HOOK (Anti-Flicker)
// ==========================================

export function useDelayedLoading(loading: boolean, delayMs = 140): boolean {
  const [visible, setVisible] = useState(loading);

  useEffect(() => {
    if (!loading) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [loading, delayMs]);

  return visible;
}

// ==========================================
// BASE SKELETON PRIMITIVES
// ==========================================

export const SkeletonLine: React.FC<{
  className?: string;
  width?: string;
  height?: string;
}> = ({ className = "", width = "w-full", height = "h-4" }) => (
  <div
    className={`skeleton-shimmer rounded-md motion-reduce:animate-none ${width} ${height} ${className}`}
  />
);

export const SkeletonRect: React.FC<{
  className?: string;
}> = ({ className = "w-full h-24 rounded-2xl" }) => (
  <div className={`skeleton-shimmer motion-reduce:animate-none ${className}`} />
);

export const SkeletonBadge: React.FC<{
  className?: string;
  width?: string;
}> = ({ className = "", width = "w-20" }) => (
  <div className={`skeleton-shimmer rounded-full motion-reduce:animate-none h-5 ${width} ${className}`} />
);

// Loading Banner with clean reduced-motion shimmer
export const SkeletonStatusIndicator: React.FC<{
  label?: string;
  subtext?: string;
  icon?: React.ReactNode;
}> = ({
  label = "Initializing Creative OS Engine...",
  subtext = "Loading workspace presets and production telemetry",
  icon = <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
}) => (
  <div
    role="status"
    aria-label={label}
    className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-[var(--bento-card)] border border-[var(--accent-border)] mb-6"
  >
    <div className="flex items-center gap-3 min-w-0">
      <div className="w-9 h-9 rounded-xl bg-[var(--accent-light)] flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="space-y-1 text-left min-w-0">
        <div className="text-xs sm:text-sm font-['Space_Grotesk'] font-bold text-[var(--bento-text)] truncate">
          {label}
        </div>
        <div className="text-[11px] text-[var(--bento-muted)] font-mono truncate">
          {subtext}
        </div>
      </div>
    </div>
    <div className="hidden sm:block w-20 h-2.5 rounded-full skeleton-shimmer motion-reduce:animate-none shrink-0" />
  </div>
);


// ==========================================
// 2. BRAND ARCHITECTURE OS SKELETON
// ==========================================

export const BrandOSSkeleton: React.FC<{
  isInlineResultOnly?: boolean;
}> = ({ isInlineResultOnly = false }) => {
  const resultSkeleton = (
    <div className="space-y-6 text-left">
      {/* Slogan & Archetype Skeleton */}
      <div className="bento-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <SkeletonBadge width="w-48" className="h-4" />
          <SkeletonRect className="w-24 h-8 rounded-xl" />
        </div>
        <SkeletonLine width="w-4/5" height="h-6" />
        <div className="p-3.5 rounded-2xl bg-[var(--bento-input)] border border-[var(--bento-border)] space-y-2">
          <SkeletonLine width="w-32" height="h-3.5" />
          <SkeletonLine width="w-full" height="h-3" />
        </div>
        <div className="border-t border-[var(--bento-border)] pt-3 space-y-1.5">
          <SkeletonLine width="w-full" height="h-3" />
          <SkeletonLine width="w-3/4" height="h-3" />
        </div>
      </div>

      {/* Color Palette Tokens Skeleton */}
      <div className="bento-card p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[var(--bento-border)]">
          <Palette className="w-4 h-4 text-[var(--accent-pill-text)]" />
          <SkeletonLine width="w-36" height="h-4" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          {[1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className="p-3 rounded-2xl bg-[var(--bento-input)] border border-[var(--bento-border)] space-y-2"
            >
              <SkeletonRect className="w-full h-10 rounded-xl" />
              <SkeletonLine width="w-3/4" height="h-3" />
              <SkeletonLine width="w-full" height="h-2.5" />
            </div>
          ))}
        </div>
      </div>

      {/* Typography Pairings Skeleton */}
      <div className="bento-card p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[var(--bento-border)]">
          <SkeletonLine width="w-44" height="h-4" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="p-3.5 rounded-2xl bg-[var(--bento-input)] border border-[var(--bento-border)] space-y-2"
            >
              <SkeletonLine width="w-24" height="h-3" />
              <SkeletonLine width="w-full" height="h-4" />
              <SkeletonLine width="w-4/5" height="h-2.5" />
            </div>
          ))}
        </div>
      </div>

      {/* Voice & Tone Matrix Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bento-card p-4 space-y-3">
          <SkeletonLine width="w-32" height="h-4" />
          <SkeletonLine width="w-full" height="h-3" />
          <SkeletonLine width="w-5/6" height="h-3" />
          <SkeletonLine width="w-4/5" height="h-3" />
        </div>
        <div className="bento-card p-4 space-y-3">
          <SkeletonLine width="w-32" height="h-4" />
          <SkeletonLine width="w-full" height="h-3" />
          <SkeletonLine width="w-5/6" height="h-3" />
          <SkeletonLine width="w-4/5" height="h-3" />
        </div>
      </div>
    </div>
  );

  if (isInlineResultOnly) {
    return resultSkeleton;
  }

  return (
    <div className="space-y-8 text-left pb-16">
      {/* Header Skeleton */}
      <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
        <SkeletonBadge width="w-52" className="h-6" />
        <SkeletonLine width="w-3/5" height="h-8" />
        <SkeletonLine width="w-4/5" height="h-4" />
      </div>

      <SkeletonStatusIndicator
        label="Architecting Brand Strategy & Identity Tokens..."
        subtext="Synthesizing archetype matrices, Keedohub color systems, typography pairings & launch sprints"
        icon={<Palette className="w-4 h-4 text-[var(--accent-pill-text)] animate-bounce" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs Skeleton */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bento-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--bento-border)]">
              <SkeletonLine width="w-40" height="h-4" />
              <SkeletonBadge width="w-20" className="h-4" />
            </div>
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="space-y-1.5">
                  <SkeletonLine width="w-28" height="h-3" />
                  <SkeletonRect className="w-full h-10 rounded-xl" />
                </div>
              ))}
            </div>
            <SkeletonRect className="w-full h-12 rounded-2xl" />
          </div>
        </div>

        {/* Right Output Skeleton */}
        <div className="lg:col-span-7">
          {resultSkeleton}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 3. COVER STUDIO SKELETON
// ==========================================

export const CoverStudioSkeleton: React.FC = () => (
  <div className="space-y-8 text-left pb-16">
    {/* Header Skeleton */}
    <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
      <SkeletonBadge width="w-56" className="h-6" />
      <SkeletonLine width="w-3/5" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>

    <SkeletonStatusIndicator
      label="Rendering 3000 Ã— 3000px High-Resolution Canvas..."
      subtext="Calibrating 3D vinyl shaders, typography overlays, parental advisory & streaming badges"
      icon={<Disc3 className="w-4 h-4 text-[var(--accent-pill-text)] animate-spin" />}
    />

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Canvas Area Skeleton */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bento-card p-6 flex flex-col items-center justify-center space-y-4">
          <div className="w-full max-w-md aspect-square rounded-3xl skeleton-shimmer border border-[var(--bento-border)] flex flex-col items-center justify-center p-8 space-y-4 relative overflow-hidden">
            <div className="w-32 h-32 rounded-full border-4 border-[var(--bento-elevated)] skeleton-shimmer" />
            <SkeletonLine width="w-48" height="h-6" />
            <SkeletonLine width="w-32" height="h-4" />
          </div>
          <div className="flex gap-2">
            <SkeletonBadge width="w-24" className="h-8" />
            <SkeletonBadge width="w-24" className="h-8" />
            <SkeletonBadge width="w-24" className="h-8" />
          </div>
        </div>
      </div>

      {/* Controls Area Skeleton */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bento-card p-5 space-y-4">
          <SkeletonLine width="w-36" height="h-4" />
          <div className="flex gap-2">
            <SkeletonBadge width="w-20" className="h-7" />
            <SkeletonBadge width="w-20" className="h-7" />
            <SkeletonBadge width="w-20" className="h-7" />
          </div>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1">
                <SkeletonLine width="w-24" height="h-3" />
                <SkeletonRect className="w-full h-9 rounded-xl" />
              </div>
            ))}
          </div>
          <SkeletonRect className="w-full h-12 rounded-2xl" />
        </div>
      </div>
    </div>
  </div>
);

// ==========================================
// 4. CREATOR OS SKELETON
// ==========================================

// ==========================================
// 5. EPK PRESS DOSSIER SKELETON
// ==========================================

export const EPKBuilderSkeleton: React.FC = () => (
  <div className="space-y-8 text-left pb-16">
    <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
      <SkeletonBadge width="w-52" className="h-6" />
      <SkeletonLine width="w-3/5" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>

    <SkeletonStatusIndicator
      label="Formatting EPK Press Dossier..."
      subtext="Compiling stream analytics, bio narratives, discography and press releases"
      icon={<FileText className="w-4 h-4 text-[var(--accent-pill-text)]" />}
    />

    {/* Artist Banner Skeleton */}
    <div className="bento-card p-6 flex flex-wrap items-center gap-6">
      <div className="w-24 h-24 rounded-2xl skeleton-shimmer shrink-0" />
      <div className="space-y-2 flex-1 min-w-[200px]">
        <SkeletonLine width="w-48" height="h-6" />
        <SkeletonLine width="w-32" height="h-4" />
        <div className="flex gap-2">
          <SkeletonBadge width="w-20" className="h-5" />
          <SkeletonBadge width="w-20" className="h-5" />
        </div>
      </div>
      <div className="flex gap-3">
        <SkeletonRect className="w-20 h-14 rounded-xl" />
        <SkeletonRect className="w-20 h-14 rounded-xl" />
      </div>
    </div>

    {/* Content Sections Skeleton */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 space-y-6">
        <div className="bento-card p-5 space-y-3">
          <SkeletonLine width="w-36" height="h-4" />
          <SkeletonLine width="w-full" height="h-3.5" />
          <SkeletonLine width="w-full" height="h-3.5" />
          <SkeletonLine width="w-3/4" height="h-3.5" />
        </div>
        <div className="bento-card p-5 space-y-3">
          <SkeletonLine width="w-44" height="h-4" />
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <SkeletonRect key={i} className="w-full h-14 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
      <div className="lg:col-span-4 space-y-6">
        <div className="bento-card p-5 space-y-3">
          <SkeletonLine width="w-32" height="h-4" />
          <SkeletonRect className="w-full h-40 rounded-2xl" />
        </div>
      </div>
    </div>
  </div>
);

// ==========================================
// 6. SPLITS & ROYALTY SKELETON
// ==========================================

export const SplitsCalculatorSkeleton: React.FC = () => (
  <div className="space-y-8 text-left pb-16">
    <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
      <SkeletonBadge width="w-56" className="h-6" />
      <SkeletonLine width="w-3/5" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>

    <SkeletonStatusIndicator
      label="Balancing Splits & DSP Royalty Projections..."
      subtext="Verifying 100% master & publishing balances and IPI metadata"
      icon={<PieChart className="w-4 h-4 text-[var(--accent-pill-text)]" />}
    />

    {/* Gauge Summary */}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bento-card p-5 space-y-2">
          <SkeletonLine width="w-24" height="h-3" />
          <SkeletonLine width="w-32" height="h-6" />
          <SkeletonLine width="w-full" height="h-2" />
        </div>
      ))}
    </div>

    {/* Collaborators List Skeleton */}
    <div className="bento-card p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--bento-border)]">
        <SkeletonLine width="w-40" height="h-4" />
        <SkeletonBadge width="w-28" className="h-7" />
      </div>
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="p-4 rounded-2xl bg-[var(--bento-input)] border border-[var(--bento-border)] space-y-2">
            <div className="flex items-center justify-between">
              <SkeletonLine width="w-36" height="h-4" />
              <SkeletonBadge width="w-16" className="h-5" />
            </div>
            <SkeletonLine width="w-full" height="h-3" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// ==========================================
// 7. INTEL & VAULT SKELETON
// ==========================================

export const VaultIntelSkeleton: React.FC = () => (
  <div className="space-y-8 text-left pb-16">
    <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
      <SkeletonBadge width="w-60" className="h-6" />
      <SkeletonLine width="w-3/5" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>

    <SkeletonStatusIndicator
      label="Querying Intelligence Database & Playbook Vault..."
      subtext="Loading verified legal contracts, release playbooks, and streaming guides"
      icon={<BookOpen className="w-4 h-4 text-[var(--accent-pill-text)]" />}
    />

    <div className="flex flex-wrap gap-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <SkeletonBadge key={i} width="w-28" className="h-8" />
      ))}
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="bento-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <SkeletonBadge width="w-20" className="h-4" />
            <SkeletonLine width="w-16" height="h-3" />
          </div>
          <SkeletonLine width="w-full" height="h-5" />
          <SkeletonLine width="w-4/5" height="h-3.5" />
          <SkeletonLine width="90%" height="h-3.5" />
          <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between">
            <SkeletonLine width="w-24" height="h-3" />
            <SkeletonBadge width="w-20" className="h-6" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

// ==========================================
// 8. AUDIO & MASTERING SKELETON
// ==========================================

export const AudioStudioSkeleton: React.FC = () => (
  <div className="space-y-8 text-left pb-16">
    <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
      <SkeletonBadge width="w-56" className="h-6" />
      <SkeletonLine width="w-3/5" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>

    <SkeletonStatusIndicator
      label="Analyzing Acoustic Spectrum & Mastering Tolerances..."
      subtext="Computing LUFS, True-Peak, stereo correlation and dynamic range"
      icon={<Activity className="w-4 h-4 text-[var(--accent-pill-text)] animate-pulse" />}
    />

    <div className="bento-card p-6 space-y-4">
      <SkeletonRect className="w-full h-36 rounded-2xl" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-3.5 rounded-2xl bg-[var(--bento-input)] border border-[var(--bento-border)] space-y-1.5">
            <SkeletonLine width="w-16" height="h-3" />
            <SkeletonLine width="w-24" height="h-5" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// ==========================================
// 9. GENERAL MODULE SKELETON (Fallback)
// ==========================================

export const GeneralModuleSkeleton: React.FC<{
  title?: string;
  badge?: string;
}> = ({ title = "Studio Module", badge = "CREATIVE OS WORKSTATION" }) => (
  <div className="space-y-8 text-left pb-16">
    <div className="p-6 sm:p-8 bento-card border-[var(--bento-border)] space-y-4">
      <SkeletonBadge width="w-48" className="h-6" />
      <SkeletonLine width="w-2/3" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>

    <SkeletonStatusIndicator
      label={`Initializing ${title}...`}
      subtext="Loading studio matrix, state stores and presets"
      icon={<Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />}
    />

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5">
        <div className="bento-card p-5 space-y-4">
          <SkeletonLine width="w-36" height="h-4" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <SkeletonLine width="w-24" height="h-3" />
                <SkeletonRect className="w-full h-10 rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="lg:col-span-7">
        <div className="bento-card p-5 space-y-4">
          <SkeletonLine width="w-44" height="h-5" />
          <SkeletonRect className="w-full h-32 rounded-2xl" />
          <div className="space-y-2">
            <SkeletonLine width="w-full" height="h-3.5" />
            <SkeletonLine width="90%" height="h-3.5" />
            <SkeletonLine width="80%" height="h-3.5" />
          </div>
        </div>
      </div>
    </div>
  </div>
);

// ==========================================
// 10. RESPONSIVE GRID SKELETONS (Card Conventions)
// ==========================================

export const PortfolioGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 4, className = "" }) => (
  <div
    className={`grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 ${className}`}
    aria-label="Loading portfolio specimens"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] overflow-hidden flex flex-col justify-between"
      >
        <div className="aspect-[4/3] w-full skeleton-shimmer motion-reduce:animate-none border-b border-[var(--bento-border)]" />
        <div className="p-3 sm:p-4 space-y-2 flex-1 flex flex-col justify-between">
          <div className="space-y-1.5">
            <SkeletonLine width="w-2/3" height="h-2.5" />
            <SkeletonLine width="w-4/5" height="h-4" />
            <SkeletonLine width="w-full" height="h-3" />
          </div>
          <SkeletonLine width="w-20" height="h-2.5" className="pt-1" />
        </div>
      </div>
    ))}
  </div>
);

export const ResourceCardGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 4, className = "" }) => (
  <div
    className={`grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 ${className}`}
    aria-label="Loading creative resources"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bento-card p-3.5 sm:p-5 flex flex-col justify-between space-y-3"
      >
        <div className="space-y-2.5">
          <SkeletonRect className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl" />
          <SkeletonLine width="w-16" height="h-2.5" />
          <SkeletonLine width="w-3/4" height="h-4" />
          <SkeletonLine width="w-full" height="h-3" />
          <SkeletonLine width="w-5/6" height="h-3" />
        </div>
        <SkeletonRect className="w-full h-8 sm:h-9 rounded-xl" />
      </div>
    ))}
  </div>
);

export const ProjectGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 3, className = "" }) => (
  <div
    className={`grid gap-3 sm:gap-4 grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 ${className}`}
    aria-label="Loading projects"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bento-card overflow-hidden flex flex-col justify-between"
      >
        <div>
          <div className="h-28 sm:h-36 w-full skeleton-shimmer motion-reduce:animate-none border-b border-[var(--bento-border)]" />
          <div className="p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <SkeletonBadge width="w-16" className="h-4" />
              <SkeletonLine width="w-12" height="h-3" />
            </div>
            <SkeletonLine width="w-3/4" height="h-4" />
            <SkeletonLine width="w-full" height="h-3" />
          </div>
        </div>
        <div className="border-t border-[var(--bento-border)] p-3 flex items-center justify-between">
          <SkeletonLine width="w-16" height="h-3" />
          <SkeletonLine width="w-16" height="h-3" />
        </div>
      </div>
    ))}
  </div>
);

export const AssetGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 5, className = "" }) => (
  <div
    className={`grid gap-2.5 sm:gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 ${className}`}
    aria-label="Loading assets"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bento-card overflow-hidden flex flex-col justify-between"
      >
        <div className="aspect-square w-full skeleton-shimmer motion-reduce:animate-none border-b border-[var(--bento-border)]" />
        <div className="p-2.5 space-y-1.5">
          <SkeletonLine width="w-3/4" height="h-3" />
          <SkeletonLine width="w-1/2" height="h-2.5" />
        </div>
      </div>
    ))}
  </div>
);

export const RequestListSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 3, className = "" }) => (
  <div
    className={`space-y-3 sm:space-y-4 ${className}`}
    aria-label="Loading creative requests"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bento-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-2">
            <SkeletonBadge width="w-20" className="h-4" />
            <SkeletonLine width="w-28" height="h-3" />
          </div>
          <SkeletonLine width="w-1/2" height="h-4" />
          <SkeletonLine width="w-3/4" height="h-3" />
        </div>
        <div className="flex items-center gap-3">
          <SkeletonLine width="w-16" height="h-3" />
          <SkeletonRect className="w-5 h-5 rounded-md" />
        </div>
      </div>
    ))}
  </div>
);

export const DeliverablesGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 4, className = "" }) => (
  <div
    className={`grid grid-cols-2 gap-2.5 sm:gap-3 pt-1 ${className}`}
    aria-label="Loading release plan deliverables"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-xl sm:rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0"
      >
        <div className="space-y-2">
          <div className="h-20 sm:h-24 w-full rounded-lg sm:rounded-xl skeleton-shimmer motion-reduce:animate-none border border-[var(--bento-border)]" />
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5">
            <div className="space-y-1 flex-1 min-w-0">
              <SkeletonLine width="w-4/5" height="h-3.5" />
              <SkeletonLine width="w-2/3" height="h-2.5" />
            </div>
            <SkeletonRect className="w-16 h-4 rounded-md shrink-0" />
          </div>
          <SkeletonLine width="w-full" height="h-2.5" />
        </div>
        <div className="border-t border-[var(--bento-border)] pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <SkeletonLine width="w-20" height="h-2.5" />
          <SkeletonRect className="w-full sm:w-16 h-7 sm:h-6 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const ReleasesListGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 4, className = "" }) => (
  <div
    className={`grid grid-cols-2 lg:grid-cols-1 gap-2.5 ${className}`}
    aria-label="Loading releases catalog"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"
      >
        <div className="w-full aspect-square sm:w-14 sm:h-14 sm:aspect-auto rounded-xl skeleton-shimmer motion-reduce:animate-none shrink-0 border border-[var(--bento-border)]" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <SkeletonLine width="w-3/4" height="h-3.5" />
          <SkeletonLine width="w-1/2" height="h-2.5" />
          <SkeletonLine width="w-2/3" height="h-2.5" />
        </div>
      </div>
    ))}
  </div>
);

export const ReleaseStrategySkeleton: React.FC = () => (
  <div
    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3"
    aria-label="Loading grounded release strategy"
    role="status"
  >
    <div className="flex items-center justify-between gap-2">
      <SkeletonLine width="w-40" height="h-3.5" />
      <SkeletonLine width="w-24" height="h-2.5" />
    </div>
    <SkeletonLine width="w-4/5" height="h-3" />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-1.5"
        >
          <SkeletonLine width="w-20" height="h-2.5" />
          <SkeletonLine width="w-full" height="h-3" />
          <SkeletonLine width="w-3/4" height="h-3" />
        </div>
      ))}
    </div>
  </div>
);

export const MembershipGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 2, className = "" }) => (
  <div
    className={`grid grid-cols-2 sm:grid-cols-2 gap-2.5 sm:gap-5 ${className}`}
    aria-label="Loading membership offerings"
    role="status"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bento-card p-3.5 sm:p-6 space-y-3 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <SkeletonBadge width="w-20 sm:w-28" className="h-4 sm:h-5" />
          <SkeletonLine width="w-12 sm:w-16" height="h-3 sm:h-4" />
        </div>
        <SkeletonLine width="w-3/4 sm:w-1/2" height="h-5 sm:h-6" />
        <SkeletonLine width="w-full" height="h-3" />
        <div className="space-y-1.5 sm:space-y-2 pt-2 border-t border-[var(--bento-border)]">
          {[1, 2, 3, 4].map((j) => (
            <div key={j} className="flex items-center gap-1.5 sm:gap-2">
              <SkeletonRect className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full shrink-0" />
              <SkeletonLine width="w-4/5" height="h-2.5 sm:h-3" />
            </div>
          ))}
        </div>
        <SkeletonRect className="w-full h-9 sm:h-10 rounded-xl" />
      </div>
    ))}
  </div>
);

export const ReviewRoomSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ count = 2, className = "" }) => (
  <div
    className={`space-y-5 ${className}`}
    aria-label="Loading Studio Review Room"
    role="status"
  >
    {/* Active Job Header Strip */}
    <div className="bento-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2 flex-1 min-w-[200px]">
          <div className="flex items-center gap-2">
            <SkeletonRect className="w-24 h-5 rounded-lg" />
            <SkeletonLine width="w-28" height="h-3" />
          </div>
          <SkeletonLine width="w-2/3 sm:w-1/2" height="h-5" />
          <SkeletonLine width="w-full sm:w-3/4" height="h-3" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonRect className="w-28 h-9 rounded-xl" />
          <SkeletonRect className="w-32 h-9 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[var(--bento-border)]">
        {[1, 2, 3, 4].map((stat) => (
          <div
            key={stat}
            className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1.5"
          >
            <SkeletonLine width="w-16" height="h-2.5" />
            <SkeletonLine width="w-24" height="h-4" />
          </div>
        ))}
      </div>
    </div>

    {/* Deliverables Grid */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="bento-card rounded-3xl overflow-hidden flex flex-col">
          <div className="aspect-video w-full skeleton-shimmer motion-reduce:animate-none border-b border-[var(--bento-border)]" />
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 flex-1">
                <SkeletonLine width="w-3/5" height="h-4" />
                <SkeletonLine width="w-2/5" height="h-3" />
              </div>
              <SkeletonRect className="w-20 h-6 rounded-lg" />
            </div>

            <div className="flex flex-wrap gap-2">
              <SkeletonRect className="w-16 h-7 rounded-lg" />
              <SkeletonRect className="w-16 h-7 rounded-lg" />
            </div>

            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2">
              <SkeletonLine width="w-24" height="h-2.5" />
              <SkeletonLine width="w-full" height="h-3" />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex items-center gap-2">
                <SkeletonRect className="w-24 h-8 rounded-xl" />
                <SkeletonRect className="w-24 h-8 rounded-xl" />
              </div>
              <SkeletonRect className="w-28 h-8 rounded-xl" />
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const WorkspaceModuleSkeleton: React.FC<{
  cards?: number;
  className?: string;
}> = ({ cards = 4, className = "" }) => (
  <div
    className={`space-y-4 ${className}`}
    aria-label="Loading workspace module"
    role="status"
  >
    <div className="bento-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1.5">
        <SkeletonLine width="w-40" height="h-4" />
        <SkeletonLine width="w-64" height="h-3" />
      </div>
      <div className="flex items-center gap-2">
        <SkeletonRect className="w-28 h-9 rounded-xl" />
        <SkeletonRect className="w-28 h-9 rounded-xl" />
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="bento-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SkeletonRect className="w-24 h-5 rounded-lg" />
            <SkeletonLine width="w-16" height="h-3" />
          </div>
          <SkeletonLine width="w-3/4" height="h-5" />
          <SkeletonLine width="w-full" height="h-3" />
          <SkeletonLine width="w-5/6" height="h-3" />
          <div className="pt-2 border-t border-[var(--bento-border)] flex items-center justify-between">
            <SkeletonLine width="w-24" height="h-3" />
            <SkeletonRect className="w-20 h-8 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

// ==========================================
// 11. UNIVERSAL PHASE 17 APP / HOMEPAGE / ADMIN SKELETONS
// ==========================================

export const AppRouteSkeleton: React.FC = () => (
  <div
    className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
    role="status"
    aria-label="Loading view"
  >
    <div className="bento-card p-6 sm:p-8 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <SkeletonLine width="w-40" height="h-3" />
        <SkeletonRect className="w-28 h-8 rounded-xl" />
      </div>
      <SkeletonLine width="w-2/3 sm:w-1/2" height="h-8" />
      <SkeletonLine width="w-4/5" height="h-4" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bento-card p-5 space-y-3">
          <SkeletonLine width="w-24" height="h-3" />
          <SkeletonLine width="w-4/5" height="h-5" />
          <SkeletonRect className="w-full h-24 rounded-xl" />
        </div>
      ))}
    </div>
  </div>
);

export const AuthHydrationSkeleton: React.FC = () => (
  <div
    className="bento-card mx-auto max-w-3xl p-6 sm:p-8 space-y-5"
    role="status"
    aria-label="Restoring workspace session"
  >
    <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-4">
      <div className="space-y-2">
        <SkeletonLine width="w-32" height="h-3" />
        <SkeletonLine width="w-56" height="h-6" />
      </div>
      <SkeletonRect className="w-24 h-9 rounded-xl" />
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {[1, 2, 3].map((i) => (
        <SkeletonRect key={i} className="w-full h-20 rounded-2xl" />
      ))}
    </div>
    <SkeletonRect className="w-full h-32 rounded-2xl" />
  </div>
);

export const HomepageSkeleton: React.FC = () => (
  <div
    className="space-y-6 sm:space-y-8 pb-12"
    role="status"
    aria-label="Loading KeedoHub homepage"
  >
    {/* Top Masthead Strip */}
    <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-3 flex items-center justify-between gap-4">
      <SkeletonLine width="w-64" height="h-3.5" />
      <SkeletonLine width="w-36" height="h-3" className="hidden sm:block" />
    </div>

    {/* Asymmetric Hero Stage */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <div className="lg:col-span-7 bento-card p-6 sm:p-8 space-y-5 flex flex-col justify-between">
        <div className="space-y-4">
          <SkeletonRect className="w-full h-11 rounded-xl" />
          <SkeletonLine width="w-28" height="h-3" />
          <SkeletonLine width="w-11/12" height="h-10" />
          <SkeletonLine width="w-3/4" height="h-10" />
          <SkeletonLine width="w-4/5" height="h-4" />
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <SkeletonRect className="w-full h-11 rounded-xl" />
          <SkeletonRect className="w-full h-11 rounded-xl" />
        </div>
      </div>

      <div className="lg:col-span-5 bento-card p-5 space-y-3">
        <SkeletonRect className="w-full aspect-[16/10] rounded-xl" />
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonRect key={i} className="w-full h-12 rounded-lg" />
          ))}
        </div>
      </div>
    </div>

    {/* Portfolio Preview Row */}
    <PortfolioGridSkeleton count={4} />
  </div>
);

export const PortfolioPageSkeleton: React.FC = () => (
  <div
    className="grid grid-cols-1 md:grid-cols-2 gap-5"
    role="status"
    aria-label="Loading portfolio case studies"
  >
    {[0, 1, 2, 3].map((i) => (
      <div
        key={i}
        className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-[var(--bento-border)]">
          <SkeletonRect className="w-full aspect-[16/10] rounded-2xl" />
        </div>
        <div className="p-5 sm:p-6 space-y-2.5">
          <SkeletonLine width="w-40" height="h-3" />
          <SkeletonLine width="w-3/4" height="h-5" />
          <SkeletonLine width="w-full" height="h-3.5" />
          <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between">
            <SkeletonLine width="w-28" height="h-3" />
            <SkeletonLine width="w-24" height="h-3" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const JournalPageSkeleton: React.FC = () => (
  <div
    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
    role="status"
    aria-label="Loading journal dispatches"
  >
    {[0, 1, 2].map((i) => (
      <div key={i} className="bento-card p-5 space-y-3">
        <SkeletonRect className="w-full h-36 rounded-2xl" />
        <SkeletonLine width="w-24" height="h-3" />
        <SkeletonLine width="w-11/12" height="h-5" />
        <SkeletonLine width="w-full" height="h-3.5" />
        <SkeletonLine width="w-3/4" height="h-3.5" />
      </div>
    ))}
  </div>
);

export const WorkspaceSectionSkeleton: React.FC = () => (
  <div
    className="space-y-6"
    role="status"
    aria-label="Loading workspace section"
  >
    <div className="bento-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-2 flex-1 min-w-[200px]">
        <SkeletonLine width="w-32" height="h-3" />
        <SkeletonLine width="w-64" height="h-6" />
        <SkeletonLine width="w-96 max-w-full" height="h-3.5" />
      </div>
      <SkeletonRect className="w-36 h-10 rounded-xl" />
    </div>
    <WorkspaceModuleSkeleton cards={4} />
  </div>
);

export const DocumentsGallerySkeleton: React.FC = () => (
  <div
    className="space-y-6"
    role="status"
    aria-label="Loading business documents gallery"
  >
    <div className="bento-card p-5 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1.5">
        <SkeletonLine width="w-40" height="h-4" />
        <SkeletonLine width="w-72" height="h-3" />
      </div>
      <SkeletonRect className="w-40 h-10 rounded-xl" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="bento-card p-4 space-y-3">
          <SkeletonRect className="w-full aspect-[4/3] rounded-xl" />
          <SkeletonLine width="w-24" height="h-3" />
          <SkeletonLine width="w-3/4" height="h-4" />
          <div className="pt-2 border-t border-[var(--bento-border)] flex justify-between">
            <SkeletonLine width="w-20" height="h-3" />
            <SkeletonRect className="w-20 h-7 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const MembershipDetailSkeleton: React.FC = () => (
  <div
    className="space-y-6"
    role="status"
    aria-label="Loading membership subscription details"
  >
    <div className="bento-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <SkeletonLine width="w-32" height="h-3" />
          <SkeletonLine width="w-56" height="h-6" />
        </div>
        <SkeletonRect className="w-28 h-8 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonRect key={i} className="w-full h-16 rounded-xl" />
        ))}
      </div>
    </div>
    <MembershipGridSkeleton count={2} />
  </div>
);

export const ProductionQueueSkeleton: React.FC = () => (
  <div
    className="space-y-4"
    role="status"
    aria-label="Loading production queue"
  >
    {[0, 1, 2, 3].map((i) => (
      <div
        key={i}
        className="bento-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-2">
            <SkeletonRect className="w-20 h-5 rounded-md" />
            <SkeletonLine width="w-28" height="h-3" />
          </div>
          <SkeletonLine width="w-2/3" height="h-5" />
          <SkeletonLine width="w-4/5" height="h-3" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonRect className="w-24 h-9 rounded-xl" />
          <SkeletonRect className="w-24 h-9 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const AdminOverviewSkeleton: React.FC = () => (
  <div
    className="space-y-6"
    role="status"
    aria-label="Loading Admin overview telemetry"
  >
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="bento-card p-4 space-y-2">
          <SkeletonLine width="w-20" height="h-2.5" />
          <SkeletonLine width="w-16" height="h-6" />
          <SkeletonLine width="w-24" height="h-2.5" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <SkeletonRect className="w-full h-64 rounded-2xl" />
      <SkeletonRect className="w-full h-64 rounded-2xl" />
    </div>
  </div>
);

export const AdminTableSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div
    className="bento-card overflow-hidden"
    role="status"
    aria-label="Loading management ledger"
  >
    <div className="p-4 border-b border-[var(--bento-border)] flex items-center justify-between gap-3">
      <SkeletonLine width="w-48" height="h-4" />
      <SkeletonRect className="w-48 h-9 rounded-xl" />
    </div>
    <div className="divide-y divide-[var(--bento-border)]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-4 flex items-center justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <SkeletonLine width="w-1/3" height="h-4" />
            <SkeletonLine width="w-1/2" height="h-3" />
          </div>
          <SkeletonRect className="w-20 h-7 rounded-lg" />
          <SkeletonRect className="w-24 h-8 rounded-lg" />
        </div>
      ))}
    </div>
  </div>
);

export const AdminPanelGridSkeleton: React.FC<{ panels?: number }> = ({ panels = 4 }) => (
  <div
    className="grid grid-cols-1 md:grid-cols-2 gap-4"
    role="status"
    aria-label="Loading configuration panels"
  >
    {Array.from({ length: panels }).map((_, i) => (
      <div key={i} className="bento-card p-5 space-y-3">
        <SkeletonLine width="w-40" height="h-4" />
        <SkeletonLine width="w-full" height="h-3" />
        <SkeletonRect className="w-full h-24 rounded-xl" />
      </div>
    ))}
  </div>
);

export const BrandRoomSkeleton: React.FC = () => (
  <div
    className="space-y-6"
    role="status"
    aria-label="Loading Brand Room studio"
  >
    <div className="workspace-os-glass p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-2">
        <SkeletonLine width="w-36" height="h-3" />
        <SkeletonLine width="w-64" height="h-6" />
      </div>
      <div className="flex items-center gap-2">
        <SkeletonRect className="w-28 h-9 rounded-xl" />
        <SkeletonRect className="w-28 h-9 rounded-xl" />
      </div>
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-4 workspace-os-glass p-5 space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonRect key={i} className="w-full h-11 rounded-xl" />
        ))}
      </div>
      <div className="lg:col-span-8 workspace-os-stage p-5 space-y-4">
        <SkeletonRect className="w-full aspect-video rounded-xl" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <SkeletonRect key={i} className="w-full h-16 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  </div>
);


