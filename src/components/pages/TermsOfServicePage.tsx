import React from "react";
import { ActiveTab } from "../../types";
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const TermsOfServicePage: React.FC<PageProps> = ({ onNavigateTab }) => {
  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="terms"
        eyebrow="Commercial Agreements · September 2026"
        title="Terms of Service."
        description="The terms governing access to KeedoHub Creative OS and 100% creator IP ownership."
      />

      {/* Main Terms Body */}
      <div className="workspace-os-glass p-6 sm:p-10 space-y-8 text-[var(--bento-text)] max-w-4xl mx-auto">
        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            1. Acceptance of Terms
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            By creating an account, accessing, or using KeedoHub (&ldquo;Platform&rdquo;, &ldquo;Service&rdquo;, &ldquo;Creative OS&rdquo;), you acknowledge that you have read, understood, and agreed to be bound by these Terms of Service. If you do not agree, you must discontinue use of the platform immediately.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            2. Absolute Creator Ownership (100% IP Retained)
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            KeedoHub operates as an operational rail for your creative work. All intellectual property rights, master recordings, musical compositions, synchronized lyric sheets, split agreements, graphic artwork, and brand marks organized or produced within your workspace remain{" "}
            <strong className="text-[var(--bento-text)]">100% your exclusive property</strong>. KeedoHub asserts zero ownership, publishing rights, or residual royalty claim over your creative deliverables.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            3. Account &amp; Workspace Responsibilities
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            You are responsible for maintaining the confidentiality of your workspace credentials and for all actions occurring under your account. You agree not to upload materials that infringe on third-party copyrights, trademarks, or trade secrets.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            4. Acceptable Use Policy
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            You agree to use KeedoHub only for lawful creative, commercial, and promotional activities. You shall not attempt to reverse engineer platform code, deploy automated scrapers to overload infrastructure, or inject malicious payloads into shared workspace documents.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            5. Service Availability &amp; Disclaimers
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            While KeedoHub strives for continuous platform availability and studio-grade reliability, the services are provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind, whether express or implied. Editorial playlist decisions by third-party DSPs (such as Spotify or Apple Music) are independent editorial choices not guaranteed by KeedoHub.
          </p>
        </div>

        <div className="pt-4 border-t border-[var(--bento-border)] text-xs text-[var(--bento-muted)] flex flex-wrap items-center justify-between gap-3">
          <span>Official KeedoHub Brand Legal Desk</span>
          <button
            onClick={() => onNavigateTab("privacy")}
            className="text-theme-accent hover:underline cursor-pointer font-semibold whitespace-nowrap"
          >
            Review Privacy Policy →
          </button>
        </div>
      </div>
    </div>
  );
};
