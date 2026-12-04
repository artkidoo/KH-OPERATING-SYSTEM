import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPathFromTab, getSectionFromPath, getTabFromPath, isPublicTab } from "../src/utils/navigation";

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

    for (const [path, tab] of destinations) {
      assert.equal(getTabFromPath(path), tab, `${path} should resolve to ${tab}`);
      assert.equal(isPublicTab(tab), true, `${tab} should remain publicly accessible`);
    }
  });

  it("keeps membership and workspace entry points behind the existing workspace route", () => {
    assert.equal(getTabFromPath("/membership"), "command-center");
    assert.equal(getSectionFromPath("/membership"), "membership");
    assert.equal(getTabFromPath("/workspace"), "command-center");
    assert.equal(isPublicTab("integrations"), false);
    assert.equal(getTabFromPath("/studios"), "removed");
  });
});
