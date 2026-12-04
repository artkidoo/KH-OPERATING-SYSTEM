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
    const expectedKeys = ["home", "creative-department", "my-work", "documents", "membership"];
    const artistNav = workspaceNavFor("artist");
    const brandNav = workspaceNavFor("brand");

    assert.deepEqual(artistNav.map((n) => n.key), expectedKeys);
    assert.deepEqual(brandNav.map((n) => n.key), expectedKeys);

    assert.equal(getTabFromPath("/creative-department"), "command-center");
    assert.equal(getSectionFromPath("/creative-department"), "creative-department");
    assert.equal(getTabFromPath("/my-work"), "command-center");
    assert.equal(getSectionFromPath("/my-work"), "my-work");
    assert.equal(getSectionFromPath("/create"), "creative-department");
    assert.equal(getSectionFromPath("/brand"), "brand-profile");
    assert.equal(getSectionFromPath("/projects"), "projects");
    assert.equal(getSectionFromPath("/library"), "library");
    assert.equal(getSectionFromPath("/releases"), "releases");
    assert.equal(getSectionFromPath("/marketing"), "marketing");
    assert.equal(isArtistOnlyKey("releases"), true);
    assert.equal(isArtistOnlyKey("asset-kits"), true);
  });

  it("isolates artist vs brand document templates cleanly", () => {
    const epk = DOC_TEMPLATES.find((t) => t.type === "epk");
    const schedule = DOC_TEMPLATES.find((t) => t.type === "schedule");
    const companyProfile = DOC_TEMPLATES.find((t) => t.type === "company_profile");
    const invoice = DOC_TEMPLATES.find((t) => t.type === "invoice");

    assert.ok(epk?.tracks.includes("artist") && !epk.tracks.includes("brand"));
    assert.ok(schedule?.tracks.includes("artist") && !schedule.tracks.includes("brand"));
    assert.ok(companyProfile?.tracks.includes("brand") && !companyProfile.tracks.includes("artist"));
    assert.ok(invoice?.tracks.includes("brand") && !invoice.tracks.includes("artist"));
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
});
