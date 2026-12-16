import React from "react";

export type WorkspaceVectorVariant =
  | "artist-os"
  | "brand-os"
  | "admin-os"
  | "brand-room-os"
  | "creative-dept"
  | "my-work"
  | "documents";

interface WorkspaceVectorSceneProps {
  variant: WorkspaceVectorVariant;
  accentHex?: string;
  secondaryHex?: string;
  className?: string;
}

export const WorkspaceVectorScene: React.FC<WorkspaceVectorSceneProps> = ({
  variant,
  accentHex,
  secondaryHex,
  className = "",
}) => {
  const accent = accentHex || "var(--accent-color)";
  const accentSecondary = secondaryHex || "var(--accent-pill-text)";

  if (variant === "artist-os") {
    return (
      <svg
        role="img"
        aria-label="Artist Release OS vector workstation"
        viewBox="0 0 420 228"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`kh-workspace-vector kh-vector-artist-os w-full h-auto select-none pointer-events-none ${className}`}
      >
        {/* Corner registration marks */}
        <path
          d="M12 14 H24 M12 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 14 H396 M408 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M12 214 H24 M12 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 214 H396 M408 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Transparent Outer OS Window Frame */}
        <rect
          x="26"
          y="16"
          width="368"
          height="196"
          rx="14"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.5"
        />
        {/* OS Window Titlebar Line & Controls */}
        <line x1="26" y1="38" x2="394" y2="38" stroke="var(--bento-border)" strokeWidth="1" />
        <circle cx="40" cy="27" r="2.4" fill={accent} />
        <circle cx="49" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.5" />
        <circle cx="58" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.32" />
        <rect
          x="156"
          y="24"
          width="108"
          height="6"
          rx="3"
          fill="var(--bento-muted)"
          fillOpacity="0.2"
        />
        <rect
          x="346"
          y="23"
          width="34"
          height="8"
          rx="4"
          fill="transparent"
          stroke={accent}
          strokeOpacity="0.65"
          strokeWidth="1"
        />

        {/* Left Master Cover 3000px Frame & Vinyl Disc Orbit */}
        <rect
          x="42"
          y="54"
          width="116"
          height="116"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.2"
        />
        {/* Crop Guides */}
        <line
          x1="100"
          y1="54"
          x2="100"
          y2="170"
          stroke="var(--bento-border)"
          strokeDasharray="3 3"
          strokeWidth="0.8"
        />
        <line
          x1="42"
          y1="112"
          x2="158"
          y2="112"
          stroke="var(--bento-border)"
          strokeDasharray="3 3"
          strokeWidth="0.8"
        />
        {/* Vinyl Outer Ring */}
        <circle
          cx="100"
          cy="112"
          r="38"
          stroke="var(--bento-text)"
          strokeOpacity="0.4"
          strokeWidth="1.1"
        />
        {/* Rotating Orbital Groove */}
        <g className="kh-vec-orbit">
          <circle
            cx="100"
            cy="112"
            r="26"
            stroke="var(--bento-text)"
            strokeOpacity="0.82"
            strokeWidth="1.4"
            strokeDasharray="24 7"
          />
          <circle cx="126" cy="112" r="2.8" fill={accent} />
          <circle cx="74" cy="112" r="1.8" fill={accentSecondary} fillOpacity="0.8" />
        </g>
        <circle cx="100" cy="112" r="11" stroke={accent} strokeWidth="1.2" fill="transparent" />
        <circle cx="100" cy="112" r="3.5" fill={accent} />

        {/* Cover Lock Badge Line under Artboard */}
        <rect
          x="42"
          y="180"
          width="66"
          height="14"
          rx="4"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="0.9"
        />
        <rect x="48" y="185" width="38" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.7" />
        <rect
          x="116"
          y="180"
          width="42"
          height="14"
          rx="4"
          fill={accent}
          fillOpacity="0.14"
          stroke={accent}
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />
        <rect x="123" y="185" width="28" height="4" rx="2" fill={accent} fillOpacity="0.9" />

        {/* Center/Right Sonic Release Timeline & Waveform Console */}
        <line x1="174" y1="38" x2="174" y2="212" stroke="var(--bento-border)" strokeWidth="1" />

        {/* Track Identity Lines */}
        <rect x="190" y="54" width="94" height="6" rx="3" fill="var(--bento-text)" fillOpacity="0.8" />
        <rect x="190" y="65" width="60" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.45" />

        {/* 3 Release Pipeline Nodes */}
        <circle cx="314" cy="60" r="6" fill="transparent" stroke={accent} strokeWidth="1.3" />
        <circle cx="314" cy="60" r="2.2" fill={accent} />
        <line x1="320" y1="60" x2="338" y2="60" stroke="var(--bento-border)" strokeWidth="1.2" />
        <circle cx="344" cy="60" r="6" fill="transparent" stroke="var(--bento-text)" strokeOpacity="0.55" strokeWidth="1.1" />
        <line x1="350" y1="60" x2="368" y2="60" stroke="var(--bento-border)" strokeDasharray="2 2" strokeWidth="1.1" />
        <circle cx="374" cy="60" r="6" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />

        {/* Animated Waveform & Sonic Bezier Canvas */}
        <rect
          x="190"
          y="82"
          width="190"
          height="74"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.1"
        />
        {/* EQ Spectrum Vertical Vector Bars */}
        <line x1="204" y1="126" x2="204" y2="112" stroke="var(--bento-muted)" strokeWidth="2.4" strokeLinecap="round" className="kh-vec-layer-pulse" />
        <line x1="214" y1="134" x2="214" y2="104" stroke="var(--bento-text)" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="224" y1="140" x2="224" y2="96" stroke={accent} strokeWidth="2.4" strokeLinecap="round" className="kh-vec-layer-pulse" />
        <line x1="234" y1="132" x2="234" y2="106" stroke="var(--bento-text)" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="244" y1="138" x2="244" y2="98" stroke="var(--bento-muted)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="254" y1="128" x2="254" y2="110" stroke="var(--bento-text)" strokeOpacity="0.75" strokeWidth="2.4" strokeLinecap="round" className="kh-vec-layer-pulse" />
        <line x1="264" y1="142" x2="264" y2="94" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
        <line x1="274" y1="132" x2="274" y2="106" stroke="var(--bento-muted)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="284" y1="136" x2="284" y2="100" stroke="var(--bento-text)" strokeOpacity="0.65" strokeWidth="2.4" strokeLinecap="round" className="kh-vec-layer-pulse" />
        <line x1="294" y1="128" x2="294" y2="108" stroke="var(--bento-muted)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="304" y1="140" x2="304" y2="96" stroke="var(--bento-text)" strokeOpacity="0.8" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="314" y1="131" x2="314" y2="107" stroke={accent} strokeWidth="2.4" strokeLinecap="round" className="kh-vec-layer-pulse" />
        <line x1="324" y1="135" x2="324" y2="103" stroke="var(--bento-muted)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="334" y1="127" x2="334" y2="111" stroke="var(--bento-text)" strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="344" y1="139" x2="344" y2="97" stroke="var(--bento-text)" strokeOpacity="0.8" strokeWidth="2.4" strokeLinecap="round" className="kh-vec-layer-pulse" />
        <line x1="354" y1="130" x2="354" y2="108" stroke="var(--bento-muted)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="364" y1="125" x2="364" y2="113" stroke="var(--bento-muted)" strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />

        {/* Dynamic Release Trajectory Bezier */}
        <path
          d="M196 140 C222 108, 250 132, 278 102 C302 78, 336 122, 372 92"
          stroke={accent}
          strokeWidth="1.9"
          strokeLinecap="round"
          className="kh-vec-draw"
        />

        {/* Animated Timeline Playhead */}
        <g className="kh-vec-playhead">
          <line x1="210" y1="84" x2="210" y2="154" stroke={accent} strokeWidth="1.3" />
          <circle cx="210" cy="84" r="2.8" fill={accent} />
        </g>

        {/* Bottom Rollout Track Channels */}
        <rect
          x="190"
          y="168"
          width="190"
          height="28"
          rx="6"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="0.9"
        />
        <line x1="202" y1="178" x2="368" y2="178" stroke="var(--bento-border)" strokeWidth="1" />
        <rect x="202" y="176" width="52" height="4" rx="2" fill={accent} fillOpacity="0.85" />
        <rect x="262" y="176" width="44" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.5" />
        <rect x="314" y="176" width="38" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.3" />
        <rect x="202" y="186" width="84" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.35" />
        <rect x="296" y="186" width="48" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.25" />
      </svg>
    );
  }

  if (variant === "brand-os") {
    return (
      <svg
        role="img"
        aria-label="Brand Creative OS vector system"
        viewBox="0 0 420 228"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`kh-workspace-vector kh-vector-brand-os w-full h-auto select-none pointer-events-none ${className}`}
      >
        {/* Corner precision alignment ticks */}
        <path
          d="M12 14 H24 M12 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 14 H396 M408 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M12 214 H24 M12 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 214 H396 M408 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Transparent Outer OS Window Frame */}
        <rect
          x="26"
          y="16"
          width="368"
          height="196"
          rx="14"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.5"
        />
        <line x1="26" y1="38" x2="394" y2="38" stroke="var(--bento-border)" strokeWidth="1" />
        <circle cx="40" cy="27" r="2.4" fill={accent} />
        <circle cx="49" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.5" />
        <circle cx="58" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.32" />
        <rect x="148" y="24" width="124" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.2" />

        {/* Left Column: Brand DNA Token & Typography Specimen */}
        <line x1="154" y1="38" x2="154" y2="212" stroke="var(--bento-border)" strokeWidth="1" />
        {/* Modular Monogram Frame with Rotating Compass Orbit */}
        <rect
          x="42"
          y="52"
          width="96"
          height="78"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.1"
        />
        <line x1="90" y1="52" x2="90" y2="130" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
        <line x1="42" y1="91" x2="138" y2="91" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
        <g className="kh-vec-orbit">
          <rect
            x="70"
            y="71"
            width="40"
            height="40"
            rx="10"
            transform="rotate(45 90 91)"
            fill="transparent"
            stroke="var(--bento-text)"
            strokeOpacity="0.55"
            strokeWidth="1.1"
          />
          <circle cx="90" cy="63" r="2.4" fill={accent} />
        </g>
        <text
          x="90"
          y="97"
          textAnchor="middle"
          fill="var(--bento-text)"
          fontSize="16"
          fontWeight="700"
          fontFamily="var(--font-heading)"
          opacity="0.9"
        >
          Aa
        </text>

        {/* DNA Color Token Row */}
        <rect x="42" y="142" width="20" height="20" rx="5" fill={accent} fillOpacity="0.88" />
        <rect
          x="67"
          y="142"
          width="20"
          height="20"
          rx="5"
          fill="transparent"
          stroke="var(--bento-text)"
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
        <rect
          x="92"
          y="142"
          width="20"
          height="20"
          rx="5"
          fill="transparent"
          stroke={accentSecondary}
          strokeOpacity="0.7"
          strokeWidth="1.1"
        />
        <rect
          x="117"
          y="142"
          width="21"
          height="20"
          rx="5"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.1"
        />

        {/* Typography Spec Lines */}
        <rect x="42" y="174" width="76" height="5" rx="2.5" fill="var(--bento-text)" fillOpacity="0.75" />
        <rect x="42" y="185" width="94" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
        <rect x="42" y="194" width="60" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.3" />

        {/* Right Stage: Multi-Surface Campaign Grid & Growth Trajectory */}
        {/* Top Deck Artboard */}
        <rect
          x="170"
          y="52"
          width="134"
          height="84"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.2"
        />
        <line x1="170" y1="70" x2="304" y2="70" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="180" y="59" width="46" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.7" />
        <rect x="276" y="58" width="18" height="6" rx="3" fill={accent} fillOpacity="0.75" />

        {/* Campaign Trajectory Curve inside Artboard */}
        <path
          d="M182 122 C204 114, 218 88, 240 94 C260 99, 272 78, 294 76"
          stroke={accent}
          strokeWidth="2"
          strokeLinecap="round"
          className="kh-vec-draw"
        />
        <circle cx="182" cy="122" r="2.2" fill="var(--bento-text)" />
        <circle cx="240" cy="94" r="2.2" fill="var(--bento-text)" />
        <circle cx="294" cy="76" r="2.6" fill={accent} />

        {/* Vertical Mobile Social Card Overlay Wireframe */}
        <rect
          x="316"
          y="52"
          width="64"
          height="104"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.2"
        />
        <rect
          x="324"
          y="62"
          width="48"
          height="42"
          rx="4"
          fill="transparent"
          stroke="var(--bento-text)"
          strokeOpacity="0.45"
          strokeWidth="0.9"
        />
        <circle cx="348" cy="83" r="10" stroke={accent} strokeWidth="1.1" className="kh-vec-layer-pulse" />
        <rect x="324" y="114" width="38" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.75" />
        <rect x="324" y="123" width="46" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
        <rect x="324" y="138" width="48" height="9" rx="3.5" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.55" strokeWidth="0.8" />

        {/* Bottom Executive Document / Campaign Timeline Strip */}
        <rect
          x="170"
          y="148"
          width="134"
          height="48"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1"
        />
        <rect x="182" y="160" width="28" height="24" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <line x1="187" y1="167" x2="205" y2="167" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
        <line x1="187" y1="173" x2="205" y2="173" stroke="var(--bento-muted)" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="187" y1="178" x2="199" y2="178" stroke="var(--bento-muted)" strokeWidth="1.1" strokeLinecap="round" />

        <rect x="220" y="162" width="68" height="4.5" rx="2.25" fill="var(--bento-text)" fillOpacity="0.75" />
        <rect x="220" y="172" width="52" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
        <rect x="220" y="181" width="72" height="3" rx="1.5" fill={accent} fillOpacity="0.45" className="kh-vec-layer-pulse" />

        {/* Animated Bottom Sync Scanline */}
        <g className="kh-vec-playhead">
          <rect x="172" y="198" width="24" height="2" rx="1" fill={accent} />
        </g>
        <line x1="316" y1="170" x2="380" y2="170" stroke="var(--bento-border)" strokeWidth="1" />
        <rect x="316" y="178" width="44" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.4" />
        <rect x="316" y="187" width="60" height="4" rx="2" fill={accent} fillOpacity="0.65" />
      </svg>
    );
  }

  if (variant === "admin-os") {
    return (
      <svg
        role="img"
        aria-label="Admin HQ operations vector console"
        viewBox="0 0 420 228"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`kh-workspace-vector kh-vector-admin-os w-full h-auto select-none pointer-events-none ${className}`}
      >
        {/* Corner precision alignment ticks */}
        <path
          d="M12 14 H24 M12 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 14 H396 M408 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M12 214 H24 M12 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 214 H396 M408 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Transparent Outer Admin OS Window Frame */}
        <rect
          x="26"
          y="16"
          width="368"
          height="196"
          rx="14"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.5"
        />
        <line x1="26" y1="38" x2="394" y2="38" stroke="var(--bento-border)" strokeWidth="1" />
        <circle cx="40" cy="27" r="2.4" fill={accent} />
        <circle cx="49" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.5" />
        <circle cx="58" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.32" />
        <rect x="148" y="24" width="124" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.2" />
        <rect
          x="342"
          y="23"
          width="38"
          height="8"
          rx="4"
          fill="transparent"
          stroke={accent}
          strokeOpacity="0.6"
          strokeWidth="1"
        />

        {/* Left Workspace Nodes (Artist DNA & Release Pipeline) */}
        <line x1="146" y1="38" x2="146" y2="212" stroke="var(--bento-border)" strokeWidth="1" />

        {/* Artist DNA Node */}
        <rect
          x="40"
          y="54"
          width="92"
          height="54"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.1"
        />
        <circle cx="58" cy="81" r="10" stroke={accent} strokeWidth="1.2" />
        <circle cx="58" cy="81" r="3" fill={accent} />
        <rect x="76" y="72" width="44" height="4.5" rx="2.25" fill="var(--bento-text)" fillOpacity="0.8" />
        <rect x="76" y="81" width="34" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
        <rect x="76" y="89" width="24" height="3" rx="1.5" fill={accent} fillOpacity="0.55" />

        {/* Release Pipeline Node */}
        <rect
          x="40"
          y="122"
          width="92"
          height="54"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.1"
        />
        <rect x="49" y="139" width="18" height="18" rx="4" stroke="var(--bento-text)" strokeOpacity="0.7" strokeWidth="1.1" />
        <rect x="54" y="144" width="8" height="8" rx="2" fill={accent} fillOpacity="0.85" />
        <rect x="76" y="140" width="44" height="4.5" rx="2.25" fill="var(--bento-text)" fillOpacity="0.8" />
        <rect x="76" y="149" width="38" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
        <rect x="76" y="157" width="28" height="3" rx="1.5" fill="var(--bento-text)" fillOpacity="0.35" />

        {/* Routing Conduits into Central Governance Hub */}
        <path
          d="M132 81 C154 81, 152 112, 174 112"
          stroke={accent}
          strokeWidth="1.6"
          strokeLinecap="round"
          className="kh-vec-draw"
        />
        <path
          d="M132 149 C154 149, 152 112, 174 112"
          stroke="var(--bento-text)"
          strokeOpacity="0.55"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeDasharray="4 3"
        />

        {/* Bottom Left Telemetry Channel Lines */}
        <rect x="40" y="188" width="92" height="10" rx="5" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="44" y="191" width="52" height="4" rx="2" fill={accent} fillOpacity="0.75" className="kh-vec-layer-pulse" />

        {/* Right Stage: Governance Orbit & Production Queue Matrix */}
        {/* Rotating Command Ring */}
        <circle cx="204" cy="112" r="28" stroke="var(--bento-border)" strokeWidth="1" />
        <g className="kh-vec-orbit">
          <circle
            cx="204"
            cy="112"
            r="21"
            stroke="var(--bento-text)"
            strokeOpacity="0.78"
            strokeWidth="1.3"
            strokeDasharray="16 6"
          />
          <circle cx="225" cy="112" r="2.6" fill={accent} />
          <circle cx="183" cy="112" r="1.8" fill={accentSecondary} fillOpacity="0.75" />
        </g>
        <circle cx="204" cy="112" r="7" stroke={accent} strokeWidth="1.3" fill="transparent" />
        <circle cx="204" cy="112" r="2.6" fill={accent} />

        {/* Production Stage Pipeline Box */}
        <rect
          x="246"
          y="54"
          width="134"
          height="96"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.1"
        />
        <line x1="246" y1="72" x2="380" y2="72" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="256" y="61" width="54" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.75" />
        <rect x="350" y="60" width="20" height="6" rx="3" fill={accent} fillOpacity="0.7" />

        {/* 3 Stacked Live Production Queue Tracks */}
        <rect x="256" y="82" width="114" height="14" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.8" />
        <rect x="262" y="87" width="44" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.7" />
        <rect x="328" y="87" width="36" height="4" rx="2" fill={accent} fillOpacity="0.85" className="kh-vec-layer-pulse" />

        <rect x="256" y="102" width="114" height="14" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.8" />
        <rect x="262" y="107" width="58" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.6" />
        <rect x="336" y="107" width="28" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.55" />

        <rect x="256" y="122" width="114" height="14" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.8" />
        <rect x="262" y="127" width="38" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.5" />
        <rect x="318" y="127" width="46" height="4" rx="2" fill={accent} fillOpacity="0.55" className="kh-vec-layer-pulse" />

        {/* Bottom Dispatch Bar & Moving Sync Playhead */}
        <rect
          x="174"
          y="164"
          width="206"
          height="34"
          rx="8"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1"
        />
        <path
          d="M188 184 C216 172, 244 192, 274 176 C304 166, 334 188, 366 174"
          stroke={accent}
          strokeWidth="1.8"
          strokeLinecap="round"
          className="kh-vec-draw"
        />
        <g className="kh-vec-playhead">
          <line x1="186" y1="166" x2="186" y2="196" stroke={accent} strokeWidth="1.2" />
          <circle cx="186" cy="166" r="2.4" fill={accent} />
        </g>
      </svg>
    );
  }

  if (variant === "brand-room-os") {
    return (
      <svg
        role="img"
        aria-label="Brand Room Creative Studio OS vector canvas"
        viewBox="0 0 420 228"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`kh-workspace-vector kh-vector-brand-room-os w-full h-auto select-none pointer-events-none ${className}`}
      >
        {/* Corner crop & registration marks */}
        <path
          d="M12 14 H24 M12 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 14 H396 M408 14 V26"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M12 214 H24 M12 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M408 214 H396 M408 214 V202"
          stroke="var(--bento-subtle)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Transparent Outer Studio OS Window Frame */}
        <rect
          x="26"
          y="16"
          width="368"
          height="196"
          rx="14"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.5"
        />
        <line x1="26" y1="38" x2="394" y2="38" stroke="var(--bento-border)" strokeWidth="1" />
        <circle cx="40" cy="27" r="2.4" fill={accent} />
        <circle cx="49" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.5" />
        <circle cx="58" cy="27" r="2.4" fill="var(--bento-subtle)" fillOpacity="0.32" />
        <rect x="136" y="24" width="148" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.2" />
        <rect
          x="338"
          y="23"
          width="42"
          height="8"
          rx="4"
          fill={accent}
          fillOpacity="0.14"
          stroke={accent}
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />

        {/* Left Layer Stack & Palette Dock */}
        <line x1="126" y1="38" x2="126" y2="212" stroke="var(--bento-border)" strokeWidth="1" />
        <rect x="38" y="50" width="76" height="14" rx="4" fill="transparent" stroke={accent} strokeOpacity="0.55" strokeWidth="1" />
        <rect x="44" y="55" width="44" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.82" />
        <rect x="38" y="70" width="76" height="13" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="44" y="74.5" width="52" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.48" className="kh-vec-layer-pulse" />
        <rect x="38" y="89" width="76" height="13" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="44" y="93.5" width="38" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.35" />
        <rect x="38" y="108" width="76" height="13" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="44" y="112.5" width="46" height="4" rx="2" fill={accent} fillOpacity="0.65" />

        {/* Swatch Grid + Export Chips */}
        <rect x="38" y="134" width="16" height="16" rx="4" fill={accent} fillOpacity="0.88" />
        <rect x="58" y="134" width="16" height="16" rx="4" fill="transparent" stroke="var(--bento-text)" strokeOpacity="0.65" strokeWidth="1.1" />
        <rect x="78" y="134" width="16" height="16" rx="4" fill="transparent" stroke={accentSecondary} strokeOpacity="0.7" strokeWidth="1.1" />
        <rect x="98" y="134" width="16" height="16" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
        <rect x="38" y="162" width="35" height="12" rx="4" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="79" y="162" width="35" height="12" rx="4" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.55" strokeWidth="0.9" />
        <rect x="38" y="182" width="76" height="14" rx="5" fill="transparent" stroke="var(--bento-border)" strokeWidth="0.9" />
        <rect x="44" y="187" width="42" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.6" />

        {/* Center Interactive Artboard Canvas */}
        <rect
          x="140"
          y="50"
          width="156"
          height="118"
          rx="9"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1.2"
        />
        {/* Golden-ratio architectural crosshair lines */}
        <line x1="218" y1="50" x2="218" y2="168" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
        <line x1="140" y1="109" x2="296" y2="109" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />

        {/* Rotating Focal Aperture Dial */}
        <circle cx="192" cy="96" r="28" stroke="var(--bento-border)" strokeWidth="1" />
        <g className="kh-vec-orbit">
          <circle
            cx="192"
            cy="96"
            r="20"
            stroke="var(--bento-text)"
            strokeOpacity="0.8"
            strokeWidth="1.35"
            strokeDasharray="18 6"
          />
          <circle cx="212" cy="96" r="2.6" fill={accent} />
          <circle cx="172" cy="96" r="1.8" fill={accentSecondary} fillOpacity="0.8" />
        </g>
        <circle cx="192" cy="96" r="6" stroke={accent} strokeWidth="1.2" fill="transparent" />
        <circle cx="192" cy="96" r="2.3" fill={accent} />

        {/* Editorial Motion Vector Curve */}
        <path
          d="M152 146 C182 114, 212 138, 240 96 C256 74, 272 90, 286 68"
          stroke={accent}
          strokeWidth="2"
          strokeLinecap="round"
          className="kh-vec-draw"
        />
        <circle cx="286" cy="68" r="2.5" fill={accent} />

        {/* Typography Specimen Bars */}
        <rect x="152" y="138" width="74" height="5" rx="2.5" fill="var(--bento-text)" fillOpacity="0.85" />
        <rect x="152" y="148" width="52" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
        <rect x="242" y="140" width="42" height="12" rx="4" fill={accent} fillOpacity="0.85" />

        {/* Right Multi-Ratio & Motion Keyframe Inspector */}
        <line x1="308" y1="38" x2="308" y2="212" stroke="var(--bento-border)" strokeWidth="1" />
        {/* 9:16 Story Frame */}
        <rect x="322" y="50" width="32" height="56" rx="5" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
        <circle cx="338" cy="70" r="7" stroke={accent} strokeWidth="1.1" className="kh-vec-layer-pulse" />
        <rect x="328" y="86" width="20" height="3" rx="1.5" fill="var(--bento-text)" fillOpacity="0.7" />
        <rect x="328" y="93" width="14" height="2.5" rx="1.25" fill="var(--bento-muted)" fillOpacity="0.45" />

        {/* 1:1 Square Frame */}
        <rect x="360" y="50" width="24" height="24" rx="4" fill="transparent" stroke={accent} strokeOpacity="0.65" strokeWidth="1" />
        <rect x="365" y="56" width="14" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.7" />
        <rect x="365" y="63" width="10" height="3" rx="1.5" fill={accent} fillOpacity="0.75" />

        {/* 16:9 Landscape Chip */}
        <rect x="360" y="82" width="24" height="16" rx="3" fill="transparent" stroke="var(--bento-border)" strokeWidth="1" />
        <line x1="364" y1="90" x2="380" y2="90" stroke={accent} strokeWidth="1.2" strokeLinecap="round" />

        {/* Motion Velocity Curve Mini Card */}
        <rect x="322" y="116" width="62" height="52" rx="6" fill="transparent" stroke="var(--bento-border)" strokeWidth="1" />
        <path
          d="M329 156 C339 156, 344 128, 355 128 C366 128, 369 144, 377 132"
          stroke={accent}
          strokeWidth="1.6"
          strokeLinecap="round"
          className="kh-vec-draw"
        />
        <rect x="329" y="124" width="28" height="3.5" rx="1.75" fill="var(--bento-text)" fillOpacity="0.65" />

        {/* Bottom Motion Timeline Transport & Scrubber */}
        <rect
          x="140"
          y="178"
          width="244"
          height="22"
          rx="6"
          fill="transparent"
          stroke="var(--bento-border)"
          strokeWidth="1"
        />
        <line x1="154" y1="189" x2="372" y2="189" stroke="var(--bento-border)" strokeWidth="1.2" />
        <rect x="154" y="187" width="68" height="4" rx="2" fill={accent} fillOpacity="0.72" />
        <rect x="230" y="187" width="52" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.45" />
        <rect x="290" y="187" width="44" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.3" />
        <g className="kh-vec-playhead">
          <line x1="164" y1="180" x2="164" y2="198" stroke={accent} strokeWidth="1.5" />
          <circle cx="164" cy="180" r="2.4" fill={accent} />
        </g>
      </svg>
    );
  }

  // Compact context vectors for Creative Dept, My Work, and Documents OS headers
  if (variant === "creative-dept") {
    return (
      <svg
        role="img"
        aria-label="Creative studio OS schematic"
        viewBox="0 0 180 86"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`w-full h-auto select-none pointer-events-none ${className}`}
      >
        <rect x="10" y="8" width="160" height="70" rx="10" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.2" />
        <line x1="10" y1="24" x2="170" y2="24" stroke="var(--bento-border)" strokeWidth="0.9" />
        <circle cx="21" cy="16" r="2" fill={accent} />
        <circle cx="28" cy="16" r="2" fill="var(--bento-subtle)" fillOpacity="0.5" />
        <rect x="22" y="34" width="48" height="34" rx="5" fill="transparent" stroke="var(--bento-border)" strokeWidth="1" />
        <g className="kh-vec-orbit">
          <circle cx="46" cy="51" r="11" stroke="var(--bento-text)" strokeOpacity="0.7" strokeWidth="1.1" strokeDasharray="12 4" />
          <circle cx="57" cy="51" r="1.8" fill={accent} />
        </g>
        <path d="M84 62 C98 40, 114 58, 128 38 C138 26, 148 48, 158 36" stroke={accent} strokeWidth="1.8" strokeLinecap="round" className="kh-vec-draw" />
        <rect x="84" y="66" width="46" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.5" />
      </svg>
    );
  }

  if (variant === "my-work") {
    return (
      <svg
        role="img"
        aria-label="Production workflow OS schematic"
        viewBox="0 0 180 86"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`w-full h-auto select-none pointer-events-none ${className}`}
      >
        <rect x="10" y="8" width="160" height="70" rx="10" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.2" />
        <line x1="10" y1="24" x2="170" y2="24" stroke="var(--bento-border)" strokeWidth="0.9" />
        <circle cx="21" cy="16" r="2" fill={accent} />
        <circle cx="34" cy="46" r="10" fill="transparent" stroke={accent} strokeWidth="1.3" />
        <circle cx="34" cy="46" r="3" fill={accent} />
        <line x1="44" y1="46" x2="80" y2="46" stroke="var(--bento-border)" strokeWidth="1.2" />
        <circle cx="90" cy="46" r="10" fill="transparent" stroke="var(--bento-text)" strokeOpacity="0.65" strokeWidth="1.1" className="kh-vec-layer-pulse" />
        <line x1="100" y1="46" x2="136" y2="46" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="1.2" />
        <circle cx="146" cy="46" r="10" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
        <rect x="24" y="64" width="132" height="4" rx="2" fill="var(--bento-border)" />
        <rect x="24" y="64" width="68" height="4" rx="2" fill={accent} fillOpacity="0.8" />
      </svg>
    );
  }

  return (
    <svg
      role="img"
      aria-label="Document vault OS schematic"
      viewBox="0 0 180 86"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-full h-auto select-none pointer-events-none ${className}`}
    >
      <rect x="10" y="8" width="160" height="70" rx="10" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.2" />
      <rect x="26" y="18" width="38" height="50" rx="5" fill="transparent" stroke="var(--bento-border)" strokeWidth="1.1" />
      <line x1="34" y1="30" x2="56" y2="30" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
      <line x1="34" y1="38" x2="54" y2="38" stroke="var(--bento-muted)" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="34" y1="45" x2="48" y2="45" stroke="var(--bento-muted)" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="78" y="22" width="76" height="42" rx="6" fill="transparent" stroke="var(--bento-border)" strokeWidth="1" />
      <path d="M88 46 L96 54 L112 36" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="kh-vec-draw" />
      <rect x="120" y="38" width="26" height="4" rx="2" fill="var(--bento-text)" fillOpacity="0.7" />
      <rect x="120" y="47" width="20" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.45" />
    </svg>
  );
};

export default WorkspaceVectorScene;
