// Artist membership resolution supporting legacy free, Pro, and Premier tiers.
import { planForWorkspace, MembershipPlan } from "./membership";

export type MembershipTier = "free" | "pro" | "premier";

export function resolveMembershipPlan(
  _identity: string | undefined,
  workspace: { settings?: Record<string, unknown> } | null | undefined
): MembershipPlan {
  const raw = (workspace?.settings as Record<string, unknown> | undefined)?.membershipTier;
  const tier: MembershipTier = raw === "premier" ? "premier" : raw === "pro" ? "pro" : "free";
  return planForWorkspace("artist", tier);
}

export interface DemoSeedSummary {
  kind: "artist";
  projectTitle: string;
  sections: string[];
  highlights: string[];
}

export function demoSeedFor(_identity?: string): DemoSeedSummary {
  return {
    kind: "artist",
    projectTitle: "ENU WIRE",
    sections: ["Release Information", "Artwork", "Photos", "Social Assets", "Motion", "Press", "Copy", "Downloads"],
    highlights: ["release information", "artwork", "social assets", "press", "downloads"],
  };
}
