import React, { useState } from "react";
import { ArrowRight, Check, Disc3, FileText, Fingerprint, Layers, Send, Video } from "lucide-react";

export type ArtistDeliverableNodeId = "cover" | "canvas" | "epk" | "rollout";

const DELIVERABLE_NODES: Array<{
  id: ArtistDeliverableNodeId;
  tag: string;
  title: string;
  spec: string;
  icon: React.ComponentType<{ className?: string }>;
  cx: number;
  cy: number;
  checks: string[];
}> = [
  {
    id: "cover",
    tag: "1:1 · 3000PX",
    title: "Master Cover",
    spec: "sRGB · Safe-Zone · DSP Ready",
    icon: Disc3,
    cx: 92,
    cy: 56,
    checks: ["3000×3000 sRGB master", "Thumbnail legibility QA", "Clean title lockup"],
  },
  {
    id: "canvas",
    tag: "9:16 · 8S LOOP",
    title: "Motion Loop",
    spec: "Spotify Canvas · Reels Cut",
    icon: Video,
    cx: 328,
    cy: 56,
    checks: ["8s seamless playback", "Palette continuity", "Apple & Reels crops"],
  },
  {
    id: "epk",
    tag: "A4 · PDF",
    title: "Press EPK",
    spec: "Bio · Credits · Press Links",
    icon: FileText,
    cx: 92,
    cy: 174,
    checks: ["Verified bio & quotes", "Print-ready vector PDF", "Booking routing"],
  },
  {
    id: "rollout",
    tag: "4:5 / 9:16",
    title: "Rollout Kit",
    spec: "Teasers · Countdowns · Lyrics",
    icon: Layers,
    cx: 328,
    cy: 174,
    checks: ["Pre-save hero frames", "Lyric cutdown cards", "Release-week pack"],
  },
];

export const ArtistSystemArchitectureVector: React.FC<{
  onBrief?: () => void;
}> = ({ onBrief }) => {
  const [activeId, setActiveId] = useState<ArtistDeliverableNodeId>("cover");
  const active = DELIVERABLE_NODES.find((d) => d.id === activeId) || DELIVERABLE_NODES[0];

  return (
    <section className="workspace-os-stage relative overflow-hidden p-4 sm:p-6 space-y-4">
      <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-15" />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            Visual System Map
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
            One DNA. Four Visual Outputs.
          </h2>
        </div>

        <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
          {DELIVERABLE_NODES.map((node) => {
            const Icon = node.icon;
            const isSelected = node.id === active.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setActiveId(node.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3 py-1.5 text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                  isSelected
                    ? "bg-theme-accent text-white border-[var(--accent-border)]"
                    : "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{node.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Connected DNA Circuit Schematic */}
        <div className="lg:col-span-7 workspace-os-glass p-3 sm:p-4 flex items-center justify-center">
          <svg
            viewBox="0 0 420 230"
            className="w-full h-auto max-h-[250px] select-none"
            role="img"
            aria-label="Artist DNA connected deliverables schematic"
          >
            {/* Outer blueprint frame */}
            <rect
              x="10"
              y="10"
              width="400"
              height="210"
              rx="14"
              fill="transparent"
              stroke="var(--bento-border)"
              strokeWidth="1.2"
            />
            <line
              x1="210"
              y1="18"
              x2="210"
              y2="212"
              stroke="var(--bento-border)"
              strokeDasharray="3 4"
              strokeWidth="0.9"
            />
            <line
              x1="20"
              y1="115"
              x2="400"
              y2="115"
              stroke="var(--bento-border)"
              strokeDasharray="3 4"
              strokeWidth="0.9"
            />

            {/* Connecting Signal Paths */}
            {DELIVERABLE_NODES.map((node) => {
              const isSelected = node.id === active.id;
              const d = `M210 115 C ${node.cx < 210 ? 155 : 265} 115, ${
                node.cx < 210 ? 145 : 275
              } ${node.cy}, ${node.cx} ${node.cy}`;
              return (
                <path
                  key={`wire-${node.id}`}
                  d={d}
                  fill="none"
                  stroke={isSelected ? "var(--accent-color)" : "var(--bento-border)"}
                  strokeWidth={isSelected ? "2.2" : "1.2"}
                  strokeDasharray={isSelected ? undefined : "4 4"}
                  className={isSelected ? "kh-vec-draw" : undefined}
                />
              );
            })}

            {/* Center Hub: Artist DNA */}
            <circle
              cx="210"
              cy="115"
              r="36"
              fill="var(--bento-card)"
              stroke="var(--accent-color)"
              strokeWidth="1.8"
              className="kh-vec-layer-pulse"
            />
            <circle
              cx="210"
              cy="115"
              r="44"
              fill="none"
              stroke="var(--bento-border)"
              strokeDasharray="6 4"
              strokeWidth="1"
              className="kh-vec-orbit"
            />
            <text
              x="210"
              y="112"
              textAnchor="middle"
              fill="var(--bento-text)"
              fontSize="11"
              fontWeight="700"
              fontFamily="var(--font-heading)"
            >
              ARTIST
            </text>
            <text
              x="210"
              y="125"
              textAnchor="middle"
              fill="var(--accent-pill-text)"
              fontSize="9"
              fontWeight="700"
              fontFamily="monospace"
            >
              DNA CORE
            </text>

            {/* 4 Interactive Satellite Deliverable Nodes */}
            {DELIVERABLE_NODES.map((node) => {
              const isSelected = node.id === active.id;
              return (
                <g
                  key={node.id}
                  onClick={() => setActiveId(node.id)}
                  className="cursor-pointer"
                >
                  <rect
                    x={node.cx - 64}
                    y={node.cy - 24}
                    width="128"
                    height="48"
                    rx="10"
                    fill="var(--bento-card)"
                    stroke={isSelected ? "var(--accent-color)" : "var(--bento-border)"}
                    strokeWidth={isSelected ? "1.8" : "1.1"}
                  />
                  <circle
                    cx={node.cx - 46}
                    cy={node.cy - 4}
                    r="4"
                    fill={isSelected ? "var(--accent-color)" : "var(--bento-subtle)"}
                  />
                  <text
                    x={node.cx - 36}
                    y={node.cy - 1}
                    fill="var(--accent-pill-text)"
                    fontSize="8"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {node.tag}
                  </text>
                  <text
                    x={node.cx - 52}
                    y={node.cy + 14}
                    fill="var(--bento-text)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-heading)"
                  >
                    {node.title}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right: Visual Format Blueprint Preview */}
        <div className="lg:col-span-5 workspace-os-glass p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                {active.tag}
              </div>
              <div className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                {active.title}
              </div>
            </div>
            <span className="font-mono text-[10px] text-[var(--bento-muted)]">{active.spec}</span>
          </div>

          {/* Crisp SVG Blueprint of Selected Format */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 p-3 flex items-center justify-center">
            {active.id === "cover" && (
              <svg viewBox="0 0 240 130" className="w-full max-w-[240px] h-auto" aria-hidden="true">
                <rect x="65" y="10" width="110" height="110" rx="8" fill="none" stroke="var(--accent-color)" strokeWidth="1.6" />
                <rect x="74" y="19" width="92" height="92" rx="4" fill="none" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1" />
                <circle cx="120" cy="65" r="24" fill="none" stroke="var(--bento-text)" strokeWidth="1.2" className="kh-vec-orbit" strokeDasharray="14 5" />
                <circle cx="120" cy="65" r="6" fill="var(--accent-color)" />
                <line x1="26" y1="10" x2="54" y2="10" stroke="var(--bento-muted)" strokeWidth="1" />
                <line x1="26" y1="120" x2="54" y2="120" stroke="var(--bento-muted)" strokeWidth="1" />
                <line x1="38" y1="10" x2="38" y2="120" stroke="var(--bento-muted)" strokeWidth="1" strokeDasharray="2 2" />
                <text x="16" y="68" fill="var(--accent-pill-text)" fontSize="8" fontFamily="monospace" fontWeight="700">
                  3000px
                </text>
                <rect x="184" y="45" width="38" height="38" rx="4" fill="none" stroke="var(--bento-border)" strokeWidth="1.1" />
                <circle cx="203" cy="64" r="9" fill="var(--accent-color)" fillOpacity="0.25" stroke="var(--accent-color)" strokeWidth="1" />
                <text x="203" y="96" textAnchor="middle" fill="var(--bento-muted)" fontSize="7" fontFamily="monospace">
                  THUMB QA
                </text>
              </svg>
            )}

            {active.id === "canvas" && (
              <svg viewBox="0 0 240 130" className="w-full max-w-[240px] h-auto" aria-hidden="true">
                <rect x="92" y="8" width="56" height="114" rx="10" fill="none" stroke="var(--accent-color)" strokeWidth="1.6" />
                <circle cx="120" cy="48" r="15" fill="none" stroke="var(--bento-text)" strokeWidth="1.2" className="kh-vec-orbit" strokeDasharray="10 4" />
                <circle cx="120" cy="48" r="4" fill="var(--accent-color)" />
                <rect x="103" y="76" width="5" height="18" rx="2.5" fill="var(--accent-color)" className="kh-vec-layer-pulse" />
                <rect x="112" y="70" width="5" height="24" rx="2.5" fill="var(--bento-text)" fillOpacity="0.7" />
                <rect x="121" y="74" width="5" height="20" rx="2.5" fill="var(--accent-color)" className="kh-vec-layer-pulse" />
                <rect x="130" y="79" width="5" height="15" rx="2.5" fill="var(--bento-muted)" />
                <text x="38" y="54" fill="var(--accent-pill-text)" fontSize="8" fontFamily="monospace" fontWeight="700">
                  9:16
                </text>
                <text x="164" y="54" fill="var(--bento-text)" fontSize="8" fontFamily="monospace" fontWeight="700">
                  8s LOOP
                </text>
                <path d="M104 108 H136" stroke="var(--accent-color)" strokeWidth="2" strokeLinecap="round" className="kh-vec-draw" />
              </svg>
            )}

            {active.id === "epk" && (
              <svg viewBox="0 0 240 130" className="w-full max-w-[240px] h-auto" aria-hidden="true">
                <rect x="66" y="10" width="108" height="110" rx="6" fill="none" stroke="var(--bento-border)" strokeWidth="1.4" />
                <rect x="76" y="20" width="32" height="32" rx="6" fill="var(--accent-color)" fillOpacity="0.18" stroke="var(--accent-color)" strokeWidth="1.2" />
                <circle cx="92" cy="36" r="8" fill="var(--accent-color)" />
                <rect x="116" y="22" width="46" height="6" rx="3" fill="var(--bento-text)" />
                <rect x="116" y="34" width="34" height="4" rx="2" fill="var(--accent-pill-text)" />
                <rect x="116" y="43" width="40" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.5" />
                <line x1="76" y1="64" x2="164" y2="64" stroke="var(--bento-border)" strokeWidth="1" />
                <rect x="76" y="72" width="88" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.55" />
                <rect x="76" y="83" width="76" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.4" />
                <rect x="76" y="96" width="42" height="14" rx="4" fill="var(--accent-color)" fillOpacity="0.18" stroke="var(--accent-color)" strokeWidth="1" />
                <text x="97" y="106" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="7" fontFamily="monospace" fontWeight="700">
                  A4 PDF
                </text>
              </svg>
            )}

            {active.id === "rollout" && (
              <svg viewBox="0 0 240 130" className="w-full max-w-[240px] h-auto" aria-hidden="true">
                <rect x="26" y="22" width="54" height="84" rx="7" fill="none" stroke="var(--bento-border)" strokeWidth="1.2" />
                <text x="53" y="40" textAnchor="middle" fill="var(--bento-muted)" fontSize="7.5" fontFamily="monospace">
                  PRE-SAVE
                </text>
                <rect x="36" y="50" width="34" height="34" rx="4" fill="var(--bento-muted)" fillOpacity="0.2" />

                <rect x="93" y="14" width="54" height="100" rx="8" fill="none" stroke="var(--accent-color)" strokeWidth="1.7" className="kh-vec-layer-pulse" />
                <text x="120" y="34" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="7.5" fontFamily="monospace" fontWeight="700">
                  DROP DAY
                </text>
                <circle cx="120" cy="64" r="14" stroke="var(--accent-color)" strokeWidth="1.3" fill="none" />
                <circle cx="120" cy="64" r="4" fill="var(--accent-color)" />

                <rect x="160" y="22" width="54" height="84" rx="7" fill="none" stroke="var(--bento-border)" strokeWidth="1.2" />
                <text x="187" y="40" textAnchor="middle" fill="var(--bento-muted)" fontSize="7.5" fontFamily="monospace">
                  WEEK +2
                </text>
                <path d="M172 60 H202 M172 70 H196 M172 80 H200" stroke="var(--bento-text)" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
              </svg>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {active.checks.map((c) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)]/60 px-2.5 py-1 text-[11px] text-[var(--bento-text)]"
              >
                <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>{c}</span>
              </span>
            ))}
          </div>

          {onBrief && (
            <button
              type="button"
              onClick={onBrief}
              className="w-full min-h-9 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer"
            >
              <span>Brief {active.title}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

export const ReleaseAnatomyVector: React.FC = () => {
  return (
    <section className="workspace-os-glass p-4 sm:p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            Anatomy Diagram
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            7-Point Release Readiness Map
          </h2>
        </div>
        <span className="font-mono text-[10px] text-[var(--bento-muted)]">
          Visual Pre-Drop Spec
        </span>
      </div>

      <svg
        viewBox="0 0 600 185"
        className="w-full h-auto select-none"
        role="img"
        aria-label="7-pillar release readiness blueprint diagram"
      >
        {/* Center Vinyl & Sleeve Core */}
        <rect
          x="248"
          y="38"
          width="104"
          height="104"
          rx="12"
          fill="var(--bento-bg)"
          stroke="var(--accent-color)"
          strokeWidth="1.8"
        />
        <circle
          cx="300"
          cy="90"
          r="34"
          fill="none"
          stroke="var(--bento-text)"
          strokeOpacity="0.8"
          strokeWidth="1.4"
          strokeDasharray="16 6"
          className="kh-vec-orbit"
        />
        <circle cx="300" cy="90" r="10" fill="var(--accent-color)" />
        <text
          x="300"
          y="160"
          textAnchor="middle"
          fill="var(--bento-muted)"
          fontSize="9"
          fontWeight="700"
          fontFamily="monospace"
        >
          RELEASE MASTER UNIT
        </text>

        {/* Left 3 Callouts */}
        {[
          { y: 34, num: "01", label: "WAV MASTER", lx: 180, ty: 55 },
          { y: 90, num: "02", label: "SYNC LYRICS", lx: 180, ty: 90 },
          { y: 146, num: "03", label: "SPLIT SHEET", lx: 180, ty: 125 },
        ].map((c) => (
          <g key={c.num}>
            <path
              d={`M180 ${c.y} H212 L248 ${c.ty}`}
              fill="none"
              stroke="var(--bento-border)"
              strokeWidth="1.2"
            />
            <circle cx="248" cy={c.ty} r="3" fill="var(--accent-color)" />
            <rect
              x="16"
              y={c.y - 16}
              width="164"
              height="32"
              rx="8"
              fill="var(--bento-bg)"
              stroke="var(--bento-border)"
              strokeWidth="1.1"
            />
            <text x="30" y={c.y + 4} fill="var(--accent-pill-text)" fontSize="9.5" fontWeight="700" fontFamily="monospace">
              {c.num}
            </text>
            <text x="54" y={c.y + 4} fill="var(--bento-text)" fontSize="10" fontWeight="700" fontFamily="var(--font-heading)">
              {c.label}
            </text>
          </g>
        ))}

        {/* Right 4 Callouts */}
        {[
          { y: 24, num: "04", label: "3000PX ART", ty: 50 },
          { y: 68, num: "05", label: "DSP PITCH", ty: 78 },
          { y: 112, num: "06", label: "SMART LINK", ty: 102 },
          { y: 156, num: "07", label: "PRESS EPK", ty: 130 },
        ].map((c) => (
          <g key={c.num}>
            <path
              d={`M420 ${c.y} H388 L352 ${c.ty}`}
              fill="none"
              stroke="var(--bento-border)"
              strokeWidth="1.2"
            />
            <circle cx="352" cy={c.ty} r="3" fill="var(--accent-color)" />
            <rect
              x="420"
              y={c.y - 15}
              width="164"
              height="30"
              rx="8"
              fill="var(--bento-bg)"
              stroke="var(--bento-border)"
              strokeWidth="1.1"
            />
            <text x="434" y={c.y + 4} fill="var(--accent-pill-text)" fontSize="9.5" fontWeight="700" fontFamily="monospace">
              {c.num}
            </text>
            <text x="458" y={c.y + 4} fill="var(--bento-text)" fontSize="10" fontWeight="700" fontFamily="var(--font-heading)">
              {c.label}
            </text>
          </g>
        ))}
      </svg>
    </section>
  );
};

export interface PipelineStageSpec {
  step: string;
  tag: string;
  title: string;
  shortLine: string;
  outputs: readonly string[];
}

export const ReleasePipelineFlowVector: React.FC<{
  stages: readonly PipelineStageSpec[];
  onOpenWorkspace: () => void;
  onStartBrief: () => void;
}> = ({ stages, onOpenWorkspace, onStartBrief }) => {
  const [selectedStep, setSelectedStep] = useState<string>(stages[0]?.step || "01");
  const activeStage = stages.find((s) => s.step === selectedStep) || stages[0];

  return (
    <section className="workspace-os-stage relative overflow-hidden p-4 sm:p-6 space-y-5">
      <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-15" />

      <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            Visual Flow Map
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
            Click Any Node to Inspect Stage Output
          </h2>
        </div>
        <span className="font-mono text-[10px] text-[var(--bento-muted)]">
          Stage {activeStage.step} Active
        </span>
      </div>

      {/* Interactive SVG Flow Track */}
      <div className="relative z-10 workspace-os-glass p-3 sm:p-4">
        <svg
          viewBox="0 0 640 120"
          className="w-full h-auto select-none"
          role="img"
          aria-label="4-stage studio operating flow schematic"
        >
          <line x1="76" y1="54" x2="564" y2="54" stroke="var(--bento-border)" strokeWidth="2" strokeDasharray="5 5" />
          <path
            d="M76 54 H564"
            stroke="var(--accent-color)"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="kh-vec-draw"
          />

          {stages.map((st, idx) => {
            const x = 76 + idx * 162;
            const isSelected = st.step === activeStage.step;
            return (
              <g key={st.step} onClick={() => setSelectedStep(st.step)} className="cursor-pointer">
                <rect
                  x={x - 58}
                  y="18"
                  width="116"
                  height="72"
                  rx="12"
                  fill="var(--bento-card)"
                  stroke={isSelected ? "var(--accent-color)" : "var(--bento-border)"}
                  strokeWidth={isSelected ? "2" : "1.2"}
                />
                <circle
                  cx={x}
                  cy="54"
                  r="14"
                  fill={isSelected ? "var(--accent-color)" : "var(--bento-elevated)"}
                  stroke={isSelected ? "var(--accent-color)" : "var(--bento-border)"}
                  strokeWidth="1.2"
                />
                <text
                  x={x}
                  y="58"
                  textAnchor="middle"
                  fill={isSelected ? "#FFFFFF" : "var(--bento-text)"}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {st.step}
                </text>
                <text
                  x={x}
                  y="81"
                  textAnchor="middle"
                  fill="var(--bento-text)"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="var(--font-heading)"
                >
                  {st.tag}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Mobile Tap Pills */}
        <div className="grid grid-cols-4 gap-1.5 pt-2 sm:hidden">
          {stages.map((st) => (
            <button
              key={st.step}
              type="button"
              onClick={() => setSelectedStep(st.step)}
              className={`rounded-lg py-1.5 text-[10px] font-mono font-bold border cursor-pointer ${
                st.step === activeStage.step
                  ? "bg-theme-accent text-white border-[var(--accent-border)]"
                  : "bg-[var(--bento-bg)] text-[var(--bento-muted)] border-[var(--bento-border)]"
              }`}
            >
              {st.step} · {st.tag}
            </button>
          ))}
        </div>
      </div>

      {/* Live Stage Visual Schematic + Outputs */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-5 workspace-os-glass p-4 flex items-center justify-center">
          <svg viewBox="0 0 260 130" className="w-full max-w-[260px] h-auto" aria-hidden="true">
            {activeStage.step === "01" && (
              <g>
                <circle cx="80" cy="65" r="32" stroke="var(--accent-color)" strokeWidth="1.6" fill="none" className="kh-vec-orbit" strokeDasharray="16 6" />
                <circle cx="80" cy="65" r="10" fill="var(--accent-color)" />
                <rect x="134" y="32" width="102" height="16" rx="5" fill="var(--accent-color)" fillOpacity="0.16" stroke="var(--accent-color)" strokeWidth="1.1" />
                <text x="144" y="43" fill="var(--bento-text)" fontSize="8.5" fontFamily="monospace" fontWeight="700">
                  PALETTE + BIO
                </text>
                <rect x="134" y="57" width="102" height="16" rx="5" fill="none" stroke="var(--bento-border)" strokeWidth="1.1" />
                <text x="144" y="68" fill="var(--bento-muted)" fontSize="8.5" fontFamily="monospace">
                  SONIC PROFILE
                </text>
                <rect x="134" y="82" width="102" height="16" rx="5" fill="none" stroke="var(--bento-border)" strokeWidth="1.1" />
                <text x="144" y="93" fill="var(--bento-muted)" fontSize="8.5" fontFamily="monospace">
                  VISUAL RULES
                </text>
              </g>
            )}

            {activeStage.step === "02" && (
              <g>
                <rect x="24" y="24" width="90" height="82" rx="10" fill="none" stroke="var(--accent-color)" strokeWidth="1.6" />
                <rect x="38" y="42" width="6" height="28" rx="3" fill="var(--accent-color)" className="kh-vec-layer-pulse" />
                <rect x="50" y="34" width="6" height="36" rx="3" fill="var(--bento-text)" fillOpacity="0.7" />
                <rect x="62" y="46" width="6" height="24" rx="3" fill="var(--accent-color)" />
                <rect x="74" y="38" width="6" height="32" rx="3" fill="var(--bento-muted)" />
                <path d="M118 65 H156" stroke="var(--accent-color)" strokeWidth="2" className="kh-vec-draw" />
                <rect x="160" y="34" width="78" height="62" rx="8" fill="none" stroke="var(--bento-border)" strokeWidth="1.3" />
                <text x="199" y="60" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="8.5" fontFamily="monospace" fontWeight="700">
                  BRIEF SPEC
                </text>
                <text x="199" y="75" textAnchor="middle" fill="var(--bento-muted)" fontSize="8" fontFamily="monospace">
                  AUDIO + DATE
                </text>
              </g>
            )}

            {activeStage.step === "03" && (
              <g>
                <rect x="22" y="24" width="88" height="82" rx="8" fill="none" stroke="var(--bento-border)" strokeWidth="1.3" />
                <text x="66" y="42" textAnchor="middle" fill="var(--bento-muted)" fontSize="8" fontFamily="monospace">
                  PROOF V1
                </text>
                <circle cx="66" cy="70" r="16" stroke="var(--bento-muted)" strokeWidth="1.2" fill="none" />
                <rect x="150" y="24" width="88" height="82" rx="8" fill="none" stroke="var(--accent-color)" strokeWidth="1.7" />
                <text x="194" y="42" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="8" fontFamily="monospace" fontWeight="700">
                  APPROVED V2
                </text>
                <circle cx="194" cy="70" r="16" stroke="var(--accent-color)" strokeWidth="1.5" fill="none" />
                <path d="M187 70 L192 75 L202 65" stroke="var(--accent-color)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M114 65 H146" stroke="var(--accent-color)" strokeWidth="1.8" strokeDasharray="3 3" />
              </g>
            )}

            {activeStage.step === "04" && (
              <g>
                <circle cx="130" cy="48" r="24" fill="var(--accent-color)" fillOpacity="0.14" stroke="var(--accent-color)" strokeWidth="1.6" />
                <path d="M130 36 V56 M122 49 L130 57 L138 49" stroke="var(--accent-color)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                {["PNG 3000", "WAV 24B", "EPK PDF"].map((ext, i) => (
                  <g key={ext}>
                    <rect x={22 + i * 76} y="88" width="64" height="24" rx="6" fill="none" stroke="var(--bento-border)" strokeWidth="1.2" />
                    <text x={54 + i * 76} y="103" textAnchor="middle" fill="var(--bento-text)" fontSize="8" fontFamily="monospace" fontWeight="700">
                      {ext}
                    </text>
                  </g>
                ))}
              </g>
            )}
          </svg>
        </div>

        <div className="lg:col-span-7 space-y-3">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
            Stage {activeStage.step} · {activeStage.tag}
          </div>
          <h3 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            {activeStage.title}
          </h3>
          <p className="text-xs text-[var(--bento-muted)]">{activeStage.shortLine}</p>
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {activeStage.outputs.map((output) => (
              <li
                key={output}
                className="workspace-os-glass px-3 py-2 text-[11px] font-medium text-[var(--bento-text)] flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">{output}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Fingerprint className="w-3.5 h-3.5" />
              <span>Open Workspace</span>
            </button>
            <button
              type="button"
              onClick={onStartBrief}
              className="workspace-os-panel min-h-9 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              <span>Start Brief</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export const LayeredSystemStackVector: React.FC<{
  eyebrow: string;
  headline: string;
  description?: string;
  layers: Array<{ code: string; label: string; tag: string }>;
}> = ({ eyebrow, headline, description, layers }) => {
  return (
    <section className="workspace-os-stage bg-bento-grid p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
      <div className="lg:col-span-5 space-y-2.5">
        <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-theme-accent">
          {eyebrow}
        </div>
        <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold leading-tight text-[var(--bento-text)] [text-wrap:balance]">
          {headline}
        </h2>
        {description && (
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
            {description}
          </p>
        )}
      </div>

      <div className="lg:col-span-7 workspace-os-glass p-3 sm:p-4">
        <svg
          viewBox="0 0 420 170"
          className="w-full h-auto select-none"
          role="img"
          aria-label="Layered infrastructure stack diagram"
        >
          {layers.slice(0, 3).map((layer, idx) => {
            const y = 16 + idx * 48;
            const isTop = idx === 0;
            return (
              <g key={layer.code}>
                <rect
                  x="16"
                  y={y}
                  width="388"
                  height="38"
                  rx="10"
                  fill="var(--bento-bg)"
                  stroke={isTop ? "var(--accent-color)" : "var(--bento-border)"}
                  strokeWidth={isTop ? "1.6" : "1.2"}
                />
                <circle
                  cx="36"
                  cy={y + 19}
                  r="4.5"
                  fill={isTop ? "var(--accent-color)" : "var(--bento-subtle)"}
                  className={isTop ? "kh-vec-layer-pulse" : undefined}
                />
                <text
                  x="52"
                  y={y + 23}
                  fill="var(--accent-pill-text)"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {layer.code}
                </text>
                <text
                  x="86"
                  y={y + 23}
                  fill="var(--bento-text)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-heading)"
                >
                  {layer.label}
                </text>
                <text
                  x="388"
                  y={y + 23}
                  textAnchor="end"
                  fill="var(--bento-muted)"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {layer.tag}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

export const OriginTrajectoryVector: React.FC<{ description?: string }> = ({ description }) => {
  const stops = [
    { x: 64, y: 122, code: "01", city: "LAGOS STUDIO", note: "Gap spotted" },
    { x: 205, y: 84, code: "02", city: "SYSTEM SPINE", note: "Specs unified" },
    { x: 350, y: 98, code: "03", city: "ARTIST DNA", note: "Identity locked" },
    { x: 496, y: 50, code: "04", city: "GLOBAL RELEASE", note: "Built to ship" },
  ];

  return (
    <section className="workspace-os-stage bg-bento-grid p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-theme-accent">
            Trajectory Map
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
            From Studio Problem to Operating System
          </h2>
          {description && (
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              {description}
            </p>
          )}
        </div>
        <span className="font-mono text-[10px] text-[var(--bento-muted)]">LAGOS → WORLD</span>
      </div>

      <div className="workspace-os-glass p-3 sm:p-4">
        <svg
          viewBox="0 0 560 165"
          className="w-full h-auto select-none"
          role="img"
          aria-label="KeedoHub origin trajectory vector map"
        >
          <line x1="30" y1="145" x2="530" y2="145" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1" />
          <path
            d="M64 122 C 130 90, 155 104, 205 84 C 265 62, 300 112, 350 98 C 415 80, 445 68, 496 50"
            fill="none"
            stroke="var(--accent-color)"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="kh-vec-draw"
          />
          {stops.map((s) => (
            <g key={s.code}>
              <circle
                cx={s.x}
                cy={s.y}
                r="13"
                fill="var(--bento-card)"
                stroke="var(--accent-color)"
                strokeWidth="1.5"
              />
              <circle cx={s.x} cy={s.y} r="4.5" fill="var(--accent-color)" />
              <text
                x={s.x}
                y={s.y - 22}
                textAnchor="middle"
                fill="var(--bento-text)"
                fontSize="9.5"
                fontWeight="700"
                fontFamily="monospace"
              >
                {s.city}
              </text>
              <text
                x={s.x}
                y={s.y + 27}
                textAnchor="middle"
                fill="var(--bento-muted)"
                fontSize="8.5"
                fontFamily="var(--font-body)"
              >
                {s.note}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
};

export const CreatorOwnershipVector: React.FC = () => {
  return (
    <section className="workspace-os-stage bg-bento-grid p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
      <div className="lg:col-span-6 space-y-2.5">
        <div className="text-xs font-mono font-semibold text-theme-accent">
          IP &amp; Ownership Architecture
        </div>
        <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
          100% Artist Ownership. Zero Claim on Your Catalog.
        </h2>
        <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
          KeedoHub functions strictly as your creative infrastructure—never a label or publisher. Every master track, lyric file, split agreement, cover design, and EPK stored or crafted in your workspace stays 100% in your name.
        </p>
      </div>

      <div className="lg:col-span-6 workspace-os-glass p-3 sm:p-4">
        <svg
          viewBox="0 0 420 175"
          className="w-full h-auto select-none"
          role="img"
          aria-label="100 percent creator intellectual property ownership diagram"
        >
          <rect x="14" y="14" width="166" height="147" rx="10" fill="var(--bento-bg)" stroke="var(--accent-color)" strokeWidth="1.6" />
          <text x="97" y="36" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="9.5" fontWeight="700" fontFamily="monospace">
            YOUR WORKSPACE VAULT
          </text>
          {["Master Audio (100%)", "Compositions & Lyrics", "Split Agreements", "3000px Artwork & EPKs"].map((item, i) => (
            <g key={item}>
              <rect x="26" y={48 + i * 26} width="142" height="20" rx="5" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="1" />
              <circle cx="38" cy={58 + i * 26} r="3" fill="var(--accent-color)" />
              <text x="48" y={61.5 + i * 26} fill="var(--bento-text)" fontSize="8.8" fontWeight="600" fontFamily="var(--font-body)">
                {item}
              </text>
            </g>
          ))}

          <path d="M180 88 H238" stroke="var(--accent-color)" strokeWidth="2" className="kh-vec-draw" />
          <circle cx="209" cy="88" r="11" fill="var(--bento-card)" stroke="var(--accent-color)" strokeWidth="1.4" />
          <text x="209" y="91.5" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="8.5" fontWeight="700" fontFamily="monospace">
            =
          </text>

          <rect x="238" y="30" width="168" height="115" rx="10" fill="var(--bento-bg)" stroke="var(--bento-border)" strokeWidth="1.4" />
          <text x="322" y="55" textAnchor="middle" fill="var(--bento-muted)" fontSize="8.5" fontWeight="700" fontFamily="monospace">
            KEEDOHUB CLAIM
          </text>
          <text x="322" y="84" textAnchor="middle" fill="var(--bento-text)" fontSize="24" fontWeight="700" fontFamily="var(--font-heading)">
            0%
          </text>
          <text x="322" y="106" textAnchor="middle" fill="var(--bento-muted)" fontSize="9" fontFamily="var(--font-body)">
            Zero royalties or rights taken
          </text>
          <rect x="266" y="118" width="112" height="16" rx="5" fill="var(--accent-color)" fillOpacity="0.14" stroke="var(--accent-color)" strokeWidth="1" />
          <text x="322" y="129" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="8" fontWeight="700" fontFamily="monospace">
            ARTIST RETAINS 100%
          </text>
        </svg>
      </div>
    </section>
  );
};

export const PrivacyDataBoundaryVector: React.FC = () => {
  return (
    <section className="workspace-os-stage bg-bento-grid p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
      <div className="lg:col-span-6 workspace-os-glass p-3 sm:p-4 order-2 lg:order-1">
        <svg
          viewBox="0 0 420 170"
          className="w-full h-auto select-none"
          role="img"
          aria-label="Private artist assets isolated from public AI model training"
        >
          <rect x="16" y="18" width="176" height="134" rx="10" fill="var(--bento-bg)" stroke="var(--accent-color)" strokeWidth="1.6" />
          <text x="104" y="38" textAnchor="middle" fill="var(--accent-pill-text)" fontSize="9" fontWeight="700" fontFamily="monospace">
            PRIVATE ARTIST STUDIO
          </text>
          {["Unreleased Stems", "Private Lyrics & Demos", "Rollout Dates & Splits"].map((label, i) => (
            <g key={label}>
              <rect x="28" y={50 + i * 30} width="152" height="22" rx="6" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="1" />
              <circle cx="40" cy={61 + i * 30} r="3" fill="#10b981" />
              <text x="50" y={64.5 + i * 30} fill="var(--bento-text)" fontSize="9" fontWeight="600" fontFamily="var(--font-body)">
                {label}
              </text>
            </g>
          ))}

          {/* Firewall Shield Divider */}
          <line x1="226" y1="18" x2="226" y2="152" stroke="var(--accent-color)" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="226" cy="85" r="16" fill="var(--bento-card)" stroke="var(--accent-color)" strokeWidth="1.6" className="kh-vec-layer-pulse" />
          <path d="M219 79 L233 91 M233 79 L219 91" stroke="var(--accent-color)" strokeWidth="2.2" strokeLinecap="round" />

          <rect x="260" y="34" width="144" height="102" rx="10" fill="var(--bento-bg)" stroke="var(--bento-border)" strokeDasharray="4 4" strokeWidth="1.2" />
          <text x="332" y="64" textAnchor="middle" fill="var(--bento-muted)" fontSize="9" fontWeight="700" fontFamily="monospace">
            PUBLIC AI TRAINING
          </text>
          <text x="332" y="88" textAnchor="middle" fill="var(--bento-text)" fontSize="13" fontWeight="700" fontFamily="var(--font-heading)">
            Blocked by Policy
          </text>
          <text x="332" y="108" textAnchor="middle" fill="var(--bento-muted)" fontSize="8.5" fontFamily="var(--font-body)">
            Processed solely for your release
          </text>
        </svg>
      </div>

      <div className="lg:col-span-6 space-y-2.5 order-1 lg:order-2">
        <div className="text-xs font-mono font-semibold text-theme-accent">
          Strict Privacy Safeguard
        </div>
        <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
          Your Unreleased Catalog Never Trains Public Models.
        </h2>
        <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
          Unreleased audio stems, lyrics, split percentages, and launch schedules are kept strictly inside your private artist workspace. We never sell creator data, rent contact lists, or feed your recordings into public AI training pipelines.
        </p>
      </div>
    </section>
  );
};

export const SecurityIsolationVector: React.FC = () => {
  const tiers = [
    { role: "OWNER / ARTIST", access: "Masters · Splits · Billing · Delete", tone: "var(--accent-color)" },
    { role: "STUDIO CREATOR", access: "Briefs · Proofs · Release Assets", tone: "#3b82f6" },
    { role: "REVIEWER", access: "Read & Approve Deliverables Only", tone: "#10b981" },
  ];

  return (
    <section className="workspace-os-stage bg-bento-grid p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
      <div className="lg:col-span-5 space-y-2.5">
        <div className="text-xs font-mono font-semibold text-emerald-500">
          Tenant Isolation &amp; Role Access
        </div>
        <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] [text-wrap:balance]">
          Every Workspace Isolated. Every Approval Logged.
        </h2>
        <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
          Each artist workspace sits behind strict role-based boundaries so managers, designers, or reviewers only access what you permit—with every asset upload, approval, and split update chronologically recorded.
        </p>
      </div>

      <div className="lg:col-span-7 workspace-os-glass p-3 sm:p-4">
        <svg
          viewBox="0 0 430 165"
          className="w-full h-auto select-none"
          role="img"
          aria-label="Workspace tenant isolation and role based access control diagram"
        >
          {tiers.map((tier, idx) => {
            const y = 14 + idx * 48;
            return (
              <g key={tier.role}>
                <rect x="14" y={y} width="402" height="38" rx="9" fill="var(--bento-bg)" stroke="var(--bento-border)" strokeWidth="1.2" />
                <circle cx="34" cy={y + 19} r="5" fill={tier.tone} />
                <text x="50" y={y + 22.5} fill="var(--bento-text)" fontSize="10" fontWeight="700" fontFamily="monospace">
                  {tier.role}
                </text>
                <text x="402" y={y + 22.5} textAnchor="end" fill="var(--bento-muted)" fontSize="9.5" fontFamily="var(--font-body)">
                  {tier.access}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};
