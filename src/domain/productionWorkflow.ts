// ============================================================
// PHASE 3 — PRODUCTION WORKFLOW + REVISIONS + DELIVERY (additive)
// Internal states stay server-side; customers only see friendly labels.
// ============================================================

export type ProductionStage =
  | 'SUBMITTED'
  | 'AWAITING_CLARIFICATION'
  | 'TRIAGED'
  | 'REVIEWING'
  | 'APPROVED_FOR_PRODUCTION'
  | 'ASSIGNED'
  | 'IN_PRODUCTION'
  | 'BLOCKED'
  | 'INTERNAL_QC'
  | 'INTERNAL_REVIEW'
  | 'CLIENT_REVIEW'
  | 'IN_REVIEW'
  | 'REVISION'
  | 'REVISION_REQUESTED'
  | 'FINAL_APPROVAL'
  | 'APPROVED'
  | 'READY_FOR_DELIVERY'
  | 'DELIVERY'
  | 'DELIVERED'
  | 'LIBRARY'
  | 'COMPLETED'
  | 'CANCELLED';

export const PRODUCTION_ORDER: ProductionStage[] = [
  'SUBMITTED', 'AWAITING_CLARIFICATION', 'TRIAGED', 'ASSIGNED',
  'IN_PRODUCTION', 'BLOCKED', 'INTERNAL_REVIEW', 'CLIENT_REVIEW', 'REVISION_REQUESTED',
  'APPROVED', 'DELIVERED', 'COMPLETED',
];

/** What the customer sees — internal complexity is never exposed. */
export function customerLabelFor(stage: string): string {
  switch ((stage || 'SUBMITTED').toUpperCase()) {
    case 'SUBMITTED': return 'Submitted';
    case 'AWAITING_CLARIFICATION':
    case 'CLARIFICATION_REQUESTED': return 'Clarification Needed';
    case 'TRIAGED':
    case 'REVIEWING': return 'Reviewing';
    case 'APPROVED_FOR_PRODUCTION':
    case 'ASSIGNED':
    case 'IN_PRODUCTION': return 'In Production';
    case 'BLOCKED': return 'On Hold';
    case 'INTERNAL_QC':
    case 'INTERNAL_REVIEW':
    case 'IN_REVIEW':
    case 'CLIENT_REVIEW': return 'Review';
    case 'REVISION':
    case 'REVISION_REQUESTED': return 'Revision Requested';
    case 'FINAL_APPROVAL':
    case 'APPROVED':
    case 'READY_FOR_DELIVERY':
    case 'DELIVERY': return 'Ready';
    case 'DELIVERED': return 'Delivered';
    case 'LIBRARY':
    case 'COMPLETED': return 'Completed';
    case 'CANCELLED': return 'Cancelled';
    default: return stage.replaceAll('_', ' ');
  }
}

const NEXT: Record<string, ProductionStage[]> = {
  SUBMITTED: ['TRIAGED', 'AWAITING_CLARIFICATION', 'REVIEWING', 'APPROVED_FOR_PRODUCTION', 'ASSIGNED', 'IN_PRODUCTION', 'BLOCKED', 'CANCELLED'],
  AWAITING_CLARIFICATION: ['TRIAGED', 'REVIEWING', 'ASSIGNED', 'IN_PRODUCTION', 'BLOCKED', 'CANCELLED'],
  TRIAGED: ['AWAITING_CLARIFICATION', 'ASSIGNED', 'IN_PRODUCTION', 'APPROVED_FOR_PRODUCTION', 'BLOCKED', 'CANCELLED'],
  REVIEWING: ['APPROVED_FOR_PRODUCTION', 'AWAITING_CLARIFICATION', 'TRIAGED', 'ASSIGNED', 'BLOCKED', 'CANCELLED'],
  APPROVED_FOR_PRODUCTION: ['ASSIGNED', 'IN_PRODUCTION', 'AWAITING_CLARIFICATION', 'BLOCKED', 'CANCELLED'],
  ASSIGNED: ['IN_PRODUCTION', 'AWAITING_CLARIFICATION', 'INTERNAL_REVIEW', 'INTERNAL_QC', 'CLIENT_REVIEW', 'BLOCKED', 'CANCELLED'],
  IN_PRODUCTION: ['INTERNAL_REVIEW', 'INTERNAL_QC', 'CLIENT_REVIEW', 'AWAITING_CLARIFICATION', 'BLOCKED', 'CANCELLED'],
  BLOCKED: ['TRIAGED', 'AWAITING_CLARIFICATION', 'ASSIGNED', 'IN_PRODUCTION', 'INTERNAL_REVIEW', 'CLIENT_REVIEW', 'REVISION_REQUESTED', 'CANCELLED'],
  INTERNAL_QC: ['CLIENT_REVIEW', 'IN_PRODUCTION', 'APPROVED', 'FINAL_APPROVAL', 'BLOCKED', 'CANCELLED'],
  INTERNAL_REVIEW: ['CLIENT_REVIEW', 'IN_PRODUCTION', 'APPROVED', 'FINAL_APPROVAL', 'BLOCKED', 'CANCELLED'],
  CLIENT_REVIEW: ['REVISION', 'REVISION_REQUESTED', 'APPROVED', 'FINAL_APPROVAL', 'INTERNAL_REVIEW', 'BLOCKED', 'CANCELLED'],
  IN_REVIEW: ['REVISION', 'REVISION_REQUESTED', 'APPROVED', 'FINAL_APPROVAL', 'READY_FOR_DELIVERY', 'BLOCKED', 'CANCELLED'],
  REVISION: ['IN_PRODUCTION', 'INTERNAL_QC', 'CLIENT_REVIEW', 'AWAITING_CLARIFICATION', 'BLOCKED', 'CANCELLED'],
  REVISION_REQUESTED: ['IN_PRODUCTION', 'INTERNAL_REVIEW', 'CLIENT_REVIEW', 'APPROVED_FOR_PRODUCTION', 'AWAITING_CLARIFICATION', 'BLOCKED', 'CANCELLED'],
  FINAL_APPROVAL: ['DELIVERY', 'DELIVERED', 'REVISION', 'REVISION_REQUESTED', 'CANCELLED'],
  APPROVED: ['DELIVERY', 'DELIVERED', 'REVISION', 'REVISION_REQUESTED', 'CANCELLED'],
  READY_FOR_DELIVERY: ['DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED'],
  DELIVERY: ['DELIVERED', 'LIBRARY', 'COMPLETED'],
  DELIVERED: ['LIBRARY', 'COMPLETED'],
  LIBRARY: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function canAdvanceProduction(from: string, to: string): boolean {
  const f = (from || '').toUpperCase();
  const t = (to || '').toUpperCase();
  if (!t) return false;
  if (f === t) return true;
  return (NEXT[f] ?? []).includes(t as ProductionStage);
}

export interface RevisionRecord {
  requestId: string;
  revisionNumber: number;
  reason: string;
  instructions: string;
  previousDeliverableId?: string;
  newDeliverableId?: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  createdAt: string;
  resolvedAt?: string;
}

/** Guard against infinite revision loops: cap per plan tier. */
export function revisionLimitForPlan(plan: string): number {
  return plan.endsWith('_pro') ? 5 : 2;
}

export function canRequestRevision(plan: string, used: number): boolean {
  return used < revisionLimitForPlan(plan);
}
