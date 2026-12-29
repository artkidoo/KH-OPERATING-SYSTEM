import React from "react";
import { ActiveTab } from "../../types";
import { usePublicBrandContact } from "../../hooks/usePublicBrandContact";
import { Lock, Key, EyeOff, CheckCircle2, ArrowRight } from "lucide-react";
import { PageTitleBar } from "./PageVectorHero";
import { SecurityIsolationVector } from "./CreativeVisualExplainers";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const SECURITY_PILLARS = [
  {
    index: "01",
    icon: Lock,
    tone: "text-emerald-500 border-emerald-500/25 bg-emerald-500/10",
    title: "Encryption In Transit & At Rest",
    copy: "All traffic between your browser and studio services uses modern TLS encryption protocols, with workspace tokens and records isolated at rest.",
  },
  {
    index: "02",
    icon: Key,
    tone: "text-blue-500 border-blue-500/25 bg-blue-500/10",
    title: "Workspace Tenant Isolation",
    copy: "Workspaces are architecturally segregated so accounts cannot read or query data across workspace boundaries between artists, managers, and studio teams.",
  },
  {
    index: "03",
    icon: EyeOff,
    tone: "text-purple-500 border-purple-500/25 bg-purple-500/10",
    title: "Zero Unauthorized Model Training",
    copy: "Your unreleased stems, lyrics, demos, and release strategy remain strictly protected and are never used to train public generative foundation models.",
  },
] as const;

export const SecurityPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const publicContact = usePublicBrandContact();

  return (
    <div className="space-y-7 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="Security Architecture & Safeguards"
        title="Protecting unreleased masters, split sheets, and studio records."
        description="How KeedoHub isolates artist workspaces, enforces role-based access, and safeguards private release plans from leak or unauthorized model training."
        actions={
          <button
            type="button"
            onClick={() => onNavigateTab("contact")}
            className="px-4 py-2 min-h-10 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <span>Contact Security Desk</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        }
      />

      {/* Tenant Isolation & RBAC Vector Schematic */}
      <SecurityIsolationVector />

      {/* Security Pillars */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        {SECURITY_PILLARS.map(({ index, icon: Icon, tone, title, copy }, idx) => (
          <div
            key={index}
            className={`workspace-os-glass p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 ${
              idx === SECURITY_PILLARS.length - 1 ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${tone}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                {index}
              </span>
            </div>
            <div>
              <h3 className="font-['Space_Grotesk'] font-bold text-sm sm:text-base text-[var(--bento-text)]">
                {title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed mt-1.5">
                {copy}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Security Operational Practices */}
      <section className="workspace-os-stage bg-bento-grid p-5 sm:p-8 space-y-5">
        <div>
          <div className="text-xs font-mono font-semibold text-emerald-500">
            Safeguard Controls
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] mt-1">
            Operational Security Practices
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 text-xs sm:text-sm">
          <div className="workspace-os-panel flex flex-col sm:flex-row items-start gap-2 sm:gap-3 p-3 sm:p-4">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-[var(--bento-text)]">Role-Based Access Control (RBAC)</h4>
              <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                Granular permission tiers (Owner, Admin, Creator, Reviewer) prevent unauthorized edits to master audio tracks and split agreements.
              </p>
            </div>
          </div>

          <div className="workspace-os-panel flex flex-col sm:flex-row items-start gap-2 sm:gap-3 p-3 sm:p-4">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-[var(--bento-text)]">Comprehensive Activity Logs</h4>
              <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                Every release milestone update, split change, task review, and asset approval is recorded chronologically inside your workspace.
              </p>
            </div>
          </div>

          <div className="workspace-os-panel flex flex-col sm:flex-row items-start gap-2 sm:gap-3 p-3 sm:p-4">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-[var(--bento-text)]">Vulnerability Hygiene</h4>
              <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                Application dependencies and build artifacts undergo routine inspection to minimize exposure to known security regressions.
              </p>
            </div>
          </div>

          <div className="workspace-os-panel flex flex-col sm:flex-row items-start gap-2 sm:gap-3 p-3 sm:p-4">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-[var(--bento-text)]">Responsible Disclosure</h4>
              <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                {publicContact.officialEmail ? (
                  <>
                    Security researchers can report findings directly to{" "}
                    <a
                      href={`mailto:${publicContact.officialEmail}`}
                      className="text-emerald-500 underline font-semibold"
                    >
                      {publicContact.officialEmail}
                    </a>{" "}
                    for rapid verification and remediation.
                  </>
                ) : (
                  <>
                    Security researchers can submit responsible disclosure notices via the{" "}
                    <button
                      type="button"
                      onClick={() => onNavigateTab("contact")}
                      className="text-emerald-500 underline cursor-pointer font-semibold"
                    >
                      Studio Contact Desk
                    </button>{" "}
                    for rapid verification and remediation.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
