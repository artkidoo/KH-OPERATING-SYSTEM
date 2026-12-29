import React from "react";
import { ActiveTab } from "../../types";
import { usePublicBrandContact } from "../../hooks/usePublicBrandContact";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { PageTitleBar } from "./PageVectorHero";
import { PrivacyDataBoundaryVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const PrivacyPolicyPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const publicContact = usePublicBrandContact();

  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Privacy Policy · Updated September 2026"
        title="How KeedoHub protects your identity and unreleased music."
        description="Plain-language commitments explaining what workspace details we collect, why your unreleased stems never train public models, and how you control or delete your records."
        actions={
          <button
            type="button"
            onClick={() => onNavigateTab("security")}
            className="workspace-os-panel min-h-10 px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>View Security Architecture</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      />

      {/* Visual Non-Training Boundary Diagram paired with Plain-Language Summary */}
      <PrivacyDataBoundaryVector />

      {/* Main Content */}
      <div className="workspace-os-glass p-6 sm:p-8 space-y-7 text-[var(--bento-text)] max-w-4xl mx-auto">
        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            1. Overview &amp; Commitment to Creator Privacy
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            KeedoHub Creative OS (&ldquo;KeedoHub&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;) is dedicated to safeguarding the privacy and intellectual integrity of our users. This Privacy Policy details the types of information we collect when you use our web platform, APIs, and Artist Workspaces, and how that data is handled.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            2. Information We Collect
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            We collect information strictly necessary to provide and operate your Artist Workspace:
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-[var(--bento-muted)] pl-2">
            <li>
              <strong className="text-[var(--bento-text)]">Account &amp; Profile Credentials:</strong>{" "}
              Full name, stage name, email address, authentication hashes, and workspace settings.
            </li>
            <li>
              <strong className="text-[var(--bento-text)]">Workspace Content &amp; Creative Assets:</strong>{" "}
              Song titles, lyrics, split sheet participant percentages, marketing briefs, cover artwork files, and project timelines.
            </li>
            <li>
              <strong className="text-[var(--bento-text)]">Diagnostic &amp; Session Metadata:</strong>{" "}
              Browser type, device viewport, and platform interactions used solely to maintain reliability and security.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            3. Intellectual Property &amp; Processing Safeguards
          </h2>
          <div className="workspace-os-panel border-[var(--accent-border)] p-4 sm:p-5 text-xs sm:text-sm space-y-2">
            <div className="font-bold text-[var(--bento-text)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-theme-accent shrink-0" />
              <span>Strict Non-Training Guarantee</span>
            </div>
            <p className="text-[var(--bento-muted)] leading-relaxed">
              We do not use your private musical compositions, audio stems, unreleased lyrics, or confidential release strategies to train public generative foundation models. Your workspace data is processed exclusively to deliver your requested rollout deliverables and studio outputs.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            4. Data Sharing &amp; Infrastructure Providers
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            We do not sell, rent, or monetize your personal information or creative data. We share information only with trusted infrastructure providers (such as cloud hosting, database synchronization, and payment processors) strictly necessary for operating the platform under confidentiality obligations.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold">
            5. User Rights &amp; Data Deletion
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            You retain full rights to request access to, correction of, or permanent deletion of your account and workspace records. You may initiate an account deletion or export request{" "}
            {publicContact.officialEmail ? (
              <>
                by contacting our legal desk at{" "}
                <a
                  href={`mailto:${publicContact.officialEmail}`}
                  className="text-theme-accent underline font-semibold"
                >
                  {publicContact.officialEmail}
                </a>
                .
              </>
            ) : (
              <>
                through our{" "}
                <button
                  type="button"
                  onClick={() => onNavigateTab("contact")}
                  className="text-theme-accent underline cursor-pointer font-semibold"
                >
                  Studio Contact Desk
                </button>
                .
              </>
            )}
          </p>
        </div>

        <div className="pt-4 border-t border-[var(--bento-border)] text-xs text-[var(--bento-muted)] flex flex-wrap items-center justify-between gap-3">
          <span>KeedoHub Legal &amp; Privacy Desk</span>
          <button
            type="button"
            onClick={() => onNavigateTab("terms")}
            className="text-theme-accent hover:underline cursor-pointer font-semibold whitespace-nowrap"
          >
            Review Terms of Service →
          </button>
        </div>
      </div>
    </div>
  );
};
