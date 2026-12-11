import React, { useState } from "react";
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Layers,
  Loader2,
  Sliders,
} from "lucide-react";
import { api } from "../../services/api";
import { capturePendingToolHandoff } from "../../utils/publicHandoff";
import type { CultureInteractiveToolId, CultureInteractiveToolResult } from "../../types";

interface InteractiveToolSpec {
  id: CultureInteractiveToolId;
  name: string;
  track: "artist" | "brand" | "all";
  summary: string;
  defaultInput: Record<string, string>;
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    multiline?: boolean;
    options?: string[];
  }>;
}

const TOOL_SPECS: InteractiveToolSpec[] = [
  {
    id: "brand_audit",
    name: "Brand Audit Diagnostic",
    track: "brand",
    summary: "Score positioning clarity, offer coherence, visual consistency, and collateral readiness.",
    defaultInput: {
      brandName: "",
      industry: "Hospitality & Lifestyle",
      valueProposition: "",
      visualConsistency: "developing",
      documentationState: "fragmented",
    },
    fields: [
      { key: "brandName", label: "Brand / Venture Name", placeholder: "e.g., Studio Kora Lagos" },
      { key: "industry", label: "Primary Sector", placeholder: "e.g., Hospitality, SaaS, Fashion" },
      {
        key: "valueProposition",
        label: "Core Offer & Differentiator",
        placeholder: "State who you serve and why your product/service wins in one sentence.",
        multiline: true,
      },
      {
        key: "visualConsistency",
        label: "Visual System Maturity",
        placeholder: "standardized",
        options: ["ad_hoc", "developing", "standardized"],
      },
      {
        key: "documentationState",
        label: "Proposals & Contracts State",
        placeholder: "fragmented",
        options: ["none", "fragmented", "governed"],
      },
    ],
  },
  {
    id: "release_planner",
    name: "Release Rollout Planner",
    track: "artist",
    summary: "Sequence T-21 cover milestones, DSP pitch locks, and 6-week post-release checkpoints.",
    defaultInput: {
      releaseTitle: "",
      releaseType: "Single",
      releaseDate: "",
      primaryGenre: "Afro-Fusion / Alté",
      goal: "Editorial DSP placement & sustained post-release save rate",
    },
    fields: [
      { key: "releaseTitle", label: "Release Title", placeholder: "e.g., Midnight in Ikoyi" },
      {
        key: "releaseType",
        label: "Format",
        placeholder: "Single",
        options: ["Single", "EP", "Album", "Mixtape"],
      },
      { key: "releaseDate", label: "Target Release Date (YYYY-MM-DD)", placeholder: "2026-11-20" },
      { key: "primaryGenre", label: "Sonic Genre / Lane", placeholder: "e.g., Afro-R&B, Alté, Amapiano" },
      { key: "goal", label: "Primary Campaign Outcome", placeholder: "DSP pitching, live shows, press pickup" },
    ],
  },
  {
    id: "creative_brief_builder",
    name: "Creative Brief Builder",
    track: "all",
    summary: "Turn raw ideas into a studio-ready creative brief with deliverables, tone, and constraints.",
    defaultInput: {
      projectName: "",
      audience: "",
      objective: "Launch visual suite & high-trust commercial collateral",
      deliverables: "Master Cover/Key Visual, 4:5 Carousel, Launch One-Sheet",
      constraints: "Avoid generic stock gradients; maintain editorial typography.",
    },
    fields: [
      { key: "projectName", label: "Project or Campaign Name", placeholder: "e.g., Autumn Capsule Campaign" },
      { key: "audience", label: "Primary Audience Persona", placeholder: "Who needs to care immediately?" },
      { key: "objective", label: "Desired Action / Shift", placeholder: "What should viewers understand or do?" },
      { key: "deliverables", label: "Required Formats", placeholder: "List key outputs separated by commas" },
      { key: "constraints", label: "Guardrails & Exclusions", placeholder: "Colors, clichés, or layouts to avoid" },
    ],
  },
  {
    id: "content_idea_engine",
    name: "Content Idea Engine",
    track: "all",
    summary: "Generate grounded narrative pillars, POV hooks, and repeatable series formats without fluff.",
    defaultInput: {
      subject: "",
      identity: "artist",
      platforms: "Instagram Reels, TikTok, YouTube Shorts",
      angle: "Behind-the-craft process & cultural storytelling",
    },
    fields: [
      { key: "subject", label: "Track, Product, or Studio Focus", placeholder: "What are you introducing?" },
      { key: "identity", label: "Creator Mode", placeholder: "artist", options: ["artist", "brand"] },
      { key: "platforms", label: "Priority Channels", placeholder: "Reels, TikTok, X, LinkedIn" },
      { key: "angle", label: "Signature Voice / Theme", placeholder: "Documentary studio POV, founder essays..." },
    ],
  },
  {
    id: "creative_direction_builder",
    name: "Creative Direction Builder",
    track: "all",
    summary: "Define lighting, composition grammar, palette tension, and typography rules before commissioning.",
    defaultInput: {
      worldTitle: "",
      mood: "Archival dusk, warm tungsten against slate concrete",
      typography: "Geometric Neo-Grotesque display paired with tabular mono",
      paletteNotes: "Obsidian black, bone paper, subtle signal crimson accent",
    },
    fields: [
      { key: "worldTitle", label: "Visual World / Era Title", placeholder: "e.g., Concrete & Copper Vol. 2" },
      { key: "mood", label: "Lighting & Spatial Mood", placeholder: "Contrast, grain, lens choice, architecture" },
      { key: "typography", label: "Typography Hierarchy", placeholder: "Display face vs utility mono pairing" },
      { key: "paletteNotes", label: "Color System Restraint", placeholder: "Primary field, neutral ground, 1 accent" },
    ],
  },
  {
    id: "campaign_planner",
    name: "Campaign & Launch Planner",
    track: "brand",
    summary: "Structure pre-heat, launch conversion, and post-launch proof waves across owned and social channels.",
    defaultInput: {
      campaignName: "",
      windowWeeks: "6",
      offer: "",
      channels: "Journal / Email Digest, Instagram, WhatsApp Broadcast",
    },
    fields: [
      { key: "campaignName", label: "Campaign Title", placeholder: "e.g., Q4 Executive Retainer Launch" },
      { key: "windowWeeks", label: "Duration (Weeks)", placeholder: "6", options: ["4", "6", "8", "12"] },
      { key: "offer", label: "Anchor Offer or Moment", placeholder: "What is being launched or booked?" },
      { key: "channels", label: "Distribution Channels", placeholder: "Email, Reels, Press, Partner drops" },
    ],
  },
];

interface InteractiveToolsLabProps {
  activeWorkspaceId?: string;
  isAuthenticated?: boolean;
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
  onSavedToWorkspace?: (message: string) => void;
}

export const InteractiveToolsLab: React.FC<InteractiveToolsLabProps> = ({
  activeWorkspaceId,
  isAuthenticated,
  onOpenAuth,
  onSavedToWorkspace,
}) => {
  const [selectedToolId, setSelectedToolId] = useState<CultureInteractiveToolId>("brand_audit");
  const activeSpec = TOOL_SPECS.find((t) => t.id === selectedToolId) || TOOL_SPECS[0];
  const [inputsByTool, setInputsByTool] = useState<Record<string, Record<string, string>>>(() => {
    const init: Record<string, Record<string, string>> = {};
    for (const s of TOOL_SPECS) init[s.id] = { ...s.defaultInput };
    return init;
  });
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<CultureInteractiveToolResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentInputs = inputsByTool[activeSpec.id] || activeSpec.defaultInput;

  const updateField = (key: string, value: string) => {
    setInputsByTool((prev) => ({
      ...prev,
      [activeSpec.id]: {
        ...(prev[activeSpec.id] || activeSpec.defaultInput),
        [key]: value,
      },
    }));
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await api.publicContent.runCultureTool(activeSpec.id, currentInputs);
      setResult(res.result);
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to generate framework output.");
    } finally {
      setRunning(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!result) return;
    const blob = new Blob([result.exportMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.toolId}-keedohub.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveToWorkspace = async () => {
    if (!isAuthenticated || !activeWorkspaceId) {
      capturePendingToolHandoff({
        toolId: activeSpec.id,
        toolTitle: activeSpec.name,
        toolInput: currentInputs,
        track: activeSpec.track === "brand" ? "brand" : "artist",
      });
      if (onOpenAuth) {
        onOpenAuth("signup", activeSpec.track === "brand" ? "brand" : "artist");
      }
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await api.culture.saveToolToWorkspace(activeWorkspaceId, {
        toolId: activeSpec.id,
        input: currentInputs,
      });
      setResult(res.result);
      const msg = `Saved to workspace (${res.savedEntityType.replace(/_/g, " ")}).`;
      setStatusMessage(msg);
      onSavedToWorkspace?.(msg);
    } catch (err: any) {
      setErrorMessage(err?.message || "Could not save tool output to workspace.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Interactive Creative Tools Lab" className="space-y-6 text-left">
      <div className="border-b border-[var(--bento-border)] pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            <Sliders className="w-3.5 h-3.5" />
            <span>Open Public Utility · Zero Sign-Up Required</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
            Six Working Frameworks for Artists &amp; Brands.
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
            Run structured audits, release timelines, and creative briefs directly in your browser. Export as Markdown or push directly into your KeedoHub workspace.
          </p>
        </div>
      </div>

      {/* Tool Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {TOOL_SPECS.map((spec) => {
          const active = spec.id === selectedToolId;
          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => {
                setSelectedToolId(spec.id);
                setResult(null);
                setStatusMessage(null);
                setErrorMessage(null);
              }}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                active
                  ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                  : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:border-[var(--bento-muted)]"
              }`}
            >
              <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--accent-pill-text)]">
                {spec.track === "all" ? "Artist + Brand" : spec.track}
              </span>
              <span className="font-['Space_Grotesk'] text-xs font-bold text-[var(--bento-text)] leading-snug">
                {spec.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Split Workspace: Inputs Left / Output Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleRun}
          className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4"
        >
          <div className="space-y-1 border-b border-[var(--bento-border)] pb-3">
            <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
              {activeSpec.name}
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">{activeSpec.summary}</p>
          </div>

          <div className="space-y-3">
            {activeSpec.fields.map((field) => (
              <div key={field.key} className="space-y-1">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  {field.label}
                </label>
                {field.options ? (
                  <select
                    value={currentInputs[field.key] ?? ""}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-red-500"
                  >
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                ) : field.multiline ? (
                  <textarea
                    rows={3}
                    value={currentInputs[field.key] ?? ""}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500"
                  />
                ) : (
                  <input
                    type="text"
                    value={currentInputs[field.key] ?? ""}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500"
                  />
                )}
              </div>
            ))}
          </div>

          {errorMessage && (
            <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-400">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="w-full py-2.5 px-4 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs tracking-wide inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            <span>{running ? "Generating Framework..." : `Generate ${activeSpec.name}`}</span>
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-5 min-h-[340px]">
          {!result ? (
            <div className="h-full flex flex-col justify-center items-start space-y-3 py-10">
              <Layers className="w-7 h-7 text-[var(--accent-pill-text)]" />
              <h4 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                Ready for structured output
              </h4>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-lg leading-relaxed">
                Fill in the brief parameters on the left and run <strong className="text-[var(--bento-text)]">{activeSpec.name}</strong>. Your generated strategy is structured for immediate download or one-click persistence into your workspace.
              </p>
            </div>
          ) : (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
                <div className="space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent-pill-text)]">
                    Generated Blueprint
                  </span>
                  <h4 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
                    {result.title}
                  </h4>
                </div>
                {typeof result.score === "number" && (
                  <div className="text-right">
                    <div className="font-['Space_Grotesk'] text-2xl font-extrabold text-[var(--bento-text)]">
                      {result.score}/100
                    </div>
                    {result.readinessLabel && (
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)]">
                        {result.readinessLabel}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">{result.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {result.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2"
                  >
                    <h5 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--bento-text)]">
                      {sec.heading}
                    </h5>
                    <ul className="space-y-1.5 text-xs text-[var(--bento-muted)]">
                      {sec.items.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {statusMessage && (
                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-400 font-medium">
                  {statusMessage}
                </div>
              )}

              <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--bento-muted)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Markdown (.md)</span>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveToWorkspace}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs hover:opacity-95 cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                  <span>
                    {isAuthenticated && activeWorkspaceId
                      ? "Save Directly to Workspace"
                      : "Sign Up / Save to Workspace"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
