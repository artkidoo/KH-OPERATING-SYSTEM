import React, { useState } from "react";
import { ActiveTab } from "../../types";
import { ArrowRight, Copy, Check } from "lucide-react";
import { PageVectorHero } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

const WORKSPACE_SCHEMA = `// Workspace Identity Schema
interface Workspace {
  id: string;
  name: string;
  identityType: 'artist' | 'brand';
  tier: 'starter' | 'pro' | 'studio' | 'enterprise';
  role: 'owner' | 'admin' | 'creator' | 'reviewer';
}`;

const PILLARS = [
  {
    code: "01",
    title: "Pillar 1: Audio Mastering",
    desc: "24-bit/44.1kHz WAV, -14.0 LUFS integrated loudness.",
    fullSpan: false,
  },
  {
    code: "02",
    title: "Pillar 2: Cover Artwork",
    desc: "3000×3000px, 300 DPI, sRGB color profile, uncompressed.",
    fullSpan: false,
  },
  {
    code: "03",
    title: "Pillar 3: Sync Lyrics",
    desc: "Time-synced LRC strings and Musixmatch structure.",
    fullSpan: false,
  },
  {
    code: "04",
    title: "Pillar 4: Split Agreements",
    desc: "100% locked publishing and master split percentages.",
    fullSpan: false,
  },
  {
    code: "05",
    title: "Pillar 5: Studio Pitch",
    desc: "Optimal 65-word Spotify submission with promo proof.",
    fullSpan: false,
  },
  {
    code: "06",
    title: "Pillar 6: Pre-Save Funnel",
    desc: "Multi-DSP landing link with day-one release auto-save.",
    fullSpan: false,
  },
  {
    code: "07",
    title: "Pillar 7: EPK Press Dossier",
    desc: "High-resolution artist bio, press angles, approved press photos, and streaming metrics.",
    fullSpan: true,
  },
] as const;

export const DocumentationPage: React.FC<PageProps> = ({ onNavigateTab }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyCode = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-6 animate-fade-in text-left">
      <PageVectorHero
        kind="docs"
        eyebrow="Developer & System Docs"
        title="System Architecture & Guides."
        description="Reference for workspace entity models, 7-pillar release standards, and studio pipelines."
        actions={
          <button
            onClick={() => onNavigateTab("command-center")}
            className="px-4 py-2 rounded-xl bg-theme-accent font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <span>Launch Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        }
      />

      {/* 2-Column Documentation View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-8 items-start">
        {/* Navigation Sidebar */}
        <aside className="lg:col-span-4 space-y-3 lg:sticky lg:top-20">
          <div className="workspace-os-glass p-4 space-y-1">
            <div className="px-3 py-2 text-[10px] font-mono font-bold uppercase text-[var(--bento-muted)] tracking-wider">
              Architecture Reference
            </div>
            <a
              href="#core-architecture"
              className="workspace-os-row block px-3 py-2 rounded-xl text-xs font-semibold text-[var(--bento-text)] hover:text-theme-accent transition-colors"
            >
              1. Workspace Core &amp; Environments
            </a>
            <a
              href="#release-engine"
              className="workspace-os-row block px-3 py-2 rounded-xl text-xs font-semibold text-[var(--bento-text)] hover:text-theme-accent transition-colors"
            >
              2. 7-Pillar Music Release Engine
            </a>
            <a
              href="#brand-os"
              className="workspace-os-row block px-3 py-2 rounded-xl text-xs font-semibold text-[var(--bento-text)] hover:text-theme-accent transition-colors"
            >
              3. Brand Architecture &amp; Kits
            </a>
            <a
              href="#creative-brain"
              className="workspace-os-row block px-3 py-2 rounded-xl text-xs font-semibold text-[var(--bento-text)] hover:text-theme-accent transition-colors"
            >
              4. Managed Production &amp; Approvals
            </a>
            <a
              href="#keyboard-shortcuts"
              className="workspace-os-row block px-3 py-2 rounded-xl text-xs font-semibold text-[var(--bento-text)] hover:text-theme-accent transition-colors"
            >
              5. Global Shortcuts &amp; ⌘K Palette
            </a>
          </div>

          <div className="workspace-os-panel p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold text-[var(--bento-text)]">
                Platform Runtime
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                v3.0.0 · Stable
              </span>
            </div>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Deterministic release readiness checks paired with server-side creative rollout workflows.
            </p>
          </div>
        </aside>

        {/* Content Body */}
        <div className="lg:col-span-8 space-y-6 text-[var(--bento-text)]">
          {/* Section 1: Workspace Core */}
          <section id="core-architecture" className="workspace-os-glass p-5 sm:p-6 space-y-4">
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold">
              1. Workspace Core &amp; Environments
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              KeedoHub isolates data into sovereign workspaces. Each workspace holds persistent releases, brand kits, collaborative briefs, activity logs, and brand assets.
            </p>

            <div className="workspace-os-panel overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--bento-border)]">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-muted)]">
                  workspace.schema.ts
                </span>
                <button
                  type="button"
                  onClick={() => copyCode(WORKSPACE_SCHEMA, "workspace-schema")}
                  className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-[var(--bento-muted)] hover:text-theme-accent transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === "workspace-schema" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="text-emerald-500">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy schema</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--bento-text)]">
                <code>{WORKSPACE_SCHEMA}</code>
              </pre>
            </div>
          </section>

          {/* Section 2: 7-Pillar Release Engine */}
          <section id="release-engine" className="workspace-os-stage bg-bento-grid p-5 sm:p-6 space-y-4">
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold">
              2. 7-Pillar Music Release Engine
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              To ensure songs delivered to DSPs (Spotify, Apple Music, TIDAL) meet ingestion and editorial placement benchmarks, Artist OS evaluates readiness across 7 deterministic pillars:
            </p>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 text-xs">
              {PILLARS.map((pillar) => (
                <div
                  key={pillar.code}
                  className={`workspace-os-panel p-2.5 sm:p-3.5 ${pillar.fullSpan ? "col-span-2" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <strong className="text-theme-accent text-xs font-bold">
                      {pillar.title}
                    </strong>
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                      {pillar.code}
                    </span>
                  </div>
                  <p className="text-[var(--bento-muted)] text-xs leading-relaxed">{pillar.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section 3: Brand Architecture */}
          <section id="brand-os" className="workspace-os-glass p-5 sm:p-6 space-y-3">
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold">
              3. Brand Architecture &amp; Kits
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              Business workspaces store canonical Brand DNA tokens, product catalogs, business moments, and structured kit plans (<code>brand-foundation-kit</code>, <code>business-essentials-kit</code>, <code>social-media-kit</code>, <code>marketing-kit</code>, <code>presentation-kit</code>, and <code>digital-brand-kit</code>) inside one cohesive workspace.
            </p>
          </section>

          {/* Section 4: Managed Production */}
          <section id="creative-brain" className="workspace-os-glass p-5 sm:p-6 space-y-3">
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold">
              4. Managed Production &amp; Approvals
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              Creative briefs transition through a 1:1 request-to-production lifecycle with structured revision review, client sign-off, and final asset delivery directly into your Workspace Library.
            </p>
          </section>

          {/* Section 5: Keyboard Navigation */}
          <section id="keyboard-shortcuts" className="workspace-os-glass p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold">
                5. Global Shortcuts &amp; Command Palette
              </h2>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed mt-1">
                KeedoHub is engineered for rapid keyboard-first navigation across public pages and studio workspaces:
              </p>
            </div>

            <div className="workspace-os-panel divide-y divide-[var(--bento-border)] overflow-hidden text-xs">
              <div className="workspace-os-row flex items-center justify-between px-4 py-3">
                <span className="text-[var(--bento-muted)]">Open Command Palette</span>
                <kbd className="px-2 py-1 rounded-lg border border-[var(--bento-border)] font-mono text-[11px] font-bold text-[var(--bento-text)]">
                  ⌘K / Ctrl+K
                </kbd>
              </div>
              <div className="workspace-os-row flex items-center justify-between px-4 py-3">
                <span className="text-[var(--bento-muted)]">Open Quick Project Brief</span>
                <kbd className="px-2 py-1 rounded-lg border border-[var(--bento-border)] font-mono text-[11px] font-bold text-[var(--bento-text)]">
                  ⌘B / Header Brief
                </kbd>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
