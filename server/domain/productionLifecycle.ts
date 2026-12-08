import type { ProductionJobStatus } from "../db";

export type CanonicalJobStatus = ProductionJobStatus;

export const CANONICAL_JOB_STATUSES: readonly CanonicalJobStatus[] = [
  "SUBMITTED",
  "AWAITING_CLARIFICATION",
  "TRIAGED",
  "ASSIGNED",
  "IN_PRODUCTION",
  "BLOCKED",
  "INTERNAL_REVIEW",
  "CLIENT_REVIEW",
  "REVISION_REQUESTED",
  "APPROVED",
  "DELIVERED",
  "CANCELLED",
] as const;

export const JOB_TRANSITIONS: Record<CanonicalJobStatus, readonly CanonicalJobStatus[]> = {
  SUBMITTED: ["TRIAGED", "AWAITING_CLARIFICATION", "ASSIGNED", "IN_PRODUCTION", "BLOCKED", "CANCELLED"],
  AWAITING_CLARIFICATION: ["TRIAGED", "ASSIGNED", "IN_PRODUCTION", "BLOCKED", "CANCELLED"],
  TRIAGED: ["AWAITING_CLARIFICATION", "ASSIGNED", "IN_PRODUCTION", "BLOCKED", "CANCELLED"],
  ASSIGNED: ["IN_PRODUCTION", "AWAITING_CLARIFICATION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "BLOCKED", "CANCELLED"],
  IN_PRODUCTION: ["INTERNAL_REVIEW", "CLIENT_REVIEW", "AWAITING_CLARIFICATION", "BLOCKED", "CANCELLED"],
  BLOCKED: ["TRIAGED", "AWAITING_CLARIFICATION", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "REVISION_REQUESTED", "CANCELLED"],
  INTERNAL_REVIEW: ["CLIENT_REVIEW", "IN_PRODUCTION", "APPROVED", "BLOCKED", "CANCELLED"],
  CLIENT_REVIEW: ["REVISION_REQUESTED", "APPROVED", "INTERNAL_REVIEW", "BLOCKED", "CANCELLED"],
  REVISION_REQUESTED: ["IN_PRODUCTION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "AWAITING_CLARIFICATION", "BLOCKED", "CANCELLED"],
  APPROVED: ["DELIVERED", "REVISION_REQUESTED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const REQUEST_TRANSITIONS: Record<string, readonly string[]> = {
  SUBMITTED: ["REVIEWING", "TRIAGED", "AWAITING_CLARIFICATION", "APPROVED_FOR_PRODUCTION", "ASSIGNED", "IN_PRODUCTION", "BLOCKED", "CANCELLED"],
  AWAITING_CLARIFICATION: ["REVIEWING", "TRIAGED", "ASSIGNED", "IN_PRODUCTION", "BLOCKED", "CANCELLED"],
  REVIEWING: ["APPROVED_FOR_PRODUCTION", "TRIAGED", "AWAITING_CLARIFICATION", "ASSIGNED", "BLOCKED", "CANCELLED"],
  TRIAGED: ["APPROVED_FOR_PRODUCTION", "AWAITING_CLARIFICATION", "ASSIGNED", "IN_PRODUCTION", "BLOCKED", "CANCELLED"],
  APPROVED_FOR_PRODUCTION: ["ASSIGNED", "IN_PRODUCTION", "AWAITING_CLARIFICATION", "BLOCKED", "CANCELLED"],
  ASSIGNED: ["IN_PRODUCTION", "AWAITING_CLARIFICATION", "INTERNAL_QC", "INTERNAL_REVIEW", "CLIENT_REVIEW", "BLOCKED", "CANCELLED"],
  IN_PRODUCTION: ["INTERNAL_QC", "INTERNAL_REVIEW", "CLIENT_REVIEW", "AWAITING_CLARIFICATION", "BLOCKED", "CANCELLED"],
  BLOCKED: ["TRIAGED", "AWAITING_CLARIFICATION", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_QC", "INTERNAL_REVIEW", "CLIENT_REVIEW", "REVISION_REQUESTED", "CANCELLED"],
  INTERNAL_QC: ["CLIENT_REVIEW", "IN_PRODUCTION", "FINAL_APPROVAL", "APPROVED", "BLOCKED", "CANCELLED"],
  INTERNAL_REVIEW: ["CLIENT_REVIEW", "IN_PRODUCTION", "FINAL_APPROVAL", "APPROVED", "BLOCKED", "CANCELLED"],
  CLIENT_REVIEW: ["REVISION", "REVISION_REQUESTED", "FINAL_APPROVAL", "APPROVED", "INTERNAL_QC", "BLOCKED", "CANCELLED"],
  IN_REVIEW: ["REVISION", "REVISION_REQUESTED", "FINAL_APPROVAL", "APPROVED", "READY_FOR_DELIVERY", "REVIEWING", "BLOCKED", "CANCELLED"],
  REVISION: ["IN_PRODUCTION", "INTERNAL_QC", "CLIENT_REVIEW", "AWAITING_CLARIFICATION", "BLOCKED", "CANCELLED"],
  REVISION_REQUESTED: ["IN_PRODUCTION", "INTERNAL_REVIEW", "INTERNAL_QC", "CLIENT_REVIEW", "APPROVED_FOR_PRODUCTION", "AWAITING_CLARIFICATION", "BLOCKED", "CANCELLED"],
  FINAL_APPROVAL: ["DELIVERY", "DELIVERED", "REVISION", "REVISION_REQUESTED", "CANCELLED"],
  APPROVED: ["DELIVERY", "DELIVERED", "REVISION", "REVISION_REQUESTED", "CANCELLED"],
  READY_FOR_DELIVERY: ["DELIVERY", "DELIVERED", "COMPLETED", "CANCELLED"],
  DELIVERY: ["LIBRARY", "COMPLETED", "DELIVERED"],
  DELIVERED: ["LIBRARY", "COMPLETED"],
  LIBRARY: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function isTerminalJobStatus(status: string | undefined): boolean {
  const norm = (status || "").toUpperCase().trim();
  return norm === "DELIVERED" || norm === "CANCELLED";
}

export function isTerminalRequestStatus(status: string | undefined): boolean {
  const norm = (status || "").toUpperCase().trim();
  return norm === "COMPLETED" || norm === "CANCELLED";
}

export function tryNormalizeRequestStageToJobStatus(stage: string | undefined): CanonicalJobStatus | null {
  if (typeof stage !== "string" || !stage.trim()) return null;
  const norm = stage.toUpperCase().trim();
  if (norm === "SUBMITTED") return "SUBMITTED";
  if (norm === "COMPLETED" || norm === "LIBRARY" || norm === "DELIVERY" || norm === "DELIVERED") {
    return "DELIVERED";
  }
  if (norm === "FINAL_APPROVAL" || norm === "READY_FOR_DELIVERY" || norm === "APPROVED") {
    return "APPROVED";
  }
  if (norm === "REVISION" || norm === "REVISION_REQUESTED") {
    return "REVISION_REQUESTED";
  }
  if (norm === "CLIENT_REVIEW" || norm === "IN_REVIEW") {
    return "CLIENT_REVIEW";
  }
  if (norm === "INTERNAL_QC" || norm === "INTERNAL_REVIEW") {
    return "INTERNAL_REVIEW";
  }
  if (norm === "BLOCKED") {
    return "BLOCKED";
  }
  if (norm === "AWAITING_CLARIFICATION" || norm === "CLARIFICATION_REQUESTED") {
    return "AWAITING_CLARIFICATION";
  }
  if (norm === "IN_PRODUCTION" || norm === "IN-PRODUCTION") {
    return "IN_PRODUCTION";
  }
  if (norm === "ASSIGNED") {
    return "ASSIGNED";
  }
  if (norm === "REVIEWING" || norm === "APPROVED_FOR_PRODUCTION" || norm === "TRIAGED") {
    return "TRIAGED";
  }
  if (norm === "CANCELLED") {
    return "CANCELLED";
  }
  return null;
}

export function canTransitionJob(from: string | undefined, to: string | undefined): boolean {
  if (!from || !to) return false;
  const fromNorm = tryNormalizeRequestStageToJobStatus(from);
  const toNorm = to.toUpperCase().trim() as CanonicalJobStatus;
  if (!fromNorm || !CANONICAL_JOB_STATUSES.includes(toNorm)) return false;
  if (fromNorm === toNorm) return true;
  return (JOB_TRANSITIONS[fromNorm] || []).includes(toNorm);
}

export function canTransitionRequest(from: string | undefined, to: string | undefined): boolean {
  if (!to) return false;
  const fromNorm = (from || "SUBMITTED").toUpperCase().trim();
  const toNorm = to.toUpperCase().trim();
  if (!Object.prototype.hasOwnProperty.call(REQUEST_TRANSITIONS, fromNorm)) return false;
  if (!Object.prototype.hasOwnProperty.call(REQUEST_TRANSITIONS, toNorm)) return false;
  if (fromNorm === toNorm) return true;
  if (isTerminalRequestStatus(fromNorm)) return false;
  return (REQUEST_TRANSITIONS[fromNorm] || []).includes(toNorm);
}

export function normalizeRequestStageToJobStatus(stage: string | undefined): CanonicalJobStatus {
  return tryNormalizeRequestStageToJobStatus(stage) ?? "SUBMITTED";
}

export function normalizeJobStatusToLegacyRequestStatus(
  jobStatus: CanonicalJobStatus
): "pending" | "in-production" | "review" | "revision" | "completed" | "cancelled" {
  switch (jobStatus) {
    case "DELIVERED":
      return "completed";
    case "APPROVED":
    case "CLIENT_REVIEW":
    case "INTERNAL_REVIEW":
      return "review";
    case "REVISION_REQUESTED":
      return "revision";
    case "IN_PRODUCTION":
    case "ASSIGNED":
    case "TRIAGED":
    case "BLOCKED":
      return "in-production";
    case "CANCELLED":
      return "cancelled";
    case "AWAITING_CLARIFICATION":
    case "SUBMITTED":
    default:
      return "pending";
  }
}

export function canAcceptClientApproval(jobStatus: string | undefined): boolean {
  const norm = tryNormalizeRequestStageToJobStatus(jobStatus);
  if (!norm) return false;
  // Clients may ONLY approve once a job reaches CLIENT_REVIEW (or during follow-up revision/partial-approval).
  // INTERNAL_REVIEW (internal QC) and earlier production stages must NEVER accept client approval.
  return ["CLIENT_REVIEW", "REVISION_REQUESTED", "APPROVED"].includes(norm);
}

export function canAcceptRevision(status: string | undefined): boolean {
  if (!status || typeof status !== "string") return false;
  const norm = status.toUpperCase().trim();
  if (norm === "CANCELLED" || norm === "DELIVERED" || norm === "COMPLETED" || norm === "LIBRARY") {
    return false;
  }
  return [
    "CLIENT_REVIEW",
    "IN_REVIEW",
    "FINAL_APPROVAL",
    "APPROVED",
    "REVISION_REQUESTED",
    "REVISION",
  ].includes(norm);
}

