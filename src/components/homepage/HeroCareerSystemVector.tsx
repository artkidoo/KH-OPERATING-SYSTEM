import React from "react";

/**
 * Bespoke editorial vector illustration depicting KeedoHub's unified
 * RELEASE -> CREATE -> PROMOTE -> DISCOVER -> GROW music career architecture.
 * Uses reactive theme tokens (--bento-* and --accent-*) so it adapts cleanly
 * across both Dark and Light surface modes as well as all Studio Theme palettes.
 */
export const HeroCareerSystemVector: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <div
      className={`w-full bg-[var(--bento-bg-deep)] p-4 sm:p-6 flex items-center justify-center transition-colors ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 640 480"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Architectural vector diagram of an artist music career workflow from Release through Create, Promote, Discover, and Grow"
        className="w-full h-auto max-h-[380px] block"
      >
        {/* Canvas & Outer Registration Frame */}
        <rect width="640" height="480" fill="var(--bento-bg-deep)" />
        <rect
          x="16"
          y="16"
          width="608"
          height="448"
          rx="6"
          fill="var(--bento-card)"
          stroke="var(--bento-border)"
          strokeWidth="1.5"
        />

        {/* Subtle Architectural Grid Lines */}
        <g stroke="var(--bento-border)" strokeWidth="1" opacity="0.55" aria-hidden="true">
          <line x1="16" y1="96" x2="624" y2="96" />
          <line x1="16" y1="368" x2="624" y2="368" />
          <line x1="216" y1="16" x2="216" y2="368" />
          <line x1="424" y1="16" x2="424" y2="368" />
        </g>

        {/* Top Registration Masthead */}
        <rect x="36" y="42" width="10" height="10" fill="var(--accent-color)" />
        <text
          x="56"
          y="51"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="10"
          fontWeight="700"
          letterSpacing="2"
          fill="var(--bento-text)"
        >
          ARTIST CAREER INFRASTRUCTURE
        </text>
        <text
          x="604"
          y="51"
          textAnchor="end"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="10"
          fontWeight="700"
          letterSpacing="1.8"
          fill="var(--bento-muted)"
        >
          5-STAGE FLOW
        </text>

        {/* Continuous Trajectory Curve Connecting All Career Stages */}
        <path
          d="M 116 232 C 185 232, 200 184, 268 184 C 335 184, 345 270, 412 270 C 465 270, 480 210, 536 210"
          fill="none"
          stroke="var(--bento-text)"
          strokeWidth="1.5"
          strokeDasharray="4 5"
          opacity="0.55"
          className="kh-vector-dash"
        />

        {/* ============================================================
            STAGE 1: RELEASE — Vinyl Master Disc, Sleeve & Timeline Ticks
           ============================================================ */}
        <g aria-hidden="true">
          {/* Disc emerging from sleeve */}
          <g className="kh-vector-spin-slow">
            <circle
              cx="132"
              cy="228"
              r="64"
              fill="var(--bento-elevated)"
              stroke="var(--bento-border)"
              strokeWidth="1.5"
            />
            <circle
              cx="132"
              cy="228"
              r="48"
              fill="none"
              stroke="var(--bento-subtle)"
              strokeOpacity="0.45"
              strokeWidth="1.2"
              strokeDasharray="18 8"
            />
            <circle
              cx="132"
              cy="228"
              r="34"
              fill="none"
              stroke="var(--bento-subtle)"
              strokeOpacity="0.65"
              strokeWidth="1.2"
              strokeDasharray="12 10"
            />
            <circle cx="132" cy="228" r="18" fill="var(--accent-color)" />
            <circle cx="132" cy="228" r="4" fill="var(--bento-bg-deep)" />
          </g>

          {/* Geometric 1:1 Cover Jacket */}
          <rect
            x="40"
            y="164"
            width="92"
            height="128"
            rx="3"
            fill="var(--bento-elevated)"
            stroke="var(--bento-text)"
            strokeWidth="1.5"
          />
          <line x1="52" y1="184" x2="112" y2="184" stroke="var(--bento-text)" strokeWidth="2" />
          <line x1="52" y1="196" x2="96" y2="196" stroke="var(--bento-muted)" strokeWidth="1.5" />
          {/* Timeline progress ticks on sleeve */}
          <rect x="52" y="256" width="16" height="4" fill="var(--accent-color)" />
          <rect x="72" y="256" width="16" height="4" fill="var(--bento-border)" />
          <rect x="92" y="256" width="16" height="4" fill="var(--bento-border)" />

          {/* WAV stem waveform strip */}
          <g fill="var(--bento-text)" opacity="0.8">
            <rect x="44" y="324" width="4" height="14" className="kh-vector-bar" style={{ animationDelay: "0s" }} />
            <rect x="52" y="318" width="4" height="26" className="kh-vector-bar" style={{ animationDelay: "0.18s" }} />
            <rect x="60" y="322" width="4" height="18" className="kh-vector-bar" style={{ animationDelay: "0.36s" }} />
            <rect x="68" y="312" width="4" height="34" fill="var(--accent-color)" className="kh-vector-bar" style={{ animationDelay: "0.12s" }} />
            <rect x="76" y="320" width="4" height="20" className="kh-vector-bar" style={{ animationDelay: "0.45s" }} />
            <rect x="84" y="316" width="4" height="28" className="kh-vector-bar" style={{ animationDelay: "0.28s" }} />
            <rect x="92" y="324" width="4" height="14" className="kh-vector-bar" style={{ animationDelay: "0.52s" }} />
          </g>
        </g>

        {/* ============================================================
            STAGE 2 & 3: CREATE & PROMOTE — Aspect Frames & Content Cadence
           ============================================================ */}
        <g aria-hidden="true">
          {/* 1:1 Master Artwork Frame */}
          <rect
            x="236"
            y="126"
            width="94"
            height="94"
            rx="3"
            fill="var(--bento-elevated)"
            stroke="var(--bento-text)"
            strokeWidth="1.5"
          />
          <circle
            cx="283"
            cy="173"
            r="26"
            fill="none"
            stroke="var(--accent-signal)"
            strokeWidth="1.8"
          />
          <line x1="252" y1="142" x2="314" y2="204" stroke="var(--bento-border)" strokeWidth="1.2" />
          <circle cx="283" cy="173" r="5" fill="var(--bento-text)" />

          {/* 9:16 Promo Content Reel Frame */}
          <rect
            x="338"
            y="148"
            width="62"
            height="104"
            rx="3"
            fill="var(--bento-elevated)"
            stroke="var(--bento-subtle)"
            strokeOpacity="0.6"
            strokeWidth="1.5"
          />
          <rect x="348" y="160" width="42" height="52" fill="var(--bento-bg-deep)" stroke="var(--bento-border)" strokeWidth="1" />
          <polygon points="364,178 364,194 378,186" fill="var(--accent-color)" />
          <line x1="348" y1="224" x2="386" y2="224" stroke="var(--bento-text)" strokeWidth="1.5" />
          <line x1="348" y1="234" x2="374" y2="234" stroke="var(--bento-muted)" strokeWidth="1.2" />

          {/* Editorial Press Sheet / EPK Card */}
          <rect
            x="248"
            y="246"
            width="124"
            height="88"
            rx="3"
            fill="var(--bento-bg-deep)"
            stroke="var(--bento-border)"
            strokeWidth="1.5"
          />
          <rect x="260" y="260" width="28" height="6" fill="var(--accent-color)" />
          <line x1="260" y1="278" x2="356" y2="278" stroke="var(--bento-text)" strokeWidth="1.5" />
          <line x1="260" y1="292" x2="342" y2="292" stroke="var(--bento-subtle)" strokeWidth="1.5" />
          <line x1="260" y1="306" x2="322" y2="306" stroke="var(--bento-subtle)" strokeWidth="1.5" />
        </g>

        {/* ============================================================
            STAGE 4 & 5: DISCOVER & GROW — Curator Radar & Fan Network
           ============================================================ */}
        <g aria-hidden="true">
          {/* Concentric Curator / Discovery Radar Rings */}
          <circle
            cx="524"
            cy="214"
            r="76"
            fill="none"
            stroke="var(--accent-signal)"
            strokeWidth="1.2"
            className="kh-vector-radar"
          />
          <circle
            cx="524"
            cy="214"
            r="76"
            fill="none"
            stroke="var(--bento-border)"
            strokeWidth="1.5"
          />
          <circle
            cx="524"
            cy="214"
            r="50"
            fill="none"
            stroke="var(--bento-subtle)"
            strokeOpacity="0.6"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            className="kh-vector-spin-slow"
          />
          <circle
            cx="524"
            cy="214"
            r="24"
            fill="var(--bento-elevated)"
            stroke="var(--accent-signal)"
            strokeWidth="2"
          />

          {/* Network Connections to Listener & Curator Nodes */}
          <line x1="524" y1="214" x2="466" y2="158" stroke="var(--bento-text)" strokeWidth="1" opacity="0.55" />
          <line x1="524" y1="214" x2="582" y2="164" stroke="var(--bento-text)" strokeWidth="1" opacity="0.55" />
          <line x1="524" y1="214" x2="578" y2="266" stroke="var(--bento-text)" strokeWidth="1" opacity="0.55" />
          <line x1="524" y1="214" x2="468" y2="262" stroke="var(--bento-text)" strokeWidth="1" opacity="0.55" />

          <circle cx="524" cy="214" r="6" fill="var(--accent-color)" className="kh-vector-node-glow" />
          <circle cx="466" cy="158" r="5" fill="var(--bento-text)" />
          <circle cx="582" cy="164" r="5" fill="var(--bento-text)" />
          <circle cx="578" cy="266" r="5" fill="var(--accent-color)" className="kh-vector-node-glow" style={{ animationDelay: "0.7s" }} />
          <circle cx="468" cy="262" r="4" fill="var(--bento-muted)" />

          {/* Rising Career Momentum Bars */}
          <g transform="translate(454, 304)">
            <rect x="0" y="24" width="16" height="14" fill="var(--bento-border)" className="kh-vector-bar" style={{ animationDelay: "0s" }} />
            <rect x="24" y="18" width="16" height="20" fill="var(--bento-subtle)" fillOpacity="0.45" className="kh-vector-bar" style={{ animationDelay: "0.2s" }} />
            <rect x="48" y="12" width="16" height="26" fill="var(--bento-subtle)" className="kh-vector-bar" style={{ animationDelay: "0.4s" }} />
            <rect x="72" y="6" width="16" height="32" fill="var(--bento-text)" className="kh-vector-bar" style={{ animationDelay: "0.6s" }} />
            <rect x="96" y="0" width="16" height="38" fill="var(--accent-color)" className="kh-vector-bar" style={{ animationDelay: "0.8s" }} />
          </g>
        </g>

        {/* ============================================================
            BOTTOM CAREER JOURNEY AXIS: RELEASE -> CREATE -> PROMOTE -> DISCOVER -> GROW
           ============================================================ */}
        <line x1="52" y1="406" x2="588" y2="406" stroke="var(--bento-border)" strokeWidth="2" />
        <line x1="52" y1="406" x2="466" y2="406" stroke="var(--bento-text)" strokeWidth="1.5" opacity="0.35" />
        <circle cx="64" cy="406" r="4" fill="var(--accent-color)" className="kh-vector-travel" />

        {[
          { x: 64, label: "RELEASE", active: true },
          { x: 192, label: "CREATE", active: false },
          { x: 320, label: "PROMOTE", active: false },
          { x: 448, label: "DISCOVER", active: false },
          { x: 576, label: "GROW", active: true },
        ].map((node) => (
          <g key={node.label}>
            <circle
              cx={node.x}
              cy="406"
              r={node.active ? 6 : 5}
              fill={node.active ? "var(--accent-color)" : "var(--bento-elevated)"}
              stroke={node.active ? "var(--accent-color)" : "var(--bento-text)"}
              strokeWidth="1.8"
            />
            <text
              x={node.x}
              y="432"
              textAnchor="middle"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
              fontSize="10"
              fontWeight="700"
              letterSpacing="1.4"
              fill={node.active ? "var(--bento-text)" : "var(--bento-muted)"}
            >
              {node.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};
