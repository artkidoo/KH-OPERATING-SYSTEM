// ============================================================
// WORKSPACE NAVIGATION — Artist-Only Platform (ADR-020)
// 5 canonical destinations: Home, Creative, My Work, Artist DNA, Member
// Documents lives inside Creative alongside Releases, Artist Content Studio & Opportunities.
// ============================================================

import { ActiveTab } from "../types";

export const PUBLIC_TABS: ActiveTab[] = [
  "overview",
  "for-artists",
  "how-it-works",
  "portfolio",
  "journal",
  "about",
  "vision",
  "story",
  "contact",
  "faq",
  "help",
  "docs",
  "resources",
  "privacy",
  "terms",
  "security",
  "trending",
  "forum",
  "public-artist",
  "public-release",
];

export function isPublicTab(tab: string | ActiveTab): boolean {
  return (PUBLIC_TABS as string[]).includes(tab);
}

// Consolidated 5-destination workspace architecture:
// Home / Creative / My Work / Artist DNA / Member
// (Account preferences remain accessible from the account menu & sidebar footer.)
export const ARTIST_WORKSPACE_NAV: { key: string; label: string; tab: ActiveTab }[] = [
  { key: "home", label: "Home", tab: "command-center" },
  { key: "creative-department", label: "Creative", tab: "command-center" },
  { key: "my-work", label: "My Work", tab: "command-center" },
  { key: "artist-dna", label: "Artist DNA", tab: "command-center" },
  { key: "membership", label: "Member", tab: "command-center" },
];

export const ARTIST_ONLY_KEYS = [
  "releases",
  "music",
  "artwork",
  "asset-kits",
  "artist-os",
  "artist-dna",
];

export function isArtistOnlyKey(key: string | undefined | null): boolean {
  if (!key) return false;
  return ARTIST_ONLY_KEYS.includes(key);
}

export function workspaceNavFor(): { key: string; label: string; tab: ActiveTab }[] {
  return ARTIST_WORKSPACE_NAV;
}

export const WORKSPACE_TABS: ActiveTab[] = [
  "command-center",
  "requests",
  "membership",
  "profile",
  // NOTE: "production-center" is intentionally NOT in customer navigation.
  // It is admin-only and accessible via direct URL for admin users.
];

// Customer-facing DIY studio tools have been removed from public navigation.
// Useful engines are preserved internally and operated through the Studio
// production pipeline (admin) or the Request Centre. Do not re-expose these
// as customer navigation tabs.
export const STUDIO_TABS: ActiveTab[] = [
  "studio",
  "production-center",
];

export function isWorkspaceTab(tab: string | ActiveTab | undefined | null): boolean {
  if (!tab) return false;
  return WORKSPACE_TABS.includes(tab as ActiveTab);
}

export function isStudioTab(tab: string | ActiveTab | undefined | null): boolean {
  if (!tab) return false;
  return STUDIO_TABS.includes(tab as ActiveTab);
}

export function getTabFromPath(path: string): ActiveTab {
  const normalized = path.toLowerCase().replace(/\/$/, "");
  // Canonical Admin deep-links (§6): /admin/* all resolve to the single admin tab.
  // The Admin shell itself re-derives the specific sub-view and authorizes (a
  // customer who navigates here directly still gets the Admin access wall).
  if (normalized === "/admin" || normalized.startsWith("/admin/")) return "admin";
  // Removed/obsolete product tools — route to the explicit "removed" wall instead
  // of silently falling through to the customer workspace home. Covers DSP Pitcher
  // lineage, customer-facing Cover Studio / Mastering Inspector / Lyric Studio /
  // Presave Hub / EPK Builder / Splits Calculator / Content
  // Engine, and the Programmed Brain / Artist Content Brain slide-over.
  if (
    normalized === "/removed" ||
    normalized.startsWith("/removed/")
  )
    return "removed";
  const removedPaths = [
    "/cover-studio",
    "/lyrics-studio",
    "/mastering-suite",
    "/splits-calculator",
    "/presave-hub",
    "/epk-builder",
    "/content-engine",
    "/artwork",
    "/creative-catalog",
    "/catalog",
    "/growth",
    "/fans",
    "/playlists",
    "/collaborations",
    "/asset-kits",
    "/business-studio",
    "/creative-radar",
    "/creative-memory",
    "/creative-brain",
    "/artist-brain",
    "/workflow",
    "/collaboration",
    "/analytics",
    "/intel-hub",
    "/studio",
    "/studios",
    "/studio/visuals",
    "/studio/audio-inspector",
    "/studio/loudness-radar",
    "/studio/artist",
    "/studio/music",
    "/studio/motion",
    "/studio/documents",
    "/studio/presentations",
    "/studio/delivery",
    "/studio/queue",
    "/studio/brief",
    "/studio/files",
    "/studio/review",
    "/studio/approval",
    "/studio/production",
    "/studio/audio-qa",
    "/studio/admin",
  ];
  if (removedPaths.includes(normalized)) return "removed";
  if (normalized === "/portfolio" || normalized.startsWith("/portfolio/")) {
    return "portfolio";
  }
  if (
    normalized.startsWith("/journal/") ||
    normalized.startsWith("/blog/") ||
    normalized === "/culture" ||
    normalized.startsWith("/culture/") ||
    normalized === "/sessions" ||
    normalized.startsWith("/sessions/")
  ) {
    return "journal";
  }
  if (/^\/artist\/[^/]+$/.test(normalized)) {
    return "public-artist";
  }
  if (/^\/r\/[^/]+$/.test(normalized)) {
    return "public-release";
  }
  if (/^\/brand\/[^/]+$/.test(normalized)) {
    return "for-artists";
  }
  switch (normalized) {
    case "/for-artists":
    case "/artists":
      return "for-artists";
    case "/for-businesses":
    case "/businesses":
      return "for-artists";
    case "/how-it-works":
    case "/howitworks":
      return "how-it-works";
    case "/about":
      return "about";
    case "/vision":
      return "vision";
    case "/story":
      return "story";
    case "/contact":
      return "contact";
    case "/faq":
      return "faq";
    case "/help":
      return "help";
    case "/docs":
      return "docs";
    case "/resources":
      return "resources";
    case "/privacy":
      return "privacy";
    case "/terms":
      return "terms";
    case "/security":
      return "security";
    case "/forum":
      return "forum";
    case "/trending":
    case "/discover":
      return "trending";
    case "/journal":
    case "/blog":
    case "/culture":
    case "/sessions":
      return "journal";
    case "/portfolio":
      return "portfolio";
    case "/integrations":
      return "integrations";
    case "/production":
      return "production-center";
    case "/home":
    case "":
      return "overview";
    default:
      // Workspace-landable paths → command-center (single workspace shell).
      if (
        normalized.startsWith("/workspace") ||
        normalized.startsWith("/creative-department") ||
        normalized.startsWith("/promotion-deliverables") ||
        normalized.startsWith("/deliverables") ||
        normalized.startsWith("/opportunities") ||
        normalized.startsWith("/my-work") ||
        normalized.startsWith("/review") ||
        normalized.startsWith("/music") ||
        normalized.startsWith("/releases") ||
        normalized.startsWith("/marketing") ||
        normalized.startsWith("/projects") ||
        normalized.startsWith("/library") ||
        normalized.startsWith("/documents") ||
        normalized.startsWith("/requests") ||
        normalized.startsWith("/membership") ||
        normalized.startsWith("/artist-dna") ||
        normalized.startsWith("/profile") ||
        normalized.startsWith("/visual-identity") ||
        normalized.startsWith("/account-preferences")
      )
        return "command-center";
      return "overview";
  }
}

const REMOVED_PATHS = new Set([
  "/cover-studio",
  "/lyrics-studio",
  "/mastering-suite",
  "/splits-calculator",
  "/presave-hub",
  "/epk-builder",
  "/content-engine",
  "/artwork",
  "/creative-catalog",
  "/catalog",
  "/growth",
  "/fans",
  "/playlists",
  "/collaborations",
  "/asset-kits",
  "/business-studio",
  "/creative-radar",
  "/creative-memory",
  "/creative-brain",
  "/artist-brain",
  "/workflow",
  "/collaboration",
  "/analytics",
  "/intel-hub",
  "/studio/visuals",
  "/studio/audio-inspector",
  "/studio/loudness-radar",
  "/studio/brand",
  "/studio/artist",
  "/studio/music",
  "/studio/motion",
  "/studio/documents",
  "/studio/presentations",
  "/studio/delivery",
  "/studio/queue",
  "/studio/brief",
  "/studio/files",
  "/studio/review",
  "/studio/approval",
  "/studio/production",
  "/studio/audio-qa",
  "/studio/admin",
  "/studio",
]);

export function getPathFromTab(tab: ActiveTab | string, section?: string): string {
  if (typeof tab === "string" && REMOVED_PATHS.has("/" + tab.replace(/^\//, ""))) {
    return "/removed";
  }
  switch (tab) {
    case "overview":
      return "/home";
    case "command-center": {
      if (section === "creative-department") return "/creative-department";
      if (section === "visual-identity") return "/visual-identity";
      if (section === "content-studio" || section === "promotion-deliverables") return "/content-studio";
      if (section === "opportunities") return "/opportunities";
      if (section === "my-work") return "/my-work";
      if (section === "review") return "/review";
      if (section === "projects") return "/projects";
      if (section === "library") return "/library";
      if (section === "music" || section === "releases") return "/releases";
      if (section === "marketing") return "/marketing";
      if (section === "documents") return "/documents";
      if (section === "create") return "/create";
      if (section === "requests") return "/requests";
      if (section === "membership") return "/membership";
      if (section === "artist-dna") return "/artist-dna";
      if (section === "profile") return "/profile";
      if (section === "account-preferences") return "/account-preferences";
      return "/workspace";
    }
    case "workspace-hub":
      return "/workspace";
    case "artist-os":
      return "/music";
    case "project-console":
      return "/projects";
    case "resource-vault":
      return "/library";
    case "requests":
      return "/requests";
    case "membership":
      return "/membership";
    case "profile":
      return "/profile";
    case "production-center":
      // Production Center is admin-only. Kept for direct admin URL access; never
      // surfaced in customer navigation.
      return "/production-center";
    case "admin":
      return "/admin";
    case "integrations":
      return "/integrations";
    case "portfolio":
      return "/portfolio";
    case "journal":
      return "/journal";
    case "trending":
      return "/trending";
    case "forum":
      return "/forum";
    case "for-artists":
      return "/for-artists";
    case "how-it-works":
      return "/how-it-works";
    case "about":
      return "/about";
    case "vision":
      return "/vision";
    case "story":
      return "/story";
    case "contact":
      return "/contact";
    case "faq":
      return "/faq";
    case "help":
      return "/help";
    case "docs":
      return "/docs";
    case "resources":
      return "/resources";
    case "privacy":
      return "/privacy";
    case "terms":
      return "/terms";
    case "security":
      return "/security";
    case "public-artist":
      if (typeof window !== "undefined" && /^\/artist\/[^/]+/i.test(window.location.pathname)) {
        return window.location.pathname;
      }
      return "/artist/showcase";
    case "public-release":
      if (typeof window !== "undefined" && /^\/r\/[^/]+/i.test(window.location.pathname)) {
        return window.location.pathname;
      }
      return "/r/showcase";
    default:
      return "/home";
  }
}

export function getSectionFromPath(path: string): string {
  const normalized = path.toLowerCase().replace(/\/$/, "");
  switch (normalized) {
    case "/creative-department":
      return "creative-department";
    case "/visual-identity":
    case "/creative-identity":
      return "visual-identity";
    case "/my-work":
      return "my-work";
    case "/review":
      return "review";
    case "/projects":
    case "/project-console":
      return "projects";
    case "/assets":
    case "/library":
    case "/resource-vault":
      return "library";
    case "/releases":
    case "/music":
    case "/artist-os":
      return "releases";
    case "/content-studio":
    case "/promotion-deliverables":
    case "/deliverables":
      return "content-studio";
    case "/opportunities":
      return "opportunities";
    case "/artwork":
    case "/asset-kits":
      return "creative-department";
    case "/marketing":
      return "marketing";
    case "/brand-kits":
      return "brand-kits";
    case "/creative":
    case "/presentations":
      return "presentations";
    case "/documents":
    case "/business-documents":
      return "documents";
    case "/create":
      // Create alias consolidated into creative-department.
      return "creative-department";
    case "/requests":
      return "requests";
    case "/membership":
      return "membership";
    case "/artist-dna":
      return "artist-dna";
    case "/profile":
      return "profile";
    case "/account-preferences":
      return "account-preferences";
    case "/workspace":
    case "/workspace-hub":
    case "/command-center":
    default:
      return "home";
  }
}
