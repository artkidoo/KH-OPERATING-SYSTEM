import React, { useEffect, useState } from "react";

/**
 * Shared KeedoHub Homepage Grid & Card Design Tokens.
 * Forces clean multi-column mobile grids across every homepage section
 * so mobile, tablet, and desktop share cohesive visual density.
 */
export const HOMEPAGE_GRIDS = {
  /** 5-stage Artist Growth System: 2-col mobile, 3-col tablet, 5-col desktop */
  growthSystem: "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4 lg:gap-5",
  /** 4-card Creative Infrastructure: 2-col mobile/tablet (2x2), 4-col desktop */
  infrastructure: "grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5",
  /** 4-column Discovery / Releases / Portfolio grid: 2-col mobile/tablet, 4-col desktop */
  discoveryFour: "grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5",
  /** 3-column KH Culture / Editorial grid: 2-col mobile/tablet, 3-col desktop */
  editorialThree: "grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-5",
  /** 2-column Membership comparison grid across mobile, tablet, and desktop */
  membershipTwo: "grid grid-cols-2 gap-2.5 sm:gap-4 lg:gap-5",
  /** 2-column CTA button grid on mobile, inline flex wrap on sm+ */
  ctaGrid: "grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3",
} as const;

export const HOMEPAGE_CARD_BASE =
  "border border-[var(--bento-border)] bg-[var(--bento-card)] rounded-lg h-full flex flex-col justify-between transition-colors";

export const HOMEPAGE_CARD_INTERACTIVE =
  `${HOMEPAGE_CARD_BASE} hover:border-[var(--accent-border)] cursor-pointer text-left`;

export interface HomepageSectionHeaderProps {
  kicker: string;
  title: string;
  headingId: string;
  description?: string;
  action?: React.ReactNode;
}

export const HomepageSectionHeader: React.FC<HomepageSectionHeaderProps> = ({
  kicker,
  title,
  headingId,
  description,
  action,
}) => (
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 border-b border-[var(--bento-border)] pb-4 sm:pb-5">
    <div className="space-y-1.5 sm:space-y-2 max-w-2xl">
      <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
        {kicker}
      </div>
      <h2
        id={headingId}
        className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold tracking-tight text-[var(--bento-text)]"
      >
        {title}
      </h2>
    </div>
    {action ? (
      <div className="shrink-0">{action}</div>
    ) : description ? (
      <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md leading-relaxed">
        {description}
      </p>
    ) : null}
  </div>
);

export interface HomepageSectionNavItem {
  id: string;
  code: string;
  label: string;
}

/**
 * Interactive section index and live scroll-position indicator.
 * Renders as a clean forced mobile grid (2 or 4 columns) and inline bar on desktop
 * without adding fixed sticky height.
 */
export const HomepageSectionIndicatorRail: React.FC<{
  items: HomepageSectionNavItem[];
  variant?: "classic" | "cinematic" | "swiss";
}> = ({ items, variant = "classic" }) => {
  const [activeId, setActiveId] = useState<string>(items[0]?.id || "");

  useEffect(() => {
    if (typeof window === "undefined" || !items.length) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observed: Element[] = [];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-20% 0px -55% 0px", threshold: [0.15, 0.4, 0.7] }
    );

    for (const item of items) {
      const el = document.getElementById(item.id);
      if (el) {
        observer.observe(el);
        observed.push(el);
      }
    }

    return () => {
      for (const el of observed) observer.unobserve(el);
      observer.disconnect();
    };
  }, [items]);

  if (!items.length) return null;

  const gridColsClass =
    items.length === 3
      ? "grid-cols-3"
      : items.length === 2
      ? "grid-cols-2"
      : "grid-cols-2 sm:grid-cols-4";

  const wrapperClass =
    variant === "swiss"
      ? "border-2 border-[var(--bento-border)] bg-[var(--bento-card)]"
      : variant === "cinematic"
      ? "border border-[var(--bento-border)] bg-[var(--bento-card)]"
      : "border border-[var(--bento-border)] bg-[var(--bento-card)] rounded-lg overflow-hidden";

  const handleJump = (id: string) => {
    setActiveId(id);
    if (typeof document !== "undefined") {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <nav
      aria-label="Homepage section indicators"
      className={`${wrapperClass} grid ${gridColsClass} gap-px bg-[var(--bento-border)]`}
    >
      {items.map((item) => {
        const isActive = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleJump(item.id)}
            aria-current={isActive ? "true" : undefined}
            className={`group relative px-3 sm:px-4 py-2.5 sm:py-3 text-left transition-colors cursor-pointer min-w-0 min-h-[44px] flex items-center justify-between gap-2 ${
              isActive
                ? "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)]/60 hover:text-[var(--bento-text)]"
            }`}
          >
            <div className="min-w-0 flex items-center gap-2">
              <span
                className={`font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                  isActive ? "text-[#FF1E1E]" : "text-[var(--bento-subtle)] group-hover:text-[#FF1E1E]"
                }`}
              >
                {item.code}
              </span>
              <span className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold truncate">
                {item.label}
              </span>
            </div>
            <span
              aria-hidden="true"
              className={`h-1.5 w-3 sm:w-4 shrink-0 transition-colors ${
                isActive ? "bg-[#FF1E1E]" : "bg-[var(--bento-border)] group-hover:bg-[#FF1E1E]/50"
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
};

/**
 * Compact segmented progress / slide indicator with tabular frame readout (e.g. 01 / 04).
 */
export const StageStepIndicator: React.FC<{
  total: number;
  current: number;
  onSelect: (index: number) => void;
  ariaLabel?: string;
  darkSurface?: boolean;
}> = ({ total, current, onSelect, ariaLabel = "Slide indicator", darkSurface = false }) => {
  if (total <= 1) return null;
  const safeIndex = ((current % total) + total) % total;

  return (
    <div className="flex items-center gap-2.5" role="tablist" aria-label={ariaLabel}>
      <span
        className={`font-mono text-[10px] font-bold tabular-nums shrink-0 ${
          darkSurface ? "text-zinc-300" : "text-[var(--bento-muted)]"
        }`}
      >
        0{safeIndex + 1} / 0{total}
      </span>
      <div className="flex items-center gap-1 flex-1 min-w-[48px] max-w-[140px]">
        {Array.from({ length: total }).map((_, idx) => {
          const active = idx === safeIndex;
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`View item ${idx + 1} of ${total}`}
              onClick={() => onSelect(idx)}
              className="py-2 flex-1 cursor-pointer group"
            >
              <span
                className={`block h-1 w-full transition-colors ${
                  active
                    ? "bg-[#FF1E1E]"
                    : darkSurface
                    ? "bg-white/20 group-hover:bg-white/45"
                    : "bg-[var(--bento-border)] group-hover:bg-[#FF1E1E]/45"
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
