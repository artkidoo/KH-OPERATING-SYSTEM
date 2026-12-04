import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PUBLIC_TABS, getPathFromTab, getSectionFromPath, getTabFromPath, isPublicTab } from "../src/utils/navigation";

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
});
