import crypto from "crypto";

export type StyleBackgroundMotif =
  | "editorial_frame"
  | "diagonal_slash"
  | "concentric_rings"
  | "split_monolith"
  | "corner_brackets"
  | "swiss_crossgrid";

export type StyleTypographyMood =
  | "editorial_serif"
  | "brutalist_narrow"
  | "swiss_clean"
  | "kinetic_club"
  | "warm_analog";

export type StyleThemeMode = "dark" | "light";

export interface StyleArchetype {
  id: string;
  name: string;
  themeMode: StyleThemeMode;
  genreKeywords: string[];
  moodKeywords: string[];
  bgHex: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  defaultMotif: StyleBackgroundMotif;
  typographyMood: StyleTypographyMood;
}

export interface StyleFontSpec {
  displayFont: string;
  bodyFont: string;
  monoFont: string;
}

export interface ArtistStyleSignature {
  seedHex: string;
  seedTag: string;
  archetypeId: string;
  archetypeName: string;
  themeMode: StyleThemeMode;
  bgHex: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  cardSurface: string;
  cardBorder: string;
  hairlineStroke: string;
  motif: StyleBackgroundMotif;
  typographyMood: StyleTypographyMood;
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  spot1X: number;
  spot1Y: number;
  spot2X: number;
  spot2Y: number;
  gridInset: number;
  accentBarSide: "top" | "left" | "split";
  usedCustomPalette: boolean;
}

const FONT_SPECS: Record<StyleTypographyMood, StyleFontSpec> = {
  editorial_serif: {
    displayFont: "Liberation-Serif-Bold",
    bodyFont: "Liberation-Serif",
    monoFont: "JetBrains-Mono-Bold",
  },
  brutalist_narrow: {
    displayFont: "Liberation-Sans-Narrow-Bold",
    bodyFont: "Liberation-Sans-Narrow",
    monoFont: "JetBrains-Mono-Bold",
  },
  swiss_clean: {
    displayFont: "Liberation-Sans-Bold",
    bodyFont: "Liberation-Sans",
    monoFont: "DejaVu-Sans-Mono-Bold",
  },
  kinetic_club: {
    displayFont: "DejaVu-Sans-Bold",
    bodyFont: "DejaVu-Sans",
    monoFont: "JetBrains-Mono-Bold",
  },
  warm_analog: {
    displayFont: "DejaVu-Serif-Bold",
    bodyFont: "Liberation-Sans",
    monoFont: "DejaVu-Sans-Mono-Bold",
  },
};

export const STYLE_ARCHETYPES: StyleArchetype[] = [
  {
    id: "lagos_terracotta",
    name: "Lagos Sunset Terracotta",
    themeMode: "dark",
    genreKeywords: ["afro", "afrobeats", "afro-fusion", "highlife", "amapiano", "alte"],
    moodKeywords: ["sunset", "warm", "terracotta", "clay", "earth", "golden", "heritage"],
    bgHex: "#140D0A",
    primaryHex: "#2B1810",
    secondaryHex: "#432519",
    accentHex: "#F97316",
    defaultMotif: "concentric_rings",
    typographyMood: "warm_analog",
  },
  {
    id: "midnight_cobalt",
    name: "Midnight Cobalt Chrome",
    themeMode: "dark",
    genreKeywords: ["electronic", "synth", "house", "techno", "alt-r&b", "pop", "drill"],
    moodKeywords: ["chrome", "cobalt", "midnight", "future", "neon", "electric", "blue", "cool"],
    bgHex: "#080D1A",
    primaryHex: "#111D38",
    secondaryHex: "#1E3158",
    accentHex: "#38BDF8",
    defaultMotif: "diagonal_slash",
    typographyMood: "kinetic_club",
  },
  {
    id: "amber_film_noir",
    name: "Warm Amber Film Noir",
    themeMode: "dark",
    genreKeywords: ["soul", "jazz", "r&b", "gospel", "afro-soul", "acoustic"],
    moodKeywords: ["amber", "film", "grain", "noir", "vintage", "analog", "cinema", "candle"],
    bgHex: "#120F0A",
    primaryHex: "#231C11",
    secondaryHex: "#382C1B",
    accentHex: "#F59E0B",
    defaultMotif: "editorial_frame",
    typographyMood: "editorial_serif",
  },
  {
    id: "emerald_studio_luxe",
    name: "Emerald Studio Luxe",
    themeMode: "dark",
    genreKeywords: ["afro-fusion", "reggae", "dancehall", "dub", "lofi", "instrumental"],
    moodKeywords: ["emerald", "green", "sage", "luxe", "studio", "forest", "jade", "botanical"],
    bgHex: "#081410",
    primaryHex: "#102820",
    secondaryHex: "#1A3D31",
    accentHex: "#10B981",
    defaultMotif: "split_monolith",
    typographyMood: "swiss_clean",
  },
  {
    id: "ultraviolet_club",
    name: "Ultraviolet Club Pulse",
    themeMode: "dark",
    genreKeywords: ["hip-hop", "trap", "rap", "club", "hyperpop", "electro", "grime"],
    moodKeywords: ["purple", "violet", "club", "night", "party", "psychedelic", "lavender", "ultraviolet"],
    bgHex: "#10091A",
    primaryHex: "#211235",
    secondaryHex: "#341C52",
    accentHex: "#C084FC",
    defaultMotif: "diagonal_slash",
    typographyMood: "kinetic_club",
  },
  {
    id: "copper_desert",
    name: "Copper Desert Horizon",
    themeMode: "dark",
    genreKeywords: ["folk", "country", "indie", "rock", "desert", "blues", "americana"],
    moodKeywords: ["copper", "rust", "sand", "desert", "bronze", "horizon", "dust"],
    bgHex: "#160E0C",
    primaryHex: "#2D1C17",
    secondaryHex: "#462B23",
    accentHex: "#E07A5F",
    defaultMotif: "corner_brackets",
    typographyMood: "warm_analog",
  },
  {
    id: "rose_quartz_velvet",
    name: "Rose Quartz Velvet",
    themeMode: "dark",
    genreKeywords: ["r&b", "bedroom", "dream", "alt-pop", "ballad", "vocal"],
    moodKeywords: ["rose", "pink", "velvet", "dreamy", "soft", "intimate", "magenta", "berry"],
    bgHex: "#160A12",
    primaryHex: "#2D1424",
    secondaryHex: "#472039",
    accentHex: "#F472B6",
    defaultMotif: "concentric_rings",
    typographyMood: "editorial_serif",
  },
  {
    id: "obsidian_crimson",
    name: "Obsidian Crimson Editorial",
    themeMode: "dark",
    genreKeywords: ["hip-hop", "rap", "rock", "punk", "metal", "grime", "afro-trap"],
    moodKeywords: ["red", "crimson", "brutalist", "sharp", "bold", "editorial", "blood", "aggressive"],
    bgHex: "#0D0A0B",
    primaryHex: "#1E1215",
    secondaryHex: "#331C21",
    accentHex: "#EF4444",
    defaultMotif: "swiss_crossgrid",
    typographyMood: "brutalist_narrow",
  },
  {
    id: "raw_concrete_zine",
    name: "Raw Concrete & Acid Lime",
    themeMode: "dark",
    genreKeywords: ["street", "alt", "punk", "garage", "uk", "bass", "experimental"],
    moodKeywords: ["concrete", "acid", "lime", "zine", "raw", "underground", "industrial", "mono"],
    bgHex: "#0E100E",
    primaryHex: "#1B1F1B",
    secondaryHex: "#2B322B",
    accentHex: "#A3E635",
    defaultMotif: "swiss_crossgrid",
    typographyMood: "brutalist_narrow",
  },
  {
    id: "indigo_highlife_gold",
    name: "Indigo Highlife Gold",
    themeMode: "dark",
    genreKeywords: ["highlife", "afro-pop", "afrobeats", "fuji", "juju", "afro-jazz", "soul"],
    moodKeywords: ["indigo", "royal", "gold", "brass", "luxury", "festival", "horn"],
    bgHex: "#0A0C1B",
    primaryHex: "#151A36",
    secondaryHex: "#232A52",
    accentHex: "#EAB308",
    defaultMotif: "editorial_frame",
    typographyMood: "editorial_serif",
  },
  {
    id: "teal_lagoon_wave",
    name: "Teal Lagoon Coastal",
    themeMode: "dark",
    genreKeywords: ["tropical", "caribbean", "soca", "afro-swing", "chill", "ambient", "wave"],
    moodKeywords: ["teal", "ocean", "coastal", "lagoon", "fresh", "cyan", "water", "summer"],
    bgHex: "#071316",
    primaryHex: "#0F262C",
    secondaryHex: "#183C45",
    accentHex: "#2DD4BF",
    defaultMotif: "split_monolith",
    typographyMood: "swiss_clean",
  },
  {
    id: "graphite_silver_mono",
    name: "Graphite Silver Minimal",
    themeMode: "dark",
    genreKeywords: ["classical", "piano", "minimal", "ambient", "indie", "singer-songwriter", "spoken"],
    moodKeywords: ["minimal", "silver", "monochrome", "clean", "architectural", "sparse", "quiet"],
    bgHex: "#0D0E11",
    primaryHex: "#1A1D24",
    secondaryHex: "#2B303B",
    accentHex: "#CBD5E1",
    defaultMotif: "corner_brackets",
    typographyMood: "swiss_clean",
  },
  // Light Editorial Paper Themes
  {
    id: "ivory_vinyl_editorial",
    name: "Ivory Vinyl Editorial",
    themeMode: "light",
    genreKeywords: ["soul", "jazz", "acoustic", "indie", "folk", "alt-r&b", "afro-soul"],
    moodKeywords: ["ivory", "cream", "paper", "light", "vinyl", "daylight", "magazine", "editorial"],
    bgHex: "#F5F0E6",
    primaryHex: "#E7DDC8",
    secondaryHex: "#D4C4A8",
    accentHex: "#C2410C",
    defaultMotif: "editorial_frame",
    typographyMood: "editorial_serif",
  },
  {
    id: "cream_paper_zine",
    name: "Cream Paper Brutalist Zine",
    themeMode: "light",
    genreKeywords: ["alt", "rock", "punk", "hip-hop", "street", "experimental", "pop"],
    moodKeywords: ["zine", "poster", "print", "paper", "light", "streetwear", "poster", "gallery"],
    bgHex: "#FAF6ED",
    primaryHex: "#EFE6D5",
    secondaryHex: "#DFD0B8",
    accentHex: "#DC2626",
    defaultMotif: "swiss_crossgrid",
    typographyMood: "brutalist_narrow",
  },
  {
    id: "warm_linen_acoustic",
    name: "Warm Linen Botanical",
    themeMode: "light",
    genreKeywords: ["acoustic", "gospel", "folk", "lofi", "afro-fusion", "highlife", "chill"],
    moodKeywords: ["linen", "warm", "botanical", "sage", "daylight", "organic", "clean", "light"],
    bgHex: "#F2EDE4",
    primaryHex: "#E4DDD0",
    secondaryHex: "#CEC2AE",
    accentHex: "#047857",
    defaultMotif: "corner_brackets",
    typographyMood: "warm_analog",
  },
  {
    id: "silver_gallery_swiss",
    name: "Silver Gallery Swiss",
    themeMode: "light",
    genreKeywords: ["electronic", "ambient", "classical", "minimal", "pop", "synth"],
    moodKeywords: ["swiss", "gallery", "white", "silver", "modern", "minimal", "light", "architectural"],
    bgHex: "#F3F4F6",
    primaryHex: "#E5E7EB",
    secondaryHex: "#D1D5DB",
    accentHex: "#1D4ED8",
    defaultMotif: "split_monolith",
    typographyMood: "swiss_clean",
  },
];

export const STYLE_PRESET_SUMMARIES = STYLE_ARCHETYPES.map((a) => ({
  id: a.id,
  name: a.name,
  themeMode: a.themeMode,
  bgHex: a.bgHex,
  primaryHex: a.primaryHex,
  secondaryHex: a.secondaryHex,
  accentHex: a.accentHex,
  typographyMood: a.typographyMood,
}));

const ALL_MOTIFS: StyleBackgroundMotif[] = [
  "editorial_frame",
  "diagonal_slash",
  "concentric_rings",
  "split_monolith",
  "corner_brackets",
  "swiss_crossgrid",
];

function hashBytes(seed: string): Buffer {
  return crypto.createHash("sha256").update(seed).digest();
}

function normalizeHex(raw: string | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const clean = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  return null;
}

function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hexRelativeLuminance(hex: string): number {
  const clean = hex.replace(/^#/, "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toByte = (v: number) =>
    Math.round(Math.max(0, Math.min(255, (v + m) * 255)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function shiftHexVariant(hex: string, hueDelta: number, lightDelta: number, minL = 4, maxL = 94): string {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h + hueDelta, s, Math.max(minL, Math.min(maxL, l + lightDelta)));
}

function resolveTypographyMood(raw?: string, fallback: StyleTypographyMood = "brutalist_narrow"): StyleTypographyMood {
  const v = String(raw || "").trim().toLowerCase();
  if (!v) return fallback;
  if (v === "editorial_serif" || v.includes("serif") || v.includes("editorial")) return "editorial_serif";
  if (v === "swiss_clean" || v.includes("swiss") || v.includes("clean") || v.includes("minimal")) return "swiss_clean";
  if (v === "kinetic_club" || v.includes("kinetic") || v.includes("club") || v.includes("modern")) return "kinetic_club";
  if (v === "warm_analog" || v.includes("analog") || v.includes("warm") || v.includes("hand")) return "warm_analog";
  if (v === "brutalist_narrow" || v.includes("brutal") || v.includes("bold") || v.includes("narrow")) return "brutalist_narrow";
  return fallback;
}

/**
 * Generates a deterministic, artist- and release-unique visual identity signature
 * so millions of independent releases never share identical default templates.
 * Explicit Artist DNA style presets, light/dark mode, and color preferences always apply cleanly.
 */
export function deriveArtistStyleSignature(params: {
  workspaceId: string;
  releaseId: string;
  artistName: string;
  genre: string;
  visualMood?: string;
  visualVibe?: string;
  themeMode?: "auto" | "dark" | "light";
  typographyMood?: string;
  customPrimary?: string;
  customSecondary?: string;
  customAccent?: string;
  seedOffset?: number;
}): ArtistStyleSignature {
  const moodText = `${params.genre || ""} ${params.visualMood || ""} ${params.visualVibe || ""}`.toLowerCase();
  const seedInput = [
    params.workspaceId || "ws",
    params.releaseId || "rel",
    params.artistName || "artist",
    params.genre || "music",
    params.visualMood || "",
    params.visualVibe || "",
    params.themeMode || "auto",
    String(params.seedOffset || 0),
  ].join("::");
  const digest = hashBytes(seedInput);
  const seedHex = digest.toString("hex");
  const seedTag = seedHex.slice(0, 8).toUpperCase();

  // Direct archetype preset match if Artist DNA picked an explicit vibe preset
  const explicitVibe = params.visualVibe
    ? STYLE_ARCHETYPES.find((a) => a.id === params.visualVibe || a.name.toLowerCase() === params.visualVibe!.toLowerCase())
    : undefined;

  const requestedMode = params.themeMode === "light" || params.themeMode === "dark" ? params.themeMode : null;
  const candidatePool = requestedMode
    ? STYLE_ARCHETYPES.filter((a) => a.themeMode === requestedMode)
    : STYLE_ARCHETYPES;

  const scored = candidatePool
    .map((arch, idx) => {
      let score = 0;
      for (const kw of arch.moodKeywords) {
        if (moodText.includes(kw)) score += 3;
      }
      for (const kw of arch.genreKeywords) {
        if (moodText.includes(kw)) score += 2;
      }
      const jitter = digest[(idx * 2) % digest.length] / 255;
      return { arch, score: score + jitter * 2.4 };
    })
    .sort((a, b) => b.score - a.score);

  const chosen = explicitVibe || scored[0]?.arch || STYLE_ARCHETYPES[0];

  const hueShift = (digest[3] % 29) - 14;
  const lightShift = (digest[4] % 7) - 3;
  const accentHueShift = (digest[5] % 25) - 12;

  const explicitPrimary = normalizeHex(params.customPrimary);
  const explicitSecondary = normalizeHex(params.customSecondary);
  const explicitAccent = normalizeHex(params.customAccent);
  const usedCustomPalette = Boolean(explicitPrimary || explicitSecondary || explicitAccent);

  const themeMode: StyleThemeMode =
    requestedMode ||
    (explicitPrimary
      ? hexRelativeLuminance(explicitPrimary) > 0.56
        ? "light"
        : "dark"
      : chosen.themeMode);

  const isLight = themeMode === "light";

  const bgHex = explicitPrimary
    ? isLight
      ? shiftHexVariant(explicitPrimary, 0, 6, 72, 96)
      : shiftHexVariant(explicitPrimary, 0, -4, 4, 24)
    : isLight
    ? shiftHexVariant(chosen.bgHex, hueShift, lightShift > 0 ? 1 : -1, 84, 96)
    : shiftHexVariant(chosen.bgHex, hueShift, lightShift > 0 ? 1 : -1, 4, 18);

  const primaryHex =
    explicitPrimary ||
    (isLight
      ? shiftHexVariant(chosen.primaryHex, hueShift, lightShift, 74, 92)
      : shiftHexVariant(chosen.primaryHex, hueShift, lightShift, 8, 28));

  const secondaryHex =
    explicitSecondary ||
    (isLight
      ? shiftHexVariant(chosen.secondaryHex, hueShift, lightShift, 64, 86)
      : shiftHexVariant(chosen.secondaryHex, hueShift, lightShift, 14, 38));

  const accentHex = explicitAccent || shiftHexVariant(chosen.accentHex, accentHueShift, 0, 28, 72);

  const motif =
    digest[6] % 2 === 0 ? chosen.defaultMotif : ALL_MOTIFS[digest[7] % ALL_MOTIFS.length];
  const typographyMood = resolveTypographyMood(params.typographyMood, chosen.typographyMood);
  const fontSpec = FONT_SPECS[typographyMood];

  const spot1X = 160 + (digest[8] % 780);
  const spot1Y = 120 + (digest[9] % 340);
  const spot2X = 120 + (digest[10] % 820);
  const spot2Y = 660 + (digest[11] % 340);
  const gridInset = 36 + (digest[12] % 34);
  const accentBarSide: ArtistStyleSignature["accentBarSide"] =
    digest[13] % 3 === 0 ? "top" : digest[13] % 3 === 1 ? "left" : "split";

  return {
    seedHex,
    seedTag,
    archetypeId: chosen.id,
    archetypeName: usedCustomPalette ? `${chosen.name} (Custom Palette)` : chosen.name,
    themeMode,
    bgHex,
    primaryHex,
    secondaryHex,
    accentHex,
    inkPrimary: isLight ? "#111318" : "#F8FAFC",
    inkSecondary: isLight ? "#374151" : "#CBD5E1",
    inkMuted: isLight ? "#6B7280" : "#94A3B8",
    cardSurface: isLight ? "#FFFFFF" : "#14161D",
    cardBorder: isLight ? "rgba(17,19,24,0.16)" : "rgba(255,255,255,0.16)",
    hairlineStroke: isLight ? "rgba(17,19,24,0.12)" : "rgba(255,255,255,0.08)",
    motif,
    typographyMood,
    displayFont: fontSpec.displayFont,
    bodyFont: fontSpec.bodyFont,
    monoFont: fontSpec.monoFont,
    spot1X,
    spot1Y,
    spot2X,
    spot2Y,
    gridInset,
    accentBarSide,
    usedCustomPalette,
  };
}
