import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

test("Phase 28.2 — Artwork Experience Unification & Human-Centric Creative UX Audit", async () => {
  const importers = [
    "/src/components/workspace/ReleasesView.tsx",
    "/src/components/workspace/ArtistHome.tsx",
    "/src/components/workspace/ArtistArtworkStudio.tsx",
  ];

  for (const filePath of importers) {
    const fullPath = path.join(process.cwd(), filePath);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, "utf8");
      assert.equal(
        content.includes("RequestCoverArtworkModal"),
        false,
        `${filePath} should no longer import or use RequestCoverArtworkModal`
      );
    }
  }

  const studioPath = path.join(process.cwd(), "/src/components/workspace/ArtistArtworkStudio.tsx");
  const content = fs.readFileSync(studioPath, "utf8");
  const forbidden = ["AI Generator", "Regenerate", "Generation Settings", "Prompt Input"];
  for (const term of forbidden) {
    assert.equal(
      content.includes(term),
      false,
      `ArtistArtworkStudio should not contain forbidden term "${term}"`
    );
  }

  const ctxPath = path.join(process.cwd(), "/src/context/WorkspaceContext.tsx");
  const ctxContent = fs.readFileSync(ctxPath, "utf8");
  assert.ok(ctxContent.includes("artworkLaunchIntent"), "WorkspaceContext should expose artworkLaunchIntent");
  assert.ok(ctxContent.includes("setArtworkLaunchIntent"), "WorkspaceContext should expose setArtworkLaunchIntent");
});
