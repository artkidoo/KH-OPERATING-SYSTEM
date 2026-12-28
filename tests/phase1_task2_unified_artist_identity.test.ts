import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

describe("Phase 1 Task 2 — Unified Artist Profile & Creative Identity", () => {
  it("1. ArtistProfileView unifies Artist Profile, Creative Identity, and Approval into one 3-section screen without the old bridge card", () => {
    const profileSrc = read("src/components/workspace/ArtistProfileView.tsx");
    assert.ok(profileSrc.includes('label: "Artist Profile"'));
    assert.ok(profileSrc.includes('label: "Creative Identity"'));
    assert.ok(profileSrc.includes('label: "Approval"'));
    assert.ok(profileSrc.includes("defaultSection"));
    assert.ok(profileSrc.includes('displayMode={activeSection === "approval" ? "approval" : "identity"}'));
    assert.ok(profileSrc.includes("Public Artist Showcase"));
    assert.equal(profileSrc.includes("2. Creative & Release Direction"), false);
    assert.equal(profileSrc.includes("5. Creative Identity (Crafted by KeedoHub Studio)"), false);
    assert.equal(profileSrc.includes("Open Visual Identity"), false);
  });

  it("2. ArtistVisualIdentityStudio isolates identity and approval sections cleanly via displayMode", () => {
    const studioSrc = read("src/components/workspace/ArtistVisualIdentityStudio.tsx");
    assert.ok(studioSrc.includes('displayMode?: "all" | "identity" | "approval"'));
    assert.ok(studioSrc.includes('const showIdentityView = displayMode === "all" || displayMode === "identity"'));
    assert.ok(studioSrc.includes('const showApprovalView = displayMode === "all" || displayMode === "approval"'));
    assert.ok(studioSrc.includes("Artist Identity Credential"));
    assert.ok(studioSrc.includes("Colour System"));
    assert.ok(studioSrc.includes("Typography System"));
    assert.ok(studioSrc.includes("Motion Identity"));
    assert.ok(studioSrc.includes("Approve Identity"));
    assert.ok(studioSrc.includes("Request Revisions"));
    assert.ok(studioSrc.includes("Version History"));
    assert.equal(studioSrc.includes("Three-Dimensional"), false);
    assert.equal(studioSrc.includes("Tap Node to Edit"), false);
    assert.equal(studioSrc.includes("Human Being"), false);
    assert.equal(studioSrc.includes("Previewing:"), false);
  });

  it("3. CreativeDepartmentView keeps 3 canonical tabs without duplicate Visual Identity while forwarding deep links", () => {
    const creativeSrc = read("src/components/workspace/CreativeDepartmentView.tsx");
    assert.equal(creativeSrc.includes('label: "Visual Identity"'), false);
    assert.equal(creativeSrc.includes("ArtistProfileView"), false);
    assert.ok(creativeSrc.includes('label: "Releases"'));
    assert.ok(creativeSrc.includes('label: "Artist Presence Studio"'));
    assert.ok(creativeSrc.includes('label: "Opportunities"'));
    assert.ok(creativeSrc.includes('if (initialSection === "visual-identity")'));
  });

  it("4. WorkspaceShell routes profile and visual-identity to the single unified ArtistProfileView destination", () => {
    const shellSrc = read("src/components/workspace/WorkspaceShell.tsx");
    const creativeSetMatch = shellSrc.match(/const CREATIVE_SECTIONS = new Set<ShellSection>\(\[([\s\S]*?)\]\);/);
    assert.ok(creativeSetMatch, "CREATIVE_SECTIONS set must exist");
    assert.equal(creativeSetMatch![1].includes('"visual-identity"'), false);
    assert.ok(shellSrc.includes('section === "profile" || section === "visual-identity"'));
    assert.ok(shellSrc.includes('hasPendingIdentityApproval'));
    assert.ok(shellSrc.includes('"approval"'));
    assert.ok(shellSrc.includes('"identity"'));
    assert.ok(shellSrc.includes('<AttentionBeacon tone="amber" size="xs" />'));
    assert.ok(shellSrc.includes('label: "Artist Profile & Identity"'));
  });

  it("5. Notification deep links preserve visual-identity, brand-dna, profile, and artist-dna targets", () => {
    const notifSrc = read("src/components/NotificationCenterModal.tsx");
    assert.ok(notifSrc.includes('case "visual-identity":'));
    assert.ok(notifSrc.includes('case "brand-dna":'));
    assert.ok(notifSrc.includes('case "profile":'));
    assert.ok(notifSrc.includes('case "artist-dna":'));
  });

  it("6. Governance & Admin HQ ownership remain enforced (no artist self-approval, Admin HQ retains CreativeIdentityHub & AdminArtistDnaPanel)", () => {
    const routesSrc = read("server/routes.ts");
    assert.ok(routesSrc.includes("delete safeArtistPatch.creativeIdentityStatus"));
    assert.ok(routesSrc.includes("delete safeArtistPatch.proposedVisualIdentity"));
    assert.ok(routesSrc.includes("NO_PUBLISHED_CREATIVE_IDENTITY_PROPOSAL"));
    assert.ok(routesSrc.includes('existingDna.creativeIdentityStatus === "pending_artist_approval"'));

    const hubSrc = read("src/components/admin/CreativeIdentityHub.tsx");
    assert.ok(hubSrc.includes("AdminArtistDnaPanel"));
  });
});
