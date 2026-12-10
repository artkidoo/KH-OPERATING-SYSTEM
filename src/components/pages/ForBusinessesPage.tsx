import React from "react";
import { ActiveTab } from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  Check,
  FileText,
  Layers,
  LayoutTemplate,
  Send,
  ShieldCheck,
} from "lucide-react";

interface ForBusinessesPageProps {
  onNavigateTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
}

const BUSINESS_PILLARS = [
  {
    number: "01",
    icon: Building2,
    meta: "Identity · Governance",
    title: "Brand DNA & Style Rules",
    desc: "Anchor your logos, color tokens, typography hierarchy, and brand tone so every campaign and document stays unmistakably yours.",
    actionLabel: "Open Brand Profile",
    section: "brand-profile",
  },
  {
    number: "02",
    icon: LayoutTemplate,
    meta: "Studio · Multi-Format",
    title: "Brand Creative Department",
    desc: "Generate and customize industry-aware social packs, launch graphics, and editorial artwork aligned to your active business offers.",
    actionLabel: "Creative Dept",
    section: "creative-department",
  },
  {
    number: "03",
    icon: FileText,
    meta: "Profiles · Proposals",
    title: "Executive Document Suite",
    desc: "Produce clean company profiles, client proposals, invoices, and pitch decks powered directly by your stored Brand DNA.",
    actionLabel: "Documents Hub",
    section: "documents",
  },
  {
    number: "04",
    icon: BriefcaseBusiness,
    meta: "Managed · Studio QA",
    title: "Dedicated Creative Production",
    desc: "Commission custom campaigns, print collateral, and bespoke launch decks with human director review inside My Work.",
    actionLabel: "My Work & Vault",
    section: "my-work",
  },
] as const;

const BUSINESS_OUTPUTS = [
  {
    tag: "Campaigns · 1:1 / 4:5",
    title: "Product & Offer Launches",
    spec: "On-brand promotional cards, carousel packs, and ad-ready creatives",
  },
  {
    tag: "Executive · A4 / PDF",
    title: "Company Profiles & Decks",
    spec: "Multi-page investor decks, capability statements, and client proposals",
  },
  {
    tag: "Commercial · Finance",
    title: "Proposals, Quotes & Invoices",
    spec: "Governed document templates synced with your workspace details",
  },
  {
    tag: "Motion · 16:9 / 9:16",
    title: "Social & Rollout Motion",
    spec: "Animated campaign loops and synchronized multi-aspect exports",
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Calibrate Brand DNA",
    desc: "Configure your company positioning, industry sector, visual marks, and typography rules inside your Brand workspace.",
  },
  {
    step: "02",
    title: "Produce or Commission",
    desc: "Use curated Creative Dept templates for daily campaigns or send custom production briefs to KeedoHub Studio.",
  },
  {
    step: "03",
    title: "Director QA & Proofing",
    desc: "Review drafts, request crisp revisions, and keep stakeholder approvals in one transparent timeline.",
  },
  {
    step: "04",
    title: "Export & Reuse Assets",
    desc: "Save approved designs to My Work and download production-ready PNG, SVG, motion, and PDF exports anytime.",
  },
] as const;

export const ForBusinessesPage: React.FC<ForBusinessesPageProps> = ({
  onNavigateTab,
  openBriefModal,
  openSignup,
}) => {
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();

  const handleBusinessWorkspace = (section?: string) => {
    if (!user) {
      openSignup("brand");
      return;
    }
    const brandWs = workspaces.find((w) => w.identityType === "brand");
    if (!brandWs && activeWorkspace && activeWorkspace.identityType !== "brand") {
      openBriefModal("brand");
      return;
    }
    if (brandWs) {
      switchWorkspace(brandWs.id);
    }
    onNavigateTab("command-center", section);
  };

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-8 animate-fade-in text-left">
      {/* Editorial Light-Friendly Hero Split */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span>For Businesses</span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">Brand Creative OS</span>
              </div>

              <h1
                className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.06]"
                style={{ textWrap: "balance" }}
              >
                Your brand&apos;s creative department in one operating system.
              </h1>

              <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                Replace disjointed freelance folders and off-brand templates. KeedoHub aligns your
                Brand DNA, campaign studio, executive documents, and managed production under one
                dependable creative system.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                id="for-businesses-primary-cta"
                type="button"
                onClick={() => handleBusinessWorkspace("creative-department")}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>{user ? "Open Brand Workspace" : "Launch Business OS"}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                id="for-businesses-brief-cta"
                type="button"
                onClick={() => openBriefModal("brand")}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                <span>Start Brand Brief</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("for-artists")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-4 py-2.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Explore For Artists</span>
              </button>
            </div>
          </div>

          {/* Native Theme Brand Governance Spec Card */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3.5">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                  Brand Creative OS
                </div>
                <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] mt-0.5">
                  Identity · Campaigns · Executive Docs
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-emerald-500">
                <span className="kh-green-blink h-2 w-2 rounded-full bg-emerald-500" />
                <span>Active</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: "Identity Lock", value: "DNA Tokens" },
                { label: "Creative Dept", value: "Multi-Format" },
                { label: "Doc Templates", value: "PDF & Print" },
                { label: "Tenant Scope", value: "Isolated" },
              ].map((spec) => (
                <div
                  key={spec.label}
                  className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-1"
                >
                  <div className="font-mono text-[10px] text-[var(--bento-subtle)] uppercase tracking-wider">
                    {spec.label}
                  </div>
                  <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                    {spec.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-xs text-[var(--bento-muted)]">
              <span className="truncate">Dedicated business infrastructure separated from artist tools</span>
              <button
                type="button"
                onClick={() => onNavigateTab("portfolio")}
                className="font-semibold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <span>Work</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Grid-Normalized Core Pillars (2-col mobile -> 4-col desktop) */}
      <section className="space-y-4 sm:space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Business Infrastructure</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            Consistent Output Across Every Channel
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {BUSINESS_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.number}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-border)] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-500 shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--bento-subtle)] tabular-nums">
                      {item.number}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono text-[var(--bento-muted)]">
                    {item.meta}
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleBusinessWorkspace(item.section)}
                  className="w-full min-h-9 py-1.5 px-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[11px] sm:text-xs font-semibold text-[var(--bento-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span className="truncate">{item.actionLabel}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Grid-Normalized Deliverables & Formats (2-col mobile -> 4-col desktop) */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
              <span>Commercial Deliverables</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
              Campaign Systems &amp; Executive Collateral
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("resources")}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
            <span>View Resources</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {BUSINESS_OUTPUTS.map((fmt) => (
            <div
              key={fmt.title}
              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono text-[var(--accent-pill-text)] font-bold">
                  {fmt.tag}
                </div>
                <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                  {fmt.title}
                </h3>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug">
                {fmt.spec}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Grid-Normalized Workflow (2-col mobile -> 4-col desktop) */}
      <section className="space-y-4 sm:space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Studio Operating Rhythm</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            How Teams Run Brand Production
          </h2>
        </div>

        <ol className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {WORKFLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 flex flex-col justify-between gap-2"
            >
              <div>
                <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)] tabular-nums">
                  {item.step}.
                </span>
                <h3 className="mt-1.5 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                  {item.title}
                </h3>
                <p className="mt-1 text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)]">
                  {item.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Bottom Two-Column Conversion Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5">
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--bento-muted)] uppercase">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Workspace Governance</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
              Clean client isolation and controlled document standards.
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--bento-muted)]">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Business documents strictly scoped away from artist templates</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Manage multiple brand assets and campaign history in My Work</span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => handleBusinessWorkspace("documents")}
            className="w-fit min-h-10 inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Open Business Documents</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--accent-pill-text)] uppercase">
              <Send className="w-4 h-4" />
              <span>Managed Studio Desk</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
              Commission a campaign, brand refresh, or pitch deck.
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Send your commercial objective and references—KeedoHub directors align every
              deliverable directly to your Brand DNA.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openBriefModal("brand")}
              className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Start Brand Brief</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("portfolio")}
              className="min-h-10 inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>View Portfolio</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ForBusinessesPage;
