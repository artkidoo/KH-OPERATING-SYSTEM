// Membership config surface (Artist Pro & Premier active paid plans under ADR-020).
// Admin-editable plan metadata persisted server-side via platform settings.
import type { MembershipPlan } from "./membership";

export interface PlanConfig {
  plan: MembershipPlan | string;
  label: string;
  blurb: string;
  storageMB: number;
  generations: number;
  exports: number;
  productionRequests: number;
  revisions: number;
  contentStudioMonthlyLimit?: number;
  pricing?: {
    monthlyUSD: number;
    annualUSD: number;
    monthlyNGN: number;
    annualNGN: number;
  };
}

export const DEFAULT_PLAN_CONFIGS: PlanConfig[] = [
  {
    plan: "artist_free",
    label: "Artist Starter (Legacy)",
    blurb: "Free foundation for Artist DNA, release planning, and browsing opportunities.",
    storageMB: 2048,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
    contentStudioMonthlyLimit: 0,
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
  },
  {
    plan: "artist_pro",
    label: "Artist Pro",
    blurb: "Your everyday Artist OS — Content Studio, unlimited pitches, Fan CRM, and 25% off every Release Campaign Kit.",
    storageMB: 51200,
    generations: 1000,
    exports: 1000,
    productionRequests: 10,
    revisions: 5,
    contentStudioMonthlyLimit: 25,
    pricing: { monthlyUSD: 14.99, annualUSD: 149, monthlyNGN: 20000, annualNGN: 200000 },
  },
  {
    plan: "artist_premier",
    label: "Artist Premier",
    blurb: "Expanded Artist OS with priority Creative Dept queue, team sharing, and 50% off every Release Campaign Kit.",
    storageMB: 153600,
    generations: 3000,
    exports: 3000,
    productionRequests: 30,
    revisions: 8,
    contentStudioMonthlyLimit: 100,
    pricing: { monthlyUSD: 24.99, annualUSD: 249, monthlyNGN: 34000, annualNGN: 340000 },
  },
  { plan: "team", label: "Team (soon)", blurb: "Shared artist team seats + review flows.", storageMB: 204800, generations: 5000, exports: 5000, productionRequests: 500, revisions: 8 },
  { plan: "label", label: "Label (soon)", blurb: "Roster-wide creative ops.", storageMB: 512000, generations: 20000, exports: 20000, productionRequests: 2000, revisions: 10 },
  { plan: "enterprise", label: "Enterprise (soon)", blurb: "SSO, audit, dedicated capacity.", storageMB: 2097152, generations: 100000, exports: 100000, productionRequests: 10000, revisions: 15 },
];
