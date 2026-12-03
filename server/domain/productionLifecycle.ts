import type { ProductionJobStatus } from "../db";

export type CanonicalJobStatus = ProductionJobStatus;

export const CANONICAL_JOB_STATUSES: readonly CanonicalJobStatus[] = [
  "SUBMITTED",
  "TRIAGED",
  "ASSIGNED",
  "IN_PRODUCTION",
  "INTERNAL_REVIEW",
  "CLIENT_REVIEW",
  "REVISION_REQUESTED",
  "APPROVED",
  "DELIVERED",
  "CANCELLED",
] as const;

export const JOB_TRANSITIONS: Record<CanonicalJobStatus, readonly CanonicalJobStatus[]> = {
  SUBMITTED: ["TRIAGED", "ASSIGNED", "IN_PRODUCTION", "CANCELLED"],
  TRIAGED: ["ASSIGNED", "IN_PRODUCTION", "CANCELLED"],
  ASSIGNED: ["IN_PRODUCTION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "CANCELLED"],
  IN_PRODUCTION: ["INTERNAL_REVIEW", "CLIENT_REVIEW", "CANCELLED"],
  INTERNAL_REVIEW: ["CLIENT_REVIEW", "IN_PRODUCTION", "APPROVED", "CANCELLED"],
  CLIENT_REVIEW: ["REVISION_REQUESTED", "APPROVED", "INTERNAL_REVIEW", "CANCELLED"],
  REVISION_REQUESTED: ["IN_PRODUCTION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "CANCELLED"],
  APPROVED: ["DELIVERED", "REVISION_REQUESTED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const REQUEST_TRANSITIONS: Record<string, readonly string[]> = {
  SUBMITTED: ["REVIEWING", "TRIAGED", "APPROVED_FOR_PRODUCTION", "ASSIGNED", "IN_PRODUCTION", "CANCELLED"],
  REVIEWING: ["APPROVED_FOR_PRODUCTION", "TRIAGED", "ASSIGNED", "CANCELLED"],
  TRIAGED: ["APPROVED_FOR_PRODUCTION", "ASSIGNED", "IN_PRODUCTION", "CANCELLED"],
  APPROVED_FOR_PRODUCTION: ["ASSIGNED", "IN_PRODUCTION", "CANCELLED"],
  ASSIGNED: ["IN_PRODUCTION", "INTERNAL_QC", "INTERNAL_REVIEW", "CLIENT_REVIEW", "CANCELLED"],
  IN_PRODUCTION: ["INTERNAL_QC", "INTERNAL_REVIEW", "CLIENT_REVIEW", "CANCELLED"],
  INTERNAL_QC: ["CLIENT_REVIEW", "IN_PRODUCTION", "FINAL_APPROVAL", "APPROVED", "CANCELLED"],
  INTERNAL_REVIEW: ["CLIENT_REVIEW", "IN_PRODUCTION", "FINAL_APPROVAL", "APPROVED", "CANCELLED"],
  CLIENT_REVIEW: ["REVISION", "REVISION_REQUESTED", "FINAL_APPROVAL", "APPROVED", "INTERNAL_QC", "CANCELLED"],
  IN_REVIEW: ["REVISION", "REVISION_REQUESTED", "FINAL_APPROVAL", "APPROVED", "READY_FOR_DELIVERY", "REVIEWING", "CANCELLED"],
  REVISION: ["IN_PRODUCTION", "INTERNAL_QC", "CLIENT_REVIEW", "CANCELLED"],
  REVISION_REQUESTED: ["IN_PRODUCTION", "INTERNAL_REVIEW", "INTERNAL_QC", "CLIENT_REVIEW", "APPROVED_FOR_PRODUCTION", "CANCELLED"],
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
  const norm = (status || "").toUpperCase();
  return norm === "DELIVERED" || norm === "CANCELLED";
}

export function isTerminalRequestStatus(status: string | undefined): boolean {
  const norm = (status || "").toUpperCase();
  return norm === "COMPLETED" || norm === "CANCELLED";
}

export function canTransitionJob(from: string | undefined, to: string | undefined): boolean {
  if (!to) return false;
  const fromNorm = normalizeRequestStageToJobStatus(from);
  const toNorm = to.toUpperCase() as CanonicalJobStatus;
  if (!CANONICAL_JOB_STATUSES.includes(toNorm)) return false;
  if (fromNorm === toNorm) return true;
  return (JOB_TRANSITIONS[fromNorm] || []).includes(toNorm);
}

export function canTransitionRequest(from: string | undefined, to: string | undefined): boolean {
  if (!to) return false;
  const fromNorm = (from || "SUBMITTED").toUpperCase();
  const toNorm = to.toUpperCase();
  if (fromNorm === toNorm) return true;
  if (isTerminalRequestStatus(fromNorm)) return false;
  return (REQUEST_TRANSITIONS[fromNorm] || []).includes(toNorm);
}

export function normalizeRequestStageToJobStatus(stage: string | undefined): CanonicalJobStatus {
  const norm = (stage || "SUBMITTED").toUpperCase().trim();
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
  return "SUBMITTED";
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
      return "in-production";
    case "CANCELLED":
      return "cancelled";
    case "SUBMITTED":
    default:
      return "pending";
  }
}

export function canAcceptClientApproval(jobStatus: string | undefined): boolean {
  const norm = normalizeRequestStageToJobStatus(jobStatus);
  return ["INTERNAL_REVIEW", "CLIENT_REVIEW", "REVISION_REQUESTED", "APPROVED"].includes(norm);
}

export function canAcceptRevision(status: string | undefined): boolean {
  const norm = (status || "SUBMITTED").toUpperCase();
  if (norm === "CANCELLED" || norm === "DELIVERED" || norm === "COMPLETED" || norm === "LIBRARY") {
    return false;
  }
  return [
    "CLIENT_REVIEW",
    "IN_REVIEW",
    "INTERNAL_QC",
    "INTERNAL_REVIEW",
    "FINAL_APPROVAL",
    "APPROVED",
    "IN_PRODUCTION",
  ].includes(norm);
}
