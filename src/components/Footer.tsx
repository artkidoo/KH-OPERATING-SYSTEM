import React from "react";
import { ActiveTab } from "../types";
import { KeedohubLogo } from "./KeedohubLogo";
import { usePublicBrandContact } from "../hooks/usePublicBrandContact";
import {
  Send,
  PhoneCall,
  Mail,
  ShieldCheck,
} from "lucide-react";

interface FooterProps {
  setActiveTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({ setActiveTab, openBriefModal }) => {
  const publicContact = usePublicBrandContact();
  const handleNavigate = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleHomeSection = (sectionId: string) => {
    const scrollToSection = () =>
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (document.getElementById(sectionId)) {
      scrollToSection();
      return;
    }
    setActiveTab("overview");
    window.requestAnimationFrame(() => window.requestAnimationFrame(scrollToSection));
  };

  return (
    <footer
      id="app-global-footer"
      className="w-full border-t border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] text-xs pt-8 sm:pt-10 pb-6 sm:pb-8 text-left transition-colors"
    >
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Compact Top Action Strip */}
        <div className="p-4 sm:p-5 rounded-2xl bento-card border border-[var(--bento-border)] bg-gradient-to-r from-[var(--bento-card)] via-[var(--bento-card)] to-[var(--bento-elevated)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-6 shadow-sm">
          <div className="space-y-0.5 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                Creative infrastructure for artists and businesses
              </span>
            </div>
            <p className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
              Curated resources. Managed creative support. Work you can build on.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={openBriefModal}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-theme-accent text-white font-bold text-xs font-['Space_Grotesk'] flex items-center justify-center gap-1.5 shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>Share a project brief</span>
            </button>
            <a
              href={publicContact.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-[var(--bento-input)] hover:bg-[var(--bento-card-hover)] text-[var(--bento-text)] text-xs font-medium border border-[var(--bento-border)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              title="Chat on WhatsApp"
              aria-label="Chat on WhatsApp"
            >
              <PhoneCall className="w-3 h-3 text-emerald-500 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Balanced Responsive Columns Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pt-2 items-start">
          {/* Brand Identity & Summary */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center gap-2">
              <KeedohubLogo size="sm" showText={true} badge="OS" />
            </div>
            <p className="text-xs text-[var(--bento-muted)] max-w-sm leading-relaxed font-normal">
              A creative ecosystem for artists and businesses: professionally curated resources and managed production, organized around your work.
            </p>
            <div className="space-y-1 pt-1 text-[11px] font-mono text-[var(--bento-muted)]">
              <div>HQ: {publicContact.location} • Serving Global Creators</div>
              <div className="flex items-center gap-2 pt-1">
                {publicContact.officialEmail ? (
                  <a
                    href={`mailto:${publicContact.officialEmail}`}
                    className="hover:text-[var(--bento-text)] transition-colors inline-flex items-center gap-1.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    <Mail className="w-3 h-3 text-red-500 shrink-0" />
                    <span>{publicContact.officialEmail}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNavigate("contact")}
                    className="hover:text-[var(--bento-text)] transition-colors inline-flex items-center gap-1.5 rounded cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    <Mail className="w-3 h-3 text-red-500 shrink-0" />
                    <span>Studio Contact Desk (Official Email Pending Confirmation)</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Link Columns evenly balanced across the remaining 8 desktop tracks */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8">
            {/* Column 2: PRODUCT */}
            <div className="space-y-2">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Product
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <button
                    id="footer-link-home"
                    type="button"
                    onClick={() => handleNavigate("overview")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Home
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-artists"
                    type="button"
                    onClick={() => handleHomeSection("artists")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    For Artists
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-businesses"
                    type="button"
                    onClick={() => handleHomeSection("businesses")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    For Businesses
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-membership"
                    type="button"
                    onClick={() => handleNavigate("membership")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Membership
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-portfolio"
                    type="button"
                    onClick={() => handleNavigate("portfolio")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Portfolio
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-resources"
                    type="button"
                    onClick={() => handleNavigate("resources")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Resources
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-journal"
                    type="button"
                    onClick={() => handleNavigate("journal")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Blog &amp; Intelligence
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 3: COMPANY */}
            <div className="space-y-2">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Company
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <button
                    id="footer-link-about"
                    type="button"
                    onClick={() => handleNavigate("about")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-vision"
                    type="button"
                    onClick={() => handleNavigate("vision")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Our Vision
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-story"
                    type="button"
                    onClick={() => handleNavigate("story")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Our Story
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-contact"
                    type="button"
                    onClick={() => handleNavigate("contact")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Contact
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: RESOURCES */}
            <div className="space-y-2">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Resources
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <button
                    id="footer-link-faq"
                    type="button"
                    onClick={() => handleNavigate("faq")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    FAQ
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-help"
                    type="button"
                    onClick={() => handleNavigate("help")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Help Center
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-docs"
                    type="button"
                    onClick={() => handleNavigate("docs")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Documentation
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 5: LEGAL */}
            <div className="space-y-2">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Legal
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <button
                    id="footer-link-privacy"
                    type="button"
                    onClick={() => handleNavigate("privacy")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-terms"
                    type="button"
                    onClick={() => handleNavigate("terms")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    id="footer-link-security"
                    type="button"
                    onClick={() => handleNavigate("security")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Security
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Compact Bottom Bar */}
        <div className="pt-6 border-t border-[var(--bento-border)] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] font-mono text-[var(--bento-muted)]">
          <div>
            © {new Date().getFullYear()} Keedohub Creative OS. All Rights Reserved.
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 text-[var(--bento-text)] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Managed creative production</span>
            </span>
            <span>•</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="min-h-11 rounded px-2 text-[var(--bento-muted)] transition-colors hover:text-[var(--bento-text)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
            >
              Back to Top ↑
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
