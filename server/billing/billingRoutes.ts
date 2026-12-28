import crypto from "crypto";
import type { Router, Request, Response, NextFunction } from "express";
import { db } from "../db";
import { notificationService } from "../notifications/notificationService";
import type {
  UserRecord,
  PaymentTransactionRecord,
  SubscriptionRecord,
  WorkspaceRecord,
} from "../db";
import {
  buildMergedPlanCatalog,
  buildReleaseActivationCatalog,
  addBillingInterval,
  evaluateReleaseCampaignAccess,
  getDefaultCanonicalPlan,
  getPlanPrice,
  getReleaseActivationPriceForTier,
  GRACE_PERIOD_DAYS,
  inferReleaseActivationTier,
  isPaidPlanCode,
  isPlanValidForIdentity,
  sanitizePlanConfigUpdates,
  sanitizeReleaseActivationPricing,
  tierFromPlanCode,
  type BillingInterval,
  type CanonicalPlanCode,
  type ReleaseActivationTierKey,
} from "../domain/membershipBilling";
import {
  buildPaystackPlanCacheKey,
  buildVerifiedCallbackUrl,
  countConfiguredPaystackPlanCodes,
  disablePaystackSubscription,
  enablePaystackSubscription,
  generatePaymentReference,
  getPaymentProviderStatuses,
  initializeProviderCheckout,
  isDesignatedPaystackTestAccount,
  PaymentProviderError,
  resolveConfiguredPaystackPlanCode,
  resolvePaystackConfig,
  shouldEnforcePaystackTestAccountRestriction,
  verifyPaystackWebhookSignature,
  verifyProviderTransaction,
  type BillingCurrency,
  type PaymentProviderId,
} from "./paymentProviders";
import { createRateLimiter, isFullSystemAdmin } from "../security/guards";

export interface BillingRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
  canManageWorkspace: (user: UserRecord, workspaceId: string) => boolean;
  authRateLimit: (req: Request, res: Response, next: NextFunction) => void;
}

function getRequestUser(req: Request): UserRecord | undefined {
  return (req as any).user;
}

function isDemoAccount(user?: UserRecord, workspaceId?: string): boolean {
  if (user?.email?.toLowerCase().endsWith("@keedohub.demo")) return true;
  if (workspaceId && String(workspaceId).startsWith("ws_demo_")) return true;
  return false;
}

function isSandboxPaymentAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (String(env.ALLOW_TEST_PAYMENTS || "").trim().toLowerCase() === "true") return true;
  return env.NODE_ENV !== "production";
}

function hasClientEnvironmentOverride(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return (
    b.mode !== undefined ||
    b.paymentMode !== undefined ||
    b.environment !== undefined ||
    b.testMode !== undefined
  );
}

function evaluateTestEntitlementEligibility(
  tx: PaymentTransactionRecord,
  providerDomain?: string,
  env: NodeJS.ProcessEnv = process.env
): {
  isTest: boolean;
  allowed: boolean;
  disposition: "granted" | "test_isolated" | "withheld";
  note?: string;
} {
  const isSandbox = Boolean(tx.metadata && (tx.metadata as Record<string, unknown>).sandbox === true);
  const isPaystackTest =
    tx.isTestTransaction === true || tx.paymentMode === "test" || providerDomain === "test";
  const isTest = isPaystackTest || isSandbox;

  if (!isTest) {
    return { isTest: false, allowed: true, disposition: "granted" };
  }

  const paystackCfg = resolvePaystackConfig(env);
  const isProd = (env.NODE_ENV || "").trim().toLowerCase() === "production";
  const enforceRestriction = isProd || (!isSandbox && paystackCfg.explicitTestMode);

  if (enforceRestriction) {
    const ws = db.getWorkspaceById(tx.workspaceId);
    const owner = ws ? db.getUserById(ws.ownerId) : db.getUserById(tx.userId);
    const ownerDesignated =
      !isDemoAccount(owner, tx.workspaceId) && isDesignatedPaystackTestAccount(owner, env);

    if (!ownerDesignated) {
      return {
        isTest: true,
        allowed: false,
        disposition: "withheld",
        note: "Test payment verified for audit, but live membership and release entitlements were withheld because the workspace belongs to a standard artist account rather than a designated test account.",
      };
    }
  }

  return {
    isTest: true,
    allowed: true,
    disposition: "test_isolated",
    note: enforceRestriction
      ? "Test-mode entitlement isolated to designated test account (never active in live runtime)."
      : "Test-mode entitlement active in non-production environment.",
  };
}

function applyVerifiedPaymentSuccess(params: {
  tx: PaymentTransactionRecord;
  providerReference?: string;
  paidAt?: string;
  customerId?: string;
  subscriptionCode?: string;
  planCode?: string;
  emailToken?: string;
  nextPaymentDate?: string;
  webhookEventId?: string;
  providerDomain?: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  sourceLabel: string;
}): {
  tx: PaymentTransactionRecord;
  subscription: SubscriptionRecord | null;
  releaseActivation?: any;
  entitlementWithheld?: boolean;
  withheldReason?: string;
} {
  const nowIso = new Date().toISOString();
  const ws = db.getWorkspaceById(params.tx.workspaceId);
  const eligibility = evaluateTestEntitlementEligibility(params.tx, params.providerDomain);

  const resolvedPaymentMode =
    params.tx.paymentMode ||
    (eligibility.isTest ? "test" : params.tx.provider === "paystack" ? "live" : undefined);

  const alreadySucceeded = params.tx.status === "succeeded";
  const updatedTx =
    db.updatePaymentTransaction(params.tx.id, {
      status: "succeeded",
      providerReference: params.providerReference || params.tx.providerReference,
      verifiedAt: params.tx.verifiedAt || params.paidAt || nowIso,
      webhookEventId: params.webhookEventId || params.tx.webhookEventId,
      paymentMode: resolvedPaymentMode,
      isTestTransaction: eligibility.isTest ? true : params.tx.isTestTransaction,
      entitlementDisposition: eligibility.disposition,
      entitlementNote: eligibility.note,
      failureReason: undefined,
    }) || params.tx;

  // Ordinary artists must never receive live entitlements from test-mode payments.
  if (!eligibility.allowed) {
    db.createBillingAuditLog({
      workspaceId: params.tx.workspaceId,
      subscriptionId: params.tx.subscriptionId,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: "TEST_PAYMENT_ENTITLEMENT_WITHHELD",
      newPlan:
        params.tx.purchaseType === "release_activation"
          ? `release_activation:${params.tx.activationPackageKey || "single"}`
          : params.tx.planCode,
      newStatus: "withheld",
      reason: eligibility.note || "Test payment entitlement withheld for standard artist workspace.",
      metadata: {
        transactionId: updatedTx.id,
        reference: params.tx.reference,
        releaseId: params.tx.releaseId,
        paymentMode: "test",
        sourceLabel: params.sourceLabel,
      },
    });
    return {
      tx: updatedTx,
      subscription: db.getSubscriptionByWorkspace(params.tx.workspaceId) || null,
      releaseActivation: undefined,
      entitlementWithheld: true,
      withheldReason: eligibility.note,
    };
  }

  // Handle separate Release Campaign Activation purchases without touching membership tier
  if (params.tx.purchaseType === "release_activation" && params.tx.releaseId) {
    const pkgKey: ReleaseActivationTierKey = params.tx.activationPackageKey || "single";
    const activation = {
      status: "active" as const,
      packageKey: pkgKey,
      amountPaid: params.tx.amount,
      currency: params.tx.currency,
      provider: params.tx.provider,
      reference: params.tx.reference,
      transactionId: updatedTx.id,
      ...(resolvedPaymentMode ? { paymentMode: resolvedPaymentMode } : {}),
      ...(eligibility.isTest ? { isTestEntitlement: true } : {}),
      activatedAt: params.paidAt || nowIso,
    };
    db.setReleaseCampaignActivation(params.tx.releaseId, params.tx.workspaceId, activation);
    db.createBillingAuditLog({
      workspaceId: params.tx.workspaceId,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: "RELEASE_CAMPAIGN_ACTIVATED",
      newPlan: `release_activation:${pkgKey}`,
      newStatus: "active",
      reason: `Verified ${params.tx.provider}${eligibility.isTest ? " [TEST]" : ""} release activation (${params.tx.reference}) for release ${params.tx.releaseId} via ${params.sourceLabel}.`,
      metadata: {
        transactionId: updatedTx.id,
        reference: params.tx.reference,
        releaseId: params.tx.releaseId,
        packageKey: pkgKey,
        amount: params.tx.amount,
        currency: params.tx.currency,
        paymentMode: resolvedPaymentMode,
        isTestTransaction: eligibility.isTest,
      },
    });
    if (ws) {
      try {
        void notificationService.emit({
          workspaceId: ws.id,
          eventType: "billing.release_activation_confirmed",
          title: "Release Campaign Activated",
          message: `Your ${pkgKey.replace(/_/g, " ").toUpperCase()} release activation (${params.tx.currency} ${params.tx.amount}) has been verified via Paystack and unlocked for your release.`,
          category: "billing",
          severity: "medium",
          type: "success",
          userId: params.tx.userId,
          entityType: "release",
          entityId: params.tx.releaseId,
          entityTitle: `${pkgKey} release activation`,
          actionTab: "releases",
          actionLabel: "Open Release",
          idempotencyKey: `billing.release_activation_confirmed:${params.tx.id}`,
          channels: ["in_app", "email"],
          metadata: {
            planLabel: `${pkgKey.replace(/_/g, " ").toUpperCase()} Release Activation`,
            amountLabel: `${params.tx.currency} ${params.tx.amount}`,
            reference: params.tx.reference,
            paymentMode: resolvedPaymentMode,
            isTestTransaction: eligibility.isTest,
          },
        });
        db.logActivity(
          ws.id,
          params.actorUserId,
          params.actorEmail,
          "RELEASE_CAMPAIGN_ACTIVATED",
          "release",
          params.tx.releaseId,
          `Activated ${pkgKey} release campaign kit via ${params.tx.provider}${eligibility.isTest ? " (Test Mode)" : ""}`
        );
      } catch {
        // Non-fatal
      }
    }
    return {
      tx: updatedTx,
      subscription: db.getSubscriptionByWorkspace(params.tx.workspaceId) || null,
      releaseActivation: activation,
    };
  }

  const existingSub = db.getSubscriptionByWorkspace(params.tx.workspaceId);
  const prevPlan = existingSub?.planCode || (ws ? getDefaultCanonicalPlan(ws.identityType, "free") : "artist_free");
  const prevStatus = existingSub?.status || "inactive";

  // Idempotent guard: if tx already activated this subscription, avoid double-extending the period
  if (alreadySucceeded && existingSub && existingSub.lastVerifiedTransactionId === params.tx.id && existingSub.status === "active") {
    return { tx: updatedTx, subscription: existingSub };
  }

  const targetTier = tierFromPlanCode(params.tx.planCode);
  const resolvedTier = targetTier === "premier" ? "premier" : "pro";
  const sameTier = existingSub?.planCode === params.tx.planCode;
  const baseDate =
    existingSub?.status === "active" &&
    sameTier &&
    existingSub.currentPeriodEnd &&
    new Date(existingSub.currentPeriodEnd).getTime() > Date.now()
      ? existingSub.currentPeriodEnd
      : nowIso;
  const periodEnd = addBillingInterval(baseDate, params.tx.billingInterval);
  const attachedPlanCode =
    params.planCode ||
    (typeof params.tx.metadata?.paystackPlanCode === "string"
      ? params.tx.metadata.paystackPlanCode
      : undefined);
  const resolvedSubCode = params.subscriptionCode || existingSub?.providerSubscriptionCode;
  const isUpgradeReplacingOldSub = Boolean(
    existingSub?.providerSubscriptionCode &&
      params.subscriptionCode &&
      existingSub.providerSubscriptionCode !== params.subscriptionCode
  );
  const nextSubCode = params.subscriptionCode || (sameTier ? existingSub?.providerSubscriptionCode : undefined);
  const nextEmailToken = params.emailToken || (sameTier ? existingSub?.providerEmailToken : undefined);
  const nextPlanCode = attachedPlanCode || (sameTier ? existingSub?.providerPlanCode : undefined);
  const hasVerifiedRecurring = Boolean(nextSubCode && (params.subscriptionCode || sameTier));
  const recurringStatus = hasVerifiedRecurring
    ? "active"
    : attachedPlanCode
    ? "pending_authorization"
    : "fixed_term";
  const renewalMode = attachedPlanCode || hasVerifiedRecurring ? "auto_renew" : "fixed_period";

  const subscription = db.upsertWorkspaceSubscription(params.tx.workspaceId, {
    userId: params.tx.userId,
    planCode: params.tx.planCode,
    tier: resolvedTier,
    status: "active",
    provider: params.tx.provider,
    billingInterval: params.tx.billingInterval,
    currency: params.tx.currency,
    amount: params.tx.amount,
    currentPeriodStart: nowIso,
    currentPeriodEnd: periodEnd,
    gracePeriodEndsAt: undefined,
    cancelAtPeriodEnd: false,
    cancelledAt: undefined,
    cancellationReason: undefined,
    providerCustomerId: params.customerId || existingSub?.providerCustomerId,
    providerSubscriptionCode: nextSubCode,
    providerPlanCode: nextPlanCode,
    providerEmailToken: nextEmailToken,
    autoRenew: hasVerifiedRecurring,
    recurringStatus,
    renewalMode,
    nextPaymentDate: params.nextPaymentDate || (hasVerifiedRecurring ? periodEnd : undefined),
    lastVerifiedTransactionId: updatedTx.id,
    paymentMode: resolvedPaymentMode,
    isTestEntitlement: eligibility.isTest,
    manualOverride: null,
  });

  if (
    isUpgradeReplacingOldSub &&
    existingSub?.providerSubscriptionCode &&
    existingSub?.providerEmailToken
  ) {
    const oldCode = existingSub.providerSubscriptionCode;
    const oldToken = existingSub.providerEmailToken;
    void disablePaystackSubscription({ code: oldCode, token: oldToken }).then((syncRes) => {
      db.createBillingAuditLog({
        workspaceId: params.tx.workspaceId,
        subscriptionId: subscription.id,
        actorUserId: params.actorUserId,
        actorEmail: params.actorEmail,
        actorRole: params.actorRole,
        action: syncRes.ok ? "PREVIOUS_SUBSCRIPTION_SUPERSEDED" : "PREVIOUS_SUBSCRIPTION_DISABLE_FAILED",
        previousPlan: prevPlan,
        newPlan: subscription.planCode,
        reason: `Plan change replaced ${oldCode}: ${syncRes.message}`,
        metadata: { oldSubscriptionCode: oldCode, newSubscriptionCode: nextSubCode },
      });
    });
  }
  void resolvedSubCode;

  if (!updatedTx.subscriptionId) {
    db.updatePaymentTransaction(updatedTx.id, { subscriptionId: subscription.id });
  }

  db.createBillingAuditLog({
    workspaceId: params.tx.workspaceId,
    subscriptionId: subscription.id,
    actorUserId: params.actorUserId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: "PAYMENT_VERIFIED_SUBSCRIPTION_ACTIVATED",
    previousPlan: prevPlan,
    newPlan: subscription.planCode,
    previousStatus: prevStatus,
    newStatus: subscription.status,
    reason: `Verified ${params.tx.provider} payment (${params.tx.reference}) via ${params.sourceLabel}.`,
    metadata: {
      transactionId: updatedTx.id,
      reference: params.tx.reference,
      amount: params.tx.amount,
      currency: params.tx.currency,
      billingInterval: params.tx.billingInterval,
    },
  });

  if (ws) {
    try {
      void notificationService.emit({
        workspaceId: ws.id,
        eventType: "billing.payment_confirmed",
        title: "Membership Payment Confirmed",
        message: `Your ${subscription.planCode.replace("_", " ").toUpperCase()} subscription (${params.tx.currency} ${params.tx.amount}) has been confirmed and is active through ${periodEnd.slice(0, 10)}.`,
        category: "billing",
        severity: "medium",
        type: "success",
        userId: params.tx.userId,
        entityType: "subscription",
        entityId: subscription.id,
        entityTitle: subscription.planCode,
        actionTab: "membership",
        actionLabel: "View Membership",
        idempotencyKey: `billing.payment_confirmed:${params.tx.id}`,
        channels: ["in_app", "email"],
        metadata: {
          planLabel: subscription.planCode.replace(/_/g, " ").toUpperCase(),
          amountLabel: `${params.tx.currency} ${params.tx.amount}`,
          reference: params.tx.reference,
          periodEnd: periodEnd.slice(0, 10),
          paymentMode: resolvedPaymentMode,
          isTestTransaction: eligibility.isTest,
        },
      });
      db.logActivity(
        ws.id,
        params.actorUserId,
        params.actorEmail,
        "MEMBERSHIP_ACTIVATED",
        "subscription",
        subscription.id,
        `Activated ${subscription.planCode} (${params.tx.billingInterval}) via ${params.tx.provider}`
      );
    } catch {
      // Non-fatal notification failure
    }
  }

  return { tx: updatedTx, subscription };
}

function applyFailedOrGracePayment(params: {
  tx: PaymentTransactionRecord;
  reason: string;
  providerReference?: string;
  webhookEventId?: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
}): PaymentTransactionRecord {
  const nowIso = new Date().toISOString();
  const updatedTx =
    db.updatePaymentTransaction(params.tx.id, {
      status: "failed",
      failureReason: params.reason,
      providerReference: params.providerReference || params.tx.providerReference,
      webhookEventId: params.webhookEventId || params.tx.webhookEventId,
    }) || params.tx;

  const sub = db.getSubscriptionByWorkspace(params.tx.workspaceId);
  if (sub && (sub.status === "active" || sub.status === "grace_period" || sub.status === "past_due")) {
    const prevStatus = sub.status;
    const graceEnds = sub.gracePeriodEndsAt || new Date(Date.now() + GRACE_PERIOD_DAYS * 86400_000).toISOString();
    const nextStatus = new Date(graceEnds).getTime() > Date.now() ? "grace_period" : "past_due";
    const updatedSub = db.upsertWorkspaceSubscription(params.tx.workspaceId, {
      status: nextStatus,
      gracePeriodEndsAt: graceEnds,
    });
    db.createBillingAuditLog({
      workspaceId: params.tx.workspaceId,
      subscriptionId: updatedSub.id,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: "PAYMENT_FAILED_GRACE_TRANSITION",
      previousPlan: sub.planCode,
      newPlan: updatedSub.planCode,
      previousStatus: prevStatus,
      newStatus: updatedSub.status,
      reason: params.reason,
      metadata: { reference: params.tx.reference, transactionId: updatedTx.id },
    });
  } else {
    db.createBillingAuditLog({
      workspaceId: params.tx.workspaceId,
      subscriptionId: sub?.id,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: "CHECKOUT_PAYMENT_FAILED",
      previousPlan: sub?.planCode,
      newPlan: sub?.planCode,
      previousStatus: sub?.status || "inactive",
      newStatus: sub?.status || "inactive",
      reason: params.reason,
      metadata: { reference: params.tx.reference, transactionId: updatedTx.id },
    });
  }

  void notificationService.emit({
    workspaceId: params.tx.workspaceId,
    eventType: sub && sub.status === "grace_period" ? "billing.subscription_grace_period" : "billing.payment_failed",
    title: sub && sub.status === "grace_period" ? "Payment Failed — 5-Day Grace Period Active" : "Membership Payment Failed",
    message: `Payment attempt of ${params.tx.currency} ${params.tx.amount} failed (${params.reason}). ${sub && sub.status === "grace_period" ? "You have entered a 5-day grace period to retain Pro access." : "Please check your payment method and retry."}`,
    category: "billing",
    severity: "high",
    type: "warning",
    userId: params.tx.userId,
    entityType: "subscription",
    entityId: sub?.id,
    actionTab: "membership",
    actionLabel: "Resolve Billing",
    idempotencyKey: `billing.failed:${params.tx.id}`,
    channels: ["in_app", "email"],
    metadata: {
      planLabel: sub?.planCode ? sub.planCode.replace(/_/g, " ").toUpperCase() : undefined,
      amountLabel: `${params.tx.currency} ${params.tx.amount}`,
      reference: params.tx.reference,
      paymentMode: params.tx.paymentMode,
      isTestTransaction: params.tx.paymentMode === "test",
    },
  });

  void nowIso;
  return updatedTx;
}

function applyRefundOrDisputeRevocation(params: {
  tx: PaymentTransactionRecord;
  reason: string;
  webhookEventId?: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
}) {
  const ws = db.getWorkspaceById(params.tx.workspaceId);
  const updatedTx =
    db.updatePaymentTransaction(params.tx.id, {
      status: "refunded",
      entitlementDisposition: "revoked",
      entitlementNote: params.reason,
      failureReason: params.reason,
      webhookEventId: params.webhookEventId || params.tx.webhookEventId,
    }) || params.tx;

  if (params.tx.purchaseType === "release_activation" && params.tx.releaseId) {
    db.setReleaseCampaignActivation(params.tx.releaseId, params.tx.workspaceId, {
      status: "refunded",
      packageKey: params.tx.activationPackageKey || "single",
      amountPaid: params.tx.amount,
      currency: params.tx.currency,
      provider: params.tx.provider,
      reference: params.tx.reference,
      transactionId: updatedTx.id,
      activatedAt: params.tx.verifiedAt || new Date().toISOString(),
      revokedAt: new Date().toISOString(),
    });
    db.createBillingAuditLog({
      workspaceId: params.tx.workspaceId,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: "RELEASE_ACTIVATION_REFUNDED_REVOKED",
      newStatus: "refunded",
      reason: params.reason,
      metadata: { reference: params.tx.reference, transactionId: updatedTx.id, releaseId: params.tx.releaseId },
    });
    return updatedTx;
  }

  const sub = db.getSubscriptionByWorkspace(params.tx.workspaceId);
  if (sub && ws) {
    const freePlan = getDefaultCanonicalPlan(ws.identityType, "free");
    const prevPlan = sub.planCode;
    const prevStatus = sub.status;
    const updatedSub = db.upsertWorkspaceSubscription(ws.id, {
      tier: "free",
      planCode: freePlan,
      status: "refunded",
      cancelAtPeriodEnd: false,
      manualOverride: null,
    });
    db.createBillingAuditLog({
      workspaceId: ws.id,
      subscriptionId: updatedSub.id,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: "PAYMENT_REFUNDED_ENTITLEMENT_REVOKED",
      previousPlan: prevPlan,
      newPlan: updatedSub.planCode,
      previousStatus: prevStatus,
      newStatus: "refunded",
      reason: params.reason,
      metadata: { reference: params.tx.reference, transactionId: updatedTx.id },
    });
  }
  return updatedTx;
}

function sanitizeTransactionForCustomer(tx: PaymentTransactionRecord) {
  const isSandbox = Boolean(tx.metadata && (tx.metadata as Record<string, unknown>).sandbox === true);
  return {
    id: tx.id,
    reference: tx.reference,
    workspaceId: tx.workspaceId,
    purchaseType: tx.purchaseType || "membership",
    releaseId: tx.releaseId,
    activationPackageKey: tx.activationPackageKey,
    planCode: tx.planCode,
    billingInterval: tx.billingInterval,
    provider: tx.provider,
    amount: tx.amount,
    currency: tx.currency,
    status: tx.status,
    paymentMode: tx.paymentMode,
    isTestTransaction: Boolean(tx.isTestTransaction || tx.paymentMode === "test" || isSandbox),
    entitlementDisposition: tx.entitlementDisposition,
    entitlementNote: tx.entitlementNote,
    failureReason: tx.failureReason,
    verifiedAt: tx.verifiedAt,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
    isSandbox,
  };
}

export function registerBillingRoutes(apiRouter: Router, deps: BillingRouteDeps): void {
  const { requireAuth, requireWorkspaceAccess, requireAdmin, canManageWorkspace, authRateLimit } = deps;
  const webhookRateLimit = createRateLimiter({
    namespace: "billing_webhook",
    windowMs: 60_000,
    getLimit: () => 120,
    getKey: (req) => `ip:${req.ip || req.socket?.remoteAddress || "unknown"}`,
    errorMessage: "Too many webhook requests.",
  });

  // 1. Public Membership Catalog & Honest Payment Provider Status
  apiRouter.get("/membership/catalog", (req: Request, res: Response) => {
    const rawIdentity = req.query.identityType;
    if (rawIdentity === "brand") {
      return res.status(410).json({
        error: "Brand membership plans are retired.",
        code: "LEGACY_PRODUCT_RETIRED",
      });
    }
    if (rawIdentity !== undefined && rawIdentity !== "artist") {
      return res.status(400).json({ error: "identityType query must be 'artist'" });
    }
    const ps = db.getPlatformSettings();
    const plans = buildMergedPlanCatalog(ps.planConfigs, "artist").filter(
      (p) => p.availability === "active" && p.purchasable
    );
    const releaseActivationPackages = buildReleaseActivationCatalog(ps.releaseActivationPricing);
    const providers = getPaymentProviderStatuses(process.env, { forDesignatedTestUser: false });
    res.json({
      plans,
      releaseActivationPackages,
      providers,
      sandboxPaymentsAvailable: isSandboxPaymentAllowed(),
      pricingNote:
        "Artist Pro and Artist Premier power your ongoing Artist OS workspace, storage, and Artist Content Studio allowance. Per-release campaign kits are activated separately when you are ready to launch.",
    });
  });

  // 2. Authenticated Workspace Membership, Entitlements, Usage & Billing History
  apiRouter.get(
    "/workspaces/:workspaceId/membership",
    requireAuth,
    requireWorkspaceAccess,
    (req: Request, res: Response) => {
      const user = getRequestUser(req);
      const { workspaceId } = req.params;
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });

      const entitlements = db.getWorkspaceEntitlements(workspaceId, true)!;
      const subscription = db.getSubscriptionByWorkspace(workspaceId) || null;
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const ps = db.getPlatformSettings();
      const availablePlans = buildMergedPlanCatalog(ps.planConfigs, ws.identityType);
      const releaseActivationPackages = buildReleaseActivationCatalog(ps.releaseActivationPricing);
      const transactions = db.getPaymentTransactions(workspaceId).map(sanitizeTransactionForCustomer);
      const auditHistory = db.getBillingAuditLogs(workspaceId).slice(0, 20).map((entry) => ({
        id: entry.id,
        action: entry.action,
        previousPlan: entry.previousPlan,
        newPlan: entry.newPlan,
        previousStatus: entry.previousStatus,
        newStatus: entry.newStatus,
        reason: entry.reason,
        createdAt: entry.createdAt,
      }));
      const paystackCfg = resolvePaystackConfig();
      const designatedTestAccount = !isDemoAccount(user, workspaceId) && isDesignatedPaystackTestAccount(user);
      const restrictedToTestAccounts = shouldEnforcePaystackTestAccountRestriction(paystackCfg);

      res.json({
        workspace: {
          id: ws.id,
          name: ws.name,
          identityType: ws.identityType,
        },
        entitlements,
        subscription,
        usage,
        availablePlans,
        releaseActivationPackages,
        transactions,
        auditHistory,
        providers: getPaymentProviderStatuses(process.env, {
          forDesignatedTestUser: designatedTestAccount,
        }),
        sandboxPaymentsAvailable: isSandboxPaymentAllowed(),
        paystackTestAccountAllowed: designatedTestAccount,
        paystackRestrictedToTestAccounts: restrictedToTestAccounts,
        isDemo: isDemoAccount(user, workspaceId),
      });
    }
  );

  // 3. Initiate Server-Authoritative Membership Checkout
  apiRouter.post(
    "/workspaces/:workspaceId/billing/checkout",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId } = req.params;
      if (isDemoAccount(user, workspaceId)) {
        return res.status(403).json({
          error: "Demo sessions cannot initiate real payments or subscriptions.",
          code: "DEMO_PAYMENT_BLOCKED",
        });
      }
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can manage billing" });
      }
      if (hasClientEnvironmentOverride(req.body)) {
        return res.status(403).json({
          error: "Payment mode and environment are controlled exclusively by server configuration.",
          code: "CLIENT_ENVIRONMENT_SWITCH_FORBIDDEN",
        });
      }

      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      if (ws.status === "suspended" && !isFullSystemAdmin(user.systemRole)) {
        return res.status(403).json({ error: "Forbidden: Suspended workspace cannot initiate billing checkout" });
      }

      const { planCode, billingInterval = "monthly", currency = "USD", provider = "paystack" } = req.body || {};

      if (typeof planCode !== "string" || !planCode.trim()) {
        return res.status(400).json({ error: "planCode is required" });
      }
      const cleanPlanCode = planCode.trim();
      const ps = db.getPlatformSettings();
      const fullCatalog = buildMergedPlanCatalog(ps.planConfigs);
      const targetPlan = fullCatalog.find((p) => p.plan === cleanPlanCode);
      if (!targetPlan) {
        return res.status(400).json({ error: `Unknown planCode '${cleanPlanCode}'` });
      }
      if (targetPlan.availability === "coming_soon") {
        return res.status(400).json({ error: `${targetPlan.label} is not available for self-serve purchase yet.` });
      }
      if (!isPlanValidForIdentity(cleanPlanCode, ws.identityType)) {
        return res.status(403).json({
          error: `Forbidden: '${cleanPlanCode}' cannot be purchased for a ${ws.identityType} workspace.`,
        });
      }
      if (targetPlan.availability !== "active" || !targetPlan.purchasable) {
        if (targetPlan.tier === "free") {
          return res.status(400).json({ error: "Starter (Free) is a legacy reference tier and cannot be selected for checkout." });
        }
        return res.status(400).json({ error: `${targetPlan.label} is not available for self-serve purchase yet.` });
      }
      if (billingInterval !== "monthly" && billingInterval !== "annual") {
        return res.status(400).json({ error: "billingInterval must be 'monthly' or 'annual'" });
      }
      const normalizedCurrency = String(currency).toUpperCase() as BillingCurrency;
      if (normalizedCurrency !== "USD" && normalizedCurrency !== "NGN") {
        return res.status(400).json({ error: "currency must be 'USD' or 'NGN'" });
      }
      if (provider !== "paystack") {
        return res.status(400).json({ error: "provider must be 'paystack'" });
      }

      const paystackCfg = provider === "paystack" ? resolvePaystackConfig() : null;
      if (paystackCfg && shouldEnforcePaystackTestAccountRestriction(paystackCfg)) {
        const wsOwner = db.getUserById(ws.ownerId);
        if (!isDesignatedPaystackTestAccount(user) || !isDesignatedPaystackTestAccount(wsOwner)) {
          return res.status(403).json({
            error:
              "Paystack Test Mode is restricted to designated administrator and allowlisted test accounts.",
            code: "TEST_PAYMENT_ACCOUNT_REQUIRED",
          });
        }
      }

      const serverAmount = getPlanPrice(targetPlan, billingInterval, normalizedCurrency);
      if (!Number.isFinite(serverAmount) || serverAmount <= 0) {
        return res.status(400).json({ error: "Configured plan pricing is unavailable for this currency." });
      }

      const reference = generatePaymentReference();
      const callbackUrl = buildVerifiedCallbackUrl({
        requestHost: req.get("host"),
        requestProtocol: req.protocol,
        workspaceId,
        provider,
        reference,
      });

      const existingSub = db.getSubscriptionByWorkspace(workspaceId);
      const pendingSub =
        existingSub && existingSub.status !== "inactive"
          ? existingSub
          : db.upsertWorkspaceSubscription(workspaceId, {
              userId: user.id,
              planCode: cleanPlanCode as CanonicalPlanCode,
              tier: existingSub?.tier || "free",
              status: existingSub?.status || "pending",
              provider,
              billingInterval,
              currency: normalizedCurrency,
              amount: serverAmount,
            });

      const resolvedTxMode =
        paystackCfg && paystackCfg.mode !== "unconfigured" ? paystackCfg.mode : undefined;
      const paystackPlanCode =
        resolvedTxMode && provider === "paystack"
          ? resolveConfiguredPaystackPlanCode({
              mode: resolvedTxMode,
              planCode: cleanPlanCode,
              interval: billingInterval,
              currency: normalizedCurrency,
              cachedCodes: ps.paystackPlanCodes,
            })
          : undefined;
      const checkoutRenewalMode = paystackPlanCode ? "auto_renew" : "fixed_period";
      void buildPaystackPlanCacheKey;

      const tx = db.createPaymentTransaction({
        reference,
        workspaceId,
        userId: user.id,
        subscriptionId: pendingSub.id,
        purchaseType: "membership",
        planCode: cleanPlanCode as CanonicalPlanCode,
        billingInterval,
        provider,
        amount: serverAmount,
        currency: normalizedCurrency,
        status: "pending",
        ...(resolvedTxMode ? { paymentMode: resolvedTxMode, isTestTransaction: resolvedTxMode === "test" } : {}),
        entitlementDisposition: "pending",
        metadata: {
          workspaceId,
          planCode: cleanPlanCode,
          billingInterval,
          purchaseType: "membership",
          renewalMode: checkoutRenewalMode,
          ...(paystackPlanCode ? { paystackPlanCode } : {}),
          ...(resolvedTxMode ? { paymentMode: resolvedTxMode } : {}),
        },
      });

      try {
        const initRes = await initializeProviderCheckout({
          provider,
          reference,
          email: user.email,
          amount: serverAmount,
          currency: normalizedCurrency,
          callbackUrl,
          planCode: paystackPlanCode,
          metadata: {
            workspaceId,
            userId: user.id,
            planCode: cleanPlanCode,
            billingInterval,
            subscriptionId: pendingSub.id,
            customerName: user.fullName,
            purchaseType: "membership",
          },
        });

        db.createBillingAuditLog({
          workspaceId,
          subscriptionId: pendingSub.id,
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: isFullSystemAdmin(user.systemRole) ? (user.systemRole || "admin") : "customer",
          action: "CHECKOUT_INITIATED",
          previousPlan: existingSub?.planCode || getDefaultCanonicalPlan(ws.identityType, "free"),
          newPlan: cleanPlanCode,
          previousStatus: existingSub?.status || "inactive",
          newStatus: pendingSub.status,
          reason: `Initiated ${provider}${initRes.isTestTransaction ? " [TEST MODE]" : ""} checkout (${normalizedCurrency} ${serverAmount}) for ${cleanPlanCode} [${checkoutRenewalMode}].`,
          metadata: {
            reference,
            transactionId: tx.id,
            paymentMode: initRes.paymentMode,
            renewalMode: checkoutRenewalMode,
            paystackPlanCode,
          },
        });

        void notificationService.emit({
          workspaceId,
          eventType: "billing.checkout_initiated",
          title: "Membership Checkout Initiated",
          message: `Checkout session created for ${cleanPlanCode.replace("_", " ").toUpperCase()} (${normalizedCurrency} ${serverAmount}) via ${provider.toUpperCase()}${initRes.isTestTransaction ? " (Test Mode)" : ""}.`,
          category: "billing",
          severity: "low",
          type: "info",
          userId: user.id,
          entityType: "subscription",
          entityId: pendingSub.id,
          actionTab: "membership",
          actionLabel: "View Billing",
          idempotencyKey: `billing.checkout:${reference}`,
          channels: ["in_app"],
        });

        return res.status(201).json({
          reference: initRes.reference,
          provider: initRes.provider,
          authorizationUrl: initRes.authorizationUrl,
          accessCode: initRes.accessCode,
          paymentMode: initRes.paymentMode,
          isTestTransaction: Boolean(initRes.isTestTransaction),
          renewalMode: checkoutRenewalMode,
          recurringBillingEnrolled: false,
          transaction: sanitizeTransactionForCustomer(tx),
        });
      } catch (err: any) {
        const isProviderErr = err instanceof PaymentProviderError;
        const code = isProviderErr ? err.code : "CHECKOUT_INIT_FAILED";
        const statusCode = isProviderErr ? err.httpStatus : 502;
        const message = err?.message || "Payment provider checkout initialization failed.";

        db.updatePaymentTransaction(tx.id, {
          status: "failed",
          failureReason: message,
        });
        db.createBillingAuditLog({
          workspaceId,
          subscriptionId: pendingSub.id,
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: isFullSystemAdmin(user.systemRole) ? (user.systemRole || "admin") : "customer",
          action: "CHECKOUT_INIT_UNAVAILABLE",
          previousPlan: existingSub?.planCode,
          newPlan: cleanPlanCode,
          previousStatus: existingSub?.status || "inactive",
          newStatus: pendingSub.status,
          reason: message,
          metadata: { code, reference, provider },
        });

        return res.status(statusCode).json({
          error: message,
          code,
          provider,
          reference,
          providers: getPaymentProviderStatuses(process.env, {
            forDesignatedTestUser: isDesignatedPaystackTestAccount(user),
          }),
        });
      }
    }
  );

  // 4. Server-Verified Payment Confirmation & Recovery (Never trusts client query/status flags)
  apiRouter.post(
    "/workspaces/:workspaceId/billing/verify",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId } = req.params;
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can verify billing transactions" });
      }

      const { reference, providerTransactionId } = req.body || {};
      let tx: PaymentTransactionRecord | undefined;
      if (typeof reference === "string" && reference.trim()) {
        tx = db.getPaymentTransactionByReference(reference.trim());
      } else {
        tx = db.getPaymentTransactions(workspaceId).find((t) => t.status === "pending");
      }

      if (!tx || tx.workspaceId !== workspaceId) {
        return res.status(404).json({ error: "Payment transaction reference not found for this workspace." });
      }

      if (tx.status === "succeeded") {
        if (tx.entitlementDisposition === "withheld") {
          const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
          return res.status(403).json({
            verified: true,
            entitlementGranted: false,
            entitlementDisposition: "withheld",
            code: "TEST_ENTITLEMENT_WITHHELD",
            error:
              tx.entitlementNote ||
              "Test payment cannot grant live entitlements to a standard artist workspace.",
            transaction: sanitizeTransactionForCustomer(tx),
            subscription: db.getSubscriptionByWorkspace(workspaceId) || null,
            entitlements,
          });
        }
        const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
        const subscription = db.getSubscriptionByWorkspace(workspaceId) || null;
        return res.json({
          verified: true,
          outcome: "succeeded",
          transaction: sanitizeTransactionForCustomer(tx),
          subscription,
          entitlements,
          message: "Payment already verified and membership is active.",
        });
      }

      if (tx.status === "refunded" || tx.status === "disputed") {
        return res.status(409).json({
          verified: false,
          outcome: tx.status,
          error: "This transaction was refunded or disputed and cannot activate entitlements.",
          transaction: sanitizeTransactionForCustomer(tx),
        });
      }

      try {
        const verified = await verifyProviderTransaction({
          provider: tx.provider,
          reference: tx.reference,
          providerTransactionId:
            typeof providerTransactionId === "string" && providerTransactionId.trim()
              ? providerTransactionId.trim()
              : undefined,
          expectedAmount: tx.amount,
          expectedCurrency: tx.currency,
          expectedWorkspaceId: workspaceId,
          expectedMode: tx.paymentMode,
          expectedPurchaseType: tx.purchaseType || "membership",
          expectedReleaseId: tx.releaseId,
        });

        if (verified.outcome === "succeeded") {
          const applied = applyVerifiedPaymentSuccess({
            tx,
            providerReference: verified.providerReference,
            paidAt: verified.paidAt,
            customerId: verified.customerId,
            subscriptionCode: verified.subscriptionCode,
            planCode: verified.planCode,
            emailToken: verified.emailToken,
            nextPaymentDate: verified.nextPaymentDate,
            providerDomain: verified.domain,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: isFullSystemAdmin(user.systemRole) ? (user.systemRole || "admin") : "customer",
            sourceLabel: "checkout_verify",
          });
          await db.flushPersistence();
          const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
          if (applied.entitlementWithheld) {
            return res.status(403).json({
              verified: true,
              entitlementGranted: false,
              entitlementDisposition: "withheld",
              code: "TEST_ENTITLEMENT_WITHHELD",
              error: applied.withheldReason,
              transaction: sanitizeTransactionForCustomer(applied.tx),
              subscription: applied.subscription,
              entitlements,
            });
          }
          return res.json({
            verified: true,
            outcome: "succeeded",
            transaction: sanitizeTransactionForCustomer(applied.tx),
            subscription: applied.subscription,
            releaseActivation: applied.releaseActivation,
            entitlements,
            message:
              tx.purchaseType === "release_activation"
                ? "Payment verified and release campaign kit unlocked."
                : `Payment verified and ${applied.subscription?.tier === "premier" ? "Premier" : "Pro"} membership activated.`,
          });
        }

        if (verified.outcome === "failed") {
          const failedTx = applyFailedOrGracePayment({
            tx,
            reason: verified.failureReason || "Provider reported payment failure.",
            providerReference: verified.providerReference,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: "customer",
          });
          await db.flushPersistence();
          const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
          return res.status(402).json({
            verified: false,
            outcome: "failed",
            error: failedTx.failureReason || "Payment could not be verified as paid.",
            transaction: sanitizeTransactionForCustomer(failedTx),
            subscription: db.getSubscriptionByWorkspace(workspaceId) || null,
            entitlements,
          });
        }

        return res.status(202).json({
          verified: false,
          outcome: "pending",
          message:
            verified.failureReason ||
            "Payment is still pending settlement with the provider. Retry verification shortly.",
          transaction: sanitizeTransactionForCustomer(tx),
          entitlements: db.getWorkspaceEntitlements(workspaceId, true),
        });
      } catch (err: any) {
        if (err?.code === "PERSISTENCE_WRITE_FAILED") {
          return res.status(503).json({
            verified: false,
            error: "Persistence write failed; retry verification shortly.",
            code: "PERSISTENCE_WRITE_FAILED",
          });
        }
        const isProviderErr = err instanceof PaymentProviderError;
        return res.status(isProviderErr ? err.httpStatus : 502).json({
          verified: false,
          error: err?.message || "Unable to reach payment provider to verify transaction.",
          code: isProviderErr ? err.code : "VERIFY_ERROR",
          transaction: sanitizeTransactionForCustomer(tx),
        });
      }
    }
  );

  // 4b. Separate Release Campaign Kit Activation Checkout (Single $10 / Two-Track $15 / EP $20 / Album from $30)
  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/activation/checkout",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId, releaseId } = req.params;
      if (isDemoAccount(user, workspaceId)) {
        return res.status(403).json({
          error: "Demo sessions cannot initiate real release activation payments.",
          code: "DEMO_PAYMENT_BLOCKED",
        });
      }
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can activate release campaigns." });
      }
      if (hasClientEnvironmentOverride(req.body)) {
        return res.status(403).json({
          error: "Payment mode and environment are controlled exclusively by server configuration.",
          code: "CLIENT_ENVIRONMENT_SWITCH_FORBIDDEN",
        });
      }
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws || ws.identityType !== "artist") {
        return res.status(404).json({ error: "Artist workspace not found" });
      }
      const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      if (!release) {
        return res.status(404).json({ error: "Release not found" });
      }
      if (release.campaignActivation?.status === "active" || release.campaignActivation?.status === "admin_granted") {
        return res.status(409).json({
          error: "This release campaign kit is already activated.",
          code: "ALREADY_ACTIVATED",
          activation: release.campaignActivation,
        });
      }

      const { packageKey, currency = "USD", provider = "paystack" } = req.body || {};
      const ps = db.getPlatformSettings();
      const activationCatalog = buildReleaseActivationCatalog(ps.releaseActivationPricing);
      const inferredKey = inferReleaseActivationTier(release);
      const chosenKey = (typeof packageKey === "string" && packageKey.trim()
        ? packageKey.trim()
        : inferredKey) as ReleaseActivationTierKey;
      const targetPkg = activationCatalog.find((p) => p.key === chosenKey);
      if (!targetPkg) {
        return res.status(400).json({ error: "Invalid release activation packageKey." });
      }
      const normalizedCurrency = String(currency).toUpperCase() as BillingCurrency;
      if (normalizedCurrency !== "USD" && normalizedCurrency !== "NGN") {
        return res.status(400).json({ error: "currency must be 'USD' or 'NGN'" });
      }
      if (provider !== "paystack") {
        return res.status(400).json({ error: "provider must be 'paystack'" });
      }

      const paystackCfg = provider === "paystack" ? resolvePaystackConfig() : null;
      if (paystackCfg && shouldEnforcePaystackTestAccountRestriction(paystackCfg)) {
        const wsOwner = db.getUserById(ws.ownerId);
        if (!isDesignatedPaystackTestAccount(user) || !isDesignatedPaystackTestAccount(wsOwner)) {
          return res.status(403).json({
            error:
              "Paystack Test Mode is restricted to designated administrator and allowlisted test accounts.",
            code: "TEST_PAYMENT_ACCOUNT_REQUIRED",
          });
        }
      }

      const workspaceEntitlements = db.getWorkspaceEntitlements(workspaceId, false);
      const effectiveTier = workspaceEntitlements?.effectiveTier || "free";
      const pricingQuote = getReleaseActivationPriceForTier(targetPkg, normalizedCurrency, effectiveTier);
      const serverAmount = pricingQuote.amount;
      const reference = generatePaymentReference("ref_rel");
      const callbackUrl = buildVerifiedCallbackUrl({
        requestHost: req.get("host"),
        requestProtocol: req.protocol,
        workspaceId,
        provider,
        reference,
      });

      const resolvedTxMode =
        paystackCfg && paystackCfg.mode !== "unconfigured" ? paystackCfg.mode : undefined;

      const tx = db.createPaymentTransaction({
        reference,
        workspaceId,
        userId: user.id,
        purchaseType: "release_activation",
        releaseId,
        activationPackageKey: chosenKey,
        planCode: getDefaultCanonicalPlan("artist", effectiveTier),
        billingInterval: "monthly",
        provider,
        amount: serverAmount,
        currency: normalizedCurrency,
        status: "pending",
        ...(resolvedTxMode ? { paymentMode: resolvedTxMode, isTestTransaction: resolvedTxMode === "test" } : {}),
        entitlementDisposition: "pending",
        metadata: {
          workspaceId,
          releaseId,
          releaseTitle: release.title,
          packageKey: chosenKey,
          purchaseType: "release_activation",
          listAmount: pricingQuote.listAmount,
          memberDiscountPercent: pricingQuote.discountPercent,
          membershipTierAtCheckout: effectiveTier,
          ...(resolvedTxMode ? { paymentMode: resolvedTxMode } : {}),
        },
      });

      try {
        const initRes = await initializeProviderCheckout({
          provider,
          reference,
          email: user.email,
          amount: serverAmount,
          currency: normalizedCurrency,
          callbackUrl,
          metadata: {
            workspaceId,
            userId: user.id,
            planCode: `release_activation:${chosenKey}`,
            billingInterval: "monthly",
            customerName: user.fullName,
            purchaseType: "release_activation",
            releaseId,
          },
        });

        db.createBillingAuditLog({
          workspaceId,
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: isFullSystemAdmin(user.systemRole) ? (user.systemRole || "admin") : "customer",
          action: "RELEASE_ACTIVATION_CHECKOUT_INITIATED",
          newPlan: `release_activation:${chosenKey}`,
          newStatus: "pending",
          reason: `Initiated ${provider}${initRes.isTestTransaction ? " [TEST MODE]" : ""} checkout (${normalizedCurrency} ${serverAmount}${pricingQuote.discountPercent > 0 ? `, ${pricingQuote.discountPercent}% ${effectiveTier} member discount off ${pricingQuote.listAmount}` : ""}) for release '${release.title}' (${chosenKey}).`,
          metadata: {
            reference,
            transactionId: tx.id,
            releaseId,
            packageKey: chosenKey,
            listAmount: pricingQuote.listAmount,
            memberDiscountPercent: pricingQuote.discountPercent,
            paymentMode: initRes.paymentMode,
          },
        });

        await db.flushPersistence();
        return res.status(201).json({
          reference: initRes.reference,
          provider: initRes.provider,
          authorizationUrl: initRes.authorizationUrl,
          accessCode: initRes.accessCode,
          paymentMode: initRes.paymentMode,
          isTestTransaction: Boolean(initRes.isTestTransaction),
          package: targetPkg,
          amount: serverAmount,
          listAmount: pricingQuote.listAmount,
          memberDiscountPercent: pricingQuote.discountPercent,
          currency: normalizedCurrency,
          transaction: sanitizeTransactionForCustomer(tx),
        });
      } catch (err: any) {
        const isProviderErr = err instanceof PaymentProviderError;
        const message = err?.message || "Payment provider checkout initialization failed.";
        db.updatePaymentTransaction(tx.id, { status: "failed", failureReason: message });
        return res.status(isProviderErr ? err.httpStatus : 502).json({
          error: message,
          code: isProviderErr ? err.code : "CHECKOUT_INIT_FAILED",
          provider,
          reference,
          providers: getPaymentProviderStatuses(process.env, {
            forDesignatedTestUser: isDesignatedPaystackTestAccount(user),
          }),
        });
      }
    }
  );

  // 4c. Verify Release Campaign Kit Activation Payment
  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/activation/verify",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId, releaseId } = req.params;
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can verify release activation." });
      }
      const { reference, providerTransactionId } = req.body || {};
      const tx =
        typeof reference === "string" && reference.trim()
          ? db.getPaymentTransactionByReference(reference.trim())
          : db.getPaymentTransactions(workspaceId).find(
              (t) => t.purchaseType === "release_activation" && t.releaseId === releaseId && t.status === "pending"
            );
      if (!tx || tx.workspaceId !== workspaceId || tx.releaseId !== releaseId || tx.purchaseType !== "release_activation") {
        return res.status(404).json({ error: "Release activation transaction not found for this release." });
      }
      if (tx.status === "succeeded") {
        if (tx.entitlementDisposition === "withheld") {
          return res.status(403).json({
            verified: true,
            entitlementGranted: false,
            entitlementDisposition: "withheld",
            code: "TEST_ENTITLEMENT_WITHHELD",
            error: tx.entitlementNote || "Test payment cannot grant live release entitlements to a standard artist.",
            transaction: sanitizeTransactionForCustomer(tx),
          });
        }
        const rel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
        return res.json({
          verified: true,
          outcome: "succeeded",
          activation: rel?.campaignActivation || null,
          transaction: sanitizeTransactionForCustomer(tx),
          message: "Release campaign kit already activated.",
        });
      }
      if (tx.status === "refunded" || tx.status === "disputed") {
        return res.status(409).json({
          verified: false,
          outcome: tx.status,
          error: "This transaction was refunded or disputed and cannot unlock campaign access.",
          transaction: sanitizeTransactionForCustomer(tx),
        });
      }
      try {
        const verified = await verifyProviderTransaction({
          provider: tx.provider,
          reference: tx.reference,
          providerTransactionId:
            typeof providerTransactionId === "string" && providerTransactionId.trim()
              ? providerTransactionId.trim()
              : undefined,
          expectedAmount: tx.amount,
          expectedCurrency: tx.currency,
          expectedWorkspaceId: workspaceId,
          expectedMode: tx.paymentMode,
          expectedReleaseId: releaseId,
          expectedPurchaseType: "release_activation",
        });
        if (verified.outcome === "succeeded") {
          const applied = applyVerifiedPaymentSuccess({
            tx,
            providerReference: verified.providerReference,
            paidAt: verified.paidAt,
            providerDomain: verified.domain,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: isFullSystemAdmin(user.systemRole) ? (user.systemRole || "admin") : "customer",
            sourceLabel: "release_activation_verify",
          });
          await db.flushPersistence();
          if (applied.entitlementWithheld) {
            return res.status(403).json({
              verified: true,
              entitlementGranted: false,
              entitlementDisposition: "withheld",
              code: "TEST_ENTITLEMENT_WITHHELD",
              error: applied.withheldReason,
              transaction: sanitizeTransactionForCustomer(applied.tx),
            });
          }
          return res.json({
            verified: true,
            outcome: "succeeded",
            activation: applied.releaseActivation,
            transaction: sanitizeTransactionForCustomer(applied.tx),
            message: "Payment verified and release campaign kit unlocked.",
          });
        }
        if (verified.outcome === "failed") {
          const failedTx = applyFailedOrGracePayment({
            tx,
            reason: verified.failureReason || "Provider reported payment failure.",
            providerReference: verified.providerReference,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: isFullSystemAdmin(user.systemRole) ? (user.systemRole || "admin") : "customer",
          });
          await db.flushPersistence();
          return res.status(402).json({
            verified: false,
            outcome: "failed",
            error: failedTx.failureReason || "Release activation payment failed.",
            transaction: sanitizeTransactionForCustomer(failedTx),
          });
        }
        return res.status(202).json({
          verified: false,
          outcome: "pending",
          message: verified.failureReason || "Payment is still pending settlement.",
          transaction: sanitizeTransactionForCustomer(tx),
        });
      } catch (err: any) {
        const isProviderErr = err instanceof PaymentProviderError;
        return res.status(isProviderErr ? err.httpStatus : 502).json({
          verified: false,
          error: err?.message || "Unable to verify release activation payment.",
          code: isProviderErr ? err.code : "VERIFY_ERROR",
        });
      }
    }
  );

  // 4d. Sandbox Test Checkout for Membership (STRICTLY disabled in production unless ALLOW_TEST_PAYMENTS=true)
  apiRouter.post(
    "/workspaces/:workspaceId/billing/sandbox/checkout",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      if (!isSandboxPaymentAllowed()) {
        return res.status(403).json({
          error: "Sandbox test payments are disabled in this environment.",
          code: "SANDBOX_DISABLED_IN_PRODUCTION",
        });
      }
      const user = getRequestUser(req)!;
      const { workspaceId } = req.params;
      if (
        process.env.NODE_ENV === "production" &&
        !isDemoAccount(user, workspaceId) &&
        !isDesignatedPaystackTestAccount(user)
      ) {
        return res.status(403).json({
          error: "Sandbox test checkouts in production are restricted to designated test accounts or demo sessions.",
          code: "TEST_PAYMENT_ACCOUNT_REQUIRED",
        });
      }
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can manage billing" });
      }
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });

      const { planCode, billingInterval = "monthly", currency = "USD", provider = "paystack" } = req.body || {};
      if (typeof planCode !== "string" || !planCode.trim()) {
        return res.status(400).json({ error: "planCode is required" });
      }
      const cleanPlanCode = planCode.trim();
      const ps = db.getPlatformSettings();
      const fullCatalog = buildMergedPlanCatalog(ps.planConfigs);
      const targetPlan = fullCatalog.find((p) => p.plan === cleanPlanCode);
      if (!targetPlan) {
        return res.status(400).json({ error: `Unknown planCode '${cleanPlanCode}'` });
      }
      if (!isPlanValidForIdentity(cleanPlanCode, ws.identityType)) {
        return res.status(403).json({
          error: `Forbidden: '${cleanPlanCode}' cannot be purchased for a ${ws.identityType} workspace.`,
        });
      }
      if (targetPlan.availability !== "active" || !targetPlan.purchasable) {
        return res.status(400).json({ error: `${targetPlan.label} is not available for self-serve purchase.` });
      }
      if (billingInterval !== "monthly" && billingInterval !== "annual") {
        return res.status(400).json({ error: "billingInterval must be 'monthly' or 'annual'" });
      }
      const normalizedCurrency = String(currency).toUpperCase() as BillingCurrency;
      if (normalizedCurrency !== "USD" && normalizedCurrency !== "NGN") {
        return res.status(400).json({ error: "currency must be 'USD' or 'NGN'" });
      }
      if (provider !== "paystack") {
        return res.status(400).json({ error: "provider must be 'paystack'" });
      }

      const serverAmount = getPlanPrice(targetPlan, billingInterval, normalizedCurrency);
      const reference = generatePaymentReference("ref_test");
      const existingSub = db.getSubscriptionByWorkspace(workspaceId);
      const pendingSub =
        existingSub && existingSub.status !== "inactive"
          ? existingSub
          : db.upsertWorkspaceSubscription(workspaceId, {
              userId: user.id,
              planCode: cleanPlanCode as CanonicalPlanCode,
              tier: existingSub?.tier || "free",
              status: existingSub?.status || "pending",
              provider,
              billingInterval,
              currency: normalizedCurrency,
              amount: serverAmount,
            });

      const tx = db.createPaymentTransaction({
        reference,
        workspaceId,
        userId: user.id,
        subscriptionId: pendingSub.id,
        planCode: cleanPlanCode as CanonicalPlanCode,
        billingInterval,
        provider,
        amount: serverAmount,
        currency: normalizedCurrency,
        status: "pending",
        metadata: {
          workspaceId,
          planCode: cleanPlanCode,
          billingInterval,
          sandbox: true,
          testMode: true,
        },
      });

      db.createBillingAuditLog({
        workspaceId,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: isDemoAccount(user, workspaceId) ? "demo" : "customer",
        action: "SANDBOX_CHECKOUT_INITIATED",
        newPlan: cleanPlanCode,
        newStatus: "pending",
        reason: `[SANDBOX TEST] Initiated simulated ${provider} checkout (${normalizedCurrency} ${serverAmount}) for ${targetPlan.name} (${billingInterval}).`,
        metadata: { reference, transactionId: tx.id, sandbox: true },
      });

      await db.flushPersistence();
      return res.status(201).json({
        reference,
        provider,
        amount: serverAmount,
        currency: normalizedCurrency,
        billingInterval,
        planCode: cleanPlanCode,
        planName: targetPlan.name,
        sandbox: true,
        transaction: sanitizeTransactionForCustomer(tx),
      });
    }
  );

  // 4e. Complete Sandbox Test Checkout for Membership
  apiRouter.post(
    "/workspaces/:workspaceId/billing/sandbox/complete",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      if (!isSandboxPaymentAllowed()) {
        return res.status(403).json({
          error: "Sandbox test payments are disabled in this environment.",
          code: "SANDBOX_DISABLED_IN_PRODUCTION",
        });
      }
      const user = getRequestUser(req)!;
      const { workspaceId } = req.params;
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can complete test checkout" });
      }
      const { reference, outcome = "succeeded" } = req.body || {};
      if (typeof reference !== "string" || !reference.trim()) {
        return res.status(400).json({ error: "reference is required" });
      }
      const tx = db.getPaymentTransactionByReference(reference.trim());
      if (!tx || tx.workspaceId !== workspaceId || tx.purchaseType === "release_activation") {
        return res.status(404).json({ error: "Sandbox membership transaction not found for this workspace." });
      }
      if (!tx.metadata || (tx.metadata as Record<string, unknown>).sandbox !== true) {
        return res.status(403).json({
          error: "Only sandbox test references can be completed through the simulator.",
          code: "NOT_SANDBOX_TRANSACTION",
        });
      }
      if (outcome !== "succeeded" && outcome !== "failed") {
        return res.status(400).json({ error: "outcome must be 'succeeded' or 'failed'" });
      }

      if (outcome === "failed") {
        const failedTx = applyFailedOrGracePayment({
          tx,
          reason: "Simulated card decline (Sandbox Test — no real charge attempted).",
          providerReference: `sim_fail_${Date.now()}`,
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: isDemoAccount(user, workspaceId) ? "demo" : "customer",
        });
        await db.flushPersistence();
        return res.status(402).json({
          verified: false,
          outcome: "failed",
          sandbox: true,
          error: failedTx.failureReason || "Simulated test payment declined.",
          transaction: sanitizeTransactionForCustomer(failedTx),
        });
      }

      const applied = applyVerifiedPaymentSuccess({
        tx,
        providerReference: `sim_ok_${Date.now()}`,
        paidAt: new Date().toISOString(),
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: isDemoAccount(user, workspaceId) ? "demo" : "customer",
        sourceLabel: "sandbox_test_checkout",
      });
      const resolvedTier = tierFromPlanCode(tx.planCode) === "premier" ? "premier" : "pro";
      db.updateWorkspaceMembershipTier(workspaceId, resolvedTier);
      await db.flushPersistence();
      const entitlements = db.getWorkspaceEntitlements(workspaceId, false);
      return res.json({
        verified: true,
        outcome: "succeeded",
        sandbox: true,
        transaction: sanitizeTransactionForCustomer(applied.tx),
        subscription: applied.subscription,
        entitlements,
        message: `Test payment approved — ${resolvedTier === "premier" ? "Artist Premier" : "Artist Pro"} activated in Sandbox mode (no real charge).`,
      });
    }
  );

  // 4f. Sandbox Test Checkout for Release Campaign Kit Activation
  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/activation/sandbox/checkout",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      if (!isSandboxPaymentAllowed()) {
        return res.status(403).json({
          error: "Sandbox test payments are disabled in this environment.",
          code: "SANDBOX_DISABLED_IN_PRODUCTION",
        });
      }
      const user = getRequestUser(req)!;
      const { workspaceId, releaseId } = req.params;
      if (
        process.env.NODE_ENV === "production" &&
        !isDemoAccount(user, workspaceId) &&
        !isDesignatedPaystackTestAccount(user)
      ) {
        return res.status(403).json({
          error: "Sandbox test checkouts in production are restricted to designated test accounts or demo sessions.",
          code: "TEST_PAYMENT_ACCOUNT_REQUIRED",
        });
      }
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can activate release campaigns." });
      }
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws || ws.identityType !== "artist") {
        return res.status(404).json({ error: "Artist workspace not found" });
      }
      const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      if (!release) return res.status(404).json({ error: "Release not found" });

      const { packageKey, currency = "USD", provider = "paystack" } = req.body || {};
      const ps = db.getPlatformSettings();
      const activationCatalog = buildReleaseActivationCatalog(ps.releaseActivationPricing);
      const inferredKey = inferReleaseActivationTier(release);
      const chosenKey = (typeof packageKey === "string" && packageKey.trim()
        ? packageKey.trim()
        : inferredKey) as ReleaseActivationTierKey;
      const targetPkg = activationCatalog.find((p) => p.key === chosenKey);
      if (!targetPkg) return res.status(400).json({ error: "Invalid release activation packageKey." });
      const normalizedCurrency = String(currency).toUpperCase() as BillingCurrency;
      if (normalizedCurrency !== "USD" && normalizedCurrency !== "NGN") {
        return res.status(400).json({ error: "currency must be 'USD' or 'NGN'" });
      }
      if (provider !== "paystack") {
        return res.status(400).json({ error: "provider must be 'paystack'" });
      }

      const sandboxEntitlements = db.getWorkspaceEntitlements(workspaceId, false);
      const sandboxTier = sandboxEntitlements?.effectiveTier || "free";
      const sandboxQuote = getReleaseActivationPriceForTier(targetPkg, normalizedCurrency, sandboxTier);
      const serverAmount = sandboxQuote.amount;
      const reference = generatePaymentReference("ref_test_rel");
      const tx = db.createPaymentTransaction({
        reference,
        workspaceId,
        userId: user.id,
        purchaseType: "release_activation",
        releaseId,
        activationPackageKey: chosenKey,
        planCode: getDefaultCanonicalPlan("artist", sandboxTier),
        billingInterval: "monthly",
        provider,
        amount: serverAmount,
        currency: normalizedCurrency,
        status: "pending",
        metadata: {
          workspaceId,
          releaseId,
          releaseTitle: release.title,
          packageKey: chosenKey,
          purchaseType: "release_activation",
          listAmount: sandboxQuote.listAmount,
          memberDiscountPercent: sandboxQuote.discountPercent,
          membershipTierAtCheckout: sandboxTier,
          sandbox: true,
          testMode: true,
        },
      });

      db.createBillingAuditLog({
        workspaceId,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: isDemoAccount(user, workspaceId) ? "demo" : "customer",
        action: "SANDBOX_RELEASE_ACTIVATION_CHECKOUT_INITIATED",
        newPlan: `release_activation:${chosenKey}`,
        newStatus: "pending",
        reason: `[SANDBOX TEST] Initiated simulated ${provider} checkout (${normalizedCurrency} ${serverAmount}${sandboxQuote.discountPercent > 0 ? `, ${sandboxQuote.discountPercent}% ${sandboxTier} member discount off ${sandboxQuote.listAmount}` : ""}) for release '${release.title}' (${chosenKey}).`,
        metadata: {
          reference,
          transactionId: tx.id,
          releaseId,
          packageKey: chosenKey,
          listAmount: sandboxQuote.listAmount,
          memberDiscountPercent: sandboxQuote.discountPercent,
          sandbox: true,
        },
      });

      await db.flushPersistence();
      return res.status(201).json({
        reference,
        provider,
        package: targetPkg,
        amount: serverAmount,
        currency: normalizedCurrency,
        sandbox: true,
        transaction: sanitizeTransactionForCustomer(tx),
      });
    }
  );

  // 4g. Complete Sandbox Test Checkout for Release Campaign Kit Activation
  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/activation/sandbox/complete",
    requireAuth,
    requireWorkspaceAccess,
    authRateLimit,
    async (req: Request, res: Response) => {
      if (!isSandboxPaymentAllowed()) {
        return res.status(403).json({
          error: "Sandbox test payments are disabled in this environment.",
          code: "SANDBOX_DISABLED_IN_PRODUCTION",
        });
      }
      const user = getRequestUser(req)!;
      const { workspaceId, releaseId } = req.params;
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can complete release activation." });
      }
      const { reference, outcome = "succeeded" } = req.body || {};
      if (typeof reference !== "string" || !reference.trim()) {
        return res.status(400).json({ error: "reference is required" });
      }
      const tx = db.getPaymentTransactionByReference(reference.trim());
      if (!tx || tx.workspaceId !== workspaceId || tx.releaseId !== releaseId || tx.purchaseType !== "release_activation") {
        return res.status(404).json({ error: "Sandbox release activation transaction not found." });
      }
      if (!tx.metadata || (tx.metadata as Record<string, unknown>).sandbox !== true) {
        return res.status(403).json({
          error: "Only sandbox test references can be completed through the simulator.",
          code: "NOT_SANDBOX_TRANSACTION",
        });
      }
      if (outcome !== "succeeded" && outcome !== "failed") {
        return res.status(400).json({ error: "outcome must be 'succeeded' or 'failed'" });
      }

      if (outcome === "failed") {
        const failedTx = applyFailedOrGracePayment({
          tx,
          reason: "Simulated card decline (Sandbox Test — no real charge attempted).",
          providerReference: `sim_rel_fail_${Date.now()}`,
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: isDemoAccount(user, workspaceId) ? "demo" : "customer",
        });
        await db.flushPersistence();
        return res.status(402).json({
          verified: false,
          outcome: "failed",
          sandbox: true,
          error: failedTx.failureReason || "Simulated test payment declined.",
          transaction: sanitizeTransactionForCustomer(failedTx),
        });
      }

      const applied = applyVerifiedPaymentSuccess({
        tx,
        providerReference: `sim_rel_ok_${Date.now()}`,
        paidAt: new Date().toISOString(),
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: isDemoAccount(user, workspaceId) ? "demo" : "customer",
        sourceLabel: "release_activation_sandbox_test",
      });
      await db.flushPersistence();
      return res.json({
        verified: true,
        outcome: "succeeded",
        sandbox: true,
        activation: applied.releaseActivation,
        transaction: sanitizeTransactionForCustomer(applied.tx),
        message: "Test payment approved — release campaign kit unlocked in Sandbox mode (no real charge).",
      });
    }
  );

  // 5. Downgrade Plan (Preserves 100% of projects, releases, Brand DNA & delivered assets)
  apiRouter.post(
    "/workspaces/:workspaceId/billing/downgrade",
    requireAuth,
    requireWorkspaceAccess,
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId } = req.params;
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can change membership plans" });
      }
      const { confirm, immediate, reason } = req.body || {};
      if (confirm !== true) {
        return res.status(400).json({ error: "Explicit confirmation (confirm: true) is required to downgrade." });
      }

      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });

      const freePlan = getDefaultCanonicalPlan(ws.identityType, "free");
      const sub = db.getSubscriptionByWorkspace(workspaceId);
      const prevPlan = sub?.planCode || freePlan;
      const prevStatus = sub?.status || "inactive";
      const cleanReason =
        typeof reason === "string" && reason.trim()
          ? reason.trim().slice(0, 300)
          : "Customer requested downgrade to Starter plan.";
      const nowIso = new Date().toISOString();

      let providerSyncStatus: "synced" | "local_only" | "failed" = "local_only";
      let providerSyncMessage = "";
      if (sub?.provider === "paystack" && sub.providerSubscriptionCode && sub.providerEmailToken) {
        const syncRes = await disablePaystackSubscription({
          code: sub.providerSubscriptionCode,
          token: sub.providerEmailToken,
        });
        providerSyncStatus = syncRes.ok ? "synced" : "failed";
        providerSyncMessage = syncRes.message;
      }

      let updatedSub: SubscriptionRecord;
      if (!sub || immediate === true || sub.status !== "active") {
        updatedSub = db.upsertWorkspaceSubscription(workspaceId, {
          userId: user.id,
          planCode: freePlan,
          tier: "free",
          status: "cancelled",
          cancelAtPeriodEnd: false,
          cancelledAt: nowIso,
          cancellationReason: cleanReason,
          autoRenew: false,
          recurringStatus: "cancelled",
          manualOverride: null,
        });
      } else {
        updatedSub = db.upsertWorkspaceSubscription(workspaceId, {
          cancelAtPeriodEnd: true,
          cancelledAt: nowIso,
          cancellationReason: cleanReason,
          autoRenew: false,
          recurringStatus: "cancelled",
          status: "cancelled",
        });
      }

      db.createBillingAuditLog({
        workspaceId,
        subscriptionId: updatedSub.id,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: "customer",
        action: immediate === true ? "SUBSCRIPTION_DOWNGRADED_IMMEDIATE" : "SUBSCRIPTION_DOWNGRADE_SCHEDULED",
        previousPlan: prevPlan,
        newPlan: immediate === true ? freePlan : updatedSub.planCode,
        previousStatus: prevStatus,
        newStatus: updatedSub.status,
        reason: `${cleanReason} (providerSync=${providerSyncStatus}${providerSyncMessage ? `: ${providerSyncMessage}` : ""})`,
      });

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
      }

      const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
      res.json({
        success: true,
        subscription: updatedSub,
        entitlements,
        providerSyncStatus,
        dataPreservedNote:
          "All existing projects, releases, Artist DNA, uploaded library files, and Studio deliverables remain preserved.",
      });
    }
  );

  // 6. Cancel or Resume Scheduled Cancellation
  apiRouter.post(
    "/workspaces/:workspaceId/billing/cancel",
    requireAuth,
    requireWorkspaceAccess,
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId } = req.params;
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can cancel membership" });
      }

      const { confirm, resume, reason } = req.body || {};
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      const sub = db.getSubscriptionByWorkspace(workspaceId);
      if (!sub) {
        return res.status(404).json({ error: "No subscription record found for this workspace." });
      }

      if (resume === true) {
        if (
          sub.status === "cancelled" &&
          sub.currentPeriodEnd &&
          new Date(sub.currentPeriodEnd).getTime() > Date.now() &&
          (sub.tier === "pro" || sub.tier === "premier")
        ) {
          let providerSyncStatus: "synced" | "local_only" | "failed" = "local_only";
          if (sub.provider === "paystack" && sub.providerSubscriptionCode && sub.providerEmailToken) {
            const syncRes = await enablePaystackSubscription({
              code: sub.providerSubscriptionCode,
              token: sub.providerEmailToken,
            });
            providerSyncStatus = syncRes.ok ? "synced" : "failed";
          }
          const restored = db.upsertWorkspaceSubscription(workspaceId, {
            status: "active",
            cancelAtPeriodEnd: false,
            cancelledAt: undefined,
            cancellationReason: undefined,
            autoRenew: providerSyncStatus === "synced",
            recurringStatus:
              providerSyncStatus === "synced"
                ? "active"
                : sub.renewalMode === "fixed_period"
                ? "fixed_term"
                : "pending_authorization",
          });
          db.createBillingAuditLog({
            workspaceId,
            subscriptionId: restored.id,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: "customer",
            action: "SUBSCRIPTION_CANCELLATION_RESUMED",
            previousPlan: sub.planCode,
            newPlan: restored.planCode,
            previousStatus: "cancelled",
            newStatus: "active",
            reason: `Customer resumed subscription before period end (providerSync=${providerSyncStatus}).`,
            metadata: { providerSyncStatus },
          });
          try {
            await db.flushPersistence();
          } catch {
            return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
          }
          return res.json({
            success: true,
            providerSyncStatus,
            subscription: restored,
            entitlements: db.getWorkspaceEntitlements(workspaceId, true),
          });
        }
        return res.status(409).json({ error: "Subscription period has already ended; start a new checkout to reactivate." });
      }

      if (confirm !== true) {
        return res.status(400).json({ error: "Explicit confirmation (confirm: true) is required to cancel." });
      }

      const nowIso = new Date().toISOString();
      const prevStatus = sub.status;
      const cleanReason =
        typeof reason === "string" && reason.trim()
          ? reason.trim().slice(0, 300)
          : "Customer cancelled renewal.";

      const hasRemainingPaidWindow =
        (sub.tier === "pro" || sub.tier === "premier") &&
        (sub.status === "active" || sub.status === "grace_period") &&
        Boolean(sub.currentPeriodEnd && new Date(sub.currentPeriodEnd).getTime() > Date.now());

      let providerSyncStatus: "synced" | "local_only" | "failed" = "local_only";
      let providerSyncMessage = "";
      if (sub.provider === "paystack" && sub.providerSubscriptionCode && sub.providerEmailToken) {
        const syncRes = await disablePaystackSubscription({
          code: sub.providerSubscriptionCode,
          token: sub.providerEmailToken,
        });
        providerSyncStatus = syncRes.ok ? "synced" : "failed";
        providerSyncMessage = syncRes.message;
      }

      const updatedSub = db.upsertWorkspaceSubscription(workspaceId, {
        status: "cancelled",
        cancelAtPeriodEnd: hasRemainingPaidWindow,
        cancelledAt: nowIso,
        cancellationReason: cleanReason,
        autoRenew: false,
        recurringStatus: "cancelled",
        ...(hasRemainingPaidWindow
          ? {}
          : { tier: "free", planCode: getDefaultCanonicalPlan(ws.identityType, "free") }),
      });

      db.createBillingAuditLog({
        workspaceId,
        subscriptionId: updatedSub.id,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: "customer",
        action: "SUBSCRIPTION_CANCELLED",
        previousPlan: sub.planCode,
        newPlan: updatedSub.planCode,
        previousStatus: prevStatus,
        newStatus: "cancelled",
        reason: `${cleanReason} (providerSync=${providerSyncStatus}${providerSyncMessage ? `: ${providerSyncMessage}` : ""})`,
        metadata: { providerSyncStatus },
      });

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
      }

      void notificationService.emit({
        workspaceId,
        eventType: "billing.subscription_cancelled",
        title: "Subscription Cancelled",
        message: hasRemainingPaidWindow
          ? `Your subscription renewal was cancelled. Pro entitlements remain active until ${sub.currentPeriodEnd?.slice(0, 10)}.`
          : `Your workspace subscription has been cancelled and returned to the Free plan.`,
        category: "billing",
        severity: "medium",
        type: "info",
        userId: user.id,
        entityType: "subscription",
        entityId: updatedSub.id,
        actionTab: "membership",
        actionLabel: "View Plan",
        idempotencyKey: `billing.cancelled:${updatedSub.id}:${nowIso.slice(0, 10)}`,
        channels: ["in_app", "email"],
      });

      res.json({
        success: true,
        providerSyncStatus,
        subscription: updatedSub,
        entitlements: db.getWorkspaceEntitlements(workspaceId, true),
      });
    }
  );

  // 7. Verified Paystack Webhook (HMAC SHA-512 over exact raw request bytes)
  apiRouter.post("/webhooks/paystack", webhookRateLimit, async (req: Request, res: Response) => {
    const paystackCfg = resolvePaystackConfig();
    if (paystackCfg.configError) {
      return res.status(503).json({
        error: paystackCfg.configError,
        code: paystackCfg.configCode || "CONFIGURATION_INCONSISTENT",
      });
    }

    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const sigHeader = req.headers["x-paystack-signature"] as string | undefined;
    const verification = verifyPaystackWebhookSignature(rawBody, sigHeader);

    if (!verification.configured) {
      return res.status(503).json({ error: "Paystack webhook verification is not configured on this server." });
    }
    const activeMode = paystackCfg.mode === "test" ? "test" : "live";
    const eventType = String(req.body?.event || "unknown");
    const data = req.body?.data || {};
    const payloadDomain =
      typeof data?.domain === "string" && data.domain.trim()
        ? data.domain.trim().toLowerCase()
        : undefined;
    const reference = data?.reference
      ? String(data.reference)
      : data?.transaction_reference
      ? String(data.transaction_reference)
      : data?.transaction?.reference
      ? String(data.transaction.reference)
      : undefined;

    if (!verification.valid) {
      db.recordBillingWebhookEvent({
        provider: "paystack",
        eventId: `rejected_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        eventType,
        reference,
        paymentMode: activeMode,
        domain: payloadDomain,
        signatureVerified: false,
        processingStatus: "rejected",
        rejectionReason: "INVALID_SIGNATURE",
        rawSummary: "Invalid or missing x-paystack-signature header.",
      });
      return res.status(401).json({ error: "Invalid Paystack webhook signature" });
    }

    if (payloadDomain && payloadDomain !== activeMode) {
      const mismatchReason = `Paystack webhook domain '${payloadDomain}' does not match active server mode '${activeMode}'.`;
      db.recordBillingWebhookEvent({
        provider: "paystack",
        eventId: `rejected_mode_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        eventType,
        reference,
        paymentMode: activeMode,
        domain: payloadDomain,
        signatureVerified: true,
        processingStatus: "rejected",
        rejectionReason: "WEBHOOK_MODE_MISMATCH",
        rawSummary: mismatchReason,
      });
      await db.flushPersistence().catch(() => undefined);
      return res.status(400).json({
        error: mismatchReason,
        code: "WEBHOOK_MODE_MISMATCH",
      });
    }

    const rawEventId = data?.id ? `${eventType}:${data.id}` : `${eventType}:${reference || Date.now()}`;

    const duplicate = db.getBillingWebhookEvent("paystack", rawEventId);
    if (duplicate) {
      return res.json({ received: true, duplicate: true, eventId: duplicate.id, paymentMode: activeMode });
    }

    const existingTxByRef = reference ? db.getPaymentTransactionByReference(reference) : undefined;
    if (
      existingTxByRef &&
      existingTxByRef.paymentMode &&
      existingTxByRef.paymentMode !== activeMode
    ) {
      const txMismatchReason = `Transaction '${reference}' belongs to '${existingTxByRef.paymentMode}' mode and cannot be mutated by '${activeMode}' webhook.`;
      db.recordBillingWebhookEvent({
        provider: "paystack",
        eventId: rawEventId,
        eventType,
        reference,
        paymentMode: activeMode,
        domain: payloadDomain,
        signatureVerified: true,
        processingStatus: "rejected",
        rejectionReason: "WEBHOOK_TX_MODE_MISMATCH",
        rawSummary: txMismatchReason,
      });
      await db.flushPersistence().catch(() => undefined);
      return res.status(409).json({
        error: txMismatchReason,
        code: "WEBHOOK_TX_MODE_MISMATCH",
      });
    }

    const webhookEvent = db.recordBillingWebhookEvent({
      provider: "paystack",
      eventId: rawEventId,
      eventType,
      reference,
      paymentMode: activeMode,
      domain: payloadDomain,
      signatureVerified: true,
      processingStatus: "processed",
      rawSummary: `[${activeMode.toUpperCase()}] ${eventType} (${reference || "no-ref"})`,
      processedAt: new Date().toISOString(),
    });

    if (reference) {
      let tx = existingTxByRef;
      const subCode =
        typeof data?.subscription_code === "string"
          ? data.subscription_code
          : typeof data?.subscription?.subscription_code === "string"
          ? data.subscription.subscription_code
          : undefined;
      const custCode =
        typeof data?.customer?.customer_code === "string" ? data.customer.customer_code : undefined;
      const metaWorkspaceId =
        typeof data?.metadata?.workspaceId === "string" ? data.metadata.workspaceId : undefined;

      // Cycle 2+ recurring renewals generate a new provider reference not stored locally yet.
      if (!tx && (eventType === "charge.success" || eventType === "charge.failed" || eventType === "invoice.payment_failed")) {
        const matchedSub = db.findSubscriptionByProviderHint({
          subscriptionCode: subCode,
          customerId: custCode,
          workspaceId: metaWorkspaceId,
          provider: "paystack",
        });
        if (matchedSub) {
          const ws = db.getWorkspaceById(matchedSub.workspaceId);
          if (ws) {
            const proPlan = getDefaultCanonicalPlan(ws.identityType, "pro");
            const targetPlanCode = isPaidPlanCode(matchedSub.planCode) ? matchedSub.planCode : proPlan;
            const catalogPlan = buildMergedPlanCatalog(db.getPlatformSettings().planConfigs).find(
              (p) => p.plan === targetPlanCode
            );
            const interval: BillingInterval = matchedSub.billingInterval === "annual" ? "annual" : "monthly";
            const currency = (matchedSub.currency || String(data?.currency || "NGN").toUpperCase()) as BillingCurrency;
            const expectedAmount =
              catalogPlan && (currency === "NGN" || currency === "USD")
                ? getPlanPrice(catalogPlan, interval, currency)
                : matchedSub.amount || 0;
            if (expectedAmount > 0 && (currency === "NGN" || currency === "USD")) {
              tx = db.createPaymentTransaction({
                reference,
                workspaceId: matchedSub.workspaceId,
                userId: matchedSub.userId,
                subscriptionId: matchedSub.id,
                planCode: (catalogPlan?.plan as CanonicalPlanCode) || proPlan,
                billingInterval: interval,
                provider: "paystack",
                amount: expectedAmount,
                currency,
                status: "pending",
                paymentMode: activeMode,
                isTestTransaction: activeMode === "test",
                entitlementDisposition: "pending",
                metadata: {
                  renewal: true,
                  source: "paystack_webhook",
                  subscriptionCode: subCode,
                  paymentMode: activeMode,
                },
              });
            }
          }
        }
      }

      if (tx) {
        if (eventType === "charge.success") {
          if (tx.status === "refunded" || tx.status === "disputed") {
            db.createBillingAuditLog({
              workspaceId: tx.workspaceId,
              subscriptionId: tx.subscriptionId,
              actorUserId: "system_webhook",
              actorEmail: "paystack-webhook@keedohub.system",
              actorRole: "system",
              action: "WEBHOOK_REFUNDED_TX_REPLAY_IGNORED",
              reason: `Ignored charge.success replay for already ${tx.status} transaction ${tx.reference}.`,
              metadata: { reference: tx.reference, webhookEventId: webhookEvent.id },
            });
          } else {
            const paidMajor = Number(data?.amount || 0) / 100;
            const paidCurrency = String(data?.currency || tx.currency).toUpperCase();
            const wsMatches = !metaWorkspaceId || metaWorkspaceId === tx.workspaceId;
            if (wsMatches && paidCurrency === tx.currency && paidMajor + 0.001 >= tx.amount) {
              applyVerifiedPaymentSuccess({
                tx,
                providerReference: data?.id ? String(data.id) : undefined,
                paidAt: data?.paid_at ? String(data.paid_at) : undefined,
                customerId: custCode,
                subscriptionCode: subCode,
                webhookEventId: webhookEvent.id,
                providerDomain: payloadDomain || activeMode,
                actorUserId: "system_webhook",
                actorEmail: "paystack-webhook@keedohub.system",
                actorRole: "system",
                sourceLabel: "paystack_webhook",
              });
            } else {
              applyFailedOrGracePayment({
                tx,
                reason: !wsMatches
                  ? `Paystack webhook workspace binding mismatch (${metaWorkspaceId} vs ${tx.workspaceId}).`
                  : `Paystack webhook amount/currency mismatch (${paidMajor} ${paidCurrency} vs ${tx.amount} ${tx.currency}).`,
                webhookEventId: webhookEvent.id,
                actorUserId: "system_webhook",
                actorEmail: "paystack-webhook@keedohub.system",
                actorRole: "system",
              });
            }
          }
        } else if (eventType === "charge.failed" || eventType === "invoice.payment_failed") {
          applyFailedOrGracePayment({
            tx,
            reason: String(data?.gateway_response || `Webhook reported ${eventType}`),
            webhookEventId: webhookEvent.id,
            actorUserId: "system_webhook",
            actorEmail: "paystack-webhook@keedohub.system",
            actorRole: "system",
          });
        } else if (
          eventType === "refund.processed" ||
          eventType === "charge.dispute.create" ||
          eventType === "charge.reversed"
        ) {
          applyRefundOrDisputeRevocation({
            tx,
            reason: `Paystack ${eventType} processed.`,
            webhookEventId: webhookEvent.id,
            actorUserId: "system_webhook",
            actorEmail: "paystack-webhook@keedohub.system",
            actorRole: "system",
          });
        }
      }
    }

    if (eventType === "subscription.create") {
      const subCodeHint =
        typeof data?.subscription_code === "string"
          ? data.subscription_code
          : typeof data?.subscription?.subscription_code === "string"
          ? data.subscription.subscription_code
          : undefined;
      const emailTokenHint =
        typeof data?.email_token === "string"
          ? data.email_token
          : typeof data?.subscription?.email_token === "string"
          ? data.subscription.email_token
          : undefined;
      const planCodeHint =
        typeof data?.plan?.plan_code === "string"
          ? data.plan.plan_code
          : typeof data?.plan_code === "string"
          ? data.plan_code
          : undefined;
      const nextPayDate =
        typeof data?.next_payment_date === "string" ? data.next_payment_date : undefined;
      const custHint =
        typeof data?.customer?.customer_code === "string" ? data.customer.customer_code : undefined;
      const wsHint =
        typeof data?.metadata?.workspaceId === "string" ? data.metadata.workspaceId : undefined;
      const sub = db.findSubscriptionByProviderHint({
        subscriptionCode: subCodeHint,
        customerId: custHint,
        workspaceId: wsHint,
        provider: "paystack",
      });
      if (sub && subCodeHint) {
        const updated = db.upsertWorkspaceSubscription(sub.workspaceId, {
          providerCustomerId: custHint || sub.providerCustomerId,
          providerSubscriptionCode: subCodeHint,
          providerPlanCode: planCodeHint || sub.providerPlanCode,
          providerEmailToken: emailTokenHint || sub.providerEmailToken,
          nextPaymentDate: nextPayDate || sub.nextPaymentDate,
          autoRenew: true,
          recurringStatus: "active",
          renewalMode: "auto_renew",
        });
        db.createBillingAuditLog({
          workspaceId: sub.workspaceId,
          subscriptionId: updated.id,
          actorUserId: "system_webhook",
          actorEmail: "paystack-webhook@keedohub.system",
          actorRole: "system",
          action: "WEBHOOK_SUBSCRIPTION_CREATED",
          previousPlan: sub.planCode,
          newPlan: updated.planCode,
          previousStatus: sub.status,
          newStatus: updated.status,
          reason: `Paystack recurring subscription ${subCodeHint} confirmed.`,
          metadata: { subscriptionCode: subCodeHint, planCode: planCodeHint, nextPaymentDate: nextPayDate },
        });
      }
    }

    if (eventType === "invoice.create" || eventType === "invoice.update") {
      const subCodeHint =
        typeof data?.subscription?.subscription_code === "string"
          ? data.subscription.subscription_code
          : typeof data?.subscription_code === "string"
          ? data.subscription_code
          : undefined;
      const custHint =
        typeof data?.customer?.customer_code === "string" ? data.customer.customer_code : undefined;
      const wsHint =
        typeof data?.metadata?.workspaceId === "string" ? data.metadata.workspaceId : undefined;
      const sub = db.findSubscriptionByProviderHint({
        subscriptionCode: subCodeHint,
        customerId: custHint,
        workspaceId: wsHint,
        provider: "paystack",
      });
      if (sub) {
        const nextPayDate =
          typeof data?.subscription?.next_payment_date === "string"
            ? data.subscription.next_payment_date
            : undefined;
        if (nextPayDate) {
          db.upsertWorkspaceSubscription(sub.workspaceId, { nextPaymentDate: nextPayDate });
        }
        db.createBillingAuditLog({
          workspaceId: sub.workspaceId,
          subscriptionId: sub.id,
          actorUserId: "system_webhook",
          actorEmail: "paystack-webhook@keedohub.system",
          actorRole: "system",
          action: eventType === "invoice.create" ? "WEBHOOK_INVOICE_CREATED" : "WEBHOOK_INVOICE_UPDATED",
          previousPlan: sub.planCode,
          newPlan: sub.planCode,
          previousStatus: sub.status,
          newStatus: sub.status,
          reason: `Paystack ${eventType} received (paid=${Boolean(data?.paid)}, next=${nextPayDate || "n/a"}).`,
          metadata: { subscriptionCode: subCodeHint, paid: Boolean(data?.paid), status: data?.status },
        });
      }
    }

    if (eventType === "subscription.disable" || eventType === "subscription.not_renew") {
      const subCodeHint =
        typeof data?.subscription_code === "string"
          ? data.subscription_code
          : typeof data?.subscription?.subscription_code === "string"
          ? data.subscription.subscription_code
          : undefined;
      const custHint =
        typeof data?.customer?.customer_code === "string" ? data.customer.customer_code : undefined;
      const wsHint =
        typeof data?.metadata?.workspaceId === "string" ? data.metadata.workspaceId : undefined;
      const sub = db.findSubscriptionByProviderHint({
        subscriptionCode: subCodeHint,
        customerId: custHint,
        workspaceId: wsHint,
        provider: "paystack",
      });
      if (sub) {
        const updated = db.upsertWorkspaceSubscription(sub.workspaceId, {
          status: "cancelled",
          cancelAtPeriodEnd: true,
          cancelledAt: new Date().toISOString(),
          cancellationReason: `Paystack webhook ${eventType}`,
          autoRenew: false,
          recurringStatus: eventType === "subscription.not_renew" ? "non_renewing" : "cancelled",
        });
        db.createBillingAuditLog({
          workspaceId: sub.workspaceId,
          subscriptionId: updated.id,
          actorUserId: "system_webhook",
          actorEmail: "paystack-webhook@keedohub.system",
          actorRole: "system",
          action: "WEBHOOK_SUBSCRIPTION_DISABLED",
          previousPlan: sub.planCode,
          newPlan: updated.planCode,
          previousStatus: sub.status,
          newStatus: "cancelled",
          reason: `Paystack webhook ${eventType}`,
        });
      }
    }

    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({ error: "Persistence write failed; retry webhook delivery.", code: "PERSISTENCE_WRITE_FAILED" });
    }

    return res.json({ received: true, eventId: webhookEvent.id, paymentMode: activeMode });
  });

  // 9. Admin Billing Overview (Read-only for support, admin, super_admin)
  apiRouter.get(
    "/admin/billing/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: Request, res: Response) => {
      const ps = db.getPlatformSettings();
      const catalog = buildMergedPlanCatalog(ps.planConfigs);
      const paystackCfg = resolvePaystackConfig();
      const providers = getPaymentProviderStatuses();
      const subs = db.getSubscriptions().map((sub) => {
        const ws = db.getWorkspaceById(sub.workspaceId);
        const owner = ws ? db.getUserById(ws.ownerId) : db.getUserById(sub.userId);
        const evaluated = ws ? db.getWorkspaceEntitlements(ws.id, true) : null;
        return {
          ...sub,
          workspaceName: ws?.name || sub.workspaceId,
          workspaceIdentity: ws?.identityType || sub.identityType,
          ownerEmail: owner?.email || "",
          ownerName: owner?.fullName || "",
          effectivePlanCode: evaluated?.effectivePlanCode || sub.planCode,
          effectiveTier: evaluated?.effectiveTier || sub.tier,
          entitlementReason: evaluated?.entitlementReason || "",
        };
      });
      const transactions = db.getPaymentTransactions().slice(0, 100).map((tx) => {
        const ws = db.getWorkspaceById(tx.workspaceId);
        const u = db.getUserById(tx.userId);
        return {
          ...tx,
          workspaceName: ws?.name || tx.workspaceId,
          userEmail: u?.email || "",
        };
      });
      const auditLogs = db.getBillingAuditLogs().slice(0, 100);
      const webhookEvents = db.getBillingWebhookEvents(60);

      res.json({
        providers,
        paystackConfigSummary: {
          mode: paystackCfg.mode,
          isTestMode: paystackCfg.isTestMode,
          explicitTestMode: paystackCfg.explicitTestMode,
          runtimeConfigured: paystackCfg.runtimeConfigured,
          webhookConfigured: paystackCfg.webhookConfigured,
          designatedTestOnly: shouldEnforcePaystackTestAccountRestriction(paystackCfg),
          allowedTestEmails: paystackCfg.allowedTestEmails,
          configError: paystackCfg.configError,
          configCode: paystackCfg.configCode,
          webhookUrlPath: "/api/webhooks/paystack",
          configuredPlanCodesCount: countConfiguredPaystackPlanCodes(
            paystackCfg.mode,
            process.env,
            ps.paystackPlanCodes
          ),
          expectedPlanCodesCount: 8,
        },
        recurringBillingSummary: {
          configuredPlanCodesCount: countConfiguredPaystackPlanCodes(
            paystackCfg.mode,
            process.env,
            ps.paystackPlanCodes
          ),
          expectedPlanCodesCount: 8,
          autoRenewingSubscriptionsCount: subs.filter(
            (s) => s.recurringStatus === "active" && s.autoRenew === true
          ).length,
          pendingAuthorizationCount: subs.filter(
            (s) => s.recurringStatus === "pending_authorization"
          ).length,
          fixedTermSubscriptionsCount: subs.filter(
            (s) => s.status === "active" && s.renewalMode !== "auto_renew"
          ).length,
        },
        catalog,
        releaseActivationPackages: buildReleaseActivationCatalog(ps.releaseActivationPricing),
        subscriptions: subs,
        transactions,
        auditLogs,
        webhookEvents,
      });
    }
  );

  // 10. Admin Catalog / Plan Pricing & Quota Configuration
  apiRouter.put(
    "/admin/billing/catalog",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { planConfigs, releaseActivationPricing } = req.body || {};
      const psPrev = db.getPlatformSettings();
      const prevConfigs = psPrev.planConfigs || [];
      const updatePatch: Record<string, any> = { updatedBy: user.id };
      const updatedTargets: string[] = [];

      if (Array.isArray(planConfigs) && planConfigs.length > 0) {
        updatePatch.planConfigs = sanitizePlanConfigUpdates(planConfigs, prevConfigs);
        updatedTargets.push(...updatePatch.planConfigs.map((p: any) => p.plan));
      }
      if (releaseActivationPricing && typeof releaseActivationPricing === "object") {
        updatePatch.releaseActivationPricing = sanitizeReleaseActivationPricing(
          releaseActivationPricing,
          psPrev.releaseActivationPricing
        );
        updatedTargets.push("releaseActivationPricing");
      }
      if (updatedTargets.length === 0) {
        return res.status(400).json({ error: "planConfigs array or releaseActivationPricing object is required" });
      }
      const ps = db.updatePlatformSettings(updatePatch);

      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "ADMIN_BILLING_CATALOG_UPDATED",
        targetType: "system",
        targetId: "platform_plan_catalog",
        targetName: "Membership Catalog & Pricing",
        details: { updatedPlans: updatedTargets },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed; please retry.", code: "PERSISTENCE_WRITE_FAILED" });
      }

      res.json({
        plans: buildMergedPlanCatalog(ps.planConfigs),
        planConfigs: ps.planConfigs || [],
        releaseActivationPackages: buildReleaseActivationCatalog(ps.releaseActivationPricing),
      });
    }
  );

  // 11. Admin Transaction Reconciliation (Real Server Provider Re-Verify Only)
  apiRouter.post(
    "/admin/billing/transactions/:transactionId/reconcile",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const tx = db.getPaymentTransactionById(req.params.transactionId);
      if (!tx) {
        return res.status(404).json({ error: "Transaction not found" });
      }
      if (tx.status === "refunded" || tx.status === "disputed") {
        return res.status(409).json({
          error: "Refunded or disputed transactions cannot be re-activated via reconciliation.",
          transaction: tx,
        });
      }
      try {
        const verified = await verifyProviderTransaction({
          provider: tx.provider,
          reference: tx.reference,
          providerTransactionId: tx.providerReference,
          expectedAmount: tx.amount,
          expectedCurrency: tx.currency,
          expectedWorkspaceId: tx.workspaceId,
          expectedMode: tx.paymentMode,
          expectedPurchaseType: tx.purchaseType || "membership",
          expectedReleaseId: tx.releaseId,
        });

        if (verified.outcome === "succeeded") {
          const applied = applyVerifiedPaymentSuccess({
            tx,
            providerReference: verified.providerReference,
            paidAt: verified.paidAt,
            customerId: verified.customerId,
            subscriptionCode: verified.subscriptionCode,
            providerDomain: verified.domain,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: user.systemRole || "admin",
            sourceLabel: "admin_reconcile",
          });
          await db.flushPersistence();
          return res.json({
            reconciled: true,
            outcome: "succeeded",
            entitlementWithheld: Boolean(applied.entitlementWithheld),
            transaction: applied.tx,
            subscription: applied.subscription,
            releaseActivation: applied.releaseActivation,
            message: applied.entitlementWithheld
              ? applied.withheldReason
              : "Transaction reconciled and verified with provider.",
          });
        }

        if (verified.outcome === "failed") {
          const failedTx = applyFailedOrGracePayment({
            tx,
            reason: verified.failureReason || "Provider reported payment failure during admin reconciliation.",
            providerReference: verified.providerReference,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: user.systemRole || "admin",
          });
          await db.flushPersistence();
          return res.json({
            reconciled: true,
            outcome: "failed",
            transaction: failedTx,
          });
        }

        return res.json({
          reconciled: false,
          outcome: "pending",
          transaction: tx,
          message: verified.failureReason || "Transaction remains pending with provider.",
        });
      } catch (err: any) {
        if (err?.code === "PERSISTENCE_WRITE_FAILED") {
          return res.status(503).json({ error: "Persistence write failed; retry reconciliation.", code: "PERSISTENCE_WRITE_FAILED" });
        }
        const isProviderErr = err instanceof PaymentProviderError;
        return res.status(isProviderErr ? err.httpStatus : 502).json({
          error: err?.message || "Reconciliation provider call failed.",
          code: isProviderErr ? err.code : "RECONCILE_FAILED",
        });
      }
    }
  );

  // 12. Admin Subscription Lifecycle & Audited Override Action
  apiRouter.post(
    "/admin/billing/subscriptions/:subscriptionId/action",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const sub = db.getSubscriptionById(req.params.subscriptionId);
      if (!sub) return res.status(404).json({ error: "Subscription not found" });

      const ws: WorkspaceRecord | undefined = db.getWorkspaceById(sub.workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });

      const { action, reason, expiresAt } = req.body || {};
      const validActions = new Set([
        "suspend",
        "reactivate",
        "cancel",
        "revoke_refund",
        "grant_pro_override",
        "grant_premier_override",
        "clear_override",
      ]);
      if (typeof action !== "string" || !validActions.has(action)) {
        return res.status(400).json({ error: "Invalid subscription action" });
      }
      if (typeof reason !== "string" || reason.trim().length < 5) {
        return res.status(400).json({ error: "An explicit audit reason (at least 5 characters) is required." });
      }
      const cleanReason = reason.trim().slice(0, 500);
      const prevPlan = sub.planCode;
      const prevStatus = sub.status;
      const freePlan = getDefaultCanonicalPlan(ws.identityType, "free");
      const proPlan = getDefaultCanonicalPlan(ws.identityType, "pro");
      const premierPlan = getDefaultCanonicalPlan(ws.identityType, "premier");
      const nowIso = new Date().toISOString();

      let updatedSub: SubscriptionRecord;
      if (action === "suspend") {
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          status: "suspended",
          manualOverride: null,
        });
      } else if (action === "revoke_refund") {
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          status: "refunded",
          tier: "free",
          planCode: freePlan,
          manualOverride: null,
        });
      } else if (action === "cancel") {
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          status: "cancelled",
          tier: "free",
          planCode: freePlan,
          cancelAtPeriodEnd: false,
          cancelledAt: nowIso,
          cancellationReason: cleanReason,
          manualOverride: null,
        });
      } else if (action === "clear_override") {
        const hasValidPaidPeriod =
          sub.provider !== "manual" &&
          sub.currentPeriodEnd &&
          new Date(sub.currentPeriodEnd).getTime() > Date.now();
        const restoredTier = sub.tier === "premier" || sub.planCode === "artist_premier" ? "premier" : "pro";
        const restoredPlan = restoredTier === "premier" ? premierPlan : proPlan;
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          manualOverride: null,
          tier: hasValidPaidPeriod ? restoredTier : "free",
          planCode: hasValidPaidPeriod ? restoredPlan : freePlan,
          status: hasValidPaidPeriod ? "active" : "expired",
        });
      } else if (action === "grant_pro_override" || action === "grant_premier_override") {
        const overrideTier = action === "grant_premier_override" && ws.identityType === "artist" ? "premier" : "pro";
        const overridePlan = overrideTier === "premier" ? premierPlan : proPlan;
        const validExp =
          typeof expiresAt === "string" && expiresAt.trim() && !Number.isNaN(new Date(expiresAt).getTime())
            ? new Date(expiresAt).toISOString()
            : undefined;
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          planCode: overridePlan,
          tier: overrideTier,
          status: "active",
          provider: sub.provider || "manual",
          manualOverride: {
            tier: overrideTier,
            planCode: overridePlan,
            reason: cleanReason,
            grantedByUserId: user.id,
            grantedByEmail: user.email,
            grantedAt: nowIso,
            ...(validExp ? { expiresAt: validExp } : {}),
          },
        });
      } else {
        // reactivate
        const targetTier = sub.tier === "premier" ? "premier" : sub.tier === "pro" ? "pro" : "free";
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          status: "active",
          planCode: getDefaultCanonicalPlan(ws.identityType, targetTier),
          cancelAtPeriodEnd: false,
          currentPeriodEnd:
            sub.currentPeriodEnd && new Date(sub.currentPeriodEnd).getTime() > Date.now()
              ? sub.currentPeriodEnd
              : addBillingInterval(nowIso, sub.billingInterval || "monthly"),
        });
      }

      db.createBillingAuditLog({
        workspaceId: ws.id,
        subscriptionId: updatedSub.id,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.systemRole || "admin",
        action: `ADMIN_SUBSCRIPTION_${action.toUpperCase()}`,
        previousPlan: prevPlan,
        newPlan: updatedSub.planCode,
        previousStatus: prevStatus,
        newStatus: updatedSub.status,
        reason: cleanReason,
      });

      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: `ADMIN_SUBSCRIPTION_${action.toUpperCase()}`,
        targetType: "workspace",
        targetId: ws.id,
        targetName: ws.name,
        details: { subscriptionId: updatedSub.id, reason: cleanReason, newStatus: updatedSub.status, newPlan: updatedSub.planCode },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed; please retry.", code: "PERSISTENCE_WRITE_FAILED" });
      }

      res.json({
        success: true,
        subscription: updatedSub,
        entitlements: db.getWorkspaceEntitlements(ws.id, true),
      });
    }
  );

  // Explicit, separately audited administrative complimentary release campaign grant.
  // Restricted strictly to admin / super_admin; support and customer roles receive 403.
  apiRouter.post(
    "/admin/billing/workspaces/:workspaceId/releases/:releaseId/campaign-access/grant",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId, releaseId } = req.params;
      if (workspaceId.startsWith("ws_demo_")) {
        return res.status(400).json({
          error: "Complimentary admin grants cannot be applied to isolated demo sandbox workspaces.",
          code: "DEMO_WORKSPACE_ISOLATED",
        });
      }
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      if (!release) return res.status(404).json({ error: "Release not found in workspace" });

      const { packageKey, reason } = req.body || {};
      const allowedPackages = new Set(["single", "two_track", "ep", "album"]);
      const resolvedPkgKey = (typeof packageKey === "string" ? packageKey.trim().toLowerCase() : "single") as ReleaseActivationTierKey;
      if (!allowedPackages.has(resolvedPkgKey)) {
        return res.status(400).json({ error: "Invalid packageKey. Expected single, two_track, ep, or album." });
      }
      if (typeof reason !== "string" || reason.trim().length < 8) {
        return res.status(400).json({ error: "An explicit audit reason (at least 8 characters) is required." });
      }
      const cleanReason = reason.trim().slice(0, 500);
      const nowIso = new Date().toISOString();
      const prevStatus = release.campaignActivation?.status || "none";

      const activation = {
        status: "admin_granted" as const,
        packageKey: resolvedPkgKey,
        provider: "manual" as const,
        activatedAt: nowIso,
        grantedByUserId: user.id,
        grantedByEmail: user.email,
        grantReason: cleanReason,
      };
      db.setReleaseCampaignActivation(releaseId, workspaceId, activation);

      db.createBillingAuditLog({
        workspaceId,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.systemRole || "admin",
        action: "RELEASE_CAMPAIGN_ADMIN_GRANTED",
        previousStatus: prevStatus,
        newPlan: `release_activation:${resolvedPkgKey}`,
        newStatus: "admin_granted",
        reason: cleanReason,
        metadata: {
          releaseId,
          packageKey: resolvedPkgKey,
          grantedByUserId: user.id,
          grantedByEmail: user.email,
          grantedAt: nowIso,
        },
      });
      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "RELEASE_CAMPAIGN_ADMIN_GRANTED",
        targetType: "release",
        targetId: releaseId,
        targetName: release.title || releaseId,
        details: {
          workspaceId,
          packageKey: resolvedPkgKey,
          reason: cleanReason,
          previousStatus: prevStatus,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      try {
        db.logActivity(
          workspaceId,
          user.id,
          user.email,
          "RELEASE_CAMPAIGN_ADMIN_GRANTED",
          "release",
          releaseId,
          `Admin granted complimentary ${resolvedPkgKey} campaign access`
        );
      } catch {
        // Non-fatal
      }

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed; please retry.", code: "PERSISTENCE_WRITE_FAILED" });
      }

      res.json({
        success: true,
        activation,
        activationAccess: evaluateReleaseCampaignAccess({
          workspaceId,
          release: { ...release, campaignActivation: activation },
        }),
      });
    }
  );

  // Explicit, audited administrative revocation of release campaign access.
  apiRouter.post(
    "/admin/billing/workspaces/:workspaceId/releases/:releaseId/campaign-access/revoke",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: Request, res: Response) => {
      const user = getRequestUser(req)!;
      const { workspaceId, releaseId } = req.params;
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      if (!release) return res.status(404).json({ error: "Release not found in workspace" });

      const { reason } = req.body || {};
      if (typeof reason !== "string" || reason.trim().length < 8) {
        return res.status(400).json({ error: "An explicit revocation reason (at least 8 characters) is required." });
      }
      const cleanReason = reason.trim().slice(0, 500);
      const nowIso = new Date().toISOString();
      const existing = release.campaignActivation;
      const prevStatus = existing?.status || "none";

      const revoked = {
        status: "revoked" as const,
        packageKey: existing?.packageKey || ("single" as const),
        ...(existing?.amountPaid !== undefined ? { amountPaid: existing.amountPaid } : {}),
        ...(existing?.currency ? { currency: existing.currency } : {}),
        ...(existing?.provider ? { provider: existing.provider } : {}),
        ...(existing?.reference ? { reference: existing.reference } : {}),
        ...(existing?.transactionId ? { transactionId: existing.transactionId } : {}),
        activatedAt: existing?.activatedAt || nowIso,
        ...(existing?.grantedByUserId ? { grantedByUserId: existing.grantedByUserId } : {}),
        ...(existing?.grantedByEmail ? { grantedByEmail: existing.grantedByEmail } : {}),
        ...(existing?.grantReason ? { grantReason: existing.grantReason } : {}),
        revokedAt: nowIso,
        revokedByUserId: user.id,
        revokedByEmail: user.email,
        revokeReason: cleanReason,
      };
      db.setReleaseCampaignActivation(releaseId, workspaceId, revoked);

      db.createBillingAuditLog({
        workspaceId,
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.systemRole || "admin",
        action: "RELEASE_CAMPAIGN_ADMIN_REVOKED",
        previousStatus: prevStatus,
        newStatus: "revoked",
        reason: cleanReason,
        metadata: {
          releaseId,
          revokedByUserId: user.id,
          revokedByEmail: user.email,
          revokedAt: nowIso,
        },
      });
      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "RELEASE_CAMPAIGN_ADMIN_REVOKED",
        targetType: "release",
        targetId: releaseId,
        targetName: release.title || releaseId,
        details: {
          workspaceId,
          reason: cleanReason,
          previousStatus: prevStatus,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      try {
        db.logActivity(
          workspaceId,
          user.id,
          user.email,
          "RELEASE_CAMPAIGN_ADMIN_REVOKED",
          "release",
          releaseId,
          "Admin revoked release campaign access"
        );
      } catch {
        // Non-fatal
      }

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed; please retry.", code: "PERSISTENCE_WRITE_FAILED" });
      }

      res.json({
        success: true,
        activation: revoked,
        activationAccess: evaluateReleaseCampaignAccess({
          workspaceId,
          release: { ...release, campaignActivation: revoked },
        }),
      });
    }
  );
}
