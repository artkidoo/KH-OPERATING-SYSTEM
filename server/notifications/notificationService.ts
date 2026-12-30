/**
 * KeedoHub Centralized Notification Service
 *
 * Event-driven notification and workflow coordination service.
 * Connects membership, Artist, production, audio, documents, support, and security workflows.
 */

import crypto from "node:crypto";
import { db, NotificationRecord, NotificationOutboxRecord } from "../db";
import { buildAppEmailUrl, emailDeliveryService, EmailDeliveryResult } from "./emailDeliveryService";
import {
  buildBillingEmail,
  buildInvitationEmail,
  buildPasswordResetEmail,
  buildTransactionalEmail,
  buildVerificationEmail,
} from "./emailTemplates";

import {
  renderEmailFromCatalog,
  resolveEmailTemplateForEvent,
} from "./emailTemplateCatalog";

export const CANONICAL_NOTIFICATION_EVENTS = [
  "account.welcome",
  "billing.checkout_initiated",
  "billing.payment_confirmed",
  "billing.release_activation_confirmed",
  "billing.release_purchase_receipt",
  "billing.refund_processed",
  "billing.payment_failed",
  "billing.subscription_renewed",
  "billing.subscription_grace_period",
  "billing.subscription_cancelled",
  "billing.subscription_expiring",
  "billing.membership_changed",
  "billing.membership_override",
  "production.request_submitted",
  "production.clarification_requested",
  "production.clarification_received",
  "production.assigned",
  "production.started",
  "production.blocked",
  "production.revision_requested",
  "production.review_requested",
  "production.approval_received",
  "production.delivery_completed",
  "production.delivery_failed",
  "production.revision_limit_reached",
  "release.created",
  "release.updated",
  "release.cover_approved",
  "release.readiness_changed",
  "release.scheduled",
  "release.milestone",
  "release.audio_uploaded",
  "release.audio_upload_failed",
  "fan.release_alert",
  "brand.request_submitted",
  "brand.opportunity_decision",
  "brand.production_status",
  "brand.review_approval",
  "brand.deliverable_ready",
  "documents.request_submitted",
  "documents.request_updated",
  "documents.ready",
  "support.ticket_updated",
  "security.email_verification",
  "security.password_reset",
  "security.workspace_invitation",
  "security.account_alert",
  "security.profile_updated",
  "security.role_updated",
  "security.admin_action",
  "lifecycle.dormant",
  "lifecycle.deliverable_available",
  "lifecycle.returning",
] as const;

export type CanonicalNotificationEvent = (typeof CANONICAL_NOTIFICATION_EVENTS)[number];

export interface EmitNotificationEventParams {
  workspaceId: string;
  eventType: CanonicalNotificationEvent;
  title: string;
  message: string;
  category?:
    | "billing"
    | "production"
    | "release"
    | "brand"
    | "approval"
    | "documents"
    | "support"
    | "studio"
    | "radar"
    | "security"
    | "system";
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

const inFlightOutboxIds = new Set<string>();
let outboxWorkerTimer: NodeJS.Timeout | null = null;
let outboxWorkerRunning = false;
let outboxWorkerStopRequested = false;
let outboxWorkerPromise: Promise<unknown> | null = null;

function resolveActionUrlForNotification(params: {
  actionTab?: string;
  link?: string;
}): string | null {
  if (params.link && typeof params.link === "string" && params.link.startsWith("/")) {
    return buildAppEmailUrl(params.link);
  }
  switch (params.actionTab) {
    case "membership":
      return buildAppEmailUrl("/membership");
    case "documents":
      return buildAppEmailUrl("/documents");
    case "requests":
    case "review":
    case "library":
    case "my-work":
      return buildAppEmailUrl("/my-work");
    case "visual-identity":
      return buildAppEmailUrl("/visual-identity");
    case "releases":
    case "music":
      return buildAppEmailUrl("/creative-department");
    case "profile":
      return buildAppEmailUrl("/profile");
    case "home":
      return buildAppEmailUrl("/workspace");
    default:
      return buildAppEmailUrl("/workspace");
  }
}

function buildRenderedEmailForOutbox(record: NotificationOutboxRecord) {
  const meta = record.metadata || {};
  const actionUrl =
    typeof meta.actionUrl === "string" && meta.actionUrl.startsWith("http")
      ? meta.actionUrl
      : resolveActionUrlForNotification({
          actionTab: typeof meta.actionTab === "string" ? meta.actionTab : undefined,
          link: typeof meta.link === "string" ? meta.link : undefined,
        });
  const actionLabel = typeof meta.actionLabel === "string" ? meta.actionLabel : undefined;

  // Apply published Email Studio override cleanly when one exists for this event's template.
  const catalogDef = resolveEmailTemplateForEvent(record.eventType);
  const override = catalogDef ? db.getEmailTemplateOverride(catalogDef.id) : undefined;
  if (catalogDef && override && override.status === "published") {
    const isFanAlert = record.eventType.toLowerCase() === "fan.release_alert" || record.eventType === "FAN_RELEASE_ALERT";
    const unsubscribeUrl =
      typeof meta.unsubscribeToken === "string" && meta.unsubscribeToken.trim()
        ? buildAppEmailUrl(`/api/public/fans/unsubscribe/${encodeURIComponent(meta.unsubscribeToken.trim())}`)
        : null;
    const cleanMessage = isFanAlert
      ? record.message.replace(/\n\nUnsubscribe token:.*$/i, "").trim()
      : record.message;
    const vars: Record<string, string | undefined> = {
      recipientName: record.recipientName || "Artist",
      title: record.title,
      message: cleanMessage,
      entityTitle: typeof meta.entityTitle === "string" ? meta.entityTitle : "",
      releaseTitle: typeof meta.releaseTitle === "string" ? meta.releaseTitle : typeof meta.entityTitle === "string" ? meta.entityTitle : "",
      workspaceName: typeof meta.workspaceName === "string" ? meta.workspaceName : "KeedoHub Workspace",
      inviterName: typeof meta.inviterName === "string" ? meta.inviterName : "Your team",
      role: typeof meta.role === "string" ? meta.role : "member",
      planLabel: typeof meta.planLabel === "string" ? meta.planLabel : "",
      amountLabel: typeof meta.amountLabel === "string" ? meta.amountLabel : "",
      reference: typeof meta.reference === "string" ? meta.reference : "",
      periodEnd: typeof meta.periodEnd === "string" ? meta.periodEnd : "",
      actionUrl: actionUrl || buildAppEmailUrl("/workspace") || undefined,
      releaseUrl: typeof meta.releaseUrl === "string" ? meta.releaseUrl : actionUrl || undefined,
      unsubscribeUrl: unsubscribeUrl || undefined,
    };
    const renderedOverride = renderEmailFromCatalog({
      templateId: catalogDef.id,
      variables: vars,
      override,
    });
    return {
      subject: renderedOverride.subject,
      text: renderedOverride.text,
      html: renderedOverride.html,
    };
  }

  if (record.eventType.startsWith("billing.")) {
    return buildBillingEmail({
      title: record.title,
      message: record.message,
      recipientName: record.recipientName,
      planLabel: typeof meta.planLabel === "string" ? meta.planLabel : undefined,
      amountLabel: typeof meta.amountLabel === "string" ? meta.amountLabel : undefined,
      reference: typeof meta.reference === "string" ? meta.reference : undefined,
      periodEnd: typeof meta.periodEnd === "string" ? meta.periodEnd : undefined,
      paymentMode: typeof meta.paymentMode === "string" ? meta.paymentMode : undefined,
      isTestTransaction: Boolean(meta.isTestTransaction),
      actionUrl,
      actionLabel: actionLabel || "View Membership",
    });
  }

  if (record.eventType === "security.workspace_invitation") {
    return buildInvitationEmail({
      recipientName: record.recipientName,
      inviterName: typeof meta.inviterName === "string" ? meta.inviterName : undefined,
      workspaceName: typeof meta.workspaceName === "string" ? meta.workspaceName : "KeedoHub Workspace",
      role: typeof meta.role === "string" ? meta.role : "member",
      actionUrl: actionUrl || buildAppEmailUrl("/login") || "",
    });
  }

  if (record.eventType === "FAN_RELEASE_ALERT" || record.eventType === "fan.release_alert") {
    const unsubscribeUrl =
      typeof meta.unsubscribeToken === "string" && meta.unsubscribeToken.trim()
        ? buildAppEmailUrl(`/api/public/fans/unsubscribe/${encodeURIComponent(meta.unsubscribeToken.trim())}`)
        : null;
    const cleanMessage = record.message.replace(/\n\nUnsubscribe token:.*$/i, "").trim();
    return buildTransactionalEmail({
      eventType: record.eventType,
      title: record.title,
      message: cleanMessage,
      actionUrl: typeof meta.releaseUrl === "string" ? meta.releaseUrl : null,
      actionLabel: "Listen on KeedoHub",
      footnote: unsubscribeUrl
        ? `You received this release alert because you opted in to updates from this artist. To unsubscribe, visit: ${unsubscribeUrl}`
        : "You received this release alert because you opted in to updates from this artist.",
    });
  }

  const details: Array<{ label: string; value: string }> = [];
  if (typeof meta.entityTitle === "string" && meta.entityTitle.trim()) {
    details.push({ label: "Item", value: meta.entityTitle.trim() });
  }

  return buildTransactionalEmail({
    eventType: record.eventType,
    title: record.title,
    message: record.message,
    recipientName: record.recipientName,
    actionUrl,
    actionLabel: actionLabel || "Open Workspace",
    details,
  });
}

function applyDeliveryResultToOutboxRecord(
  record: NotificationOutboxRecord,
  sendResult: EmailDeliveryResult
): void {
  record.provider = sendResult.provider;
  if (sendResult.messageId) {
    record.providerMessageId = sendResult.messageId;
  }
  record.isTestMode = Boolean(sendResult.isTestMode);
  if (sendResult.originalRecipient) {
    record.originalRecipient = sendResult.originalRecipient;
  }
  if (sendResult.deliveredTo) {
    record.deliveredTo = sendResult.deliveredTo;
  }

  if (sendResult.success) {
    if (sendResult.status === "test_sent") {
      record.status = "test_sent";
    } else if (sendResult.status === "simulated") {
      record.status = "simulated";
    } else {
      record.status = "delivered";
    }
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
      const delayMs = Math.pow(2, record.attempts) * 10_000;
      record.nextAttemptAt = new Date(Date.now() + delayMs).toISOString();
    } else {
      record.nextAttemptAt = undefined;
    }
  }
}

export const notificationService = {
  isEventPermittedByPreferences(workspaceId: string, eventType: CanonicalNotificationEvent): boolean {
    if (
      eventType.startsWith("security.") ||
      eventType === "billing.payment_failed" ||
      eventType === "billing.subscription_grace_period" ||
      eventType === "billing.subscription_cancelled"
    ) {
      return true;
    }

    const prefs = db.getWorkspaceNotificationPreferences(workspaceId);

    if (eventType.startsWith("billing.")) return prefs.billingAlerts !== false;
    if (eventType === "production.clarification_requested" || eventType === "production.clarification_received") {
      return prefs.clarificationAlerts !== false;
    }
    if (eventType === "production.review_requested") return prefs.reviewReadyAlerts !== false;
    if (eventType === "production.revision_requested" || eventType === "production.revision_limit_reached") {
      return prefs.revisionAlerts !== false;
    }
    if (eventType === "production.delivery_completed") return prefs.deliveryAlerts !== false;
    if (eventType === "production.blocked") return prefs.blockedAlerts !== false;
    if (eventType.startsWith("production.")) return prefs.lifecycleUpdates !== false;
    if (eventType.startsWith("release.")) return prefs.releaseAlerts !== false;
    if (eventType.startsWith("brand.")) return prefs.lifecycleUpdates !== false;
    if (eventType.startsWith("documents.") || eventType.startsWith("support.")) {
      return prefs.lifecycleUpdates !== false;
    }
    return true;
  },

  async emit(params: EmitNotificationEventParams): Promise<EmitNotificationResult> {
    try {
      const workspace = db.getWorkspaceById(params.workspaceId);
      if (!workspace) return { emitted: false, suppressedReason: "Workspace not found" };

      if (params.identityContext && params.identityContext !== "all") {
        if (workspace.identityType !== params.identityContext) {
          return {
            emitted: false,
            suppressedReason: `Event identityContext '${params.identityContext}' does not match workspace '${workspace.identityType}'`,
          };
        }
      }

      if (!this.isEventPermittedByPreferences(params.workspaceId, params.eventType)) {
        return { emitted: false, suppressedReason: "Suppressed by workspace notification preferences" };
      }

      const defaultChannels: ("in_app" | "email")[] = params.channels ? [...params.channels] : ["in_app"];
      const prefs = db.getWorkspaceNotificationPreferences(params.workspaceId);
      if (prefs.emailNotifications && !defaultChannels.includes("email")) {
        defaultChannels.push("email");
      }

      const idempotencyKey =
        params.idempotencyKey ||
        `${params.eventType}:${params.entityId || params.workspaceId}:${new Date().toISOString().slice(0, 10)}`;

      let notification: NotificationRecord | undefined;
      if (defaultChannels.includes("in_app")) {
        notification =
          db.emitOperationalNotification(params.workspaceId, {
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

      const outboxRecords: NotificationOutboxRecord[] = [];
      if (defaultChannels.includes("email")) {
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
            metadata: {
              ...(params.metadata || {}),
              ...(params.actionTab ? { actionTab: params.actionTab } : {}),
              ...(params.actionLabel ? { actionLabel: params.actionLabel } : {}),
              ...(params.link ? { link: params.link } : {}),
              ...(params.entityTitle ? { entityTitle: params.entityTitle } : {}),
            },
          });
          outboxRecords.push(outboxItem);
        }
      }

      return { emitted: true, notification, outboxRecords };
    } catch (err: any) {
      console.error("[NotificationService Emit Error]", err?.message || err);
      return { emitted: false, suppressedReason: err?.message || "Internal notification error" };
    }
  },

  async sendVerificationEmail(params: {
    userId: string;
    workspaceId?: string;
    recipientEmail: string;
    recipientName?: string;
    rawToken: string;
    tokenRecordId: string;
    expiresHours?: number;
  }): Promise<EmailDeliveryResult> {
    const verifyUrl = buildAppEmailUrl(`/?verifyEmail=${encodeURIComponent(params.rawToken)}`);
    const idempotencyKey = `email:security.email_verif:${params.userId}:${params.tokenRecordId}`;
    const workspaceId = params.workspaceId || "system";

    if (!verifyUrl) {
      const result: EmailDeliveryResult = {
        success: false,
        provider: "none",
        status: "failed",
        originalRecipient: params.recipientEmail,
        error: "APP_BASE_URL is not configured with a valid HTTPS URL; cannot build verification link.",
        isRetryable: false,
      };
      this.recordRedactedSecurityOutbox({
        workspaceId,
        userId: params.userId,
        recipientEmail: params.recipientEmail,
        recipientName: params.recipientName,
        eventType: "security.email_verification",
        title: "Verify your KeedoHub email address",
        redactedMessage: "Account email verification link issued (token redacted).",
        idempotencyKey,
        result,
      });
      return result;
    }

    const verifOverride = db.getEmailTemplateOverride("security.email_verification");
    const rendered =
      verifOverride && verifOverride.status === "published"
        ? renderEmailFromCatalog({
            templateId: "security.email_verification",
            variables: {
              recipientName: params.recipientName || "Artist",
              verificationUrl: verifyUrl,
              expiresHours: String(params.expiresHours || 24),
            },
            override: verifOverride,
          })
        : buildVerificationEmail({
            recipientName: params.recipientName,
            verifyUrl,
            expiresHours: params.expiresHours || 24,
          });

    const result = await emailDeliveryService.sendEmail({
      to: params.recipientEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      idempotencyKey,
      metadata: {
        workspaceId,
        userId: params.userId,
        eventType: "security.email_verification",
      },
    });

    this.recordRedactedSecurityOutbox({
      workspaceId,
      userId: params.userId,
      recipientEmail: params.recipientEmail,
      recipientName: params.recipientName,
      eventType: "security.email_verification",
      title: rendered.subject,
      redactedMessage: "Account email verification link issued and dispatched (token redacted).",
      idempotencyKey,
      result,
    });

    return result;
  },

  async sendPasswordResetEmail(params: {
    userId: string;
    workspaceId?: string;
    recipientEmail: string;
    recipientName?: string;
    rawToken: string;
    tokenRecordId: string;
    expiresMinutes?: number;
  }): Promise<EmailDeliveryResult> {
    const resetUrl = buildAppEmailUrl(`/?resetPassword=${encodeURIComponent(params.rawToken)}`);
    const idempotencyKey = `email:security.pwd_reset:${params.userId}:${params.tokenRecordId}`;
    const workspaceId = params.workspaceId || "system";

    if (!resetUrl) {
      const result: EmailDeliveryResult = {
        success: false,
        provider: "none",
        status: "failed",
        originalRecipient: params.recipientEmail,
        error: "APP_BASE_URL is not configured with a valid HTTPS URL; cannot build password reset link.",
        isRetryable: false,
      };
      this.recordRedactedSecurityOutbox({
        workspaceId,
        userId: params.userId,
        recipientEmail: params.recipientEmail,
        recipientName: params.recipientName,
        eventType: "security.password_reset",
        title: "Reset your KeedoHub password",
        redactedMessage: "Password reset link issued (token redacted).",
        idempotencyKey,
        result,
      });
      return result;
    }

    const resetOverride = db.getEmailTemplateOverride("security.password_reset");
    const rendered =
      resetOverride && resetOverride.status === "published"
        ? renderEmailFromCatalog({
            templateId: "security.password_reset",
            variables: {
              recipientName: params.recipientName || "Artist",
              resetUrl,
              expiresMinutes: String(params.expiresMinutes || 30),
            },
            override: resetOverride,
          })
        : buildPasswordResetEmail({
            recipientName: params.recipientName,
            resetUrl,
            expiresMinutes: params.expiresMinutes || 30,
          });

    const result = await emailDeliveryService.sendEmail({
      to: params.recipientEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      idempotencyKey,
      metadata: {
        workspaceId,
        userId: params.userId,
        eventType: "security.password_reset",
      },
    });

    this.recordRedactedSecurityOutbox({
      workspaceId,
      userId: params.userId,
      recipientEmail: params.recipientEmail,
      recipientName: params.recipientName,
      eventType: "security.password_reset",
      title: rendered.subject,
      redactedMessage: "Password reset link issued and dispatched (token redacted).",
      idempotencyKey,
      result,
    });

    return result;
  },

  async sendWorkspaceInvitationEmail(params: {
    workspaceId: string;
    workspaceName: string;
    recipientEmail: string;
    recipientName?: string;
    inviterName?: string;
    role: string;
    memberId: string;
  }): Promise<NotificationOutboxRecord> {
    const actionUrl = buildAppEmailUrl("/login") || "";
    const idempotencyKey = `email:security.workspace_invite:${params.workspaceId}:${params.memberId}`;
    return await this.queueAndDispatchEmail({
      workspaceId: params.workspaceId,
      recipientEmail: params.recipientEmail,
      recipientName: params.recipientName,
      eventType: "security.workspace_invitation",
      title: `Invitation to ${params.workspaceName} on KeedoHub`,
      message: `${params.inviterName || "A workspace administrator"} invited you to join "${params.workspaceName}" as ${params.role.toUpperCase()}.`,
      idempotencyKey,
      metadata: {
        workspaceName: params.workspaceName,
        inviterName: params.inviterName,
        role: params.role,
        actionUrl,
        actionLabel: "Open KeedoHub",
      },
    });
  },

  recordRedactedSecurityOutbox(params: {
    workspaceId: string;
    userId?: string;
    recipientEmail: string;
    recipientName?: string;
    eventType: string;
    title: string;
    redactedMessage: string;
    idempotencyKey: string;
    result: EmailDeliveryResult;
  }): NotificationOutboxRecord {
    const existing = db
      .getNotificationOutbox(params.workspaceId)
      .find((o) => o.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;

    const now = new Date().toISOString();
    const record: NotificationOutboxRecord = {
      id: "outbox_" + crypto.randomUUID().substring(0, 8),
      workspaceId: params.workspaceId,
      userId: params.userId,
      recipientEmail: params.recipientEmail,
      recipientName: params.recipientName,
      channel: "email",
      eventType: params.eventType,
      title: params.title,
      message: params.redactedMessage,
      status: "pending",
      attempts: 1,
      maxAttempts: 1,
      lastAttemptAt: now,
      idempotencyKey: params.idempotencyKey,
      metadata: { redactedSecurityEmail: true },
      createdAt: now,
      updatedAt: now,
    };
    applyDeliveryResultToOutboxRecord(record, params.result);
    if (record.status === "failed") {
      record.nextAttemptAt = undefined;
    }
    db.addNotificationOutboxRecord(record);
    return record;
  },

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
    const existing = db
      .getNotificationOutbox(params.workspaceId)
      .find((o) => o.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;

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

    if (initialStatus === "disabled") {
      outboxRecord.lastError =
        readiness.issues[0] || "Email delivery is disabled or RESEND_API_KEY is not configured.";
      db.updateNotificationOutboxRecord(outboxRecord.id, outboxRecord);
      return outboxRecord;
    }

    return await this.dispatchOutboxRecord(outboxRecord.id);
  },

  async dispatchOutboxRecord(outboxId: string): Promise<NotificationOutboxRecord> {
    const existing = db.getNotificationOutboxRecordById(outboxId);
    if (!existing) throw new Error("Outbox record not found");

    if (
      existing.status === "delivered" ||
      existing.status === "test_sent" ||
      existing.status === "simulated" ||
      existing.status === "disabled" ||
      existing.status === "dead_letter" ||
      existing.metadata?.redactedSecurityEmail ||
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
        const rendered = buildRenderedEmailForOutbox(record);
        const sendResult = await emailDeliveryService.sendEmail({
          to: record.recipientEmail || "",
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          idempotencyKey: record.idempotencyKey,
          metadata: {
            workspaceId: record.workspaceId,
            eventType: record.eventType,
            outboxId: record.id,
          },
        });

        applyDeliveryResultToOutboxRecord(record, sendResult);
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

  recoverStaleProcessingRecords(
    staleAfterMs: number = 120_000,
    nowMs: number = Date.now()
  ): { recovered: number; deadLettered: number } {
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

  async processDueRetries(
    workspaceId?: string,
    nowMs: number = Date.now()
  ): Promise<{ processed: number; succeeded: number; deadLettered: number }> {
    this.recoverStaleProcessingRecords(120_000, nowMs);

    const due = db.getAllNotificationOutboxRecords().filter((o) => {
      if (workspaceId && o.workspaceId !== workspaceId) return false;
      if (inFlightOutboxIds.has(o.id)) return false;
      if (o.metadata?.redactedSecurityEmail) return false;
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
      if (res.status === "delivered" || res.status === "test_sent" || res.status === "simulated") {
        succeeded++;
      }
      if (res.status === "dead_letter") deadLettered++;
    }
    return { processed, succeeded, deadLettered };
  },

  async retryFailedDeliveries(
    workspaceId?: string
  ): Promise<{ retried: number; succeeded: number; deadLettered: number }> {
    const list = db.getAllNotificationOutboxRecords().filter(
      (o) =>
        (o.status === "failed" || o.status === "pending") &&
        !o.metadata?.redactedSecurityEmail &&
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
      if (result.status === "delivered" || result.status === "test_sent" || result.status === "simulated") {
        succeeded++;
      }
      if (result.status === "dead_letter") deadLettered++;
    }

    return { retried, succeeded, deadLettered };
  },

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

  getAdminHealth() {
    const readiness = emailDeliveryService.getReadiness();
    const allOutbox = db.getAllNotificationOutboxRecords();

    const delivered = allOutbox.filter((o) => o.status === "delivered").length;
    const testSent = allOutbox.filter((o) => o.status === "test_sent").length;
    const simulated = allOutbox.filter((o) => o.status === "simulated").length;
    const failed = allOutbox.filter((o) => o.status === "failed").length;
    const deadLetter = allOutbox.filter((o) => o.status === "dead_letter").length;
    const pending = allOutbox.filter((o) => o.status === "pending" || o.status === "processing").length;
    const disabled = allOutbox.filter((o) => o.status === "disabled").length;

    return {
      providerReadiness: readiness.status,
      activeProvider: readiness.activeProvider,
      mode: readiness.mode,
      fromAddress: readiness.fromAddress,
      fromAddressConfigured: readiness.fromAddressConfigured,
      fromAddressValid: readiness.fromAddressValid,
      isTestMode: readiness.isTestMode,
      isOnboardingSender: readiness.isOnboardingSender,
      testRecipientConfigured: readiness.testRecipientConfigured,
      appBaseUrlConfigured: readiness.appBaseUrlConfigured,
      productionUnrestricted: readiness.productionUnrestricted,
      issues: readiness.issues,
      warnings: readiness.warnings,
      workerActive: Boolean(outboxWorkerTimer),
      stats: {
        totalOutbox: allOutbox.length,
        delivered,
        testSent,
        simulated,
        failed,
        deadLetter,
        pending,
        disabled,
      },
      lastDeliveredAt: allOutbox.find((o) => o.status === "delivered" && o.deliveredAt)?.deliveredAt,
    };
  },
};
