import React from "react";

export type PageVectorKind =
  | "artists"
  | "businesses"
  | "workflow"
  | "portfolio"
  | "resources"
  | "journal"
  | "contact"
  | "about"
  | "vision"
  | "story"
  | "faq"
  | "help"
  | "docs"
  | "privacy"
  | "terms"
  | "security"
  | "forum"
  | "trending";

interface PageVectorHeroProps {
  kind: PageVectorKind;
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  actions?: React.ReactNode;
  rightSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
}

const KIND_OS_PATH: Record<PageVectorKind, string> = {
  artists: "keedohub.os / artist-release",
  businesses: "keedohub.os / artist-creative",
  workflow: "keedohub.os / studio-pipeline",
  portfolio: "keedohub.os / approved-archive",
  resources: "keedohub.os / resource-vault",
  journal: "keedohub.os / kh-culture",
  trending: "keedohub.os / velocity-radar",
  forum: "keedohub.os / playbooks",
  about: "keedohub.os / system-overview",
  vision: "keedohub.os / north-star",
  story: "keedohub.os / origin-lagos",
  contact: "keedohub.os / direct-dispatch",
  help: "keedohub.os / support-desk",
  faq: "keedohub.os / knowledge-base",
  docs: "keedohub.os / architecture-docs",
  privacy: "keedohub.os / privacy-guard",
  terms: "keedohub.os / ip-ownership",
  security: "keedohub.os / vault-security",
};

export const VectorArtwork: React.FC<{ kind: PageVectorKind; className?: string }> = ({
  kind,
  className = "mx-auto block w-full max-w-[270px] sm:max-w-[310px] h-auto select-none pointer-events-none",
}) => {
  const accent = "var(--accent-color)";
  const accentPill = "var(--accent-pill-text)";

  const renderScene = () => {
    switch (kind) {
      case "artists":
        return (
          <g>
            {/* Transparent Studio Stage & Acoustic Grid */}
            <rect
              x="30"
              y="14"
              width="280"
              height="140"
              rx="12"
              fill="transparent"
              stroke="var(--bento-border)"
              strokeWidth="1.4"
            />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />
            <circle cx="51" cy="25" r="2.2" fill="var(--bento-subtle)" fillOpacity="0.45" />
            <rect x="242" y="21" width="54" height="8" rx="4" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.5" strokeWidth="0.8" />
            <line x1="30" y1="126" x2="310" y2="126" stroke="var(--bento-border)" strokeWidth="0.85" strokeDasharray="3 3" />

            {/* Left EQ Vocal Levels */}
            <rect x="46" y="72" width="5" height="38" rx="2.5" fill={accent} className="kh-vec-layer-pulse" />
            <rect x="56" y="54" width="5" height="56" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.4" />
            <rect
              x="66"
              y="62"
              width="5"
              height="48"
              rx="2.5"
              fill="var(--bento-text)"
              fillOpacity="0.72"
              className="kh-vec-layer-pulse"
              style={{ animationDelay: "0.4s" }}
            />
            <rect x="76" y="80" width="5" height="30" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.32" />

            {/* Center Artist & Condenser / Handheld Studio Mic */}
            <circle cx="144" cy="62" r="12" fill="transparent" stroke="var(--bento-text)" strokeWidth="1.5" />
            <path d="M131 62 C131 51 157 51 157 62" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
            <rect x="128" y="59" width="4" height="10" rx="2" fill={accent} />
            <rect x="156" y="59" width="4" height="10" rx="2" fill={accent} />
            <path
              d="M120 126 C120 96 129 86 144 86 C159 86 168 96 168 126"
              fill="transparent"
              stroke="var(--bento-border)"
              strokeWidth="1.5"
            />
            <path
              d="M161 98 L180 86 L187 70"
              stroke="var(--bento-text)"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect
              x="183"
              y="55"
              width="10"
              height="16"
              rx="5"
              transform="rotate(24 183 55)"
              fill="transparent"
              stroke={accent}
              strokeWidth="1.6"
            />
            <path d="M202 54 C209 59 209 69 202 74" stroke={accent} strokeWidth="1.5" strokeLinecap="round" className="kh-vec-layer-pulse" />
            <path
              d="M210 48 C220 56 220 72 210 80"
              stroke="var(--bento-text)"
              strokeOpacity="0.65"
              strokeWidth="1.3"
              strokeLinecap="round"
              className="kh-vec-layer-pulse"
              style={{ animationDelay: "0.35s" }}
            />

            {/* Right 3000px Master Cover Frame + Spinning Vinyl Orbit */}
            <rect x="234" y="48" width="60" height="60" rx="7" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <g className="kh-vec-orbit">
              <circle cx="264" cy="78" r="20" stroke="var(--bento-text)" strokeOpacity="0.72" strokeWidth="1.3" strokeDasharray="14 6" />
              <circle cx="284" cy="78" r="2.5" fill={accent} />
            </g>
            <circle cx="264" cy="78" r="5" fill={accent} />

            {/* Master Transport Scrubber */}
            <path d="M46 139 H294" stroke="var(--bento-border)" strokeWidth="1.5" strokeLinecap="round" />
            <g className="kh-vec-playhead">
              <rect x="64" y="137.5" width="38" height="3" rx="1.5" fill={accent} />
              <circle cx="102" cy="139" r="2.6" fill="var(--bento-text)" />
            </g>
          </g>
        );

      case "businesses":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />
            <circle cx="51" cy="25" r="2.2" fill="var(--bento-subtle)" fillOpacity="0.45" />
            <rect x="118" y="22" width="104" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.24" />

            {/* Left Brand Grid + Monogram Orbit */}
            <rect x="44" y="48" width="110" height="92" rx="7" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.2" />
            <line x1="99" y1="48" x2="99" y2="140" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
            <line x1="44" y1="94" x2="154" y2="94" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
            <rect x="54" y="57" width="35" height="28" rx="4" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.2" className="kh-vec-layer-pulse" />
            <text x="71.5" y="76" textAnchor="middle" fill="var(--bento-text)" fontSize="13" fontWeight="700" fontFamily="var(--font-heading)">
              Aa
            </text>
            <rect x="108" y="57" width="35" height="28" rx="4" fill="transparent" stroke="var(--bento-text)" strokeOpacity="0.55" strokeWidth="1" />
            <circle cx="125.5" cy="71" r="8" stroke={accent} strokeWidth="1.1" className="kh-vec-orbit" strokeDasharray="10 4" />
            <rect x="54" y="104" width="84" height="5" rx="2.5" fill="var(--bento-text)" fillOpacity="0.78" />
            <rect x="54" y="115" width="60" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.45" />
            <rect x="54" y="124" width="42" height="3.5" rx="1.75" fill={accent} fillOpacity="0.65" />

            {/* Right Token Row + Campaign Trajectory Curve */}
            <rect x="168" y="48" width="126" height="36" rx="7" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <rect x="178" y="58" width="15" height="15" rx="3.5" fill={accent} />
            <rect x="199" y="58" width="15" height="15" rx="3.5" fill="var(--bento-text)" fillOpacity="0.85" />
            <rect x="220" y="58" width="15" height="15" rx="3.5" fill="transparent" stroke={accentPill} strokeWidth="1.1" />
            <rect x="243" y="62.5" width="40" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.45" />

            <rect x="168" y="92" width="126" height="48" rx="7" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <path d="M180 128 C202 106 226 112 246 122 C260 128 270 106 282 103" stroke={accent} strokeWidth="1.9" strokeLinecap="round" className="kh-vec-draw" />
            <circle cx="282" cy="103" r="2.6" fill={accent} />
          </g>
        );

      case "workflow":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />
            <circle cx="51" cy="25" r="2.2" fill="var(--bento-subtle)" fillOpacity="0.45" />

            <path d="M68 82 H272" stroke="var(--bento-border)" strokeWidth="1.3" strokeDasharray="4 4" />
            <path
              d="M68 82 C104 48, 146 48, 170 82 C194 116, 236 116, 272 82"
              stroke={accent}
              strokeWidth="1.9"
              strokeLinecap="round"
              className="kh-vec-draw"
            />

            {[
              { x: 50, active: true },
              { x: 118, active: false },
              { x: 186, active: true },
              { x: 254, active: false },
            ].map((node, i) => (
              <g key={i}>
                <rect
                  x={node.x}
                  y="64"
                  width="36"
                  height="36"
                  rx="9"
                  fill="transparent"
                  stroke={node.active ? accent : "var(--bento-border)"}
                  strokeWidth="1.4"
                  className={node.active ? "kh-vec-layer-pulse" : undefined}
                />
                <circle
                  cx={node.x + 18}
                  cy="82"
                  r="5"
                  fill={node.active ? accent : "var(--bento-text)"}
                  fillOpacity={node.active ? 1 : 0.65}
                />
              </g>
            ))}

            <line x1="56" y1="132" x2="284" y2="132" stroke="var(--bento-border)" strokeWidth="1.8" strokeLinecap="round" />
            <g className="kh-vec-playhead">
              <rect x="64" y="130.5" width="38" height="3" rx="1.5" fill={accent} />
              <circle cx="102" cy="132" r="3" fill="var(--bento-text)" />
            </g>
          </g>
        );

      case "portfolio":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />
            <rect x="234" y="21" width="60" height="8" rx="4" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.5" strokeWidth="0.8" />

            {/* Left Golden-Ratio Specimen Canvas */}
            <rect x="48" y="48" width="118" height="92" rx="8" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.2" />
            <line x1="107" y1="48" x2="107" y2="140" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
            <line x1="48" y1="94" x2="166" y2="94" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
            <g className="kh-vec-orbit">
              <circle cx="107" cy="94" r="23" stroke="var(--bento-text)" strokeOpacity="0.72" strokeWidth="1.2" strokeDasharray="16 6" />
              <circle cx="130" cy="94" r="2.5" fill={accent} />
            </g>
            <circle cx="107" cy="94" r="6" fill={accent} />

            {/* Right Approved Case Cards */}
            <rect x="180" y="48" width="112" height="42" rx="7" fill="transparent" stroke={accent} strokeOpacity="0.72" strokeWidth="1.2" className="kh-vec-layer-pulse" />
            <rect x="192" y="59" width="54" height="5" rx="2.5" fill="var(--bento-text)" fillOpacity="0.85" />
            <rect x="192" y="70" width="76" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.45" />

            <rect x="180" y="98" width="112" height="42" rx="7" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <path d="M194 128 L218 112 L240 122 L274 106" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="kh-vec-draw" />
          </g>
        );

      case "resources":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />

            {/* Playbook Vault Stack */}
            <rect x="48" y="48" width="154" height="24" rx="6" fill="transparent" stroke={accent} strokeOpacity="0.8" strokeWidth="1.3" className="kh-vec-layer-pulse" />
            <rect x="60" y="57.5" width="76" height="5" rx="2.5" fill="var(--bento-text)" fillOpacity="0.88" />
            <circle cx="186" cy="60" r="3.2" fill={accent} />

            <rect x="48" y="80" width="154" height="24" rx="6" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <rect x="60" y="89.5" width="96" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.6" />

            <rect x="48" y="112" width="154" height="24" rx="6" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <rect x="60" y="121.5" width="68" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.45" />

            {/* Orbital Vault Download Ring */}
            <circle cx="254" cy="92" r="28" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.2" strokeDasharray="6 4" className="kh-vec-orbit" />
            <circle cx="254" cy="92" r="18" fill={accent} fillOpacity="0.12" stroke={accent} strokeOpacity="0.55" strokeWidth="1" />
            <path d="M254 80 V102 M245 94 L254 103 L263 94" stroke={accent} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case "journal":
      case "trending":
      case "forum":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <rect x="44" y="21" width="9" height="9" rx="2" fill={accent} />
            <rect x="60" y="22.5" width="84" height="6" rx="3" fill="var(--bento-text)" fillOpacity="0.82" />
            <rect x="248" y="22" width="46" height="6" rx="3" fill={accent} fillOpacity="0.68" />

            {/* Editorial Headline & Columns */}
            <rect x="46" y="50" width="124" height="10" rx="3" fill="var(--bento-text)" fillOpacity="0.9" className="kh-vec-layer-pulse" />
            <rect x="46" y="68" width="108" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.55" />
            <rect x="46" y="80" width="116" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.4" />
            <rect x="46" y="92" width="92" height="5" rx="2.5" fill="var(--bento-muted)" fillOpacity="0.3" />
            <path d="M46 118 H172" stroke={accent} strokeWidth="1.9" strokeLinecap="round" className="kh-vec-draw" />
            <rect x="46" y="128" width="52" height="4" rx="2" fill="var(--bento-subtle)" fillOpacity="0.55" />

            {/* Radar Telemetry Node */}
            <rect x="190" y="48" width="102" height="90" rx="8" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
            <circle cx="241" cy="93" r="28" stroke="var(--bento-border)" strokeWidth="1" strokeDasharray="5 5" className="kh-vec-orbit" />
            <circle cx="241" cy="93" r="15" stroke={accent} strokeWidth="1.4" />
            <circle cx="241" cy="93" r="4.5" fill={accent} />
            {kind === "trending" && (
              <path d="M202 126 L222 108 L238 114 L268 78" stroke={accent} strokeWidth="1.7" strokeLinecap="round" className="kh-vec-draw" />
            )}
          </g>
        );

      case "contact":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <circle cx="170" cy="84" r="48" stroke="var(--bento-border)" strokeWidth="1" strokeDasharray="6 6" className="kh-vec-orbit" />
            <rect x="108" y="48" width="124" height="72" rx="10" fill="transparent" stroke={accent} strokeWidth="1.6" className="kh-vec-layer-pulse" />
            <path d="M113 55 L170 92 L227 55" stroke="var(--bento-text)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="kh-vec-draw" />
            <circle cx="170" cy="36" r="3" fill={accent} />
            <line x1="56" y1="84" x2="94" y2="84" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1.1" />
            <line x1="246" y1="84" x2="284" y2="84" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1.1" />
          </g>
        );

      case "faq":
      case "help":
      case "docs":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />
            <line x1="170" y1="36" x2="170" y2="154" stroke="var(--bento-border)" strokeWidth="1" strokeDasharray="3 3" />

            {/* Left Index Tree */}
            <rect x="48" y="50" width="104" height="14" rx="4" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="1.2" className="kh-vec-layer-pulse" />
            <rect x="58" y="55" width="58" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.88" />
            <rect x="48" y="74" width="104" height="11" rx="3.5" fill="var(--bento-muted)" fillOpacity="0.28" />
            <rect x="48" y="94" width="84" height="11" rx="3.5" fill="var(--bento-muted)" fillOpacity="0.2" />
            <rect x="48" y="114" width="94" height="11" rx="3.5" fill="var(--bento-muted)" fillOpacity="0.16" />

            {/* Right Lens / Schema Graph */}
            <circle cx="236" cy="84" r="26" stroke="var(--bento-border)" strokeWidth="1.2" strokeDasharray="5 4" className="kh-vec-orbit" />
            <circle cx="236" cy="84" r="15" stroke={accent} strokeWidth="1.7" />
            <line x1="247" y1="95" x2="265" y2="113" stroke={accent} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M192 132 H282" stroke="var(--bento-border)" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        );

      case "privacy":
      case "terms":
      case "security":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <circle cx="170" cy="84" r="48" stroke="var(--bento-border)" strokeWidth="1" strokeDasharray="6 5" className="kh-vec-orbit" />
            <path
              d="M170 38 L208 53 V84 C208 108 191 124 170 133 C149 124 132 108 132 84 V53 Z"
              fill="transparent"
              stroke={accent}
              strokeWidth="1.8"
              strokeLinejoin="round"
              className="kh-vec-layer-pulse"
            />
            <rect x="160" y="78" width="20" height="16" rx="4" fill="transparent" stroke="var(--bento-text)" strokeWidth="1.5" />
            <path d="M164 78 V72 C164 68.5 176 68.5 176 72 V78" stroke="var(--bento-text)" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="170" cy="86" r="2.3" fill={accent} />
            <line x1="56" y1="84" x2="104" y2="84" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1.1" />
            <line x1="236" y1="84" x2="284" y2="84" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1.1" />
          </g>
        );

      case "story":
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="30" y1="36" x2="310" y2="36" stroke="var(--bento-border)" strokeWidth="0.9" />
            <circle cx="43" cy="25" r="2.2" fill={accent} />
            {/* Lagos -> Global Trajectory Arc */}
            <circle cx="72" cy="112" r="7" stroke={accent} strokeWidth="1.5" fill="transparent" />
            <circle cx="72" cy="112" r="2.5" fill={accent} />
            <circle cx="170" cy="76" r="6" stroke="var(--bento-text)" strokeWidth="1.3" fill="transparent" />
            <circle cx="268" cy="60" r="8" stroke={accent} strokeWidth="1.4" strokeDasharray="5 3" className="kh-vec-orbit" />
            <circle cx="268" cy="60" r="3" fill={accent} />
            <path d="M72 112 C110 66 138 92 170 76 C202 60 232 82 268 60" stroke={accent} strokeWidth="1.9" strokeLinecap="round" className="kh-vec-draw" />
            <line x1="54" y1="134" x2="286" y2="134" stroke="var(--bento-border)" strokeWidth="1.2" strokeDasharray="3 3" />
          </g>
        );

      default:
        return (
          <g>
            <rect x="30" y="14" width="280" height="140" rx="12" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.4" />
            <line x1="170" y1="22" x2="170" y2="146" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.9" />
            <line x1="44" y1="84" x2="296" y2="84" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.9" />
            <g className="kh-vec-orbit">
              <circle cx="170" cy="84" r="34" stroke="var(--bento-text)" strokeOpacity="0.7" strokeWidth="1.3" strokeDasharray="20 7" />
              <circle cx="204" cy="84" r="3" fill={accent} />
            </g>
            <circle cx="170" cy="84" r="8" fill={accent} />
            <path d="M74 116 C106 70, 142 70, 170 84 C198 98, 234 98, 266 52" stroke={accent} strokeWidth="1.8" strokeLinecap="round" className="kh-vec-draw" />
          </g>
        );
    }
  };

  return (
    <svg
      role="img"
      aria-label={`${kind} animated vector schematic`}
      viewBox="0 0 340 168"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path d="M12 10 H24 M12 10 V22" stroke="var(--bento-subtle)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M328 10 H316 M328 10 V22" stroke="var(--bento-subtle)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M12 158 H24 M12 158 V146" stroke="var(--bento-subtle)" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M328 158 H316 M328 158 V146" stroke="var(--bento-subtle)" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
      {renderScene()}
    </svg>
  );
};

interface PageTitleBarProps {
  kicker: string;
  title: React.ReactNode;
  description: string;
  actions?: React.ReactNode;
  rightSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
}

/**
 * Clean, lightweight editorial header for inner pages (no heavy hero card box).
 * Keeps the homepage hero unique while giving every footer & utility page clear hierarchy.
 */
export const PageTitleBar: React.FC<PageTitleBarProps> = ({
  kicker,
  title,
  description,
  actions,
  rightSlot,
  footerSlot,
}) => {
  return (
    <header className="border-b border-[var(--bento-border)] pb-5 sm:pb-6 space-y-4 text-left">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-mono font-semibold text-[var(--accent-pill-text)]">
            {kicker}
          </div>
          <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.12] [text-wrap:balance]">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed max-w-2xl">
            {description}
          </p>
        </div>

        {(actions || rightSlot) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
            {rightSlot}
          </div>
        )}
      </div>

      {footerSlot}
    </header>
  );
};

export const PageVectorHero: React.FC<PageVectorHeroProps> = ({
  kind,
  eyebrow,
  title,
  description,
  actions,
  rightSlot,
  footerSlot,
}) => {
  return (
    <section className="workspace-os-stage relative overflow-hidden">
      {/* Subtle Architectural Blueprint Grid */}
      <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-10" />

      {/* Compact OS Window Titlebar */}
      <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[var(--bento-border)] px-4 sm:px-6 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-theme-accent shrink-0" aria-hidden="true" />
          <span className="font-mono text-[10px] sm:text-[11px] font-semibold tracking-wider text-[var(--bento-muted)] truncate">
            {KIND_OS_PATH[kind]}
          </span>
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold truncate">
          {eyebrow}
        </div>
      </div>

      {/* Compact Split Header + Direct Transparent Vector */}
      <div className="relative z-10 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-2.5 text-left">
            <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.12] [text-wrap:balance]">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              {description}
            </p>

            {(actions || rightSlot) && (
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                {actions}
                {rightSlot}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 flex items-center justify-center">
            <VectorArtwork kind={kind} />
          </div>
        </div>

        {footerSlot}
      </div>
    </section>
  );
};

export default PageVectorHero;
