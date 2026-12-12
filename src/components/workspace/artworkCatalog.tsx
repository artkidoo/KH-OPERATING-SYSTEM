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

interface DirectionPreviewProps {
  directionId: string;
  swatches: string[];
  title?: string;
}

export const DirectionArtworkPreview: React.FC<DirectionPreviewProps> = ({
  directionId,
  swatches,
  title,
}) => {
  const c0 = swatches[0] || "#140F2D";
  const c1 = swatches[1] || "#FF1E1E";
  const c2 = swatches[2] || "#F59E0B";
  const c3 = swatches[3] || "#E2E8F0";

  const patternId = `halftone-${directionId.replace(/[^a-z0-9]/gi, "")}`;

  return (
    <div
      className="relative w-full aspect-[16/10] overflow-hidden border border-white/10"
      style={{ backgroundColor: c0 }}
      aria-label={title ? `${title} visual preview` : "Creative direction preview"}
    >
      <svg
        viewBox="0 0 320 200"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${patternId}`} cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor={c1} stopOpacity="0.45" />
            <stop offset="55%" stopColor={c2} stopOpacity="0.18" />
            <stop offset="100%" stopColor={c0} stopOpacity="0" />
          </radialGradient>
          <pattern id={patternId} width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.1" fill={c3} fillOpacity="0.16" />
          </pattern>
        </defs>

        <rect width="320" height="200" fill={c0} />
        <rect width="320" height="200" fill={`url(#glow-${patternId})`} />
        <rect width="320" height="200" fill={`url(#${patternId})`} />

        {directionId === "surreal-comic-universe" && (
          <>
            <circle cx="228" cy="64" r="46" fill={c2} fillOpacity="0.88" />
            <circle cx="228" cy="64" r="56" fill="none" stroke={c3} strokeWidth="2" strokeDasharray="6 4" />
            <polygon points="36,196 138,76 238,196" fill={c1} fillOpacity="0.86" stroke={c0} strokeWidth="4" />
            <rect x="86" y="42" width="54" height="54" transform="rotate(-14 113 69)" fill={c3} fillOpacity="0.9" stroke={c0} strokeWidth="4" />
            <path d="M18 148 Q 160 110 302 152" fill="none" stroke={c3} strokeWidth="3" />
          </>
        )}

        {directionId === "illustrated-rap-character" && (
          <>
            <rect x="0" y="132" width="320" height="68" fill={c1} fillOpacity="0.22" />
            <circle cx="160" cy="84" r="58" fill={c2} fillOpacity="0.92" />
            <path d="M104 200 C 110 132, 210 132, 216 200 Z" fill={c0} stroke={c3} strokeWidth="3.5" />
            <circle cx="160" cy="86" r="24" fill={c0} stroke={c3} strokeWidth="3.5" />
            <path d="M138 78 L182 78" stroke={c1} strokeWidth="5" strokeLinecap="round" />
            <rect x="28" y="34" width="24" height="72" fill={c1} fillOpacity="0.7" />
            <rect x="268" y="48" width="20" height="56" fill={c3} fillOpacity="0.28" />
          </>
        )}

        {directionId === "graphic-novel-cinematic" && (
          <>
            <polygon points="0,0 190,0 110,200 0,200" fill={c1} fillOpacity="0.28" />
            <rect x="200" y="28" width="84" height="172" fill={c2} fillOpacity="0.24" stroke={c3} strokeOpacity="0.35" strokeWidth="1.5" />
            <path d="M68 200 L108 82 L148 112 L176 200 Z" fill={c0} stroke={c3} strokeWidth="2.5" />
            <circle cx="114" cy="64" r="16" fill={c3} />
            <line x1="0" y1="158" x2="320" y2="124" stroke={c1} strokeWidth="2.5" />
          </>
        )}

        {directionId === "psychedelic-fantasy" && (
          <>
            <circle cx="160" cy="96" r="64" fill="none" stroke={c2} strokeWidth="3" />
            <circle cx="160" cy="96" r="42" fill={c1} fillOpacity="0.65" stroke={c3} strokeWidth="2" />
            <path d="M20 176 Q 90 92 160 144 T 300 112" fill="none" stroke={c2} strokeWidth="5" />
            <path d="M20 194 Q 100 120 176 164 T 304 146" fill="none" stroke={c3} strokeOpacity="0.7" strokeWidth="2.5" />
            <circle cx="84" cy="52" r="14" fill={c3} fillOpacity="0.85" />
          </>
        )}

        {directionId === "neo-graffiti-illustration" && (
          <>
            <polygon points="18,162 276,26 304,68 46,204" fill={c1} fillOpacity="0.82" />
            <polygon points="44,44 148,28 134,110 26,96" fill={c2} fillOpacity="0.85" stroke={c0} strokeWidth="4" />
            <path d="M96 170 L176 62 L236 168 Z" fill={c3} fillOpacity="0.92" stroke={c0} strokeWidth="4" />
            <circle cx="242" cy="140" r="22" fill={c0} stroke={c2} strokeWidth="4" />
          </>
        )}

        {directionId === "cartoon-pop-surrealism" && (
          <>
            <rect x="24" y="24" width="272" height="152" fill={c1} fillOpacity="0.22" stroke={c3} strokeWidth="3" />
            <circle cx="108" cy="98" r="44" fill={c2} stroke={c0} strokeWidth="4" />
            <rect x="158" y="54" width="90" height="90" rx="18" fill={c1} stroke={c0} strokeWidth="4" />
            <circle cx="203" cy="99" r="18" fill={c3} stroke={c0} strokeWidth="3" />
          </>
        )}

        {directionId === "dark-illustrated-mythology" && (
          <>
            <polygon points="160,22 232,174 88,174" fill="none" stroke={c2} strokeWidth="3" />
            <circle cx="160" cy="88" r="26" fill={c1} fillOpacity="0.88" stroke={c3} strokeWidth="2" />
            <path d="M112 186 L160 96 L208 186 Z" fill={c0} stroke={c2} strokeWidth="2.5" />
            <line x1="60" y1="88" x2="260" y2="88" stroke={c3} strokeOpacity="0.35" strokeWidth="1.5" />
          </>
        )}

        {directionId === "experimental-afrofuturist" && (
          <>
            <circle cx="160" cy="92" r="56" fill="none" stroke={c1} strokeWidth="5" />
            <circle cx="160" cy="92" r="36" fill={c2} fillOpacity="0.88" />
            <polygon points="160,26 196,92 160,158 124,92" fill={c0} stroke={c3} strokeWidth="3" />
            <path d="M40 168 L112 132 L208 132 L280 168" fill="none" stroke={c1} strokeWidth="3" />
          </>
        )}

        {directionId === "hand-inked-underground" && (
          <>
            <rect x="18" y="18" width="284" height="164" fill="none" stroke={c1} strokeWidth="3" strokeDasharray="10 4" />
            <path d="M54 166 C 88 54, 154 54, 184 166" fill="none" stroke={c1} strokeWidth="5" />
            <circle cx="218" cy="78" r="28" fill={c2} stroke={c1} strokeWidth="3.5" />
            <line x1="36" y1="126" x2="284" y2="92" stroke={c1} strokeWidth="2.5" />
          </>
        )}

        {directionId === "dreamlike-illustrated-worlds" && (
          <>
            <circle cx="212" cy="64" r="32" fill={c2} fillOpacity="0.88" />
            <path d="M0 132 Q 96 102 182 138 T 320 120 L 320 200 L 0 200 Z" fill={c1} fillOpacity="0.55" />
            <path d="M0 156 Q 112 132 214 162 T 320 148 L 320 200 L 0 200 Z" fill={c0} fillOpacity="0.85" />
            <rect x="92" y="114" width="12" height="36" fill={c3} fillOpacity="0.9" />
          </>
        )}

        {![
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
        ].includes(directionId) && (
          <>
            <circle cx="160" cy="96" r="48" fill={c1} fillOpacity="0.85" stroke={c3} strokeWidth="3" />
            <polygon points="88,168 160,54 232,168" fill={c2} fillOpacity="0.45" stroke={c3} strokeWidth="2.5" />
          </>
        )}
      </svg>

      {/* Subtle palette ribbon at bottom edge */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/55 backdrop-blur-sm px-1.5 py-1 border border-white/15">
        {swatches.slice(0, 4).map((hex, i) => (
          <span
            key={i}
            className="w-2.5 h-2.5 rounded-full border border-white/25"
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  );
};
