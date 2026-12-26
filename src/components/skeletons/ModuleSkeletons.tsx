import React, { useEffect, useState } from "react";

// ==========================================
// DELAYED LOADING HOOK (Anti-Flicker)
// ==========================================

export function useDelayedLoading(loading: boolean, delayMs = 90): boolean {
  const [visible, setVisible] = useState(false);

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
// CRISP 100% OPACITY KEEDOHUB LOGO PRELOADER
// ==========================================

export const BrandLogoPreloader: React.FC<{
  label?: string;
  compact?: boolean;
  fullHeight?: boolean;
  delayMs?: number;
  className?: string;
}> = ({
  label = "Loading",
  compact = false,
  fullHeight = false,
  delayMs = 0,
  className = "",
}) => {
  const [shown, setShown] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) {
      setShown(true);
      return;
    }
    const timer = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  const heightClass = fullHeight
    ? "min-h-[65vh] flex-1"
    : compact
    ? "py-8 min-h-[150px]"
    : "py-14 min-h-[260px]";

  const svgSizeClass = compact ? "w-12 h-[36px]" : "w-16 h-[48px]";

  return (
    <div
      role="status"
      aria-label={label}
      className={`w-full flex flex-col items-center justify-center gap-4 text-center select-none transition-opacity duration-200 ${
        shown ? "opacity-100" : "opacity-0"
      } ${heightClass} ${className}`}
    >
      <div className="relative flex flex-col items-center justify-center gap-3.5 opacity-100">
        <div className={`${svgSizeClass} opacity-100 kh-logo-breathe`}>
          <svg
            viewBox="110 115 295 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full overflow-visible opacity-100"
            aria-hidden="true"
          >
            <path
              d="M 120 126 H 226 L 126 226 L 226 326 H 120 Z"
              fill="#FF1E1E"
            />
            <path
              d="M 180 226 L 286 126 V 202 H 346 V 126 H 396 V 326 H 346 V 250 H 286 V 326 Z"
              className="fill-[var(--bento-text)]"
            />
          </svg>
        </div>

        {/* Smooth sliding Signal Red sweep bar */}
        <div
          aria-hidden="true"
          className="relative w-28 h-[2.5px] rounded-full bg-[var(--bento-border)] overflow-hidden"
        >
          <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#FF1E1E] kh-loader-sweep" />
        </div>
      </div>

      <p
        className="inline-flex items-baseline justify-center gap-1.5 font-['Cormorant_Garamond','Playfair_Display',Georgia,serif] italic font-semibold text-[19px] tracking-[0.09em] text-[var(--bento-text)] opacity-100 leading-none"
        aria-hidden="true"
      >
        <span>Loading</span>
        <span className="inline-flex items-center gap-1 ml-0.5 translate-y-[-1px]">
          <span className="kh-loader-dot" style={{ animationDelay: "0ms" }} />
          <span className="kh-loader-dot" style={{ animationDelay: "160ms" }} />
          <span className="kh-loader-dot" style={{ animationDelay: "320ms" }} />
        </span>
      </p>
      <span className="sr-only">{label}</span>
    </div>
  );
};

// ==========================================
// LIGHTWEIGHT COMPATIBLE PRIMITIVES
// ==========================================

export const SkeletonLine: React.FC<{
  className?: string;
  width?: string;
  height?: string;
}> = ({ className = "", width = "w-full", height = "h-4" }) => (
  <div
    className={`rounded-md bg-[var(--bento-elevated)] opacity-60 ${width} ${height} ${className}`}
  />
);

export const SkeletonRect: React.FC<{
  className?: string;
}> = ({ className = "w-full h-24 rounded-2xl" }) => (
  <div className={`bg-[var(--bento-elevated)] opacity-60 ${className}`} />
);

export const SkeletonBadge: React.FC<{
  className?: string;
  width?: string;
}> = ({ className = "", width = "w-20" }) => (
  <div className={`rounded-full bg-[var(--bento-elevated)] opacity-60 h-5 ${width} ${className}`} />
);

export const SkeletonStatusIndicator: React.FC<{
  label?: string;
  subtext?: string;
  icon?: React.ReactNode;
}> = ({ label = "Loading...", icon }) => (
  <div
    role="status"
    aria-label={label}
    className="flex items-center justify-center py-6 opacity-100"
  >
    {icon ? (
      <div className="flex items-center gap-2 text-xs font-mono text-[var(--bento-text)]">
        {icon}
        <span>{label}</span>
      </div>
    ) : (
      <BrandLogoPreloader compact label={label} />
    )}
  </div>
);

// ==========================================
// FAST BRAND-PRELOADER REPLACEMENTS
// ==========================================

export const CoverStudioSkeleton: React.FC = () => (
  <BrandLogoPreloader label="Loading Cover Studio" fullHeight delayMs={80} />
);

export const SplitsCalculatorSkeleton: React.FC = () => (
  <BrandLogoPreloader label="Loading Splits" delayMs={80} />
);

export const VaultIntelSkeleton: React.FC = () => (
  <BrandLogoPreloader label="Loading Vault" delayMs={80} />
);

export const AudioStudioSkeleton: React.FC = () => (
  <BrandLogoPreloader label="Loading Audio" delayMs={80} />
);

export const GeneralModuleSkeleton: React.FC<{
  title?: string;
  badge?: string;
}> = ({ title = "Studio Module" }) => (
  <BrandLogoPreloader label={`Loading ${title}`} delayMs={80} />
);

export const PortfolioGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading portfolio" delayMs={80} className={className} />
);

export const ResourceCardGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading resources" delayMs={80} className={className} />
);

export const ProjectGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading projects" delayMs={80} className={className} />
);

export const AssetGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading assets" delayMs={80} className={className} />
);

export const RequestListSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading creative requests" delayMs={80} className={className} />
);

export const DeliverablesGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading release deliverables" delayMs={80} className={className} />
);

export const ReleasesListGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading releases" delayMs={80} className={className} />
);

export const ReleaseStrategySkeleton: React.FC = () => (
  <BrandLogoPreloader compact label="Loading release strategy" delayMs={80} />
);

export const MembershipGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading membership" delayMs={80} className={className} />
);

export const ReviewRoomSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading review room" delayMs={80} className={className} />
);

export const WorkspaceModuleSkeleton: React.FC<{
  cards?: number;
  className?: string;
}> = ({ className = "" }) => (
  <BrandLogoPreloader compact label="Loading workspace module" delayMs={80} className={className} />
);

export const AppRouteSkeleton: React.FC = () => (
  <BrandLogoPreloader fullHeight label="Loading KeedoHub" delayMs={60} />
);

export const AuthHydrationSkeleton: React.FC = () => (
  <BrandLogoPreloader fullHeight label="Restoring session" />
);

export const HomepageSkeleton: React.FC = () => (
  <BrandLogoPreloader fullHeight label="Loading KeedoHub" delayMs={60} />
);

export const PortfolioPageSkeleton: React.FC = () => (
  <BrandLogoPreloader fullHeight label="Loading portfolio" delayMs={80} />
);

export const JournalPageSkeleton: React.FC = () => (
  <BrandLogoPreloader fullHeight label="Loading journal" delayMs={80} />
);

export const WorkspaceSectionSkeleton: React.FC = () => (
  <BrandLogoPreloader label="Loading workspace section" delayMs={80} />
);

export const DocumentsGallerySkeleton: React.FC = () => (
  <BrandLogoPreloader compact label="Loading documents" delayMs={80} />
);

export const MembershipDetailSkeleton: React.FC = () => (
  <BrandLogoPreloader compact label="Loading membership details" delayMs={80} />
);

export const ProductionQueueSkeleton: React.FC = () => (
  <BrandLogoPreloader compact label="Loading production queue" delayMs={80} />
);

export const AdminOverviewSkeleton: React.FC = () => (
  <BrandLogoPreloader compact label="Loading Admin overview" delayMs={80} />
);

export const AdminTableSkeleton: React.FC<{ rows?: number }> = () => (
  <BrandLogoPreloader compact label="Loading records" delayMs={80} />
);

export const AdminPanelGridSkeleton: React.FC<{ panels?: number }> = () => (
  <BrandLogoPreloader compact label="Loading configuration" delayMs={80} />
);

export const BrandRoomSkeleton: React.FC = () => (
  <BrandLogoPreloader label="Loading Studio" delayMs={80} />
);
