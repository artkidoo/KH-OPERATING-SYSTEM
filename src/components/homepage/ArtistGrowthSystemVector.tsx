import React from "react";

/**
 * Architectural horizontal vector diagram illustrating KeedoHub's 5-stage system:
 * 01 Release -> 02 Create -> 03 Promote -> 04 Discover -> 05 Grow
 * Uses reactive theme tokens (--bento-* and --accent-*) so backgrounds, linework,
 * typography, and accents follow Light/Dark mode and all Studio Theme palettes.
 */
export const ArtistGrowthSystemVector: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <figure
      className={`border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-text)] rounded-lg overflow-hidden transition-colors ${className}`}
    >
      <div className="px-4 sm:px-6 py-3 border-b border-[var(--bento-border)] bg-[var(--bento-elevated)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em]">
        <span className="text-[var(--bento-text)] font-bold">
          01 / Release &rarr; Create &rarr; Promote &rarr; Discover &rarr; Grow
        </span>
        <span className="text-[var(--bento-muted)]">
          Connected Release Infrastructure
        </span>
      </div>

      <div className="p-3 sm:p-6 bg-[var(--bento-bg-deep)]">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 1120 320"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Vector flow diagram showing the five connected stages of KeedoHub: 01 Release, 02 Create, 03 Promote, 04 Discover, and 05 Grow"
          className="w-full h-auto block"
        >
          {/* Canvas & subtle architectural blueprint grid */}
          <rect width="1120" height="320" fill="var(--bento-bg-deep)" />
          <g stroke="var(--bento-border)" strokeWidth="1" opacity="0.6" aria-hidden="true">
            <line x1="20" y1="24" x2="1100" y2="24" />
            <line x1="20" y1="244" x2="1100" y2="244" />
            <line x1="224" y1="24" x2="224" y2="244" />
            <line x1="448" y1="24" x2="448" y2="244" />
            <line x1="672" y1="24" x2="672" y2="244" />
            <line x1="896" y1="24" x2="896" y2="244" />
          </g>

          {/* Continuous signal trajectory curving across all 5 modules */}
          <path
            d="M 112 130 C 175 130, 270 106, 336 106 C 405 106, 495 148, 560 148 C 625 148, 720 108, 784 108 C 850 108, 945 126, 1008 126"
            fill="none"
            stroke="var(--bento-text)"
            strokeWidth="1.5"
            strokeDasharray="4 5"
            opacity="0.45"
            className="kh-vector-dash"
          />

          {/* Directional flow chevrons between stage centers */}
          {[224, 448, 672, 896].map((cx, i) => (
            <g key={cx} transform={`translate(${cx}, ${i % 2 === 0 ? 118 : 128})`} aria-hidden="true">
              <circle cx="0" cy="0" r="11" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="1.2" />
              <polyline
                points="-3,-4 3,0 -3,4"
                fill="none"
                stroke="var(--accent-signal)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="kh-vector-chevron"
                style={{ animationDelay: `${i * 0.28}s` }}
              />
            </g>
          ))}

          {/* ==========================================================
              STAGE 01: RELEASE — Sleeve, Vinyl Master & Timeline Bars
             ========================================================== */}
          <g transform="translate(112, 128)" aria-hidden="true">
            <g className="kh-vector-spin-slow">
              <circle cx="24" cy="-8" r="44" fill="var(--bento-card)" stroke="var(--bento-subtle)" strokeOpacity="0.65" strokeWidth="1.5" />
              <circle cx="24" cy="-8" r="31" fill="none" stroke="var(--bento-border)" strokeWidth="1.2" strokeDasharray="14 7" />
              <circle cx="24" cy="-8" r="12" fill="var(--accent-color)" />
              <circle cx="24" cy="-8" r="3" fill="var(--bento-bg-deep)" />
            </g>

            <rect
              x="-58"
              y="-54"
              width="72"
              height="92"
              rx="4"
              fill="var(--bento-elevated)"
              stroke="var(--bento-text)"
              strokeWidth="1.5"
            />
            <line x1="-46" y1="-34" x2="2" y2="-34" stroke="var(--bento-text)" strokeWidth="2" />
            <line x1="-46" y1="-22" x2="-12" y2="-22" stroke="var(--bento-muted)" strokeWidth="1.5" />
            <rect x="-46" y="16" width="14" height="5" fill="var(--accent-color)" />
            <rect x="-28" y="16" width="14" height="5" fill="var(--bento-border)" />
            <rect x="-10" y="16" width="14" height="5" fill="var(--bento-border)" />
          </g>

          {/* ==========================================================
              STAGE 02: CREATE — 3000px Cover Frame + Vertical Motion + EPK
             ========================================================== */}
          <g transform="translate(336, 128)" aria-hidden="true">
            <rect
              x="-60"
              y="-56"
              width="74"
              height="74"
              rx="4"
              fill="var(--bento-elevated)"
              stroke="var(--bento-text)"
              strokeWidth="1.5"
            />
            <circle cx="-23" cy="-19" r="20" fill="none" stroke="var(--accent-signal)" strokeWidth="1.8" />
            <circle cx="-23" cy="-19" r="4.5" fill="var(--bento-text)" />

            <rect
              x="22"
              y="-46"
              width="44"
              height="78"
              rx="4"
              fill="var(--bento-card)"
              stroke="var(--bento-subtle)"
              strokeOpacity="0.65"
              strokeWidth="1.5"
            />
            <polygon points="39,-15 39,1 52,-7" fill="var(--accent-color)" />

            <rect
              x="-44"
              y="26"
              width="98"
              height="24"
              rx="3"
              fill="var(--bento-card)"
              stroke="var(--bento-border)"
              strokeWidth="1.2"
            />
            <rect x="-34" y="35" width="22" height="5" fill="var(--accent-color)" />
            <line x1="-6" y1="38" x2="42" y2="38" stroke="var(--bento-text)" strokeWidth="1.5" />
          </g>

          {/* ==========================================================
              STAGE 03: PROMOTE — Audio Equalizer & Content Cadence Grid
             ========================================================== */}
          <g transform="translate(560, 128)" aria-hidden="true">
            <rect
              x="-68"
              y="-54"
              width="136"
              height="96"
              rx="4"
              fill="var(--bento-card)"
              stroke="var(--bento-border)"
              strokeWidth="1.5"
            />
            {/* Waveform / Hook cadence bars */}
            <rect x="-50" y="-10" width="8" height="32" fill="var(--bento-border)" className="kh-vector-bar" style={{ animationDelay: "0s" }} />
            <rect x="-34" y="-26" width="8" height="48" fill="var(--bento-subtle)" className="kh-vector-bar" style={{ animationDelay: "0.18s" }} />
            <rect x="-18" y="-36" width="8" height="58" fill="var(--accent-color)" className="kh-vector-bar" style={{ animationDelay: "0.34s" }} />
            <rect x="-2" y="-20" width="8" height="42" fill="var(--bento-text)" className="kh-vector-bar" style={{ animationDelay: "0.12s" }} />
            <rect x="14" y="-30" width="8" height="52" fill="var(--bento-text)" className="kh-vector-bar" style={{ animationDelay: "0.42s" }} />
            <rect x="30" y="-14" width="8" height="36" fill="var(--bento-subtle)" className="kh-vector-bar" style={{ animationDelay: "0.28s" }} />
            <rect x="46" y="-22" width="8" height="44" fill="var(--accent-color)" className="kh-vector-bar" style={{ animationDelay: "0.5s" }} />
            {/* Timeline anchor line */}
            <line x1="-54" y1="28" x2="54" y2="28" stroke="var(--bento-text)" strokeWidth="1.5" opacity="0.5" />
          </g>

          {/* ==========================================================
              STAGE 04: DISCOVER — Curator Radar & Showcase Links
             ========================================================== */}
          <g transform="translate(784, 122)" aria-hidden="true">
            <circle cx="0" cy="0" r="56" fill="none" stroke="var(--accent-signal)" strokeWidth="1.2" className="kh-vector-radar" />
            <circle cx="0" cy="0" r="56" fill="none" stroke="var(--bento-border)" strokeWidth="1.5" />
            <circle cx="0" cy="0" r="36" fill="none" stroke="var(--bento-subtle)" strokeOpacity="0.6" strokeWidth="1.4" strokeDasharray="4 5" className="kh-vector-spin-slow" />
            <circle cx="0" cy="0" r="16" fill="var(--bento-elevated)" stroke="var(--accent-signal)" strokeWidth="2" />

            <line x1="0" y1="0" x2="-42" y2="-36" stroke="var(--bento-text)" strokeWidth="1.2" opacity="0.55" />
            <line x1="0" y1="0" x2="44" y2="-30" stroke="var(--bento-text)" strokeWidth="1.2" opacity="0.55" />
            <line x1="0" y1="0" x2="40" y2="38" stroke="var(--bento-text)" strokeWidth="1.2" opacity="0.55" />
            <line x1="0" y1="0" x2="-40" y2="34" stroke="var(--bento-text)" strokeWidth="1.2" opacity="0.55" />

            <circle cx="0" cy="0" r="5" fill="var(--accent-color)" className="kh-vector-node-glow" />
            <circle cx="-42" cy="-36" r="5" fill="var(--bento-text)" />
            <circle cx="44" cy="-30" r="5" fill="var(--bento-text)" />
            <circle cx="40" cy="38" r="5" fill="var(--accent-color)" className="kh-vector-node-glow" style={{ animationDelay: "0.7s" }} />
            <circle cx="-40" cy="34" r="4" fill="var(--bento-muted)" />
          </g>

          {/* ==========================================================
              STAGE 05: GROW — Rising Fan Momentum & Connected Roster
             ========================================================== */}
          <g transform="translate(1008, 128)" aria-hidden="true">
            <rect x="-56" y="14" width="16" height="28" fill="var(--bento-border)" />
            <rect x="-32" y="2" width="16" height="40" fill="var(--bento-subtle)" fillOpacity="0.45" />
            <rect x="-8" y="-12" width="16" height="54" fill="var(--bento-subtle)" />
            <rect x="16" y="-28" width="16" height="70" fill="var(--bento-text)" />
            <rect x="40" y="-44" width="16" height="86" fill="var(--accent-color)" />
            <polyline
              points="-48,4 -24,-10 0,-24 24,-40 48,-56"
              fill="none"
              stroke="var(--bento-text)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="48" cy="-56" r="4.5" fill="var(--accent-color)" stroke="var(--bento-text)" strokeWidth="1.5" />
          </g>

          {/* ==========================================================
              CALIBRATED BOTTOM PIPELINE RAIL (01 -> 05)
             ========================================================== */}
          <line x1="92" y1="264" x2="1028" y2="264" stroke="var(--bento-border)" strokeWidth="2" />
          <line x1="92" y1="264" x2="1028" y2="264" stroke="var(--bento-text)" strokeWidth="1.2" opacity="0.25" />
          <circle cx="112" cy="264" r="4.5" fill="var(--accent-color)" className="kh-vector-travel-wide" />

          {[
            { x: 112, code: "01 RELEASE", sub: "Masters & Metadata", accent: true },
            { x: 336, code: "02 CREATE", sub: "Cover Art & EPK", accent: false },
            { x: 560, code: "03 PROMOTE", sub: "Cadence & Hooks", accent: false },
            { x: 784, code: "04 DISCOVER", sub: "Curators & Links", accent: false },
            { x: 1008, code: "05 GROW", sub: "Direct Audience", accent: true },
          ].map((node) => (
            <g key={node.code}>
              <circle
                cx={node.x}
                cy="264"
                r={node.accent ? 6.5 : 5.5}
                fill={node.accent ? "var(--accent-color)" : "var(--bento-elevated)"}
                stroke={node.accent ? "var(--accent-color)" : "var(--bento-text)"}
                strokeWidth="1.8"
              />
              <text
                x={node.x}
                y="290"
                textAnchor="middle"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize="13"
                fontWeight="700"
                letterSpacing="1.6"
                fill={node.accent ? "var(--bento-text)" : "var(--bento-muted)"}
              >
                {node.code}
              </text>
              <text
                x={node.x}
                y="309"
                textAnchor="middle"
                fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
                fontSize="11.5"
                fontWeight="500"
                fill="var(--bento-subtle)"
              >
                {node.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </figure>
  );
};
