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
  addBillingInterval,
  getDefaultCanonicalPlan,
  getPlanPrice,
  GRACE_PERIOD_DAYS,
  isPlanValidForIdentity,
  sanitizePlanConfigUpdates,
  type BillingInterval,
  type CanonicalPlanCode,
} from "../domain/membershipBilling";
import {
  buildVerifiedCallbackUrl,
  generatePaymentReference,
  getPaymentProviderStatuses,
  initializeProviderCheckout,
  PaymentProviderError,
  verifyFlutterwaveWebhookSignature,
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

function applyVerifiedPaymentSuccess(params: {
  tx: PaymentTransactionRecord;
  providerReference?: string;
  paidAt?: string;
  customerId?: string;
  subscriptionCode?: string;
  webhookEventId?: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  sourceLabel: string;
}): { tx: PaymentTransactionRecord; subscription: SubscriptionRecord } {
  const nowIso = new Date().toISOString();
  const ws = db.getWorkspaceById(params.tx.workspaceId);
  const existingSub = db.getSubscriptionByWorkspace(params.tx.workspaceId);
  const prevPlan = existingSub?.planCode || (ws ? getDefaultCanonicalPlan(ws.identityType, "free") : "artist_free");
  const prevStatus = existingSub?.status || "inactive";

  const alreadySucceeded = params.tx.status === "succeeded";
  const updatedTx =
    db.updatePaymentTransaction(params.tx.id, {
      status: "succeeded",
      providerReference: params.providerReference || params.tx.providerReference,
      verifiedAt: params.tx.verifiedAt || params.paidAt || nowIso,
      webhookEventId: params.webhookEventId || params.tx.webhookEventId,
      failureReason: undefined,
    }) || params.tx;

  // Idempotent guard: if tx already activated this subscription, avoid double-extending the period
  if (alreadySucceeded && existingSub && existingSub.lastVerifiedTransactionId === params.tx.id && existingSub.status === "active") {
    return { tx: updatedTx, subscription: existingSub };
  }

  const baseDate =
    existingSub?.status === "active" &&
    existingSub.currentPeriodEnd &&
    new Date(existingSub.currentPeriodEnd).getTime() > Date.now()
      ? existingSub.currentPeriodEnd
      : nowIso;
  const periodEnd = addBillingInterval(baseDate, params.tx.billingInterval);

  const subscription = db.upsertWorkspaceSubscription(params.tx.workspaceId, {
    userId: params.tx.userId,
    planCode: params.tx.planCode,
    tier: "pro",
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
    providerSubscriptionCode: params.subscriptionCode || existingSub?.providerSubscriptionCode,
    lastVerifiedTransactionId: updatedTx.id,
    manualOverride: null,
  });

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
      db.addNotification(
        ws.id,
        "Pro Membership Activated",
        `Your ${subscription.planCode.replace("_", " ").toUpperCase()} subscription is active through ${periodEnd.slice(0, 10)}.`,
        "success",
        "membership",
        params.tx.userId
      );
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
  const sub = db.getSubscriptionByWorkspace(params.tx.workspaceId);
  const updatedTx =
    db.updatePaymentTransaction(params.tx.id, {
      status: "refunded",
      failureReason: params.reason,
      webhookEventId: params.webhookEventId || params.tx.webhookEventId,
    }) || params.tx;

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
  return {
    id: tx.id,
    reference: tx.reference,
    workspaceId: tx.workspaceId,
    planCode: tx.planCode,
    billingInterval: tx.billingInterval,
    provider: tx.provider,
    amount: tx.amount,
    currency: tx.currency,
    status: tx.status,
    failureReason: tx.failureReason,
    verifiedAt: tx.verifiedAt,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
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
    if (rawIdentity !== undefined && rawIdentity !== "artist" && rawIdentity !== "brand") {
      return res.status(400).json({ error: "identityType query must be 'artist' or 'brand'" });
    }
    const identityFilter = rawIdentity === "artist" || rawIdentity === "brand" ? rawIdentity : undefined;
    const ps = db.getPlatformSettings();
    const plans = buildMergedPlanCatalog(ps.planConfigs, identityFilter);
    const providers = getPaymentProviderStatuses();
    res.json({
      plans,
      providers,
      pricingNote:
        "Membership powers Creative OS infrastructure, storage, and structured revision allowances. Individual KeedoHub Studio bespoke production deliverables are quoted transparently per brief.",
    });
  });

  // 2. Authenticated Workspace Membership, Entitlements, Usage & Billing History
  apiRouter.get(
    "/workspaces/:workspaceId/membership",
    requireAuth,
    requireWorkspaceAccess,
    (req: Request, res: Response) => {
      const { workspaceId } = req.params;
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });

      const entitlements = db.getWorkspaceEntitlements(workspaceId, true)!;
      const subscription = db.getSubscriptionByWorkspace(workspaceId) || null;
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const ps = db.getPlatformSettings();
      const availablePlans = buildMergedPlanCatalog(ps.planConfigs, ws.identityType);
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
        transactions,
        auditHistory,
        providers: getPaymentProviderStatuses(),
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
      if (!canManageWorkspace(user, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can manage billing" });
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
      if (targetPlan.availability === "coming_soon" || !targetPlan.purchasable) {
        if (targetPlan.tier === "free") {
          return res.status(400).json({ error: "Starter (Free) plans do not require checkout. Use downgrade if switching from Pro." });
        }
        return res.status(400).json({ error: `${targetPlan.label} is not available for self-serve purchase yet.` });
      }
      if (!isPlanValidForIdentity(cleanPlanCode, ws.identityType)) {
        return res.status(403).json({
          error: `Forbidden: '${cleanPlanCode}' cannot be purchased for a ${ws.identityType} workspace.`,
        });
      }
      if (billingInterval !== "monthly" && billingInterval !== "annual") {
        return res.status(400).json({ error: "billingInterval must be 'monthly' or 'annual'" });
      }
      const normalizedCurrency = String(currency).toUpperCase() as BillingCurrency;
      if (normalizedCurrency !== "USD" && normalizedCurrency !== "NGN") {
        return res.status(400).json({ error: "currency must be 'USD' or 'NGN'" });
      }
      if (provider !== "paystack" && provider !== "flutterwave") {
        return res.status(400).json({ error: "provider must be 'paystack' or 'flutterwave'" });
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
            planCode: cleanPlanCode,
            billingInterval,
            subscriptionId: pendingSub.id,
            customerName: user.fullName,
          },
        });

        db.createBillingAuditLog({
          workspaceId,
          subscriptionId: pendingSub.id,
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: "customer",
          action: "CHECKOUT_INITIATED",
          previousPlan: existingSub?.planCode || getDefaultCanonicalPlan(ws.identityType, "free"),
          newPlan: cleanPlanCode,
          previousStatus: existingSub?.status || "inactive",
          newStatus: pendingSub.status,
          reason: `Initiated ${provider} checkout (${normalizedCurrency} ${serverAmount}) for ${cleanPlanCode}.`,
          metadata: { reference, transactionId: tx.id },
        });

        void notificationService.emit({
          workspaceId,
          eventType: "billing.checkout_initiated",
          title: "Membership Checkout Initiated",
          message: `Checkout session created for ${cleanPlanCode.replace("_", " ").toUpperCase()} (${normalizedCurrency} ${serverAmount}) via ${provider.toUpperCase()}.`,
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
          actorRole: "customer",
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
          providers: getPaymentProviderStatuses(),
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

      if (tx.status === "refunded") {
        return res.status(409).json({
          verified: false,
          outcome: "refunded",
          error: "This transaction was refunded and cannot activate entitlements.",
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
        });

        if (verified.outcome === "succeeded") {
          const applied = applyVerifiedPaymentSuccess({
            tx,
            providerReference: verified.providerReference,
            paidAt: verified.paidAt,
            customerId: verified.customerId,
            subscriptionCode: verified.subscriptionCode,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: "customer",
            sourceLabel: "checkout_verify",
          });
          await db.flushPersistence();
          const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
          return res.json({
            verified: true,
            outcome: "succeeded",
            transaction: sanitizeTransactionForCustomer(applied.tx),
            subscription: applied.subscription,
            entitlements,
            message: "Payment verified and Pro membership activated.",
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
          manualOverride: null,
        });
      } else {
        updatedSub = db.upsertWorkspaceSubscription(workspaceId, {
          cancelAtPeriodEnd: true,
          cancelledAt: nowIso,
          cancellationReason: cleanReason,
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
        reason: cleanReason,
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
        dataPreservedNote:
          "All existing projects, releases, Brand DNA, uploaded library files, and Studio deliverables remain preserved.",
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
          sub.tier === "pro"
        ) {
          const restored = db.upsertWorkspaceSubscription(workspaceId, {
            status: "active",
            cancelAtPeriodEnd: false,
            cancelledAt: undefined,
            cancellationReason: undefined,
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
            reason: "Customer resumed subscription before period end.",
          });
          try {
            await db.flushPersistence();
          } catch {
            return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
          }
          return res.json({
            success: true,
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
        sub.tier === "pro" &&
        (sub.status === "active" || sub.status === "grace_period") &&
        Boolean(sub.currentPeriodEnd && new Date(sub.currentPeriodEnd).getTime() > Date.now());

      const updatedSub = db.upsertWorkspaceSubscription(workspaceId, {
        status: "cancelled",
        cancelAtPeriodEnd: hasRemainingPaidWindow,
        cancelledAt: nowIso,
        cancellationReason: cleanReason,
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
        reason: cleanReason,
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
        subscription: updatedSub,
        entitlements: db.getWorkspaceEntitlements(workspaceId, true),
      });
    }
  );

  // 7. Verified Paystack Webhook (HMAC SHA-512 over exact raw request bytes)
  apiRouter.post("/webhooks/paystack", webhookRateLimit, async (req: Request, res: Response) => {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const sigHeader = req.headers["x-paystack-signature"] as string | undefined;
    const verification = verifyPaystackWebhookSignature(rawBody, sigHeader);

    if (!verification.configured) {
      return res.status(503).json({ error: "Paystack webhook verification is not configured on this server." });
    }
    if (!verification.valid) {
      db.recordBillingWebhookEvent({
        provider: "paystack",
        eventId: `rejected_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        eventType: String(req.body?.event || "unknown"),
        reference: req.body?.data?.reference ? String(req.body.data.reference) : undefined,
        signatureVerified: false,
        processingStatus: "rejected",
        rawSummary: "Invalid or missing x-paystack-signature header.",
      });
      return res.status(401).json({ error: "Invalid Paystack webhook signature" });
    }

    const eventType = String(req.body?.event || "unknown");
    const data = req.body?.data || {};
    const reference = data?.reference
      ? String(data.reference)
      : data?.transaction_reference
      ? String(data.transaction_reference)
      : data?.transaction?.reference
      ? String(data.transaction.reference)
      : undefined;
    const rawEventId = data?.id ? `${eventType}:${data.id}` : `${eventType}:${reference || Date.now()}`;

    const duplicate = db.getBillingWebhookEvent("paystack", rawEventId);
    if (duplicate) {
      return res.json({ received: true, duplicate: true, eventId: duplicate.id });
    }

    const webhookEvent = db.recordBillingWebhookEvent({
      provider: "paystack",
      eventId: rawEventId,
      eventType,
      reference,
      signatureVerified: true,
      processingStatus: "processed",
      rawSummary: `${eventType} (${reference || "no-ref"})`,
      processedAt: new Date().toISOString(),
    });

    if (reference) {
      let tx = db.getPaymentTransactionByReference(reference);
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
            const catalogPlan = buildMergedPlanCatalog(db.getPlatformSettings().planConfigs).find(
              (p) => p.plan === (matchedSub.planCode.endsWith("_pro") ? matchedSub.planCode : proPlan)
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
                metadata: {
                  renewal: true,
                  source: "paystack_webhook",
                  subscriptionCode: subCode,
                },
              });
            }
          }
        }
      }

      if (tx) {
        if (eventType === "charge.success") {
          const paidMajor = Number(data?.amount || 0) / 100;
          const paidCurrency = String(data?.currency || tx.currency).toUpperCase();
          if (paidCurrency === tx.currency && paidMajor + 0.001 >= tx.amount) {
            applyVerifiedPaymentSuccess({
              tx,
              providerReference: data?.id ? String(data.id) : undefined,
              paidAt: data?.paid_at ? String(data.paid_at) : undefined,
              customerId: custCode,
              subscriptionCode: subCode,
              webhookEventId: webhookEvent.id,
              actorUserId: "system_webhook",
              actorEmail: "paystack-webhook@keedohub.system",
              actorRole: "system",
              sourceLabel: "paystack_webhook",
            });
          } else {
            applyFailedOrGracePayment({
              tx,
              reason: `Paystack webhook amount/currency mismatch (${paidMajor} ${paidCurrency} vs ${tx.amount} ${tx.currency}).`,
              webhookEventId: webhookEvent.id,
              actorUserId: "system_webhook",
              actorEmail: "paystack-webhook@keedohub.system",
              actorRole: "system",
            });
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
        } else if (eventType === "refund.processed" || eventType === "charge.dispute.create") {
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

    return res.json({ received: true, eventId: webhookEvent.id });
  });

  // 8. Verified Flutterwave Webhook (verif-hash timing-safe equality)
  apiRouter.post("/webhooks/flutterwave", webhookRateLimit, async (req: Request, res: Response) => {
    const verifHash = req.headers["verif-hash"] as string | undefined;
    const verification = verifyFlutterwaveWebhookSignature(verifHash);

    if (!verification.configured) {
      return res.status(503).json({ error: "Flutterwave webhook verification is not configured on this server." });
    }
    if (!verification.valid) {
      db.recordBillingWebhookEvent({
        provider: "flutterwave",
        eventId: `rejected_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        eventType: String(req.body?.event || "unknown"),
        reference: req.body?.data?.tx_ref ? String(req.body.data.tx_ref) : undefined,
        signatureVerified: false,
        processingStatus: "rejected",
        rawSummary: "Invalid or missing verif-hash header.",
      });
      return res.status(401).json({ error: "Invalid Flutterwave webhook signature" });
    }

    const eventType = String(req.body?.event || "unknown");
    const data = req.body?.data || {};
    const reference = data?.tx_ref ? String(data.tx_ref) : undefined;
    const rawEventId = data?.id ? `${eventType}:${data.id}` : `${eventType}:${reference || Date.now()}`;

    const duplicate = db.getBillingWebhookEvent("flutterwave", rawEventId);
    if (duplicate) {
      return res.json({ received: true, duplicate: true, eventId: duplicate.id });
    }

    const webhookEvent = db.recordBillingWebhookEvent({
      provider: "flutterwave",
      eventId: rawEventId,
      eventType,
      reference,
      signatureVerified: true,
      processingStatus: "processed",
      rawSummary: `${eventType} (${reference || "no-ref"})`,
      processedAt: new Date().toISOString(),
    });

    const flwStatus = String(data?.status || "").toLowerCase();
    const flwCustomerId = data?.customer?.id ? String(data.customer.id) : undefined;
    const flwSubCode = data?.payment_plan ? String(data.payment_plan) : undefined;
    const flwMetaWorkspaceId =
      typeof req.body?.meta?.workspaceId === "string"
        ? req.body.meta.workspaceId
        : typeof data?.meta?.workspaceId === "string"
        ? data.meta.workspaceId
        : undefined;

    if (reference) {
      let tx = db.getPaymentTransactionByReference(reference);

      // Cycle 2+ recurring Flutterwave charges generate a new tx_ref.
      if (!tx && (eventType === "charge.completed" || eventType === "charge.failed")) {
        const matchedSub = db.findSubscriptionByProviderHint({
          subscriptionCode: flwSubCode,
          customerId: flwCustomerId,
          workspaceId: flwMetaWorkspaceId,
          provider: "flutterwave",
        });
        if (matchedSub) {
          const ws = db.getWorkspaceById(matchedSub.workspaceId);
          if (ws) {
            const proPlan = getDefaultCanonicalPlan(ws.identityType, "pro");
            const catalogPlan = buildMergedPlanCatalog(db.getPlatformSettings().planConfigs).find(
              (p) => p.plan === (matchedSub.planCode.endsWith("_pro") ? matchedSub.planCode : proPlan)
            );
            const interval: BillingInterval = matchedSub.billingInterval === "annual" ? "annual" : "monthly";
            const currency = (matchedSub.currency || String(data?.currency || "USD").toUpperCase()) as BillingCurrency;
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
                provider: "flutterwave",
                amount: expectedAmount,
                currency,
                status: "pending",
                metadata: {
                  renewal: true,
                  source: "flutterwave_webhook",
                  paymentPlan: flwSubCode,
                },
              });
            }
          }
        }
      }

      if (tx) {
        if (eventType === "charge.completed" && flwStatus === "successful") {
          const paidAmount = Number(data?.amount || 0);
          const paidCurrency = String(data?.currency || tx.currency).toUpperCase();
          if (paidCurrency === tx.currency && paidAmount + 0.001 >= tx.amount) {
            applyVerifiedPaymentSuccess({
              tx,
              providerReference: data?.id ? String(data.id) : undefined,
              paidAt: data?.created_at ? String(data.created_at) : undefined,
              customerId: flwCustomerId,
              subscriptionCode: flwSubCode,
              webhookEventId: webhookEvent.id,
              actorUserId: "system_webhook",
              actorEmail: "flutterwave-webhook@keedohub.system",
              actorRole: "system",
              sourceLabel: "flutterwave_webhook",
            });
          } else {
            applyFailedOrGracePayment({
              tx,
              reason: `Flutterwave webhook amount/currency mismatch (${paidAmount} ${paidCurrency} vs ${tx.amount} ${tx.currency}).`,
              webhookEventId: webhookEvent.id,
              actorUserId: "system_webhook",
              actorEmail: "flutterwave-webhook@keedohub.system",
              actorRole: "system",
            });
          }
        } else if (flwStatus === "failed" || eventType === "charge.failed") {
          applyFailedOrGracePayment({
            tx,
            reason: String(data?.processor_response || `Flutterwave webhook ${eventType}`),
            webhookEventId: webhookEvent.id,
            actorUserId: "system_webhook",
            actorEmail: "flutterwave-webhook@keedohub.system",
            actorRole: "system",
          });
        } else if (eventType === "charge.refunded" || flwStatus === "refunded") {
          applyRefundOrDisputeRevocation({
            tx,
            reason: `Flutterwave ${eventType} processed.`,
            webhookEventId: webhookEvent.id,
            actorUserId: "system_webhook",
            actorEmail: "flutterwave-webhook@keedohub.system",
            actorRole: "system",
          });
        }
      }
    }

    if (eventType === "subscription.cancelled" || flwStatus === "deactivated") {
      const matchedSub = db.findSubscriptionByProviderHint({
        subscriptionCode: flwSubCode,
        customerId: flwCustomerId,
        workspaceId: flwMetaWorkspaceId,
        provider: "flutterwave",
      });
      if (matchedSub) {
        const updated = db.upsertWorkspaceSubscription(matchedSub.workspaceId, {
          status: "cancelled",
          cancelAtPeriodEnd: true,
          cancelledAt: new Date().toISOString(),
          cancellationReason: `Flutterwave webhook ${eventType}`,
        });
        db.createBillingAuditLog({
          workspaceId: matchedSub.workspaceId,
          subscriptionId: updated.id,
          actorUserId: "system_webhook",
          actorEmail: "flutterwave-webhook@keedohub.system",
          actorRole: "system",
          action: "WEBHOOK_SUBSCRIPTION_DISABLED",
          previousPlan: matchedSub.planCode,
          newPlan: updated.planCode,
          previousStatus: matchedSub.status,
          newStatus: "cancelled",
          reason: `Flutterwave webhook ${eventType}`,
        });
      }
    }

    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({ error: "Persistence write failed; retry webhook delivery.", code: "PERSISTENCE_WRITE_FAILED" });
    }

    return res.json({ received: true, eventId: webhookEvent.id });
  });

  // 9. Admin Billing Overview (Read-only for support, admin, super_admin)
  apiRouter.get(
    "/admin/billing/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: Request, res: Response) => {
      const ps = db.getPlatformSettings();
      const catalog = buildMergedPlanCatalog(ps.planConfigs);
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
        catalog,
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
      const { planConfigs } = req.body || {};
      if (!Array.isArray(planConfigs) || planConfigs.length === 0) {
        return res.status(400).json({ error: "planConfigs array is required" });
      }
      const prevConfigs = db.getPlatformSettings().planConfigs || [];
      const sanitized = sanitizePlanConfigUpdates(planConfigs, prevConfigs);
      const ps = db.updatePlatformSettings({ planConfigs: sanitized, updatedBy: user.id });

      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "ADMIN_BILLING_CATALOG_UPDATED",
        targetType: "system",
        targetId: "platform_plan_catalog",
        targetName: "Membership Catalog & Pricing",
        details: { updatedPlans: sanitized.map((p) => p.plan) },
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
      try {
        const verified = await verifyProviderTransaction({
          provider: tx.provider,
          reference: tx.reference,
          providerTransactionId: tx.providerReference,
          expectedAmount: tx.amount,
          expectedCurrency: tx.currency,
          expectedWorkspaceId: tx.workspaceId,
        });

        if (verified.outcome === "succeeded") {
          const applied = applyVerifiedPaymentSuccess({
            tx,
            providerReference: verified.providerReference,
            paidAt: verified.paidAt,
            customerId: verified.customerId,
            subscriptionCode: verified.subscriptionCode,
            actorUserId: user.id,
            actorEmail: user.email,
            actorRole: user.systemRole || "admin",
            sourceLabel: "admin_reconcile",
          });
          await db.flushPersistence();
          return res.json({
            reconciled: true,
            outcome: "succeeded",
            transaction: applied.tx,
            subscription: applied.subscription,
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
      const validActions = new Set(["suspend", "reactivate", "cancel", "revoke_refund", "grant_pro_override", "clear_override"]);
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
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          manualOverride: null,
          tier: hasValidPaidPeriod ? "pro" : "free",
          planCode: hasValidPaidPeriod ? proPlan : freePlan,
          status: hasValidPaidPeriod ? "active" : "expired",
        });
      } else if (action === "grant_pro_override") {
        const validExp =
          typeof expiresAt === "string" && expiresAt.trim() && !Number.isNaN(new Date(expiresAt).getTime())
            ? new Date(expiresAt).toISOString()
            : undefined;
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          planCode: proPlan,
          tier: "pro",
          status: "active",
          provider: sub.provider || "manual",
          manualOverride: {
            tier: "pro",
            planCode: proPlan,
            reason: cleanReason,
            grantedByUserId: user.id,
            grantedByEmail: user.email,
            grantedAt: nowIso,
            ...(validExp ? { expiresAt: validExp } : {}),
          },
        });
      } else {
        // reactivate
        updatedSub = db.upsertWorkspaceSubscription(ws.id, {
          status: "active",
          planCode: sub.tier === "pro" ? proPlan : freePlan,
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
}
