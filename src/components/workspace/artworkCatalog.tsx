import React from "react";
import type { ArtworkAspectRatio, ArtworkPurpose } from "../../types";

export interface ArtworkPurposeOption {
  id: ArtworkPurpose;
  label: string;
  subtitle: string;
  description: string;
  recommendedRatio: ArtworkAspectRatio;
  formatTag: string;
}

export const ARTWORK_PURPOSES: ArtworkPurposeOption[] = [
  {
    id: "cover_artwork",
    label: "Cover Artwork",
    subtitle: "For your single, EP, or album",
    description:
      "Square release key art crafted for Spotify, Apple Music, vinyl sleeves, and your Release workspace.",
    recommendedRatio: "1:1",
    formatTag: "3000×3000 Release Master",
  },
  {
    id: "artist_visual",
    label: "Artist Visual",
    subtitle: "Key portraits & creative worlds",
    description:
      "Expressive visual identity pieces designed for editorial press, artist profiles, and canvas loops.",
    recommendedRatio: "4:5",
    formatTag: "Portrait Visual",
  },
  {
    id: "promotional_artwork",
    label: "Promotional Artwork",
    subtitle: "Campaigns, announcements & tours",
    description:
      "Launch-ready campaign artwork tailored for release announcements, tour posters, and social headers.",
    recommendedRatio: "16:9",
    formatTag: "Campaign Key Art",
  },
];

export interface CuratedMoodOption {
  id: string;
  label: string;
  cue: string;
  value: string;
}

export const CURATED_MOOD_PRESETS: CuratedMoodOption[] = [
  {
    id: "electric-bold",
    label: "Electric & Bold",
    cue: "High contrast, vivid energy",
    value: "Electric, bold, high-contrast energy",
  },
  {
    id: "moody-nocturnal",
    label: "Moody & Nocturnal",
    cue: "Late-night shadows, warm streetglow",
    value: "Moody nocturnal atmosphere with dramatic shadow depth",
  },
  {
    id: "dreamlike-surreal",
    label: "Dreamlike & Surreal",
    cue: "Poetic horizons, floating scale",
    value: "Dreamlike, surreal, poetic imagination",
  },
  {
    id: "raw-rebellious",
    label: "Raw & Rebellious",
    cue: "Underground texture, unapologetic grit",
    value: "Raw, rebellious, underground tactile grit",
  },
  {
    id: "regal-cinematic",
    label: "Regal & Cinematic",
    cue: "Sculptural light, mythic poise",
    value: "Regal, cinematic, monumental presence",
  },
  {
    id: "warm-euphoric",
    label: "Warm & Euphoric",
    cue: "Golden warmth, rhythmic motion",
    value: "Warm, euphoric, sunlit soulful movement",
  },
];

export interface CuratedColorAtmosphere {
  id: string;
  label: string;
  summary: string;
  hexes: [string, string, string, string];
  colorFocus: string;
}

export const CURATED_COLOR_ATMOSPHERES: CuratedColorAtmosphere[] = [
  {
    id: "midnight-crimson",
    label: "Midnight & Crimson",
    summary: "Obsidian shadows with crimson ember contrast",
    hexes: ["#0B0D12", "#E11D48", "#F59E0B", "#E2E8F0"],
    colorFocus: "Deep midnight obsidian, crimson ember highlights, and warm tungsten rim light",
  },
  {
    id: "solar-cobalt",
    label: "Solar Gold & Cobalt",
    summary: "Rich indigo skies anchored by molten gold",
    hexes: ["#0F172A", "#D97706", "#2563EB", "#F8FAFC"],
    colorFocus: "Deep indigo, radiant cobalt blue, and sculptural solar gold accents",
  },
  {
    id: "electric-dusk",
    label: "Electric Dusk",
    summary: "Ultraviolet twilight with neon magenta & cyan",
    hexes: ["#140F2D", "#FF3D7F", "#8B5CF6", "#00E5FF"],
    colorFocus: "Deep ultraviolet violet with electric magenta and neon cyan highlights",
  },
  {
    id: "warm-terracotta",
    label: "Ochre & Terracotta",
    summary: "Sun-baked earth tones and warm analog ink",
    hexes: ["#1C1917", "#EA580C", "#FBBF24", "#F5F0E6"],
    colorFocus: "Warm burnt terracotta, amber gold, espresso charcoal, and cream highlights",
  },
  {
    id: "ink-and-bone",
    label: "India Ink & Bone",
    summary: "Classic print monochrome with one sharp spot hue",
    hexes: ["#18181B", "#3F3F46", "#DC2626", "#F5F0E6"],
    colorFocus: "Tactile India ink black, warm cotton bone paper, and a single crisp vermilion accent",
  },
];

export interface RefinementQuickAction {
  id: string;
  label: string;
  field:
    | "paletteShift"
    | "sceneChange"
    | "characterChange"
    | "compositionChange"
    | "lightingChange"
    | "addRemoveElements";
  value: string;
}

export const REFINEMENT_QUICK_ACTIONS: RefinementQuickAction[] = [
  {
    id: "bolder_character",
    label: "Stronger central character",
    field: "characterChange",
    value: "Bring the central subject forward with bolder silhouette and expressive posture",
  },
  {
    id: "dramatic_lighting",
    label: "More dramatic lighting",
    field: "lightingChange",
    value: "Deepen shadow contrast with stronger cinematic rim lighting",
  },
  {
    id: "clean_typo_space",
    label: "Open space for typography",
    field: "compositionChange",
    value: "Keep cleaner atmospheric breathing space around the title zone",
  },
  {
    id: "warmer_palette",
    label: "Warmer palette shift",
    field: "paletteShift",
    value: "Shift color atmosphere toward warmer amber, terracotta, and gold",
  },
  {
    id: "nocturnal_palette",
    label: "Deeper nocturnal mood",
    field: "paletteShift",
    value: "Shift atmosphere into deeper midnight slate and cool neon highlights",
  },
  {
    id: "expand_world",
    label: "Richer background world",
    field: "sceneChange",
    value: "Enrich surrounding architectural and atmospheric storytelling details",
  },
];

export type DirectionTypographyPairing =
  | "comic_display"
  | "editorial_bold"
  | "classic_serif"
  | "mono_street";

interface DirectionPreviewProps {
  directionId: string;
  swatches: string[];
  title?: string;
  releaseTitle?: string;
  artistName?: string;
  typographyPairing?: string;
  showReleaseOverlay?: boolean;
  square?: boolean;
  sampleMode?: "cover_art" | "visual_identity";
}

function isLightHex(hex: string): boolean {
  const cleaned = String(hex || "").replace("#", "");
  if (cleaned.length !== 6) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return false;
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

function getDefaultTypographyPairing(directionId: string): DirectionTypographyPairing {
  switch (directionId) {
    case "narrative-hip-hop-comic":
    case "hand-inked-comic-style":
    case "underground-hip-hop-art":
    case "surreal-comic-universe":
    case "cartoon-pop-surrealism":
      return "comic_display";
    case "editorial-panorama-line-art":
    case "graphic-novel-cinematic":
    case "psychedelic-fantasy":
    case "dark-illustrated-mythology":
    case "dreamlike-illustrated-worlds":
    case "analog-35mm-film":
    case "sculptural-object-still-life":
    case "monochrome-noir-cover":
      return "classic_serif";
    case "neo-graffiti-illustration":
    case "hand-inked-underground":
    case "tactile-mixtape-collage":
      return "mono_street";
    case "indie-graphic-novel-line-art":
    case "illustrated-rap-character":
    case "experimental-afrofuturist":
    case "editorial-portrait-cover":
    case "minimalist-sleeve-typo":
    case "chrome-modern-pop":
    case "inherit-artist-visual-identity":
    default:
      return "editorial_bold";
  }
}

function renderCoverTypographySvg(opts: {
  directionId: string;
  pairing: DirectionTypographyPairing;
  releaseTitle: string;
  artistName: string;
  c0: string;
  c1: string;
  c2: string;
  c3: string;
}) {
  const { directionId, pairing, releaseTitle, artistName, c0, c1, c2, c3 } = opts;
  const lightGround =
    directionId === "editorial-panorama-line-art" ||
    directionId === "hand-inked-underground" ||
    isLightHex(c0);
  const inkMain = lightGround ? "#0F172A" : "#F8FAFC";
  const inkSub = lightGround ? "#334155" : "#E2E8F0";
  const titleUpper = releaseTitle.toUpperCase();
  const artistUpper = artistName.toUpperCase();

  if (directionId === "editorial-panorama-line-art") {
    return (
      <g>
        <rect x="14" y="14" width="292" height="44" fill="#F8FAFC" fillOpacity="0.92" stroke="#1E293B" strokeWidth="1.5" />
        <text
          x="160"
          y="30"
          textAnchor="middle"
          fill="#2563EB"
          fontSize="9"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="3.2"
        >
          {artistUpper}
        </text>
        <text
          x="160"
          y="50"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="21"
          fontWeight="700"
          fontStyle="italic"
          fontFamily="'Cormorant Garamond', Georgia, serif"
          letterSpacing="2"
        >
          {titleUpper}
        </text>
      </g>
    );
  }

  if (directionId === "indie-graphic-novel-line-art") {
    return (
      <g>
        <rect x="14" y="14" width="128" height="48" fill="#F8FAFC" stroke="#09090B" strokeWidth="2.5" />
        <text
          x="23"
          y="29"
          fill="#09090B"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="2"
        >
          {artistUpper}
        </text>
        <text
          x="23"
          y="52"
          fill="#09090B"
          fontSize="23"
          fontWeight="700"
          fontFamily="'Space Grotesk', sans-serif"
          letterSpacing="1"
        >
          {titleUpper}
        </text>
      </g>
    );
  }

  if (directionId === "hand-inked-underground") {
    return (
      <g>
        <rect x="18" y="246" width="284" height="56" fill="#F5F0E6" fillOpacity="0.94" stroke="#18181B" strokeWidth="2.5" />
        <rect x="24" y="252" width="114" height="18" fill="#E11D48" />
        <text
          x="81"
          y="264"
          textAnchor="middle"
          fill="#F5F0E6"
          fontSize="9"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="2"
        >
          {artistUpper}
        </text>
        <text
          x="24"
          y="294"
          fill="#18181B"
          fontSize="26"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="3"
        >
          {titleUpper}
        </text>
        <text
          x="292"
          y="292"
          textAnchor="end"
          fill="#3F3F46"
          fontSize="8"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
        >
          ZINE ED.
        </text>
      </g>
    );
  }

  if (pairing === "comic_display") {
    const badgeFill = directionId === "underground-hip-hop-art" ? c1 : c2;
    const badgeText = isLightHex(badgeFill) ? "#09090B" : "#FFFFFF";
    const tilt = directionId === "hand-inked-comic-style" || directionId === "underground-hip-hop-art" ? -2.5 : 0;
    return (
      <g>
        {/* Top comic artist banner */}
        <g transform={`rotate(${tilt} 160 38)`}>
          <rect x="18" y="16" width="118" height="22" fill={badgeFill} stroke="#09090B" strokeWidth="2.5" />
          <text
            x="77"
            y="31"
            textAnchor="middle"
            fill={badgeText}
            fontSize="10"
            fontWeight="700"
            fontFamily="'Space Grotesk', sans-serif"
            letterSpacing="2.2"
          >
            {artistUpper}
          </text>
        </g>

        {/* Bottom high-impact comic title with hard ink offset */}
        <rect x="0" y="250" width="320" height="70" fill="rgba(9,9,11,0.72)" />
        <text
          x="163"
          y="299"
          textAnchor="middle"
          fill="#09090B"
          stroke="#09090B"
          strokeWidth="6"
          fontSize="40"
          fontWeight="700"
          fontFamily="'Space Grotesk', sans-serif"
          letterSpacing="4"
        >
          {titleUpper}
        </text>
        <text
          x="160"
          y="296"
          textAnchor="middle"
          fill={directionId === "hand-inked-comic-style" ? "#84CC16" : "#FFFFFF"}
          stroke="#09090B"
          strokeWidth="1.4"
          fontSize="40"
          fontWeight="700"
          fontFamily="'Space Grotesk', sans-serif"
          letterSpacing="4"
        >
          {titleUpper}
        </text>
      </g>
    );
  }

  if (pairing === "classic_serif") {
    return (
      <g>
        <rect x="0" y="236" width="320" height="84" fill={lightGround ? "rgba(248,250,252,0.84)" : "rgba(8,10,16,0.78)"} />
        <line x1="28" y1="246" x2="292" y2="246" stroke={c2} strokeOpacity="0.65" strokeWidth="1" />
        <text
          x="160"
          y="264"
          textAnchor="middle"
          fill={c2}
          fontSize="10"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="3.8"
        >
          {artistUpper}
        </text>
        <text
          x="160"
          y="298"
          textAnchor="middle"
          fill={inkMain}
          fontSize="33"
          fontWeight="700"
          fontFamily="'Cormorant Garamond', Georgia, serif"
          letterSpacing="4"
        >
          {titleUpper}
        </text>
      </g>
    );
  }

  if (pairing === "mono_street") {
    return (
      <g>
        <rect x="18" y="238" width="284" height="64" fill="rgba(9,9,11,0.86)" stroke={c2} strokeWidth="2" />
        <rect x="24" y="244" width="102" height="16" fill={c1} />
        <text
          x="75"
          y="255"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="9"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="2"
        >
          {artistUpper}
        </text>
        <text
          x="24"
          y="290"
          fill="#FAFAFA"
          fontSize="30"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
          letterSpacing="4"
        >
          {titleUpper}
        </text>
        <text
          x="292"
          y="288"
          textAnchor="end"
          fill={c2}
          fontSize="9"
          fontWeight="700"
          fontFamily="'JetBrains Mono', monospace"
        >
          STEREO
        </text>
      </g>
    );
  }

  // editorial_bold default
  return (
    <g>
      <rect x="0" y="236" width="320" height="84" fill={lightGround ? "rgba(248,250,252,0.84)" : "rgba(10,10,14,0.78)"} />
      <rect x="22" y="250" width="4" height="44" fill={c1} />
      <text
        x="34"
        y="264"
        fill={inkSub}
        fontSize="10"
        fontWeight="700"
        fontFamily="'JetBrains Mono', monospace"
        letterSpacing="3"
      >
        {artistUpper}
      </text>
      <text
        x="34"
        y="295"
        fill={inkMain}
        fontSize="32"
        fontWeight="700"
        fontFamily="'Space Grotesk', sans-serif"
        letterSpacing="2.5"
      >
        {titleUpper}
      </text>
      <circle cx="288" cy="272" r="10" fill="none" stroke={c3} strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="288" cy="272" r="3" fill={c1} />
    </g>
  );
}

const KNOWN_DIRECTION_IDS = [
  "narrative-hip-hop-comic",
  "hand-inked-comic-style",
  "underground-hip-hop-art",
  "indie-graphic-novel-line-art",
  "editorial-panorama-line-art",
  "surreal-comic-universe",
  "illustrated-rap-character",
  "graphic-novel-cinematic",
  "psychedelic-fantasy",
  "neo-graffiti-illustration",
  "cartoon-pop-surrealism",
  "dark-illustrated-mythology",
  "experimental-afrofuturist",
  "hand-inked-underground",
  "dreamlike-illustrated-worlds",
  "editorial-portrait-cover",
  "minimalist-sleeve-typo",
  "analog-35mm-film",
  "sculptural-object-still-life",
  "monochrome-noir-cover",
  "chrome-modern-pop",
  "tactile-mixtape-collage",
  "inherit-artist-visual-identity",
];

export const DirectionArtworkPreview: React.FC<DirectionPreviewProps> = ({
  directionId,
  swatches,
  title,
  releaseTitle = "SAMPLE",
  artistName = "Keedohub",
  typographyPairing,
  showReleaseOverlay = false,
  square = false,
  sampleMode = "cover_art",
}) => {
  const reactId = React.useId().replace(/[^a-z0-9]/gi, "");
  const c0 = swatches[0] || "#140F2D";
  const c1 = swatches[1] || "#FF1E1E";
  const c2 = swatches[2] || "#F59E0B";
  const c3 = swatches[3] || "#E2E8F0";

  const patternId = `halftone-${directionId.replace(/[^a-z0-9]/gi, "")}-${reactId}`;
  const pairing = (typographyPairing as DirectionTypographyPairing) || getDefaultTypographyPairing(directionId);

  // Use crisp 320x320 album cover coordinate space; compact mode fits naturally inside aspect-[16/10]
  const viewBox = square ? "0 0 320 320" : "0 20 320 220";

  return (
    <div
      className={`relative w-full ${square ? "aspect-square" : "aspect-[16/10]"} overflow-hidden border border-white/10`}
      style={{ backgroundColor: c0 }}
      aria-label={
        title
          ? `${title} ${showReleaseOverlay ? `sample artwork for ${releaseTitle} by ${artistName}` : "visual preview"}`
          : "Creative direction preview"
      }
    >
      <svg
        viewBox={viewBox}
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${patternId}`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor={c1} stopOpacity="0.48" />
            <stop offset="52%" stopColor={c2} stopOpacity="0.22" />
            <stop offset="100%" stopColor={c0} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`chrome-${patternId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#94A3B8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.9" />
          </linearGradient>
          <pattern id={patternId} width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.15" fill={c3} fillOpacity="0.16" />
          </pattern>
        </defs>

        <rect width="320" height="320" fill={c0} />
        <rect width="320" height="320" fill={`url(#glow-${patternId})`} />
        <rect width="320" height="320" fill={`url(#${patternId})`} />
        <rect x="8" y="8" width="304" height="304" fill="none" stroke={c3} strokeOpacity="0.14" strokeWidth="1" />

        {directionId === "narrative-hip-hop-comic" && (
          <>
            {/* City skyline silhouettes */}
            <polygon points="0,210 0,132 34,132 34,104 72,104 72,146 112,146 112,92 162,92 162,138 208,138 208,84 256,84 256,126 320,126 320,210" fill="#09090D" fillOpacity="0.72" />
            <circle cx="218" cy="96" r="56" fill={c1} fillOpacity="0.9" />
            <circle cx="218" cy="96" r="68" fill="none" stroke={c2} strokeWidth="2.5" strokeDasharray="6 4" />
            {/* Framed comic storytelling inset panel */}
            <rect x="26" y="54" width="66" height="66" transform="rotate(-10 59 87)" fill={c3} fillOpacity="0.9" stroke="#09090B" strokeWidth="3.5" />
            <circle cx="59" cy="83" r="12" fill={c2} stroke="#09090B" strokeWidth="2.5" />
            {/* Expressive hooded MC protagonist + mic silhouette */}
            <path d="M74 280 C82 182, 118 152, 162 152 C206 152, 240 182, 248 280 Z" fill={c0} stroke={c3} strokeWidth="4" />
            <circle cx="162" cy="126" r="28" fill="#09090B" stroke={c3} strokeWidth="3.5" />
            <path d="M138 154 L162 192 L186 154" fill="none" stroke={c2} strokeWidth="4.5" strokeLinecap="round" />
            <rect x="206" y="138" width="12" height="24" rx="5" fill={`url(#chrome-${patternId})`} stroke="#09090B" strokeWidth="2" />
            <path d="M14 196 Q 160 144 306 198" fill="none" stroke={`url(#chrome-${patternId})`} strokeWidth="3" />
          </>
        )}

        {directionId === "hand-inked-comic-style" && (
          <>
            {/* Tangering skyline & violet underground ink crowd */}
            <polygon points="0,118 46,72 90,96 144,54 198,98 258,48 320,88 320,174 0,174" fill={c2} fillOpacity="0.42" stroke="#09090B" strokeWidth="3" />
            <rect x="0" y="174" width="320" height="146" fill={c3} fillOpacity="0.22" />
            <line x1="0" y1="174" x2="320" y2="174" stroke="#09090B" strokeWidth="3.5" />
            {/* Inked cables + rooftop hood silhouette */}
            <path d="M0 98 Q 160 132 320 82" fill="none" stroke="#09090B" strokeWidth="2" />
            <path d="M72 284 C80 182, 118 134, 166 134 C214 134, 246 182, 254 284 Z" fill="#CBD5E1" fillOpacity="0.88" stroke="#09090B" strokeWidth="4.5" />
            <path d="M128 138 C126 88, 198 84, 202 136 C190 156, 140 156, 128 138 Z" fill="#09090B" stroke="#09090B" strokeWidth="4" />
            <circle cx="152" cy="120" r="6" fill={c1} />
            <circle cx="176" cy="120" r="6" fill={c1} />
            {/* Glowing foreshortened comic fist & detailed sneaker foreground */}
            <circle cx="96" cy="158" r="24" fill={c1} stroke="#09090B" strokeWidth="4" />
            <circle cx="96" cy="158" r="32" fill="none" stroke={c1} strokeWidth="2" strokeDasharray="5 4" />
            <ellipse cx="222" cy="232" rx="34" ry="18" transform="rotate(-14 222 232)" fill={c1} stroke="#09090B" strokeWidth="3.5" />
            {/* Nib crosshatch action strokes */}
            <line x1="20" y1="204" x2="64" y2="188" stroke={c1} strokeWidth="3" />
            <line x1="256" y1="196" x2="304" y2="180" stroke={c2} strokeWidth="3" />
          </>
        )}

        {directionId === "underground-hip-hop-art" && (
          <>
            {/* Two-point perspective brick alley */}
            <polygon points="0,36 102,78 102,226 0,276" fill={c1} fillOpacity="0.38" stroke="#09090B" strokeWidth="3" />
            <polygon points="320,36 218,78 218,226 320,276" fill={c3} fillOpacity="0.24" stroke="#09090B" strokeWidth="3" />
            <line x1="0" y1="228" x2="320" y2="228" stroke="#09090B" strokeWidth="3" />
            {/* Power lines across twilight alley */}
            <path d="M0 64 Q 160 92 320 58" fill="none" stroke="#09090B" strokeWidth="2" />
            <path d="M0 80 Q 160 108 320 74" fill="none" stroke="#09090B" strokeWidth="1.5" />
            {/* Beanie street protagonist + chunky gold chain */}
            <path d="M112 252 L124 156 L196 156 L208 252 Z" fill={c3} stroke="#09090B" strokeWidth="4" />
            <path d="M136 158 L160 198 L184 158" fill="none" stroke={c2} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="160" cy="118" r="28" fill="#8D5524" stroke="#09090B" strokeWidth="4" />
            <path d="M128 108 C134 68, 186 68, 192 108 Z" fill={c1} stroke="#09090B" strokeWidth="4" />
            {/* Stylized glowing palms & chunky kicks */}
            <circle cx="94" cy="176" r="16" fill={c3} fillOpacity="0.45" stroke="#09090B" strokeWidth="2.5" />
            <circle cx="226" cy="176" r="16" fill={c3} fillOpacity="0.45" stroke="#09090B" strokeWidth="2.5" />
            <ellipse cx="132" cy="238" rx="24" ry="11" fill={c1} stroke="#09090B" strokeWidth="3" />
            <ellipse cx="188" cy="238" rx="24" ry="11" fill={c1} stroke="#09090B" strokeWidth="3" />
          </>
        )}

        {directionId === "indie-graphic-novel-line-art" && (
          <>
            {/* Striped sunset graphic-novel sky */}
            <rect x="0" y="0" width="320" height="58" fill={c2} fillOpacity="0.72" />
            <rect x="0" y="58" width="320" height="52" fill={c3} fillOpacity="0.54" />
            <line x1="0" y1="110" x2="320" y2="110" stroke="#09090B" strokeWidth="3" />
            {/* Architectural corner wall + framed window */}
            <rect x="0" y="56" width="98" height="264" fill="#CBD5E1" stroke="#09090B" strokeWidth="3" />
            <rect x="18" y="80" width="56" height="44" fill="#FB7185" fillOpacity="0.35" stroke="#09090B" strokeWidth="2.5" />
            {/* Clean pen-and-ink ensemble characters */}
            <circle cx="132" cy="142" r="24" fill="#FDE68A" stroke="#09090B" strokeWidth="3" />
            <path d="M100 280 C106 190, 158 190, 164 280 Z" fill={c3} stroke="#09090B" strokeWidth="3" />
            <circle cx="216" cy="126" r="27" fill="#FDE68A" stroke="#09090B" strokeWidth="3" />
            <path d="M168 280 C174 176, 258 176, 264 280 Z" fill={c1} stroke="#09090B" strokeWidth="3" />
            {/* Ligne-claire sunglasses & bomber collar */}
            <rect x="196" y="116" width="16" height="10" fill="#09090B" />
            <rect x="218" y="116" width="16" height="10" fill="#09090B" />
            <path d="M198 178 L216 226 L234 178" fill="none" stroke="#09090B" strokeWidth="3.2" />
          </>
        )}

        {directionId === "editorial-panorama-line-art" && (
          <>
            {/* Crisp light Bristol board */}
            <rect x="0" y="0" width="320" height="320" fill="#F8FAFC" />
            {/* Fine fountain-pen skyline towers with watercolor washes */}
            <rect x="22" y="102" width="42" height="130" fill="#E2E8F0" stroke={c1} strokeWidth="2" />
            <rect x="76" y="76" width="34" height="156" fill="#DBEAFE" stroke={c1} strokeWidth="2" />
            <rect x="122" y="62" width="28" height="170" fill="#FEF3C7" stroke={c1} strokeWidth="2" />
            <rect x="162" y="92" width="32" height="140" fill="#FCE7F3" stroke={c1} strokeWidth="2" />
            {/* Sweeping elevated transit curve */}
            <path d="M138 242 Q 198 118 308 242 L 264 260 Q 194 166 168 258 Z" fill={c2} fillOpacity="0.88" stroke={c1} strokeWidth="2.2" />
            <path d="M150 242 Q 198 134 292 242" fill="none" stroke={c3} strokeWidth="6" />
            {/* Expressive ink crowd vignettes along boardwalk */}
            <line x1="14" y1="262" x2="306" y2="262" stroke={c1} strokeWidth="2" />
            <circle cx="48" cy="248" r="8" fill={c3} stroke={c1} strokeWidth="2" />
            <circle cx="84" cy="252" r="8" fill={c2} stroke={c1} strokeWidth="2" />
            <circle cx="118" cy="246" r="8" fill="#F59E0B" stroke={c1} strokeWidth="2" />
            <rect x="10" y="10" width="300" height="300" fill="none" stroke={c1} strokeOpacity="0.35" strokeWidth="1.5" />
          </>
        )}

        {directionId === "surreal-comic-universe" && (
          <>
            <polygon points="0,236 124,206 320,248 320,320 0,320" fill={c3} fillOpacity="0.1" />
            <circle cx="222" cy="96" r="54" fill={c2} fillOpacity="0.92" />
            <circle cx="222" cy="96" r="68" fill="none" stroke={c3} strokeWidth="2.5" strokeDasharray="7 4" />
            {/* Floating surreal pyramid & comic portal window */}
            <polygon points="44,244 146,104 252,244" fill={c1} fillOpacity="0.88" stroke={c0} strokeWidth="4" />
            <polygon points="56,244 146,120 166,244" fill={c0} fillOpacity="0.35" />
            <rect x="74" y="54" width="60" height="60" transform="rotate(-14 104 84)" fill={c3} fillOpacity="0.92" stroke={c0} strokeWidth="4" />
            <path d="M18 196 Q 160 142 302 200" fill="none" stroke={`url(#chrome-${patternId})`} strokeWidth="4" />
          </>
        )}

        {directionId === "illustrated-rap-character" && (
          <>
            <polygon points="0,192 96,178 218,196 320,174 320,320 0,320" fill={c1} fillOpacity="0.22" />
            <circle cx="160" cy="122" r="72" fill={c2} fillOpacity="0.92" />
            <circle cx="160" cy="122" r="84" fill="none" stroke={c3} strokeOpacity="0.32" strokeWidth="1.5" strokeDasharray="5 5" />
            <path d="M88 264 C94 186, 126 168, 160 168 C194 168, 226 186, 232 264 Z" fill={c0} stroke={c3} strokeWidth="4" />
            <path d="M134 168 L160 202 L186 168" fill="none" stroke={`url(#chrome-${patternId})`} strokeWidth="4" />
            <path d="M132 114 C132 90, 188 90, 188 114 L184 142 C182 158, 138 158, 136 142 Z" fill={c0} stroke={c3} strokeWidth="4" />
            <path d="M134 112 L186 112" stroke={c1} strokeWidth="7" strokeLinecap="round" />
            <rect x="24" y="42" width="24" height="104" fill={c1} fillOpacity="0.72" />
            <rect x="272" y="54" width="24" height="86" fill={c3} fillOpacity="0.22" stroke={c3} strokeOpacity="0.35" strokeWidth="1" />
          </>
        )}

        {directionId === "graphic-novel-cinematic" && (
          <>
            <polygon points="0,0 212,0 118,264 0,264" fill={c1} fillOpacity="0.32" />
            <rect x="202" y="28" width="90" height="214" fill={c2} fillOpacity="0.2" stroke={c3} strokeOpacity="0.4" strokeWidth="1.5" />
            {/* Venetian blind shadow lines */}
            <line x1="20" y1="62" x2="152" y2="48" stroke={c2} strokeOpacity="0.35" strokeWidth="3" />
            <line x1="20" y1="92" x2="152" y2="78" stroke={c2} strokeOpacity="0.35" strokeWidth="3" />
            {/* Noir trench silhouette */}
            <path d="M62 252 L114 112 L144 126 L160 148 L194 252 Z" fill={c0} stroke={c3} strokeWidth="3" />
            <path d="M114 112 L134 252 L194 252 L160 148 Z" fill={c1} fillOpacity="0.25" />
            <circle cx="122" cy="88" r="20" fill={c3} />
            <line x1="0" y1="214" x2="320" y2="174" stroke={c1} strokeWidth="3" />
          </>
        )}

        {directionId === "psychedelic-fantasy" && (
          <>
            <circle cx="160" cy="136" r="82" fill="none" stroke={c2} strokeWidth="3.5" />
            <circle cx="160" cy="136" r="56" fill={c1} fillOpacity="0.72" stroke={c3} strokeWidth="2.5" />
            <circle cx="160" cy="136" r="24" fill={c3} fillOpacity="0.88" />
            <path d="M18 228 Q 92 126 160 186 T 302 152" fill="none" stroke={c2} strokeWidth="6" />
            <path d="M18 250 Q 104 162 178 212 T 304 188" fill="none" stroke={c3} strokeOpacity="0.75" strokeWidth="3" />
            <circle cx="72" cy="70" r="16" fill={c3} fillOpacity="0.88" />
            <circle cx="248" cy="74" r="11" fill={c2} fillOpacity="0.88" />
          </>
        )}

        {directionId === "neo-graffiti-illustration" && (
          <>
            <polygon points="16,216 280,38 308,86 44,264" fill={c1} fillOpacity="0.86" />
            <polygon points="36,64 156,42 138,144 20,126" fill={c2} fillOpacity="0.88" stroke={c0} strokeWidth="4" />
            <path d="M92 224 L178 88 L244 220 Z" fill={c3} fillOpacity="0.94" stroke={c0} strokeWidth="4" />
            <rect x="208" y="34" width="84" height="24" transform="rotate(12 250 46)" fill={c3} fillOpacity="0.34" stroke={c3} strokeOpacity="0.6" strokeWidth="1.5" />
            <circle cx="244" cy="184" r="26" fill={c0} stroke={c2} strokeWidth="4.5" />
          </>
        )}

        {directionId === "cartoon-pop-surrealism" && (
          <>
            <rect x="24" y="44" width="272" height="196" fill={c1} fillOpacity="0.24" stroke={c3} strokeWidth="3.5" />
            <circle cx="106" cy="142" r="50" fill={c2} stroke="#09090B" strokeWidth="4.5" />
            <rect x="158" y="92" width="102" height="102" rx="20" fill={c1} stroke="#09090B" strokeWidth="4.5" />
            <circle cx="209" cy="143" r="22" fill={c3} stroke="#09090B" strokeWidth="3.5" />
            <circle cx="209" cy="143" r="7" fill="#09090B" />
          </>
        )}

        {directionId === "dark-illustrated-mythology" && (
          <>
            <polygon points="160,34 252,226 68,226" fill="none" stroke={`url(#chrome-${patternId})`} strokeWidth="3.5" />
            <circle cx="160" cy="120" r="34" fill={c1} fillOpacity="0.9" stroke={c3} strokeWidth="2.5" />
            <path d="M104 236 L160 128 L216 236 Z" fill={c0} stroke={c2} strokeWidth="3" />
            <line x1="48" y1="120" x2="272" y2="120" stroke={c3} strokeOpacity="0.45" strokeWidth="1.5" />
            <line x1="160" y1="34" x2="160" y2="236" stroke={c2} strokeOpacity="0.45" strokeWidth="1.5" />
          </>
        )}

        {directionId === "experimental-afrofuturist" && (
          <>
            <circle cx="160" cy="132" r="70" fill="none" stroke={c1} strokeWidth="5.5" />
            <circle cx="160" cy="132" r="44" fill={c2} fillOpacity="0.92" />
            <polygon points="160,44 206,132 160,220 114,132" fill={c0} stroke={c3} strokeWidth="3.5" />
            <path d="M30 220 L110 180 L210 180 L290 220" fill="none" stroke={c1} strokeWidth="3.5" />
            <rect x="24" y="24" width="272" height="10" fill={c3} fillOpacity="0.72" />
          </>
        )}

        {directionId === "hand-inked-underground" && (
          <>
            <rect x="0" y="0" width="320" height="320" fill={c0} />
            <polygon points="16,22 304,18 296,246 20,242" fill="none" stroke={c1} strokeWidth="2.8" strokeDasharray="10 4" />
            <path d="M52 224 C90 82, 166 82, 200 224" fill="none" stroke={c1} strokeWidth="5.5" />
            <circle cx="222" cy="108" r="34" fill={c2} stroke={c1} strokeWidth="4" />
            <line x1="34" y1="170" x2="288" y2="124" stroke={c1} strokeWidth="3" />
            <line x1="48" y1="194" x2="180" y2="178" stroke={c3} strokeWidth="2" />
          </>
        )}

        {directionId === "dreamlike-illustrated-worlds" && (
          <>
            <circle cx="218" cy="92" r="40" fill={c2} fillOpacity="0.9" />
            <path d="M0 176 Q 96 138 182 184 T 320 164 L 320 320 L 0 320 Z" fill={c1} fillOpacity="0.6" />
            <path d="M0 208 Q 112 178 214 214 T 320 198 L 320 320 L 0 320 Z" fill={c0} stroke={c0} fillOpacity="0.88" />
            <rect x="92" y="148" width="14" height="46" fill={c3} fillOpacity="0.92" />
            <circle cx="99" cy="142" r="5" fill={c2} />
          </>
        )}

        {directionId === "editorial-portrait-cover" && (
          <>
            {/* Dramatic keylight beam + studio backdrop gradient */}
            <polygon points="0,0 185,0 112,260 0,260" fill={c1} fillOpacity="0.22" />
            <circle cx="160" cy="126" r="88" fill="none" stroke={c2} strokeOpacity="0.32" strokeWidth="1.5" />
            <circle cx="160" cy="126" r="66" fill={c1} fillOpacity="0.38" />
            {/* High-fashion editorial portrait bust silhouette with crimson rim light */}
            <path
              d="M84 268 C88 192, 120 170, 160 170 C200 170, 232 192, 236 268 Z"
              fill="#09090B"
              stroke={c1}
              strokeWidth="2.5"
            />
            <ellipse cx="160" cy="116" rx="28" ry="34" fill="#09090B" stroke={c2} strokeWidth="2" />
            <path d="M182 96 C192 114, 188 140, 172 150" fill="none" stroke={c3} strokeWidth="2.5" opacity="0.85" />
            <rect x="18" y="18" width="284" height="228" fill="none" stroke={c3} strokeOpacity="0.22" strokeWidth="1" />
          </>
        )}

        {directionId === "minimalist-sleeve-typo" && (
          <>
            <rect x="0" y="0" width="320" height="320" fill={c0} />
            {/* Swiss sleeve registration grid */}
            <rect x="20" y="20" width="280" height="210" fill="none" stroke={c1} strokeOpacity="0.22" strokeWidth="1.2" />
            <line x1="160" y1="20" x2="160" y2="230" stroke={c1} strokeOpacity="0.14" strokeWidth="1" />
            <line x1="20" y1="125" x2="300" y2="125" stroke={c1} strokeOpacity="0.14" strokeWidth="1" />
            {/* Brutalist vinyl disk / red focal disc */}
            <circle cx="160" cy="125" r="56" fill={c1} />
            <circle cx="186" cy="108" r="24" fill={c2} />
            <circle cx="160" cy="125" r="7" fill={c0} />
            <rect x="28" y="28" width="32" height="5" fill={c2} />
          </>
        )}

        {directionId === "analog-35mm-film" && (
          <>
            {/* Wet late-night asphalt reflections & warm sodium streetlights */}
            <rect x="0" y="0" width="320" height="178" fill="#0B1120" />
            <rect x="0" y="178" width="320" height="142" fill="#060911" />
            <circle cx="76" cy="78" r="28" fill={c1} fillOpacity="0.88" />
            <circle cx="76" cy="78" r="46" fill={c1} fillOpacity="0.2" />
            <circle cx="244" cy="96" r="18" fill={c2} fillOpacity="0.8" />
            <line x1="0" y1="178" x2="320" y2="178" stroke={c2} strokeOpacity="0.55" strokeWidth="1.5" />
            {/* Wet road reflections */}
            <ellipse cx="76" cy="216" rx="16" ry="34" fill={c1} fillOpacity="0.32" />
            <ellipse cx="244" cy="214" rx="10" ry="26" fill={c2} fillOpacity="0.28" />
            {/* 35mm frame corner marks */}
            <path d="M16 32 L16 16 L32 16 M288 16 L304 16 L304 32" fill="none" stroke={c3} strokeOpacity="0.45" strokeWidth="1.5" />
          </>
        )}

        {directionId === "sculptural-object-still-life" && (
          <>
            {/* Museum plinth + suspended metallic vinyl monolith */}
            <polygon points="74,232 246,232 274,280 46,280" fill={c3} fillOpacity="0.14" />
            <rect x="96" y="178" width="128" height="58" fill="#18181B" stroke={c3} strokeOpacity="0.32" strokeWidth="1.5" />
            <polygon points="160,44 218,120 160,196 102,120" fill={`url(#chrome-${patternId})`} stroke={c1} strokeWidth="2.5" />
            <circle cx="160" cy="120" r="24" fill={c2} fillOpacity="0.92" stroke="#09090B" strokeWidth="2" />
            <line x1="160" y1="16" x2="160" y2="44" stroke={c3} strokeOpacity="0.35" strokeWidth="1.2" />
          </>
        )}

        {directionId === "monochrome-noir-cover" && (
          <>
            <rect x="0" y="0" width="320" height="320" fill="#09090B" />
            {/* Harsh chiaroscuro Venetian slash + crimson collector seal */}
            <polygon points="0,0 244,0 132,320 0,320" fill="#F4F4F5" fillOpacity="0.14" />
            <polygon points="44,0 156,0 74,320 0,320" fill="#F4F4F5" fillOpacity="0.88" />
            <path d="M128 242 C132 162, 166 138, 198 138 C230 138, 256 162, 260 242 Z" fill="#09090B" stroke="#E4E4E7" strokeWidth="2.5" />
            <circle cx="198" cy="108" r="26" fill="#09090B" stroke="#E4E4E7" strokeWidth="2.5" />
            <circle cx="272" cy="48" r="14" fill={c3} />
          </>
        )}

        {directionId === "chrome-modern-pop" && (
          <>
            {/* Liquid prism + frosted glass gradient planes */}
            <circle cx="160" cy="124" r="76" fill={c1} fillOpacity="0.52" />
            <circle cx="198" cy="106" r="46" fill={c2} fillOpacity="0.55" />
            <polygon points="58,58 238,38 262,196 82,216" fill="rgba(248,250,252,0.12)" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
            <circle cx="156" cy="134" r="38" fill={`url(#chrome-${patternId})`} />
            <path d="M36 176 Q 160 112 284 156" fill="none" stroke={c3} strokeOpacity="0.72" strokeWidth="2.5" />
          </>
        )}

        {directionId === "tactile-mixtape-collage" && (
          <>
            {/* Layered torn paper planes + tape corners */}
            <rect x="26" y="34" width="164" height="190" transform="rotate(-5 108 129)" fill={c2} stroke="#09090B" strokeWidth="2.5" />
            <rect x="118" y="54" width="168" height="174" transform="rotate(4 202 141)" fill={c1} fillOpacity="0.92" stroke="#09090B" strokeWidth="2.5" />
            <circle cx="196" cy="132" r="40" fill={c3} stroke="#09090B" strokeWidth="2.5" />
            {/* Masking tape strips */}
            <rect x="86" y="22" width="54" height="16" transform="rotate(-12 113 30)" fill="#FDE68A" fillOpacity="0.86" />
            <rect x="218" y="42" width="52" height="16" transform="rotate(18 244 50)" fill="#FDE68A" fillOpacity="0.86" />
            <line x1="34" y1="214" x2="286" y2="196" stroke="#09090B" strokeWidth="3" strokeDasharray="8 5" />
          </>
        )}

        {directionId === "inherit-artist-visual-identity" && (
          <>
            {/* Signature KeedoHub Triad Visual Identity Crest */}
            <circle cx="160" cy="126" r="82" fill="none" stroke={c3} strokeOpacity="0.28" strokeDasharray="5 5" strokeWidth="1.5" />
            <polygon points="160,52 246,198 74,198" fill={c1} fillOpacity="0.22" stroke={c1} strokeWidth="3" />
            <polygon points="160,82 214,176 106,176" fill={c0} stroke={c2} strokeWidth="2.5" />
            <circle cx="160" cy="142" r="14" fill={c1} />
            <rect x="24" y="24" width="48" height="6" fill={c1} />
            <rect x="24" y="34" width="28" height="6" fill={c2} />
            <rect x="24" y="44" width="16" height="6" fill={c3} />
          </>
        )}

        {!KNOWN_DIRECTION_IDS.includes(directionId) && (
          <>
            <circle cx="160" cy="132" r="58" fill={c1} fillOpacity="0.85" stroke={c3} strokeWidth="3.5" />
            <polygon points="82,226 160,74 238,226" fill={c2} fillOpacity="0.48" stroke={c3} strokeWidth="2.5" />
          </>
        )}

        {sampleMode === "visual_identity" && (
          <g>
            <rect x="206" y="14" width="100" height="18" fill="rgba(9,9,11,0.82)" stroke={c2} strokeOpacity="0.65" strokeWidth="1" />
            <text
              x="256"
              y="26"
              textAnchor="middle"
              fill={c3}
              fontSize="7.5"
              fontWeight="700"
              fontFamily="'JetBrains Mono', monospace"
              letterSpacing="1.6"
            >
              VISUAL IDENTITY
            </text>
          </g>
        )}

        {showReleaseOverlay &&
          renderCoverTypographySvg({
            directionId,
            pairing,
            releaseTitle,
            artistName,
            c0,
            c1,
            c2,
            c3,
          })}
      </svg>

      {/* Subtle palette ribbon at bottom edge when clean art only */}
      {!showReleaseOverlay && (
        <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/55 backdrop-blur-sm px-1.5 py-1 border border-white/15">
          {swatches.slice(0, 4).map((hex, i) => (
            <span
              key={i}
              className="w-2.5 h-2.5 rounded-full border border-white/25"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export interface DirectionSampleCoverProps {
  directionId: string;
  swatches: string[];
  directionName: string;
  releaseTitle?: string;
  artistName?: string;
  typographyPairing?: string;
  showTypography?: boolean;
  sampleMode?: "cover_art" | "visual_identity";
}

export const DirectionSampleCover: React.FC<DirectionSampleCoverProps> = ({
  directionId,
  swatches,
  directionName,
  releaseTitle = "SAMPLE",
  artistName = "Keedohub",
  typographyPairing,
  showTypography = true,
  sampleMode = "cover_art",
}) => {
  return (
    <DirectionArtworkPreview
      directionId={directionId}
      swatches={swatches}
      title={directionName}
      releaseTitle={releaseTitle}
      artistName={artistName}
      typographyPairing={typographyPairing}
      showReleaseOverlay={showTypography}
      square={true}
      sampleMode={sampleMode}
    />
  );
};

export interface VisualIdentityDirectionCatalogItem {
  id: string;
  name: string;
  familyLabel: string;
  tagline: string;
  visualLanguage: string;
  lineworkAndShading: string;
  colorStrategy: string;
  textureNotes: string;
  typographyPairing: DirectionTypographyPairing;
  avoidNotes: string;
  swatchHexes: [string, string, string, string];
  tierAccess: "free" | "pro";
}

export const ILLUSTRATED_IDENTITY_DIRECTIONS: VisualIdentityDirectionCatalogItem[] = [
  {
    id: "narrative-hip-hop-comic",
    name: "Narrative Hip-Hop Comic Art",
    familyLabel: "Comic Storytelling",
    tagline: "Expressive character illustration, rich story-driven environments, and cinematic comic-book worldbuilding.",
    visualLanguage: "Rich comic-book character universe anchored in street chronicles, studio lore, and cinematic rim-lit scenes.",
    lineworkAndShading: "Confident weighted ink outlines, painterly cel shading, crosshatched depth, and rim-light contours",
    colorStrategy: "Cinematic palettes balancing warm neon key lights, tungsten glows, and deep shadow grading",
    textureNotes: "Distressed halftone dot screens, archival paper tooth, ink bleed, analog print depth",
    typographyPairing: "comic_display",
    avoidNotes: "generic flat clip-art, stiff mannequin poses, plastic 3D airbrushing",
    swatchHexes: ["#12131A", "#FF2A5F", "#FFB703", "#3A86EF"],
    tierAccess: "free",
  },
  {
    id: "hand-inked-comic-style",
    name: "Hand-Inked Comic Style",
    familyLabel: "Hand-Drawn Comic Line Art",
    tagline: "Bold ink outlines, expressive characters, dynamic perspective, and detailed hand-drawn clothing.",
    visualLanguage: "Authentic dip-pen and brush comic illustration board art with dynamic wide-angle foreshortened stance and intricate garment folds.",
    lineworkAndShading: "Heavy weighted black ink contour outlines, tight nib-pen crosshatching, crisp cel shading",
    colorStrategy: "Electric neon lime focal glow, deep violet shadows, and warm tangerine skyline washes",
    textureNotes: "Cold-press Bristol paper tooth, authentic black India ink bleed, zero plastic 3D gloss",
    typographyPairing: "comic_display",
    avoidNotes: "glossy AI airbrushing, plastic CGI sheen, smooth blur gradients",
    swatchHexes: ["#140F2D", "#84CC16", "#F97316", "#A855F7"],
    tierAccess: "free",
  },
  {
    id: "underground-hip-hop-art",
    name: "Underground Hip-Hop Art",
    familyLabel: "Street Culture Line Art",
    tagline: "Street culture, charismatic character attitude, graffiti alleys, and authentic hand-drawn illustration.",
    visualLanguage: "Charismatic stylized protagonist grounded in brick alleyway lore, power lines, and dusk graffiti backdrops.",
    lineworkAndShading: "Crisp bold black pen-and-ink outlines, expressive caricature linework, clean two-tone shadows",
    colorStrategy: "Warm twilight coral and dusk slate balancing brick reds, denim blue, and gold highlights",
    textureNotes: "Matte comic-board linework, weathered street mural grain, zero glossy CGI sheen",
    typographyPairing: "comic_display",
    avoidNotes: "plastic 3D cartoon rendering, photoreal stock lighting, generic cyber grids",
    swatchHexes: ["#1C1917", "#EA580C", "#FACC15", "#38BDF8"],
    tierAccess: "free",
  },
  {
    id: "indie-graphic-novel-line-art",
    name: "Indie Graphic Novel Line Art",
    familyLabel: "Clean Pen & Ink Realism",
    tagline: "Clean black pen-and-ink contours, candid ensemble characters, and classic flat editorial comic color.",
    visualLanguage: "Ligne-claire pen-and-ink graphic novel identity with candid character expressions, vintage outerwear, and quiet street corners.",
    lineworkAndShading: "Uniform black fine-liner contour lines, fine anatomical hatching, flat un-blurred color blocks",
    colorStrategy: "Flat editorial print palette pairing crisp lime and coral garments with banded dusk skies",
    textureNotes: "Vintage newsprint and cotton comic paper tooth, crisp black ink registration",
    typographyPairing: "editorial_bold",
    avoidNotes: "glossy airbrushed skin, 3D CGI lighting, plastic anime gloss",
    swatchHexes: ["#18181B", "#4ADE80", "#FB7185", "#F59E0B"],
    tierAccess: "free",
  },
  {
    id: "editorial-panorama-line-art",
    name: "Editorial Panorama Line Art",
    familyLabel: "Dense Storytelling Ink",
    tagline: "Intricate hand-drawn pen-and-ink worldbuilding packed with storytelling vignettes and wash color.",
    visualLanguage: "Dense fine-nib ink illustration with watercolor washes capturing layered city transit, architecture, and ensemble stories.",
    lineworkAndShading: "Fine fountain-pen and crowquill ink linework with crisp architectural hatching detail",
    colorStrategy: "Bright editorial illustration board balanced with lively cobalt, terracotta, and ochre washes",
    textureNotes: "Hand-tinted watercolor wash texture on heavyweight illustration board",
    typographyPairing: "classic_serif",
    avoidNotes: "muddy dark gradients, blurry backgrounds, synthetic 3D renders",
    swatchHexes: ["#F8FAFC", "#1E293B", "#2563EB", "#EA580C"],
    tierAccess: "free",
  },
  {
    id: "surreal-comic-universe",
    name: "Surreal Comic Universe",
    familyLabel: "Expressive Illustration",
    tagline: "Bold ink outlines, impossible spatial architecture, and electric comic storytelling.",
    visualLanguage: "Expressive comic-book illustration with weighted ink outlines, surreal floating portals, and clear foreground-background depth.",
    lineworkAndShading: "Hand-inked variable weight outlines, rich cel-shaded planes, and dramatic rim-light contours",
    colorStrategy: "High-contrast electric foreground highlights against deep obsidian ultraviolet shadows",
    textureNotes: "Distressed screenprint halftone grain, analog comic ink bleed, matte archival depth",
    typographyPairing: "comic_display",
    avoidNotes: "flat clip-art geometry, generic 3D plastic sheen",
    swatchHexes: ["#140F2D", "#FF3D7F", "#FFB800", "#00E5FF"],
    tierAccess: "free",
  },
  {
    id: "illustrated-rap-character",
    name: "Illustrated Rap Character",
    familyLabel: "Character Storytelling",
    tagline: "Charismatic illustrated protagonist anchored in rich hip-hop & Afrobeats worldbuilding.",
    visualLanguage: "Character-driven visual identity starring grounded proportions, expressive hand gestures, tailored street styling, and studio props.",
    lineworkAndShading: "Heavy sculpted ink contours with strong directional key/rim lighting and garment crease detail",
    colorStrategy: "Deep nocturnal charcoal base lifted by sodium amber or crimson edge highlights",
    textureNotes: "Spray-textured atmosphere, crisp halftone shadow gradients, worn paper tooth",
    typographyPairing: "editorial_bold",
    avoidNotes: "stiff mannequin poses, generic stock microphone icons",
    swatchHexes: ["#111116", "#FF1E1E", "#F59E0B", "#E2E8F0"],
    tierAccess: "free",
  },
  {
    id: "graphic-novel-cinematic",
    name: "Graphic Novel Cinematic",
    familyLabel: "Narrative Ink & Shadow",
    tagline: "High-drama sequential art framing with chiaroscuro lighting and cinematic tension.",
    visualLanguage: "Widescreen graphic-novel tableau framed with crisp architectural perspective lines and chiaroscuro tension.",
    lineworkAndShading: "Chiaroscuro brush-ink shadows, rim-lit facial planes, and layered atmospheric fog",
    colorStrategy: "Controlled monochrome noir palette punctuated by one sharp emotional accent hue",
    textureNotes: "Matte Bristol-board paper tooth, fine ink splatter, subtle filmic grain",
    typographyPairing: "classic_serif",
    avoidNotes: "over-saturated rainbow clutter, slapstick distortion",
    swatchHexes: ["#0B0D12", "#DC2626", "#D97706", "#CBD5E1"],
    tierAccess: "free",
  },
  {
    id: "psychedelic-fantasy",
    name: "Psychedelic Fantasy",
    familyLabel: "Dreamlike Worlds",
    tagline: "Lush botanical dreamscapes, liquid light forms, and surreal cosmic imagination.",
    visualLanguage: "Imaginative psychedelic fantasy blending surreal organic flora, celestial landmarks, and hypnotic symmetry.",
    lineworkAndShading: "Flowing Art-Nouveau ink linework paired with luminous layered color washes",
    colorStrategy: "Iridescent twilight violets, solar amber, emerald foliage, and glowing horizon gradients",
    textureNotes: "Velvety risograph color separation, subtle paper grain, iridescent glow",
    typographyPairing: "classic_serif",
    avoidNotes: "generic fractal clip-art, muddy over-blending",
    swatchHexes: ["#1A103D", "#8B5CF6", "#10B981", "#FBBF24"],
    tierAccess: "pro",
  },
  {
    id: "neo-graffiti-illustration",
    name: "Neo-Graffiti Illustration",
    familyLabel: "Street Mural Energy",
    tagline: "Layered urban mural craft blending wildstyle momentum with illustrated characters.",
    visualLanguage: "Contemporary neo-graffiti identity uniting expressive characters, diagonal street motion, and wheatpaste poster planes.",
    lineworkAndShading: "Sharp paint-marker outlines, bevel highlights, spray-can overspray gradients",
    colorStrategy: "Asphalt obsidian contrasted with safety orange, electric cyan, and bone paper white",
    textureNotes: "Weathered wheatpaste paper tears, acrylic marker tooth, aerosol mist",
    typographyPairing: "mono_street",
    avoidNotes: "illegible wall chaos hiding the main subject, stock brick filters",
    swatchHexes: ["#18181B", "#F97316", "#06B6D4", "#FAFAFA"],
    tierAccess: "free",
  },
  {
    id: "cartoon-pop-surrealism",
    name: "Cartoon Pop Surrealism",
    familyLabel: "Pop Art Cartoon",
    tagline: "Exaggerated playful silhouettes, punchy editorial humor, and crisp Ben-Day texture.",
    visualLanguage: "Hyper-vivid modern cartoon surrealism built for unforgettable silhouette readability at avatar and poster scale.",
    lineworkAndShading: "Clean bold vector-ink outer contours with flat saturated fills and crisp cast shadows",
    colorStrategy: "Punchy pop-art color blocking ensuring the persona pops immediately",
    textureNotes: "Vintage print registration offset, halftone dot gradients, matte ink finish",
    typographyPairing: "comic_display",
    avoidNotes: "corporate Memphis flat shapes, muddy gradients",
    swatchHexes: ["#0F172A", "#EC4899", "#FACC15", "#38BDF8"],
    tierAccess: "free",
  },
  {
    id: "dark-illustrated-mythology",
    name: "Dark Illustrated Mythology",
    familyLabel: "Symbolic & Mythic",
    tagline: "Ancestral totems, obsidian silhouettes, and dramatic ember-lit storytelling.",
    visualLanguage: "Monumental dark mythological illustration rich in symbolic artifacts, regal silhouettes, and nocturnal grandeur.",
    lineworkAndShading: "Engraving-inspired fine line shading fused with sweeping matte shadow planes",
    colorStrategy: "Deep obsidian black, smoked slate, molten bronze, and crimson ember highlights",
    textureNotes: "Carved stone relief feel, dry-brush ink texture, metallic foil sheen cues",
    typographyPairing: "classic_serif",
    avoidNotes: "cheap neon horror clichés, cluttered tiny symbols",
    swatchHexes: ["#09090B", "#991B1B", "#B45309", "#D6D3D1"],
    tierAccess: "pro",
  },
  {
    id: "experimental-afrofuturist",
    name: "Experimental Afrofuturist Illustration",
    familyLabel: "Cultural Futurism",
    tagline: "West African heritage geometry fused with futuristic cosmic architecture and style.",
    visualLanguage: "Visionary Afrofuturist identity celebrating regal cultural silhouettes, woven geometric motifs, and solar-punk horizon lines.",
    lineworkAndShading: "Sculptural ink lines paired with luminous gold-leaf accents and bold textile geometry",
    colorStrategy: "Deep indigo night, warm terracotta, solar gold, and vibrant cobalt energy",
    textureNotes: "Woven textile embossing, metallic ink speckles, crisp editorial contrast",
    typographyPairing: "editorial_bold",
    avoidNotes: "generic sci-fi grids lacking cultural craft",
    swatchHexes: ["#0F172A", "#D97706", "#2563EB", "#EA580C"],
    tierAccess: "free",
  },
  {
    id: "hand-inked-underground",
    name: "Hand-Inked Underground Art",
    familyLabel: "Zine & Sketchbook",
    tagline: "Raw expressive nib-pen hatching, tactile paper grit, and indie credibility.",
    visualLanguage: "Authentic underground zine illustration drawn with expressive anatomy, off-kilter framing, and unmistakable human penmanship.",
    lineworkAndShading: "Dense nib-pen crosshatching, stark black-and-paper contrast, sharp shadow casting",
    colorStrategy: "Warm cotton paper ground, India ink black, and punchy vermilion screenprint spot color",
    textureNotes: "Heavy cold-press paper grain, torn deckle edges, translucent tape strips",
    typographyPairing: "mono_street",
    avoidNotes: "over-polished digital airbrushing, plastic 3D gradients",
    swatchHexes: ["#F5F0E6", "#18181B", "#E11D48", "#3F3F46"],
    tierAccess: "free",
  },
  {
    id: "dreamlike-illustrated-worlds",
    name: "Dreamlike Illustrated Worlds",
    familyLabel: "Atmospheric Painterly",
    tagline: "Poetic gouache-meets-illustration scenes built around mood, memory, and solitude.",
    visualLanguage: "Lush painterly worldbuilding featuring poetic architecture, solitary silhouettes under twilight skies, and emotional stillness.",
    lineworkAndShading: "Delicate organic linework blended with rich gouache washes and soft directional glow",
    colorStrategy: "Cohesive dusk rose, slate teal, warm lamp amber, and deep violet twilight grading",
    textureNotes: "Matte gouache brush texture, subtle canvas weave, delicate atmospheric grain",
    typographyPairing: "classic_serif",
    avoidNotes: "harsh digital oversharpening, crowded foreground props",
    swatchHexes: ["#1E293B", "#FB7185", "#FBBF24", "#94A3B8"],
    tierAccess: "pro",
  },
];

export const RELEASE_COVER_DIRECTIONS_META: VisualIdentityDirectionCatalogItem[] = [
  {
    id: "editorial-portrait-cover",
    name: "Editorial Portrait & Lighting",
    familyLabel: "Release Photography & Key Art",
    tagline: "Sculpted artist portraiture with dramatic studio key-light and clean streaming readability.",
    visualLanguage: "High-fashion editorial portraiture or stage silhouette calibrated for Spotify, Apple Music, and vinyl sleeves.",
    lineworkAndShading: "Cinematic key and rim lighting, deep shadow falloff, micro-contrast",
    colorStrategy: "Moody base harmonized with Artist DNA accent warmth or nocturnal highlights",
    textureNotes: "Medium-format 120 film grain, tactile matte sleeve finish",
    typographyPairing: "editorial_bold",
    avoidNotes: "cartoon exaggeration, cluttered collages",
    swatchHexes: ["#0B0D12", "#E11D48", "#F59E0B", "#E2E8F0"],
    tierAccess: "free",
  },
  {
    id: "minimalist-sleeve-typo",
    name: "Minimalist Sleeve & Typography",
    familyLabel: "Architectural Sleeve Design",
    tagline: "Restrained Swiss grid geometry, bold symbol focal point, and gallery-grade negative space.",
    visualLanguage: "Modern record sleeve centered around one iconic emblem and generous gallery breathing space.",
    lineworkAndShading: "Precision hairline geometry, subtle emboss shadows, razor-clean balance",
    colorStrategy: "Monolithic bone cream or charcoal ground punctuated by one bold signature color",
    textureNotes: "Uncoated cotton cardstock tooth, subtle letterpress impression",
    typographyPairing: "editorial_bold",
    avoidNotes: "busy backgrounds, crowded figures",
    swatchHexes: ["#F1EEE7", "#141416", "#FF1E1E", "#A1A1AA"],
    tierAccess: "free",
  },
  {
    id: "analog-35mm-film",
    name: "Analog 35mm Film Still",
    familyLabel: "Cinematic Narrative Still",
    tagline: "Late-night 35mm street realism, warm tungsten halation, and candid emotional storytelling.",
    visualLanguage: "Candid 35mm cinema still capturing wet asphalt glow, late-night solitude, or studio warmth.",
    lineworkAndShading: "Soft anamorphic halation, crushed shadows, natural atmospheric haze",
    colorStrategy: "Warm sodium amber against teal-slate midnight shadows",
    textureNotes: "Authentic 35mm film grain, organic halation",
    typographyPairing: "classic_serif",
    avoidNotes: "CGI plasticity, cartoon outlines",
    swatchHexes: ["#0F172A", "#D97706", "#0D9488", "#F8FAFC"],
    tierAccess: "free",
  },
  {
    id: "sculptural-object-still-life",
    name: "Sculptural Symbol & Still Life",
    familyLabel: "Symbolic Object Cover",
    tagline: "One iconic metaphorical object lit like museum sculpture on a rich textural surface.",
    visualLanguage: "Conceptual still-life placing one unforgettable narrative artifact at center stage.",
    lineworkAndShading: "Directional gallery spotlight, specular reflections, grounded cast shadow",
    colorStrategy: "Muted mineral tones lifted by bronze, gold, or crimson focus",
    textureNotes: "Brushed steel, travertine marble, fine-art print finish",
    typographyPairing: "classic_serif",
    avoidNotes: "cartoon mascots, noisy wallpaper patterns",
    swatchHexes: ["#18181B", "#B45309", "#DC2626", "#D6D3D1"],
    tierAccess: "free",
  },
  {
    id: "monochrome-noir-cover",
    name: "Noir Monochrome & Grain",
    familyLabel: "Silver Halide Classic",
    tagline: "Timeless black-and-white contrast, architectural shadow cuts, and poetic lyricist focus.",
    visualLanguage: "High-drama silver-gelatin monochrome framing inspired by classic jazz and austere rap sleeves.",
    lineworkAndShading: "Stark chiaroscuro contrast, deep blacks, luminous silver highlights",
    colorStrategy: "Pure obsidian black and archival paper white with optional single crimson seal",
    textureNotes: "Push-processed monochrome film grain, darkroom silver sheen",
    typographyPairing: "classic_serif",
    avoidNotes: "pastel gradients, noisy neon glow",
    swatchHexes: ["#09090B", "#27272A", "#E4E4E7", "#DC2626"],
    tierAccess: "free",
  },
  {
    id: "chrome-modern-pop",
    name: "Chrome & Modern R&B / Pop",
    familyLabel: "Liquid Light & Refraction",
    tagline: "Sculptural light refraction, frosted glass planes, and sleek contemporary DSP impact.",
    visualLanguage: "Sleek contemporary R&B and Afropop cover balancing frosted acrylic refraction and sensual minimalism.",
    lineworkAndShading: "Prismatic caustics, silky gradients, clean modern depth of field",
    colorStrategy: "Deep twilight indigo, warm rose-gold horizon, chrome silver reflections",
    textureNotes: "Frosted acrylic, water ripple refraction, ultra-clean master finish",
    typographyPairing: "editorial_bold",
    avoidNotes: "rough grunge grime, torn comic borders",
    swatchHexes: ["#1E1B4B", "#FB7185", "#38BDF8", "#F8FAFC"],
    tierAccess: "pro",
  },
  {
    id: "tactile-mixtape-collage",
    name: "Tactile Mixed-Media Collage",
    familyLabel: "Zine & Print Craft",
    tagline: "Cut photographic fragments, archival tape strips, stamp marks, and mixtape energy.",
    visualLanguage: "Physical cut-and-paste release cover layering candid cutouts, Xerox grain, and mixtape energy.",
    lineworkAndShading: "Hard torn-paper edges, subtle cast shadows, Risograph ink overprints",
    colorStrategy: "Warm newsprint paper contrasted with black ink, safety orange, and cyan accents",
    textureNotes: "Deckled paper edges, masking tape grain, fold marks",
    typographyPairing: "mono_street",
    avoidNotes: "sterile corporate gradients, glossy 3D renders",
    swatchHexes: ["#1C1917", "#F97316", "#F5F0E6", "#06B6D4"],
    tierAccess: "free",
  },
  {
    id: "inherit-artist-visual-identity",
    name: "Match Artist Visual Identity",
    familyLabel: "Artist DNA Signature",
    tagline: "Directly carries your approved Artist Visual Identity universe, palette, and art style.",
    visualLanguage: "Direct continuation of the artist's approved Visual Identity — translating their aesthetic universe onto release cover art.",
    lineworkAndShading: "Guided by the artist's approved Visual Identity spec and signature visual medium",
    colorStrategy: "Calibrated 1:1 to the artist's approved Artist DNA palette and visual world",
    textureNotes: "Matched to the artist's approved surface and craft guidelines",
    typographyPairing: "editorial_bold",
    avoidNotes: "off-brand palettes or forbidden styles in Artist DNA",
    swatchHexes: ["#111116", "#FF1E1E", "#F59E0B", "#F1EEE7"],
    tierAccess: "free",
  },
];

export interface VisualIdentityPalette {
  primary: string;
  secondary: string;
  accent: string;
  canvas: string;
  ink: string;
}

export function normalizeIdentityHex(hex?: string, fallback = "#171717"): string {
  const clean = String(hex || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean.toUpperCase() : fallback;
}

export function getHexLuminance(hex: string): number {
  const clean = normalizeIdentityHex(hex, "#171717").slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isDefaultKeedoPalette(palette?: Partial<VisualIdentityPalette> | null): boolean {
  if (!palette || typeof palette !== "object") return true;
  const p = normalizeIdentityHex(palette.primary, "");
  const s = normalizeIdentityHex(palette.secondary, "");
  const a = normalizeIdentityHex(palette.accent, "");
  const c = normalizeIdentityHex(palette.canvas, "");
  const i = normalizeIdentityHex(palette.ink, "");
  return (
    (!p || p === "#171717") &&
    (!s || s === "#262626") &&
    (!a || a === "#FF1E1E") &&
    (!c || c === "#F1EEE7") &&
    (!i || i === "#080808")
  );
}

export function derivePaletteFromStyle(
  style: VisualIdentityDirectionCatalogItem
): VisualIdentityPalette {
  const [s0, s1, s2, s3] = style.swatchHexes;
  const isLightFirst = getHexLuminance(s0) > 0.65;
  if (isLightFirst) {
    return {
      primary: normalizeIdentityHex(s1, "#1E293B"),
      secondary: normalizeIdentityHex(s2, "#2563EB"),
      accent: normalizeIdentityHex(s3, "#EA580C"),
      canvas: normalizeIdentityHex(s0, "#F8FAFC"),
      ink: "#111827",
    };
  }
  const hasLightNeutral4th = getHexLuminance(s3) > 0.55;
  return {
    primary: normalizeIdentityHex(s0, "#09090B"),
    secondary: normalizeIdentityHex(s2, "#3F3F46"),
    accent: normalizeIdentityHex(s1, "#B45309"),
    canvas: hasLightNeutral4th ? normalizeIdentityHex(s3, "#F4EFE6") : "#F4EFE6",
    ink: "#0B0D12",
  };
}

export function deriveFontsFromPairing(pairing: string): { heading: string; body: string } {
  switch (pairing) {
    case "classic_serif":
      return { heading: "Playfair Display", body: "Lora" };
    case "comic_display":
      return { heading: "Bricolage Grotesque", body: "Plus Jakarta Sans" };
    case "mono_street":
      return { heading: "Oswald", body: "DM Sans" };
    default:
      return { heading: "Space Grotesk", body: "Plus Jakarta Sans" };
  }
}

export interface ResolvedArtistVisualIdentity {
  source: "approved" | "selected_style" | "custom_dna" | "default";
  statusLabel: string;
  directionId?: string;
  directionName: string;
  versionId?: string;
  versionNumber?: number;
  styleItem: VisualIdentityDirectionCatalogItem | null;
  palette: VisualIdentityPalette;
  headingFont: string;
  bodyFont: string;
}

export function resolveActiveArtistVisualIdentity(
  artistDNA: Record<string, any> | null | undefined
): ResolvedArtistVisualIdentity {
  const dna = artistDNA && typeof artistDNA === "object" ? artistDNA : null;
  const approvedVi =
    dna?.visualIdentity &&
    typeof dna.visualIdentity === "object" &&
    dna.visualIdentity.status === "approved"
      ? dna.visualIdentity
      : dna?.preferences?.visualIdentity &&
          typeof dna.preferences.visualIdentity === "object" &&
          dna.preferences.visualIdentity.status === "approved"
        ? dna.preferences.visualIdentity
        : null;

  const directionId = String(
    approvedVi?.visualDirectionId ||
      dna?.personalBrandSystem?.artist?.visualDirectionId ||
      ""
  ).trim();
  const styleItem = directionId
    ? ILLUSTRATED_IDENTITY_DIRECTIONS.find((d) => d.id === directionId) || null
    : null;

  const savedTopColours =
    dna?.preferredColours && typeof dna.preferredColours === "object"
      ? dna.preferredColours
      : null;
  const savedPrefColours =
    dna?.preferences?.preferredColours && typeof dna.preferences.preferredColours === "object"
      ? dna.preferences.preferredColours
      : null;
  const activeSavedColours = !isDefaultKeedoPalette(savedTopColours)
    ? savedTopColours
    : !isDefaultKeedoPalette(savedPrefColours)
      ? savedPrefColours
      : savedTopColours || savedPrefColours || null;

  const styleDerived = styleItem ? derivePaletteFromStyle(styleItem) : null;
  const styleFonts = styleItem ? deriveFontsFromPairing(styleItem.typographyPairing) : null;

  if (approvedVi) {
    const rawPal = approvedVi.colorPalette || styleDerived || activeSavedColours || {};
    return {
      source: "approved",
      statusLabel: "Approved Visual Identity",
      directionId: styleItem?.id || directionId || undefined,
      directionName: approvedVi.directionName || styleItem?.name || "Approved Identity",
      versionId: approvedVi.id,
      versionNumber: approvedVi.versionNumber || 1,
      styleItem,
      palette: {
        primary: normalizeIdentityHex(rawPal.primary, styleDerived?.primary || "#171717"),
        secondary: normalizeIdentityHex(rawPal.secondary, styleDerived?.secondary || "#262626"),
        accent: normalizeIdentityHex(rawPal.accent, styleDerived?.accent || "#FF1E1E"),
        canvas: normalizeIdentityHex(rawPal.canvas, styleDerived?.canvas || "#F1EEE7"),
        ink: normalizeIdentityHex(rawPal.ink, styleDerived?.ink || "#080808"),
      },
      headingFont:
        approvedVi.typographyDirection?.headingFont ||
        dna?.typographyPreferences?.headingFont ||
        styleFonts?.heading ||
        "Space Grotesk",
      bodyFont:
        approvedVi.typographyDirection?.bodyFont ||
        dna?.typographyPreferences?.bodyFont ||
        styleFonts?.body ||
        "Plus Jakarta Sans",
    };
  }

  if (styleItem && styleDerived) {
    const customPal =
      activeSavedColours && !isDefaultKeedoPalette(activeSavedColours)
        ? activeSavedColours
        : null;
    return {
      source: "selected_style",
      statusLabel: "Selected Visual Identity Style",
      directionId: styleItem.id,
      directionName: styleItem.name,
      styleItem,
      palette: customPal
        ? {
            primary: normalizeIdentityHex(customPal.primary, styleDerived.primary),
            secondary: normalizeIdentityHex(customPal.secondary, styleDerived.secondary),
            accent: normalizeIdentityHex(customPal.accent, styleDerived.accent),
            canvas: normalizeIdentityHex(customPal.canvas, styleDerived.canvas),
            ink: normalizeIdentityHex(customPal.ink, styleDerived.ink),
          }
        : styleDerived,
      headingFont:
        dna?.typographyPreferences?.headingFont || styleFonts?.heading || "Space Grotesk",
      bodyFont:
        dna?.typographyPreferences?.bodyFont || styleFonts?.body || "Plus Jakarta Sans",
    };
  }

  if (activeSavedColours && !isDefaultKeedoPalette(activeSavedColours)) {
    return {
      source: "custom_dna",
      statusLabel: "Artist DNA Palette",
      directionId: directionId || undefined,
      directionName: dna?.visualDirection || "Custom Artist DNA",
      styleItem: null,
      palette: {
        primary: normalizeIdentityHex(activeSavedColours.primary, "#171717"),
        secondary: normalizeIdentityHex(activeSavedColours.secondary, "#262626"),
        accent: normalizeIdentityHex(activeSavedColours.accent, "#FF1E1E"),
        canvas: normalizeIdentityHex(activeSavedColours.canvas, "#F1EEE7"),
        ink: normalizeIdentityHex(activeSavedColours.ink, "#080808"),
      },
      headingFont: dna?.typographyPreferences?.headingFont || "Space Grotesk",
      bodyFont: dna?.typographyPreferences?.bodyFont || "Plus Jakarta Sans",
    };
  }

  return {
    source: "default",
    statusLabel: "Default Palette",
    directionName: "KeedoHub Baseline",
    styleItem: null,
    palette: {
      primary: "#171717",
      secondary: "#262626",
      accent: "#FF1E1E",
      canvas: "#F1EEE7",
      ink: "#080808",
    },
    headingFont: dna?.typographyPreferences?.headingFont || "Space Grotesk",
    bodyFont: dna?.typographyPreferences?.bodyFont || "Plus Jakarta Sans",
  };
}
