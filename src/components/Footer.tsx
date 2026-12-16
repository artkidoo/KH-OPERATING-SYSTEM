import React from "react";
import { ActiveTab } from "../types";
import { KeedohubLogo } from "./KeedohubLogo";
import { usePublicBrandContact } from "../hooks/usePublicBrandContact";
import { Mail, PhoneCall, Send, ShieldCheck } from "lucide-react";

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

  return (
    <footer
      id="app-global-footer"
      className="w-full border-t border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] text-xs py-5 sm:py-6 text-left transition-colors"
    >
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Platform Identity + Direct Studio Desk */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <KeedohubLogo size="sm" showText={true} />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openBriefModal}
                  className="px-3 py-1.5 rounded-md bg-theme-accent text-white font-bold text-[11px] font-['Space_Grotesk'] inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  <span>Share brief</span>
                </button>
                <a
                  href={publicContact.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-md bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)] text-[11px] font-medium border border-[var(--bento-border)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  title="Chat on WhatsApp"
                  aria-label="Chat on WhatsApp"
                >
                  <PhoneCall className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed max-w-md">
              Your Music Career, In Motion — release readiness, cover direction, promotional momentum, opportunity discovery, and managed studio production for independent music artists.
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[var(--bento-muted)]">
              <span>HQ: {publicContact.location}</span>
              <span aria-hidden="true">·</span>
              {publicContact.officialEmail ? (
                <a
                  href={`mailto:${publicContact.officialEmail}`}
                  className="hover:text-[var(--bento-text)] transition-colors inline-flex items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                >
                  <Mail className="w-3 h-3 text-[var(--accent-pill-text)] shrink-0" />
                  <span>{publicContact.officialEmail}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavigate("contact")}
                  className="hover:text-[var(--bento-text)] transition-colors inline-flex items-center gap-1 rounded cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                >
                  <Mail className="w-3 h-3 text-[var(--accent-pill-text)] shrink-0" />
                  <span>Studio Contact Desk</span>
                </button>
              )}
            </div>
          </div>

          {/* 3 Compact Non-Duplicated Link Columns */}
          <div className="lg:col-span-7 grid grid-cols-3 gap-4 sm:gap-6">
            <div className="space-y-1.5">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Company
              </h3>
              <ul className="space-y-1 text-xs">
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
                    id="footer-link-membership"
                    type="button"
                    onClick={() => handleNavigate("membership")}
                    className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer text-left inline-block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                  >
                    Membership
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Support
              </h3>
              <ul className="space-y-1 text-xs">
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

            <div className="space-y-1.5">
              <h3 className="font-mono text-[10px] font-bold text-[var(--bento-text)] uppercase tracking-wider">
                Legal
              </h3>
              <ul className="space-y-1 text-xs">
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

        <div className="pt-3 border-t border-[var(--bento-border)] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-[var(--bento-muted)]">
          <div>
            © {new Date().getFullYear()} Keedohub Creative OS. All Rights Reserved.
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-[var(--bento-text)] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Managed creative production</span>
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="min-h-8 rounded px-2 text-[var(--bento-muted)] transition-colors hover:text-[var(--bento-text)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
            >
              Back to Top ↑
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
