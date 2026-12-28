import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

describe("Workspace Simplification & DistroKid Partner Direction", () => {
  it("1. Home keeps Featured Release + 2-card Command Center (Creative Dept & Opportunity Highlight) with icons", () => {
    const homeSrc = read("src/components/workspace/ArtistHome.tsx");
    assert.ok(homeSrc.includes("Featured Release"));
    assert.ok(homeSrc.includes("FOCUSED COMMAND STRIP"));
    assert.ok(homeSrc.includes("Artist Presence Studio"));
    assert.ok(homeSrc.includes("Opportunity Highlight"));
    assert.ok(homeSrc.includes("Sparkles"));
    assert.ok(homeSrc.includes("Compass"));
    assert.equal(homeSrc.includes("Work Desk &amp; Approvals"), false);
    assert.equal(homeSrc.includes("ArtistGrowthCommandCenter"), false);
  });

  it("2. My Work removes duplicate Action Queue and separates release/evergreen ownership", () => {
    const myWorkSrc = read("src/components/workspace/MyWorkView.tsx");
    assert.ok(myWorkSrc.includes("Needs Your Attention"));
    assert.ok(myWorkSrc.includes("Active Work"));
    assert.ok(myWorkSrc.includes("Completed Work"));
    assert.ok(myWorkSrc.includes('label: "Work Desk"'));
    assert.ok(myWorkSrc.includes('label: "Library"'));
    assert.equal(myWorkSrc.includes("Action Queue"), false);
    assert.equal(myWorkSrc.includes("Evergreen Review"), false);
    assert.equal(myWorkSrc.includes("releaseCoverProofs"), false);
    assert.equal(myWorkSrc.includes("missing-cover-"), false);
    assert.equal(myWorkSrc.includes("missing-audio-"), false);
    assert.equal(myWorkSrc.includes("if (req.releaseId) continue;"), true);
    assert.equal(myWorkSrc.includes("if ((proj as any).releaseId) continue;"), true);
  });

  it("3. Documents uses two primary category cards and clearly separates Artist DNA prefill", () => {
    const docsSrc = read("src/components/workspace/DocumentsHub.tsx");
    assert.ok(docsSrc.includes('"Artist Identity"'));
    assert.ok(docsSrc.includes('"Release Press Kits"'));
    assert.ok(docsSrc.includes("Prefilled from Artist DNA"));
    assert.ok(docsSrc.includes("Document-Specific Details"));
    assert.ok(docsSrc.includes("Legal ownership, rights, publishing splits, terms and signatures are never invented"));
    assert.equal(docsSrc.includes("Contracts & Splits"), false);
    assert.equal(docsSrc.includes("Clearances & Rights"), false);
  });

  it("4. Membership removes Scheduled Expansion Tiers and Team/Agency/Label/Enterprise ads", () => {
    const memberSrc = read("src/components/MembershipView.tsx");
    assert.equal(memberSrc.includes("Scheduled Expansion Tiers"), false);
    assert.equal(memberSrc.includes("upcomingCatalogPlans"), false);
    assert.equal(memberSrc.includes("Expansion Roadmap"), false);
    assert.equal(memberSrc.includes("futureExpansionRoadmap"), false);
  });

  it("5. Creative Dept removes editorial promo slot and includes Releases, Content Studio, Documents, and Opportunities", () => {
    const creativeSrc = read("src/components/workspace/CreativeDepartmentView.tsx");
    assert.equal(creativeSrc.includes("NativePromotionSlot"), false);
    assert.ok(creativeSrc.includes("ReleasesView"));
    assert.ok(creativeSrc.includes("ArtistContentStudioView"));
    assert.ok(creativeSrc.includes("DocumentsHub"));
    assert.ok(creativeSrc.includes("ArtistOpportunitiesPanel"));

    const shellSrc = read("src/components/workspace/WorkspaceShell.tsx");
    assert.equal(shellSrc.includes("Production Dock"), false);
  });

  it("6. Distribution & Readiness, Destinations & Press Kit, and Intelligence are removed from artist, admin, and backend routes", () => {
    const releasesSrc = read("src/components/workspace/ReleasesView.tsx");
    assert.equal(releasesSrc.includes("Distribution & Readiness"), false);
    assert.equal(releasesSrc.includes("Destinations & Press Kit"), false);
    assert.equal(releasesSrc.includes("ReleaseDistributionControlCard"), false);
    assert.equal(releasesSrc.includes("ReleaseDistributionReadinessPanel"), false);
    assert.equal(releasesSrc.includes("ReleaseDestinationsPanel"), false);
    assert.equal(releasesSrc.includes("ReleasePressKitPanel"), false);
    assert.equal(releasesSrc.includes("ReleaseIntelligencePanel"), false);

    const adminSrc = read("src/components/admin/AdminDashboard.tsx");
    assert.equal(adminSrc.includes("AdminDistributionPanel"), false);
    assert.equal(adminSrc.includes("distribution-ops"), false);
    assert.equal(adminSrc.includes("Distribution Ops"), false);

    const routesSrc = read("server/routes.ts");
    assert.equal(routesSrc.includes("registerReleaseDistributionRoutes"), false);
    assert.equal(routesSrc.includes("distribution-readiness"), false);
    assert.equal(routesSrc.includes("/distribution/profiles"), false);

    assert.equal(fs.existsSync(path.resolve(process.cwd(), "server/routes/releaseDistributionRoutes.ts")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "server/distribution/distributionService.ts")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "server/domain/releasePressKit.ts")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "server/domain/releaseIntelligence.ts")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/components/admin/AdminDistributionPanel.tsx")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/components/pages/PublicReleasePressKitPage.tsx")), false);
  });
});
