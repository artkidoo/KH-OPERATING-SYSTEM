import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  PUBLIC_TABS,
  getPathFromTab,
  getSectionFromPath,
  getTabFromPath,
  isArtistOnlyKey,
  isPublicTab,
  workspaceNavFor,
} from "../src/utils/navigation";
import { DOC_TEMPLATES } from "../src/domain/documentTemplates";

describe("KeedoHub public navigation", () => {
  it("resolves every public header and footer destination to its intended page", () => {
    const destinations = [
      ["/home", "overview"],
      ["/for-artists", "for-artists"],
      ["/about", "about"],
      ["/vision", "vision"],
      ["/story", "story"],
      ["/contact", "contact"],
      ["/faq", "faq"],
      ["/help", "help"],
      ["/docs", "docs"],
      ["/resources", "resources"],
      ["/privacy", "privacy"],
      ["/terms", "terms"],
      ["/security", "security"],
      ["/journal", "journal"],
      ["/trending", "trending"],
      ["/forum", "forum"],
    ] as const;

    for (const [routePath, tab] of destinations) {
      assert.equal(getTabFromPath(routePath), tab, `${routePath} should resolve to ${tab}`);
      assert.equal(getPathFromTab(tab), routePath, `${tab} should map back to ${routePath}`);
      assert.equal(isPublicTab(tab), true, `${tab} should remain publicly accessible`);
    }
  });

  it("ensures every PUBLIC_TABS entry round-trips cleanly between tab and URL path", () => {
    for (const tab of PUBLIC_TABS) {
      const routePath = getPathFromTab(tab);
      assert.equal(getTabFromPath(routePath), tab, `${tab} path ${routePath} should resolve back to ${tab}`);
    }
  });

  it("keeps membership and workspace entry points behind the existing workspace route", () => {
    assert.equal(getTabFromPath("/membership"), "command-center");
    assert.equal(getSectionFromPath("/membership"), "membership");
    assert.equal(getTabFromPath("/workspace"), "command-center");
    assert.equal(isPublicTab("integrations"), false);
    assert.equal(getTabFromPath("/studios"), "removed");
  });

  it("enforces the 5-destination consolidated workspace navigation and preserves legacy route aliases", () => {
    const expectedKeys = ["home", "creative-department", "my-work", "artist-dna", "membership"];
    const artistNav = workspaceNavFor();

    assert.deepEqual(artistNav.map((n) => n.key), expectedKeys);
    assert.deepEqual(artistNav.map((n) => n.label), ["Home", "Creative", "My Work", "Artist DNA", "Member"]);
    assert.equal(getTabFromPath("/for-businesses"), "for-artists");
    assert.equal(getTabFromPath("/businesses"), "for-artists");
    assert.equal(getTabFromPath("/brand/kora-botanicals"), "for-artists");
    assert.equal(isPublicTab("public-brand"), false);

    assert.equal(getTabFromPath("/creative-department"), "command-center");
    assert.equal(getSectionFromPath("/creative-department"), "creative-department");
    assert.equal(getTabFromPath("/artist-dna"), "command-center");
    assert.equal(getSectionFromPath("/artist-dna"), "artist-dna");
    assert.equal(getTabFromPath("/documents"), "command-center");
    assert.equal(getSectionFromPath("/documents"), "documents");
    assert.equal(getTabFromPath("/my-work"), "command-center");
    assert.equal(getSectionFromPath("/my-work"), "my-work");
    assert.equal(getSectionFromPath("/create"), "creative-department");
    assert.equal(getSectionFromPath("/brand"), "home");
    assert.equal(getSectionFromPath("/projects"), "projects");
    assert.equal(getSectionFromPath("/library"), "library");
    assert.equal(getSectionFromPath("/releases"), "releases");
    assert.equal(getSectionFromPath("/marketing"), "marketing");
    assert.equal(isArtistOnlyKey("releases"), true);
    assert.equal(isArtistOnlyKey("asset-kits"), true);
  });

  it("keeps customer document templates Artist-only", () => {
    const epk = DOC_TEMPLATES.find((t) => t.type === "epk");
    const schedule = DOC_TEMPLATES.find((t) => t.type === "schedule");
    const pressKit = DOC_TEMPLATES.find((t) => t.type === "press_kit");

    assert.ok(epk?.tracks.includes("artist"));
    assert.ok(schedule?.tracks.includes("artist"));
    assert.ok(pressKit?.tracks.includes("artist"));
    // Under artist-only OS, templates are exclusively for artists
    for (const t of DOC_TEMPLATES) {
      assert.ok(t.tracks.includes("artist"));
      assert.ok(!(t.tracks as string[]).includes("brand"));
    }
  });

  it("keeps public pages free of mojibake sequences and verifies documentation section anchors", () => {
    const docsPath = path.resolve(process.cwd(), "src/components/pages/DocumentationPage.tsx");
    const docsSource = fs.readFileSync(docsPath, "utf8");
    const anchorMatches = Array.from(docsSource.matchAll(/href="#([^"]+)"/g)).map((m) => m[1]);
    assert.ok(anchorMatches.length > 0, "Documentation sidebar should declare section anchors");
    for (const anchorId of anchorMatches) {
      assert.ok(
        docsSource.includes(`id="${anchorId}"`),
        `Documentation anchor #${anchorId} must match a target element`,
      );
    }

    const publicFiles = [
      "src/components/Header.tsx",
      "src/components/Footer.tsx",
      "src/components/HeroStudioOS.tsx",
      "src/components/BriefModal.tsx",
      "src/components/NotificationCenterModal.tsx",
      "src/components/pages/ForArtistsPage.tsx",
      "src/components/pages/ContactPage.tsx",
      "src/components/pages/FAQPage.tsx",
      "src/components/pages/JournalPage.tsx",
      "src/components/pages/ResourcesPage.tsx",
    ];
    for (const relPath of publicFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
      assert.equal(
        /â€™|â€”|â€“|Â·|Ã—/.test(content),
        false,
        `${relPath} must not contain corrupted UTF-8 mojibake characters`,
      );
    }
  });

  it("ensures zero Unsplash/Picsum URLs or fabricated placeholder metrics remain in src/", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const bannedPatterns = [
      /unsplash\.com/i,
      /picsum\.photos/i,
      /Dare Balogun/i,
      /250K\+ Monthly Impressions/,
      /25\+ fast-growth ventures/,
      /\+184% MoM/,
      /1M\+ Global Streams/,
      /\$3,800\.00/,
    ];

    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...walk(full));
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          files.push(full);
        }
      }
      return files;
    };

    for (const filePath of walk(srcRoot)) {
      const content = fs.readFileSync(filePath, "utf8");
      for (const rx of bannedPatterns) {
        assert.equal(
          rx.test(content),
          false,
          `${path.relative(process.cwd(), filePath)} matched banned pattern ${rx}`,
        );
      }
    }
  });

  it("renders the Artist-oriented homepage hero without duplicating Header links in Footer", () => {
    const heroSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/HeroStudioOS.tsx"),
      "utf8"
    );
    assert.equal(heroSource.includes("Explore Studio"), false);
    for (const obsoleteToken of [
      "hero_creative_vector",
      "creative_laptop_workstation",
      "kh-key-stroke",
      "kh-stylus-spark",
      "kh-pen-trace",
      "kh-hero-vector-float",
      "kh-laptop-workstation",
      "kh-timeline-sweep",
      "kh-os-scan",
      "dark-surface-preserve",
      "hover:-translate-y-0.5",
      "setActiveStageTile",
      "#F5F5F7",
      "Compose campaigns, brand identity kits, and executive decks.",
      "On-brand artboards, campaign packs, and executive presentation systems ready for export.",
      "Sketch your next release cover, rollout kit, and press sheet.",
      "Organized release canvases, press folios, and approved master artwork in one workstation.",
    ]) {
      assert.equal(
        heroSource.includes(obsoleteToken),
        false,
        `HeroStudioOS should not contain obsolete/unwanted code (${obsoleteToken})`
      );
    }
    for (const obsoleteHeroElement of [
      "kh-vector-laptop",
      "kh-green-blink",
      "For Businesses",
    ]) {
      assert.equal(
        heroSource.includes(obsoleteHeroElement),
        false,
        `HeroStudioOS should not reintroduce obsolete laptop/blink/business UI (${obsoleteHeroElement})`
      );
    }
    assert.equal(heroSource.includes("HeroCareerSystemVector"), true);
    assert.equal(heroSource.includes("hero_music_editorial"), false);
    assert.equal(heroSource.includes('id="post-release-momentum"'), true);
    assert.equal(heroSource.includes("Explore Music & Artists"), true);

    const headerSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/Header.tsx"),
      "utf8"
    );
    assert.equal(headerSource.includes('setActiveTab("for-artists")'), true);
    assert.equal(headerSource.includes('for-businesses'), false);

    const footerSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/Footer.tsx"),
      "utf8"
    );
    for (const duplicateId of [
      "footer-link-home",
      "footer-link-artists",
      "footer-link-portfolio",
      "footer-link-resources",
      "footer-link-journal",
    ]) {
      assert.equal(
        footerSource.includes(duplicateId),
        false,
        `Footer should not duplicate header navigation item (${duplicateId})`
      );
    }
  });
});
