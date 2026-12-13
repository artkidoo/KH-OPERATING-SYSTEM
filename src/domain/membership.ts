// ============================================================
// MEMBERSHIP / ENTITLEMENT LAYER (Phase 1 Artist-Only Consolidation)
// Central capability system. Do NOT hardcode feature access in components.
// ============================================================

export type MembershipPlan = 'artist_free' | 'artist_pro';

export type Capability =
  | 'basic_workspace'
  | 'project_creation'
  | 'asset_library'
  | 'basic_creative_tools'
  | 'release_builder'
  | 'advanced_templates'
  | 'motion_tools'
  | 'epk_tools'
  | 'bulk_export'
  | 'advanced_documents'
  | 'secure_sharing'
  | 'team_collaboration'
  | 'premium_templates'
  | 'advanced_storage'
  | 'growth_intelligence_advanced'
  | 'fan_crm_segments_export'
  | 'unlimited_playlist_submissions'
  | 'utm_campaign_analytics';

const BASE_FREE_CAPS: Capability[] = [
  'basic_workspace',
  'project_creation',
  'asset_library',
  'basic_creative_tools',
];

const ARTIST_FREE_CAPS: Capability[] = [
  ...BASE_FREE_CAPS,
  'release_builder',
];

const ARTIST_PRO_EXTRA: Capability[] = [
  'release_builder',
  'advanced_templates',
  'motion_tools',
  'epk_tools',
  'bulk_export',
  'secure_sharing',
  'premium_templates',
  'advanced_storage',
  'growth_intelligence_advanced',
  'fan_crm_segments_export',
  'unlimited_playlist_submissions',
  'utm_campaign_analytics',
];

export const PLAN_CAPABILITIES: Record<MembershipPlan, Capability[]> = {
  artist_free: [...ARTIST_FREE_CAPS],
  artist_pro: [...ARTIST_FREE_CAPS, ...ARTIST_PRO_EXTRA],
};

export function planForWorkspace(_identity: string, tier: 'free' | 'pro'): MembershipPlan {
  return `artist_${tier}`;
}

export function hasCapability(plan: MembershipPlan | string, cap: Capability): boolean {
  const caps = (PLAN_CAPABILITIES as Record<string, Capability[] | undefined>)[plan] ?? [];
  return caps.includes(cap);
}

export function missingCapabilities(plan: MembershipPlan | string, required: Capability[]): Capability[] {
  const have = new Set((PLAN_CAPABILITIES as Record<string, Capability[] | undefined>)[plan] ?? []);
  return required.filter((c) => !have.has(c));
}
