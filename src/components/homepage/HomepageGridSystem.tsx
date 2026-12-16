import React from "react";

/**
 * Shared KeedoHub Homepage Grid & Card Design Tokens.
 * Normalizes responsive column layouts across mobile (2-col where readable),
 * tablet (2-3 col), and desktop (3-5 col) so every homepage section feels
 * part of one cohesive design system without orphan holes or inconsistent gaps.
 */
export const HOMEPAGE_GRIDS = {
  /** 5-stage Artist Growth System: 2-col mobile (card 5 spans 2), 3-col tablet, 5-col desktop */
  growthSystem: "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-5",
  /** 6-card Creative Infrastructure: 2-col mobile/tablet (3 rows), 3-col desktop (2 rows) */
  infrastructure: "grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-5",
  /** 4-column Discovery / Releases / Portfolio grid: 2-col mobile/tablet, 4-col desktop */
  discoveryFour: "grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5",
  /** 3-column KH Culture / Editorial grid: 2-col mobile/tablet, 3-col desktop */
  editorialThree: "grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-5",
  /** 2-column Membership comparison grid across mobile, tablet, and desktop */
  membershipTwo: "grid grid-cols-2 gap-3 sm:gap-4 lg:gap-5",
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
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--bento-border)] pb-5">
    <div className="space-y-2 max-w-2xl">
      <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
        {kicker}
      </div>
      <h2
        id={headingId}
        className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[var(--bento-text)]"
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
