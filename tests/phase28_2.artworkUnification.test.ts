import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

test("Phase 28.2 / Phase 2 — Artwork Studio Admin-Only & Canonical Cover CTA", async () => {
  const artistFacingFiles = [
    "/src/components/workspace/CreativeDepartmentView.tsx",
    "/src/components/workspace/ReleasesView.tsx",
    "/src/components/workspace/ArtistHome.tsx",
    "/src/components/workspace/ReleaseDistributionReadinessPanel.tsx",
  ];

  for (const filePath of artistFacingFiles) {
    const fullPath = path.join(process.cwd(), filePath);
    const content = fs.readFileSync(fullPath, "utf8");
    assert.equal(
      content.includes("RequestCoverArtworkModal"),
      false,
      `${filePath} must not import or use RequestCoverArtworkModal`
    );
    assert.equal(
      content.includes("ArtistArtworkStudio"),
      false,
      `${filePath} must not expose internal ArtistArtworkStudio`
    );
    assert.equal(
      content.includes("Open Artwork Studio"),
      false,
      `${filePath} must not expose "Open Artwork Studio"`
    );
  }

  const ctxPath = path.join(process.cwd(), "/src/context/WorkspaceContext.tsx");
  const ctxContent = fs.readFileSync(ctxPath, "utf8");
  assert.ok(ctxContent.includes("artworkLaunchIntent"), "WorkspaceContext retains artworkLaunchIntent");
  assert.ok(ctxContent.includes("setArtworkLaunchIntent"), "WorkspaceContext retains setArtworkLaunchIntent");
});
