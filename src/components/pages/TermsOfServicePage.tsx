import React from "react";
import { ActiveTab } from "../../types";
import { ArrowRight } from "lucide-react";
import { PageTitleBar } from "./PageVectorHero";
import { CreatorOwnershipVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const TermsOfServicePage: React.FC<PageProps> = ({ onNavigateTab }) => {
  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Terms of Service · Updated September 2026"
        title="Clear creator terms built around 100% IP ownership."
        description="The rules governing access to KeedoHub Creative OS—affirming that artists and collaborators retain full rights over their catalog, masters, artwork, and split sheets."
        actions={
          <button
            type="button"
            onClick={() => onNavigateTab("privacy")}
            className="workspace-os-panel min-h-10 px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Privacy Policy</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      />

      {/* Visual Creator Ownership Schematic + Plain Explanation */}
      <CreatorOwnershipVector />

      {/* Main Terms Body */}
      <div className="workspace-os-glass p-6 sm:p-8 space-y-7 text-[var(--bento-text)] max-w-4xl mx-auto">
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
            KeedoHub operates as an operational rail for your creative work. All intellectual property rights, master recordings, musical compositions, synchronized lyric sheets, split agreements, graphic artwork, and visual identity marks organized or produced within your workspace remain{" "}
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
          <span>KeedoHub Legal Desk</span>
          <button
            type="button"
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
