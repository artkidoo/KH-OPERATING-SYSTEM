/**
 * KeedoHub Centralized Notification Service (Phase 8)
 * 
 * Event-driven notification and workflow coordination service.
 * Connects membership, Artist, Brand, production, audio, and security workflows.
 * 
 * Guarantees:
 * - Canonical event catalog
 * - Scoped tenant isolation (no cross-workspace leaks)
 * - Strict Artist / Brand segregation (Artists never receive Brand private data, and vice versa)
 * - Deduplication and idempotency
 * - Preferences enforcement with transactional overrides for security/billing alerts
 * - Outbox persistence with delivery status tracking and bounded retries
 * - Non-blocking event emission (failures never roll back business operations)
 */

import { db, NotificationRecord, NotificationOutboxRecord } from "../db";
import { emailDeliveryService } from "./emailDeliveryService";

export type CanonicalNotificationEvent =
  // Membership & Billing
  | "billing.checkout_initiated"
  | "billing.payment_confirmed"
  | "billing.payment_failed"
  | "billing.subscription_renewed"
  | "billing.subscription_grace_period"
  | "billing.subscription_cancelled"
  | "billing.subscription_expiring"
  | "billing.membership_changed"
  | "billing.membership_override"
  // Managed Production
  | "production.request_submitted"
  | "production.clarification_requested"
  | "production.clarification_received"
  | "production.assigned"
  | "production.started"
  | "production.blocked"
  | "production.revision_requested"
  | "production.review_requested"
  | "production.approval_received"
  | "production.delivery_completed"
  | "production.delivery_failed"
  | "production.revision_limit_reached"
  // Artist Release Workflow
  | "release.created"
  | "release.updated"
  | "release.cover_approved"
  | "release.readiness_changed"
  | "release.scheduled"
  | "release.milestone"
  | "release.audio_uploaded"
  | "release.audio_upload_failed"
  // Brand Workflow
  | "brand.request_submitted"
  | "brand.opportunity_decision"
  | "brand.production_status"
  | "brand.review_approval"
  | "brand.deliverable_ready"
  // Documents & Support
  | "documents.request_submitted"
  | "documents.request_updated"
  | "documents.ready"
  | "support.ticket_updated"
  // Account & Security
  | "security.email_verification"
  | "security.profile_updated"
  | "security.role_updated"
  | "security.admin_action"
  // Lifecycle & Retention
  | "lifecycle.dormant"
  | "lifecycle.deliverable_available"
  | "lifecycle.returning";

export interface EmitNotificationEventParams {
  workspaceId: string;
  eventType: CanonicalNotificationEvent;
  title: string;
  message: string;
  category?: "billing" | "production" | "release" | "brand" | "approval" | "documents" | "support" | "studio" | "radar" | "security" | "system";
  severity?: "critical" | "high" | "medium" | "low";
  type?: "info" | "success" | "warning" | "request" | "critical";
  identityContext?: "artist" | "brand" | "all";
  userId?: string;
  recipientEmail?: string;
  entityType?: string;
  entityId?: string;
  entityTitle?: string;
  actionTab?: string;
  actionLabel?: string;
  link?: string;
  idempotencyKey?: string;
  channels?: ("in_app" | "email")[];
  metadata?: Record<string, any>;
}

export interface EmitNotificationResult {
  emitted: boolean;
  suppressedReason?: string;
  notification?: NotificationRecord;
  outboxRecords?: NotificationOutboxRecord[];
}

// Single-process in-memory mutex and worker handle (single-replica architecture).
const inFlightOutboxIds = new Set<string>();
let outboxWorkerTimer: NodeJS.Timeout | null = null;
let outboxWorkerRunning = false;
let outboxWorkerStopRequested = false;
let outboxWorkerPromise: Promise<unknown> | null = null;

export const notificationService = {
  /**
   * Evaluates if a given event type is enabled according to workspace preferences.
   * Transactional billing failures and account security events are mandatory.
   */
  isEventPermittedByPreferences(workspaceId: string, eventType: CanonicalNotificationEvent): boolean {
    // 1. Mandatory security & critical transactional events can NEVER be disabled
    if (
      eventType.startsWith("security.") ||
      eventType === "billing.payment_failed" ||
      eventType === "billing.subscription_grace_period" ||
      eventType === "billing.subscription_cancelled"
    ) {
      return true;
    }

    const prefs = db.getWorkspaceNotificationPreferences(workspaceId);

    if (eventType.startsWith("billing.")) {
      return prefs.billingAlerts !== false;
    }
    if (eventType === "production.clarification_requested" || eventType === "production.clarification_received") {
      return prefs.clarificationAlerts !== false;
    }
    if (eventType === "production.review_requested") {
      return prefs.reviewReadyAlerts !== false;
    }
    if (eventType === "production.revision_requested" || eventType === "production.revision_limit_reached") {
      return prefs.revisionAlerts !== false;
    }
    if (eventType === "production.delivery_completed") {
      return prefs.deliveryAlerts !== false;
    }
    if (eventType === "production.blocked") {
      return prefs.blockedAlerts !== false;
    }
    if (eventType.startsWith("production.")) {
      return prefs.lifecycleUpdates !== false;
    }
    if (eventType.startsWith("release.")) {
      return prefs.releaseAlerts !== false;
    }
    if (eventType.startsWith("brand.")) {
      return prefs.lifecycleUpdates !== false;
    }
    if (eventType.startsWith("documents.") || eventType.startsWith("support.")) {
      return prefs.lifecycleUpdates !== false;
    }

    return true;
  },

  /**
   * Main entry point to emit a canonical application event.
   * Creates an in-app notification and queues any requested/configured email delivery.
   */
  async emit(params: EmitNotificationEventParams): Promise<EmitNotificationResult> {
    try {
      const workspace = db.getWorkspaceById(params.workspaceId);
      if (!workspace) {
        return { emitted: false, suppressedReason: "Workspace not found" };
      }

      // Enforce Artist vs Brand domain segregation
      if (params.identityContext && params.identityContext !== "all") {
        if (workspace.identityType !== params.identityContext) {
          return {
            emitted: false,
            suppressedReason: `Event identityContext '${params.identityContext}' does not match workspace '${workspace.identityType}'`,
          };
        }
      }

      // Check workspace notification preferences
      if (!this.isEventPermittedByPreferences(params.workspaceId, params.eventType)) {
        return { emitted: false, suppressedReason: "Suppressed by workspace notification preferences" };
      }

      const defaultChannels: ("in_app" | "email")[] = params.channels || ["in_app"];
      const prefs = db.getWorkspaceNotificationPreferences(params.workspaceId);
      if (prefs.emailNotifications && !defaultChannels.includes("email")) {
        defaultChannels.push("email");
      }

      const idempotencyKey =
        params.idempotencyKey ||
        `${params.eventType}:${params.entityId || params.workspaceId}:${new Date().toISOString().slice(0, 10)}`;

      // 1. In-App Notification (with deduplication)
      let notification: NotificationRecord | undefined;
      if (defaultChannels.includes("in_app")) {
        notification = db.emitOperationalNotification(params.workspaceId, {
          eventType: params.eventType as any,
          fingerprint: idempotencyKey,
          title: params.title,
          message: params.message,
          category: params.category || (params.eventType.split(".")[0] as any),
          severity: params.severity || "medium",
          type: params.type || "info",
          actionTab: params.actionTab || "my-work",
          actionLabel: params.actionLabel || "Open Workspace",
          entityType: params.entityType,
          entityId: params.entityId,
          entityTitle: params.entityTitle,
          link: params.link,
          userId: params.userId,
        }) || undefined;
      }

      // 2. Email Delivery Channel via Outbox
      const outboxRecords: NotificationOutboxRecord[] = [];
      if (defaultChannels.includes("email")) {
        // Resolve recipient email
        let targetEmail = params.recipientEmail;
        let targetName = "Workspace Member";
        if (!targetEmail) {
          if (params.userId) {
            const user = db.getUserById(params.userId);
            if (user?.email) {
              targetEmail = user.email;
              targetName = user.fullName || user.email;
            }
          }
          if (!targetEmail) {
            const owner = db.getUserById(workspace.ownerId);
            if (owner?.email) {
              targetEmail = owner.email;
              targetName = owner.fullName || owner.email;
            }
          }
        }

        if (targetEmail) {
          const outboxItem = await this.queueAndDispatchEmail({
            workspaceId: params.workspaceId,
            notificationId: notification?.id,
            userId: params.userId || workspace.ownerId,
            recipientEmail: targetEmail,
            recipientName: targetName,
            eventType: params.eventType,
            title: params.title,
            message: params.message,
            idempotencyKey: `email:${idempotencyKey}`,
            metadata: params.metadata,
          });
          outboxRecords.push(outboxItem);
        }
      }

      return {
        emitted: true,
        notification,
        outboxRecords,
      };
    } catch (err: any) {
      console.error("[NotificationService Emit Error]", err?.message || err);
      // Non-blocking: never throw out to caller
      return {
        emitted: false,
        suppressedReason: err?.message || "Internal notification error",
      };
    }
  },

  /**
   * Queues an email delivery outbox record and attempts immediate dispatch.
   */
  async queueAndDispatchEmail(params: {
    workspaceId: string;
    notificationId?: string;
    userId?: string;
    recipientEmail: string;
    recipientName?: string;
    eventType: string;
    title: string;
    message: string;
    idempotencyKey: string;
    metadata?: Record<string, any>;
  }): Promise<NotificationOutboxRecord> {
    const now = new Date().toISOString();

    // Check for existing outbox record by idempotencyKey
    const existing = db.getNotificationOutbox(params.workspaceId).find(
      (o) => o.idempotencyKey === params.idempotencyKey
    );
    if (existing) {
      return existing;
    }

    const readiness = emailDeliveryService.getReadiness();
    let initialStatus: NotificationOutboxRecord["status"] = "pending";
    if (readiness.status === "unconfigured") {
      initialStatus = "disabled";
    }

    const outboxRecord: NotificationOutboxRecord = {
      id: "outbox_" + crypto.randomUUID().substring(0, 8),
      workspaceId: params.workspaceId,
      notificationId: params.notificationId,
      userId: params.userId,
      recipientEmail: params.recipientEmail,
      recipientName: params.recipientName,
      channel: "email",
      eventType: params.eventType,
      title: params.title,
      message: params.message,
      status: initialStatus,
      attempts: 0,
      maxAttempts: 3,
      idempotencyKey: params.idempotencyKey,
      metadata: params.metadata,
      createdAt: now,
      updatedAt: now,
    };

    db.addNotificationOutboxRecord(outboxRecord);

    // If disabled, record is saved as disabled without attempting delivery
    if (initialStatus === "disabled") {
      outboxRecord.lastError = "Email provider unconfigured on server (no RESEND_API_KEY or SENDGRID_API_KEY).";
      db.updateNotificationOutboxRecord(outboxRecord.id, outboxRecord);
      return outboxRecord;
    }

    // Attempt dispatch
    return await this.dispatchOutboxRecord(outboxRecord.id);
  },

  /**
   * Executes a delivery attempt for an outbox record with concurrency deduplication.
   */
  async dispatchOutboxRecord(outboxId: string): Promise<NotificationOutboxRecord> {
    const existing = db.getNotificationOutboxRecordById(outboxId);
    if (!existing) throw new Error("Outbox record not found");

    if (
      existing.status === "delivered" ||
      existing.status === "disabled" ||
      existing.status === "dead_letter" ||
      inFlightOutboxIds.has(outboxId)
    ) {
      return existing;
    }

    if (existing.attempts >= existing.maxAttempts) {
      existing.status = "dead_letter";
      existing.nextAttemptAt = undefined;
      existing.lastError = existing.lastError || "Maximum delivery attempts exhausted";
      existing.updatedAt = new Date().toISOString();
      db.updateNotificationOutboxRecord(existing.id, existing);
      return existing;
    }

    inFlightOutboxIds.add(outboxId);
    try {
      const record = db.getNotificationOutboxRecordById(outboxId);
      if (!record) throw new Error("Outbox record not found");

      record.attempts += 1;
      record.status = "processing";
      record.lastAttemptAt = new Date().toISOString();
      record.updatedAt = record.lastAttemptAt;
      db.updateNotificationOutboxRecord(record.id, record);

      try {
        const sendResult = await emailDeliveryService.sendEmail({
          to: record.recipientEmail || "",
          subject: record.title,
          text: record.message,
          idempotencyKey: record.idempotencyKey,
          metadata: {
            workspaceId: record.workspaceId,
            eventType: record.eventType,
            outboxId: record.id,
          },
        });

        if (sendResult.success) {
          record.status = "delivered";
          record.deliveredAt = new Date().toISOString();
          record.lastError = undefined;
          record.nextAttemptAt = undefined;
        } else if (sendResult.status === "disabled") {
          record.status = "disabled";
          record.lastError = sendResult.error || "Email provider unconfigured";
          record.nextAttemptAt = undefined;
        } else {
          const canRetry = Boolean(sendResult.isRetryable) && record.attempts < record.maxAttempts;
          record.status = canRetry ? "failed" : "dead_letter";
          record.lastError = sendResult.error || "Delivery failed";
          if (canRetry) {
            // Exponential backoff retry: 2^attempts * 10 seconds
            const delayMs = Math.pow(2, record.attempts) * 10_000;
            record.nextAttemptAt = new Date(Date.now() + delayMs).toISOString();
          } else {
            record.nextAttemptAt = undefined;
          }
        }
      } catch (err: any) {
        const canRetry = record.attempts < record.maxAttempts;
        record.status = canRetry ? "failed" : "dead_letter";
        record.lastError = err?.message || "Unknown error";
        if (canRetry) {
          const delayMs = Math.pow(2, record.attempts) * 10_000;
          record.nextAttemptAt = new Date(Date.now() + delayMs).toISOString();
        } else {
          record.nextAttemptAt = undefined;
        }
      }

      db.updateNotificationOutboxRecord(record.id, record);
      return record;
    } finally {
      inFlightOutboxIds.delete(outboxId);
    }
  },

  /**
   * Recovers any stale 'processing' outbox records left behind after an unclean process restart.
   */
  recoverStaleProcessingRecords(staleAfterMs: number = 120_000, nowMs: number = Date.now()): { recovered: number; deadLettered: number } {
    let recovered = 0;
    let deadLettered = 0;
    for (const item of db.getAllNotificationOutboxRecords()) {
      if (item.status !== "processing") continue;
      if (inFlightOutboxIds.has(item.id)) continue;
      const refIso = item.lastAttemptAt || item.updatedAt || item.createdAt;
      const refMs = new Date(refIso).getTime();
      if (Number.isFinite(refMs) && nowMs - refMs < staleAfterMs) continue;

      if (item.attempts >= item.maxAttempts) {
        item.status = "dead_letter";
        item.nextAttemptAt = undefined;
        item.lastError = item.lastError || "Processing interrupted after maximum delivery attempts";
        deadLettered++;
      } else {
        item.status = "failed";
        item.nextAttemptAt = new Date(nowMs).toISOString();
        item.lastError = item.lastError || "Recovered interrupted processing attempt after restart";
        recovered++;
      }
      item.updatedAt = new Date(nowMs).toISOString();
      db.updateNotificationOutboxRecord(item.id, item);
    }
    return { recovered, deadLettered };
  },

  /**
   * Processes pending/failed retryable outbox records whose nextAttemptAt backoff window is due.
   */
  async processDueRetries(workspaceId?: string, nowMs: number = Date.now()): Promise<{ processed: number; succeeded: number; deadLettered: number }> {
    this.recoverStaleProcessingRecords(120_000, nowMs);

    const due = db.getAllNotificationOutboxRecords().filter((o) => {
      if (workspaceId && o.workspaceId !== workspaceId) return false;
      if (inFlightOutboxIds.has(o.id)) return false;
      if (o.status !== "pending" && o.status !== "failed") return false;
      if (o.attempts >= o.maxAttempts) return false;
      if (!o.nextAttemptAt) return true;
      const nextMs = new Date(o.nextAttemptAt).getTime();
      return !Number.isFinite(nextMs) || nextMs <= nowMs;
    });

    let processed = 0;
    let succeeded = 0;
    let deadLettered = 0;
    for (const item of due) {
      if (outboxWorkerStopRequested) break;
      processed++;
      const res = await this.dispatchOutboxRecord(item.id);
      if (res.status === "delivered") succeeded++;
      if (res.status === "dead_letter") deadLettered++;
    }
    return { processed, succeeded, deadLettered };
  },

  /**
   * Manually triggers immediate retry of failed retryable outbox deliveries (admin operation).
   */
  async retryFailedDeliveries(workspaceId?: string): Promise<{ retried: number; succeeded: number; deadLettered: number }> {
    const list = db.getAllNotificationOutboxRecords().filter(
      (o) =>
        (o.status === "failed" || o.status === "pending") &&
        !inFlightOutboxIds.has(o.id) &&
        (!workspaceId || o.workspaceId === workspaceId) &&
        o.attempts < o.maxAttempts
    );

    let retried = 0;
    let succeeded = 0;
    let deadLettered = 0;
    for (const item of list) {
      if (outboxWorkerStopRequested) break;
      retried++;
      const result = await this.dispatchOutboxRecord(item.id);
      if (result.status === "delivered") succeeded++;
      if (result.status === "dead_letter") deadLettered++;
    }

    return { retried, succeeded, deadLettered };
  },

  /**
   * Starts a lightweight bounded interval worker to retry due outbox items without busy looping.
   * Single-process only.
   */
  startOutboxWorker(intervalMs: number = 30_000): void {
    if (outboxWorkerTimer) return;
    outboxWorkerStopRequested = false;
    this.recoverStaleProcessingRecords();
    const safeInterval = Math.max(250, intervalMs);
    outboxWorkerTimer = setInterval(() => {
      if (outboxWorkerRunning || outboxWorkerStopRequested) return;
      outboxWorkerRunning = true;
      outboxWorkerPromise = this.processDueRetries()
        .catch((err) => console.error("[OutboxWorker] Retry pass failed:", (err as Error)?.message))
        .finally(() => {
          outboxWorkerRunning = false;
          outboxWorkerPromise = null;
        });
    }, safeInterval);
    outboxWorkerTimer.unref?.();
  },

  /**
   * Stops the background outbox worker cleanly and awaits any in-flight pass during shutdown.
   */
  async stopOutboxWorker(): Promise<void> {
    outboxWorkerStopRequested = true;
    if (outboxWorkerTimer) {
      clearInterval(outboxWorkerTimer);
      outboxWorkerTimer = null;
    }
    if (outboxWorkerPromise) {
      await outboxWorkerPromise.catch(() => undefined);
    }
  },

  /**
   * Returns operational health statistics for admin telemetry.
   */
  getAdminHealth() {
    const readiness = emailDeliveryService.getReadiness();
    const allOutbox = db.getAllNotificationOutboxRecords();

    const delivered = allOutbox.filter((o) => o.status === "delivered").length;
    const failed = allOutbox.filter((o) => o.status === "failed").length;
    const deadLetter = allOutbox.filter((o) => o.status === "dead_letter").length;
    const pending = allOutbox.filter((o) => o.status === "pending" || o.status === "processing").length;
    const disabled = allOutbox.filter((o) => o.status === "disabled").length;

    return {
      providerReadiness: readiness.status,
      activeProvider: readiness.activeProvider,
      fromAddress: readiness.fromAddress,
      workerActive: Boolean(outboxWorkerTimer),
      stats: {
        totalOutbox: allOutbox.length,
        delivered,
        failed,
        deadLetter,
        pending,
        disabled,
      },
      lastDeliveredAt: allOutbox.find((o) => o.deliveredAt)?.deliveredAt,
    };
  },
};
