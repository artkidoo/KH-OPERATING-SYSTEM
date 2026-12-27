import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Crown,
  ExternalLink,
  FlaskConical,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { emitMembershipUpdated } from "../hooks/useMembership";
import { api } from "../services/api";
import type {
  BillingCurrency,
  BillingInterval,
  CatalogPlanItem,
  PaymentProviderId,
  WorkspaceMembershipResponse,
} from "../types";
import { MembershipDetailSkeleton } from "./skeletons/ModuleSkeletons";
import { SandboxCheckoutModal } from "./billing/SandboxCheckoutModal";
import { PaymentReceiptModal } from "./billing/PaymentReceiptModal";
import {
  buildReceiptNumber,
  type PaymentReceiptData,
} from "../utils/paymentReceipt";

interface MembershipViewProps {
  onNotify?: (m: string, t?: "success" | "info" | "error") => void;
}

function getMemberDiscountPct(tier?: string | null): number {
  if (tier === "premier") return 50;
  if (tier === "pro") return 25;
  return 0;
}

function applyDiscount(amount: number, discountPct: number, currency: BillingCurrency): number {
  if (discountPct <= 0) return amount;
  const factor = (100 - discountPct) / 100;
  return currency === "NGN"
    ? Math.round(amount * factor)
    : Math.round(amount * factor * 100) / 100;
}

function formatMoney(amount: number, currency: BillingCurrency): string {
  if (amount <= 0) return currency === "NGN" ? "₦0" : "$0";
  if (currency === "NGN") {
    return `₦${Math.round(amount).toLocaleString("en-NG")}`;
  }
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

function computePlanSavings(plan: CatalogPlanItem, currency: BillingCurrency): {
  amount: number;
  pct: number;
} {
  const monthly = currency === "NGN" ? plan.pricing.monthlyNGN : plan.pricing.monthlyUSD;
  const annual = currency === "NGN" ? plan.pricing.annualNGN : plan.pricing.annualUSD;
  const annualized = monthly * 12;
  if (annualized <= 0 || annual >= annualized) return { amount: 0, pct: 0 };
  const amount = Math.round((annualized - annual) * 100) / 100;
  const pct = Math.round((amount / annualized) * 100);
  return { amount, pct };
}

function statusBadgeStyle(status: string): string {
  switch (status) {
    case "active":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "grace_period":
    case "past_due":
    case "pending":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "suspended":
    case "refunded":
    case "expired":
      return "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30";
    default:
      return "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]";
  }
}

function formatPlanTitle(tier?: string, isDemo?: boolean): string {
  if (tier === "premier") return isDemo ? "Artist Premier (Demo)" : "Artist Premier";
  if (tier === "pro") return isDemo ? "Artist Pro (Demo)" : "Artist Pro";
  return "Starter";
}

function formatStatusLabel(status?: string): string {
  switch (status) {
    case "active":
      return "Active";
    case "grace_period":
      return "Grace period";
    case "past_due":
      return "Past due";
    case "pending":
      return "Pending";
    case "cancelled":
      return "Cancelled";
    case "expired":
      return "Expired";
    case "suspended":
      return "Paused";
    case "refunded":
      return "Refunded";
    default:
      return "Free access";
  }
}

export function MembershipView({ onNotify }: MembershipViewProps) {
  const { user, activeWorkspace, refreshUserData } = useAuth();
  const { fetchWorkspaceData } = useWorkspace();
  const workspaceId = activeWorkspace?.id;

  const syncAfterBillingChange = useCallback(async () => {
    await Promise.all([refreshUserData(), fetchWorkspaceData()]);
    emitMembershipUpdated();
  }, [refreshUserData, fetchWorkspaceData]);

  const [data, setData] = useState<WorkspaceMembershipResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [currency, setCurrency] = useState<BillingCurrency>("USD");
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderId>("paystack");

  // Quiet bottom drawer state
  const [openHistory, setOpenHistory] = useState(false);
  const [showRefLookup, setShowRefLookup] = useState(false);
  const disclosureInitializedRef = React.useRef(false);

  // Checkout & Lifecycle modals
  const [checkoutPlan, setCheckoutPlan] = useState<CatalogPlanItem | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pendingCheckoutRef, setPendingCheckoutRef] = useState<string | null>(null);
  const [pendingAuthUrl, setPendingAuthUrl] = useState<string | null>(null);
  const autoUpgradeHandledRef = React.useRef(false);

  const [verifyRefInput, setVerifyRefInput] = useState("");
  const [verifying, setVerifying] = useState(false);

  const [showCancelModal, setShowCancelModal] = useState<"downgrade" | "cancel" | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [immediateDowngrade, setImmediateDowngrade] = useState(false);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [demoSwitching, setDemoSwitching] = useState(false);
  const [sandboxSession, setSandboxSession] = useState<{
    reference: string;
    provider: PaymentProviderId;
    amount: number;
    currency: BillingCurrency;
    planName: string;
    billingInterval: BillingInterval;
  } | null>(null);
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceiptData | null>(null);

  const buildReceiptFromTx = useCallback(
    (tx: any, overrideStatus?: PaymentReceiptData["status"], failureReason?: string): PaymentReceiptData => {
      const isRelease = tx?.purchaseType === "release_activation";
      const issuedAt = tx?.verifiedAt || tx?.updatedAt || tx?.createdAt || new Date().toISOString();
      const title = isRelease
        ? `Release Campaign Kit (${String(tx?.activationPackageKey || "single").replace("_", " ").toUpperCase()})`
        : `${String(tx?.planCode || "artist_pro").replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())} Membership`;
      return {
        receiptNumber: buildReceiptNumber(tx?.reference || "TX", issuedAt),
        reference: String(tx?.reference || ""),
        status: overrideStatus || tx?.status || "pending",
        isSandbox: Boolean(tx?.isSandbox),
        provider: "paystack" as PaymentProviderId,
        title,
        description: isRelease
          ? "One-Time Release Campaign Kit Activation"
          : "KeedoHub Artist Membership",
        billingCycleLabel: isRelease
          ? "One-time activation"
          : tx?.billingInterval === "annual"
          ? "Annual billing"
          : "Monthly billing",
        amount: Number(tx?.amount || 0),
        currency: (tx?.currency === "NGN" ? "NGN" : "USD") as BillingCurrency,
        issuedAt,
        customerName: user?.fullName || data?.workspace?.name || activeWorkspace?.name,
        customerEmail: user?.email,
        workspaceName: data?.workspace?.name || activeWorkspace?.name,
        failureReason: failureReason || tx?.failureReason,
        footnote: isRelease
          ? "DSP distribution is separate and not included in release campaign activation."
          : tx?.isSandbox
          ? "Sandbox test receipt for preview only. No card was billed and no real charge occurred."
          : "KeedoHub · Keep this receipt for your records.",
      };
    },
    [user?.fullName, user?.email, data?.workspace?.name, activeWorkspace?.name]
  );

  const loadMembership = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.billing.getWorkspaceMembership(workspaceId);
      setData(res);
      const preferredCur = activeWorkspace?.settings?.defaultCurrency === "NGN" ? "NGN" : "USD";
      setCurrency((prev) => prev || preferredCur);

      if (!disclosureInitializedRef.current) {
        disclosureInitializedRef.current = true;
        const hasPendingTx = (res.transactions || []).some((t) => t.status === "pending");
        const needsVerify =
          Boolean(res.entitlements?.inGracePeriod) ||
          res.entitlements?.subscriptionStatus === "past_due" ||
          hasPendingTx;
        if (needsVerify) {
          setOpenHistory(true);
          setShowRefLookup(true);
        }
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load membership and billing details.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, activeWorkspace?.settings?.defaultCurrency]);

  useEffect(() => {
    loadMembership();
  }, [loadMembership]);

  // Auto-open Pro or Premier checkout modal if arriving with ?upgrade=pro|premier
  useEffect(() => {
    if (!data || autoUpgradeHandledRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const upgradeParam = params.get("upgrade") || params.get("checkout");
    if (upgradeParam === "pro" || upgradeParam === "premier") {
      autoUpgradeHandledRef.current = true;
      const targetPlan = (data.availablePlans || []).find(
        (p) => p.availability === "active" && p.purchasable && p.tier === upgradeParam
      );
      if (targetPlan && data.entitlements?.effectiveTier !== upgradeParam && !data.isDemo) {
        setCheckoutPlan(targetPlan);
      }
      params.delete("upgrade");
      params.delete("checkout");
      const nextSearch = params.toString();
      const targetPath = window.location.pathname === "/workspace" ? "/membership" : window.location.pathname;
      window.history.replaceState({}, "", nextSearch ? `${targetPath}?${nextSearch}` : targetPath);
    }
  }, [data]);

  // Handle verified redirect callback query (?billingCallback=1&reference=...)
  useEffect(() => {
    if (!workspaceId) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("billingCallback") === "1") {
      const ref = params.get("reference") || params.get("trxref") || params.get("tx_ref") || "";
      const txId = params.get("transaction_id") || undefined;
      if (ref) {
        setVerifyRefInput(ref);
        setOpenHistory(true);
        setShowRefLookup(true);
        setVerifying(true);
        api.billing
          .verifyPayment(workspaceId, { reference: ref, providerTransactionId: txId })
          .then(async (res) => {
            if (res.verified) {
              if (res.transaction) {
                setActiveReceipt(buildReceiptFromTx(res.transaction, "succeeded"));
              }
              onNotify?.(res.message || "Payment verified and membership activated.", "success");
              await syncAfterBillingChange();
            } else {
              if (res.transaction) {
                setActiveReceipt(buildReceiptFromTx(res.transaction, res.outcome));
              }
              onNotify?.(res.message || "Payment awaiting settlement confirmation.", "info");
            }
            await loadMembership();
          })
          .catch((err: any) => {
            onNotify?.(err?.message || "Payment verification failed. Check reference below.", "error");
          })
          .finally(() => {
            setVerifying(false);
            const cleanPath = window.location.pathname === "/workspace" ? "/membership" : window.location.pathname;
            window.history.replaceState({}, "", cleanPath);
          });
      }
    }
  }, [workspaceId, loadMembership, onNotify, syncAfterBillingChange, buildReceiptFromTx]);

  const entitlements = data?.entitlements;
  const usage = data?.usage;
  const subscription = data?.subscription;
  const providers = data?.providers || [];
  const transactions = data?.transactions || [];

  const isDemo = Boolean(data?.isDemo);
  const sandboxAvailable = Boolean(data?.sandboxPaymentsAvailable);
  const releaseActivationPackages = data?.releaseActivationPackages || [];
  const effectiveTier = entitlements?.effectiveTier || "free";
  const currentDiscountPct = getMemberDiscountPct(effectiveTier);

  const activeCatalogPlans = useMemo(
    () => (data?.availablePlans || []).filter((p) => p.availability === "active" && p.purchasable),
    [data?.availablePlans]
  );

  const hasPendingTransaction = useMemo(
    () => transactions.some((t) => t.status === "pending"),
    [transactions]
  );

  const selectedProviderMeta = useMemo(
    () => providers.find((p) => p.provider === selectedProvider),
    [providers, selectedProvider]
  );

  const handleSwitchDemoTier = async (nextTier: "pro" | "premier") => {
    if (!isDemo || demoSwitching) return;
    setDemoSwitching(true);
    try {
      await api.auth.switchDemoTier(nextTier);
      onNotify?.(
        `Demo workspace switched to ${nextTier === "premier" ? "Artist Premier" : "Artist Pro"} preview.`,
        "success"
      );
      await syncAfterBillingChange();
      await loadMembership();
    } catch (err: any) {
      onNotify?.(err?.message || "Unable to switch demo tier.", "error");
    } finally {
      setDemoSwitching(false);
    }
  };

  const handleStartCheckout = async () => {
    if (!workspaceId || !checkoutPlan) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const res = await api.billing.startCheckout(workspaceId, {
        planCode: checkoutPlan.plan,
        billingInterval,
        currency,
        provider: selectedProvider,
      });
      setPendingCheckoutRef(res.reference);
      setPendingAuthUrl(res.authorizationUrl);
      setVerifyRefInput(res.reference);
      setOpenHistory(true);
      setShowRefLookup(true);
      onNotify?.(`Checkout created (${res.reference}). Complete payment with ${selectedProvider}.`, "info");
      await loadMembership();
    } catch (err: any) {
      const msg = err?.message || "Unable to initiate payment checkout.";
      setCheckoutError(msg);
      onNotify?.(msg, "error");
      await loadMembership();
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleStartSandboxCheckout = async (planOverride?: CatalogPlanItem) => {
    const targetPlan = planOverride || checkoutPlan;
    if (!workspaceId || !targetPlan) return;
    setSandboxLoading(true);
    setCheckoutError(null);
    try {
      const res = await api.billing.startSandboxCheckout(workspaceId, {
        planCode: targetPlan.plan,
        billingInterval,
        currency,
        provider: selectedProvider,
      });
      setCheckoutPlan(null);
      setSandboxSession({
        reference: res.reference,
        provider: res.provider,
        amount: res.amount,
        currency: res.currency,
        planName: res.planName,
        billingInterval: res.billingInterval,
      });
      onNotify?.(`Sandbox test checkout ready (${res.reference}). No real charge.`, "info");
    } catch (err: any) {
      const msg = err?.message || "Unable to start sandbox test checkout.";
      setCheckoutError(msg);
      onNotify?.(msg, "error");
    } finally {
      setSandboxLoading(false);
    }
  };

  const handleVerifyReference = async (e?: React.FormEvent, explicitRef?: string) => {
    e?.preventDefault();
    if (!workspaceId) return;
    const refToCheck = (explicitRef || verifyRefInput).trim();
    setVerifying(true);
    try {
      const res = await api.billing.verifyPayment(workspaceId, {
        reference: refToCheck || undefined,
      });
      if (res.verified) {
        if (res.transaction) {
          setActiveReceipt(buildReceiptFromTx(res.transaction, "succeeded"));
        }
        onNotify?.(res.message || "Payment verified and membership activated.", "success");
        setCheckoutPlan(null);
        setPendingCheckoutRef(null);
        setPendingAuthUrl(null);
        await syncAfterBillingChange();
      } else {
        if (res.transaction) {
          setActiveReceipt(buildReceiptFromTx(res.transaction, res.outcome));
        }
        onNotify?.(res.message || "Payment is still pending confirmation.", "info");
      }
      await loadMembership();
    } catch (err: any) {
      onNotify?.(err?.message || "Transaction verification failed.", "error");
      await loadMembership();
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmCancelOrDowngrade = async () => {
    if (!workspaceId || !showCancelModal) return;
    setLifecycleBusy(true);
    try {
      if (showCancelModal === "downgrade") {
        const res = await api.billing.downgrade(workspaceId, {
          confirm: true,
          immediate: immediateDowngrade,
          reason: cancelReason || undefined,
        });
        onNotify?.(res.dataPreservedNote, "success");
      } else {
        await api.billing.cancel(workspaceId, {
          confirm: true,
          reason: cancelReason || undefined,
        });
        onNotify?.("Subscription renewal updated.", "success");
      }
      setShowCancelModal(null);
      setCancelReason("");
      setImmediateDowngrade(false);
      await syncAfterBillingChange();
      await loadMembership();
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to update subscription status.", "error");
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleResumeSubscription = async () => {
    if (!workspaceId) return;
    setLifecycleBusy(true);
    try {
      const res = await api.billing.cancel(workspaceId, { resume: true });
      const msg =
        (res as any)?.subscription?.renewalMode === "auto_renew"
          ? "Auto-renewal resumed."
          : "Subscription period resumed.";
      onNotify?.(msg, "success");
      await syncAfterBillingChange();
      await loadMembership();
    } catch (err: any) {
      onNotify?.(err?.message || "Unable to resume subscription.", "error");
    } finally {
      setLifecycleBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="workspace-page">
        <MembershipDetailSkeleton />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="workspace-page">
        <div className="bento-card p-6 border-red-500/30 space-y-3">
          <div className="flex items-center gap-2 text-red-500 font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>Unable to load Membership details</span>
          </div>
          <p className="text-xs text-[var(--bento-muted)]">{error}</p>
          <button
            type="button"
            onClick={loadMembership}
            className="px-4 py-2 rounded-xl bg-theme-accent text-xs font-bold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const contentStudioLimit =
    effectiveTier === "premier" ? 100 : effectiveTier === "pro" ? 25 : 0;

  return (
    <div className="workspace-page space-y-5">
      {/* 1. CURRENT PLAN HERO */}
      <section className="bento-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center shrink-0 mt-0.5">
              <Crown className="w-4 h-4 text-amber-500" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-semibold">
                Membership &amp; Billing
              </p>
              <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                <h1 className="text-xl md:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
                  {formatPlanTitle(effectiveTier, isDemo)}
                </h1>
                {entitlements && (
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wider ${statusBadgeStyle(
                      entitlements.subscriptionStatus
                    )}`}
                  >
                    {formatStatusLabel(entitlements.subscriptionStatus)}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                {effectiveTier === "premier"
                  ? "Your full artist & team workspace with priority Creative Dept turnaround and 50% off every Release Campaign Kit."
                  : effectiveTier === "pro"
                  ? "Your everyday artist workspace with Content Studio, unlimited curator pitches, Fan CRM, and 25% off every Release Campaign Kit."
                  : "Set up your Artist DNA and plan releases for free. Upgrade anytime for Content Studio, unlimited pitches, and member discounts on every release launch."}
              </p>
              {subscription?.manualOverride && (
                <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                  Special access active
                  {subscription.manualOverride.expiresAt
                    ? ` until ${subscription.manualOverride.expiresAt.slice(0, 10)}`
                    : ""}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isDemo &&
              (effectiveTier === "pro" || effectiveTier === "premier") &&
              !entitlements?.cancelAtPeriodEnd && (
                <button
                  type="button"
                  onClick={() => setShowCancelModal("cancel")}
                  className="px-3 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] hover:text-red-500 hover:border-red-500/40 cursor-pointer transition-colors"
                >
                  Cancel Renewal
                </button>
              )}
            <button
              type="button"
              onClick={loadMembership}
              className="p-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer transition-colors"
              aria-label="Refresh billing state"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Demo Preview Switcher */}
        {isDemo && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-[var(--bento-text)] font-semibold">
                Demo Preview — Switch between Pro and Premier freely. No real charges occur here.
              </span>
            </div>
            <div className="inline-flex rounded-xl border border-amber-500/30 bg-[var(--bento-bg)] p-1 text-xs">
              {(["pro", "premier"] as const).map((t) => {
                const active = effectiveTier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={demoSwitching || active}
                    onClick={() => void handleSwitchDemoTier(t)}
                    className={`px-3 py-1 rounded-lg font-bold capitalize transition-colors cursor-pointer disabled:cursor-default ${
                      active
                        ? "bg-amber-500 text-black"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {demoSwitching && !active ? "Switching..." : `Preview ${t}`}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Grace Period / Past Due Alert */}
        {entitlements && (entitlements.inGracePeriod || entitlements.subscriptionStatus === "past_due") && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--bento-text)]">Payment Action Needed</p>
                <p className="text-[var(--bento-muted)] mt-0.5">{entitlements.renewalSummary}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleVerifyReference()}
              disabled={verifying}
              className="px-3.5 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {verifying ? "Checking..." : "Re-Verify Payment"}
            </button>
          </div>
        )}

        {/* Cancellation Scheduled Alert */}
        {entitlements?.cancelAtPeriodEnd && entitlements.hasPaidEntitlement && (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <CalendarClock className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--bento-text)]">Renewal paused at period end</p>
                <p className="text-[var(--bento-muted)] mt-0.5">
                  {entitlements.renewalSummary} All releases, Artist DNA, and delivered work stay safe.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResumeSubscription}
              disabled={lifecycleBusy}
              className="px-3.5 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Resume {effectiveTier === "premier" ? "Premier" : "Pro"}
            </button>
          </div>
        )}

        {/* Clean 3-Stat Real Value Strip (NO storage GB, NO fake quotas) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] pt-4 border-t border-[var(--bento-border)]">
          <div className="py-2.5 sm:pr-5 space-y-0.5">
            <p className="text-[11px] font-semibold text-[var(--bento-muted)]">Content Studio</p>
            <p className="text-base font-bold text-[var(--bento-text)] tabular-nums">
              {contentStudioLimit > 0 ? `${contentStudioLimit} creations / mo` : "Locked on Starter"}
            </p>
            <p className="text-[11px] text-[var(--bento-subtle)]">
              {contentStudioLimit > 0 ? "Saved visuals & captions each month" : "25/mo on Pro · 100/mo on Premier"}
            </p>
          </div>

          <div className="py-2.5 sm:px-5 space-y-0.5">
            <p className="text-[11px] font-semibold text-[var(--bento-muted)]">Release Kit Pricing</p>
            <p className="text-base font-bold text-[var(--bento-text)] tabular-nums">
              {currentDiscountPct > 0 ? `${currentDiscountPct}% member discount` : "Standard rate"}
            </p>
            <p className="text-[11px] text-[var(--bento-subtle)]">
              {currentDiscountPct > 0
                ? "Applied automatically at release checkout"
                : "Save 25% on Pro · 50% on Premier"}
            </p>
          </div>

          <div className="py-2.5 sm:pl-5 space-y-0.5">
            <p className="text-[11px] font-semibold text-[var(--bento-muted)]">Creative Dept Briefs</p>
            <p className="text-base font-bold text-[var(--bento-text)] tabular-nums">
              {usage?.requestsUsedThisCycle || 0} / {entitlements?.limits.productionRequests || 3} used
            </p>
            <p className="text-[11px] text-[var(--bento-subtle)] tabular-nums">
              {entitlements?.limits.revisions || 2} revision rounds per brief
            </p>
          </div>
        </div>
      </section>

      {/* 2. OUTCOME-BASED PLAN COMPARISON */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)] tracking-tight">
              Choose your plan
            </h2>
            <p className="text-xs text-[var(--bento-muted)] mt-0.5">
              Membership runs your daily career tools and unlocks automatic discounts whenever you drop a release.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-1 text-xs">
              {(["monthly", "annual"] as BillingInterval[]).map((interval) => (
                <button
                  key={interval}
                  type="button"
                  onClick={() => setBillingInterval(interval)}
                  className={`px-3 py-1 rounded-lg font-semibold capitalize transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    billingInterval === interval
                      ? "bg-theme-accent text-white shadow-sm"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <span>{interval}</span>
                  {interval === "annual" && (
                    <span className="text-[10px] font-bold opacity-90">-17%</span>
                  )}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-1 text-xs">
              {(["USD", "NGN"] as BillingCurrency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    currency === cur
                      ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeCatalogPlans.map((planItem) => {
            const isCurrent = entitlements?.effectivePlanCode === planItem.plan;
            const isPremier = planItem.tier === "premier";
            const discountPct = getMemberDiscountPct(planItem.tier);
            const price =
              currency === "NGN"
                ? billingInterval === "annual"
                  ? planItem.pricing.annualNGN
                  : planItem.pricing.monthlyNGN
                : billingInterval === "annual"
                ? planItem.pricing.annualUSD
                : planItem.pricing.monthlyUSD;
            const savings = computePlanSavings(planItem, currency);
            const outcomes = isPremier
              ? [
                  "Everything in Artist Pro, plus:",
                  "Expanded Content Studio (100 creations / month)",
                  "30 Creative Dept briefs / month · 8 revision rounds",
                  "Priority Creative Dept turnaround & team sharing",
                  "50% off every Single, 2-Track, EP & Album Release Kit",
                ]
              : [
                  "Artist Content Studio (25 creations / month)",
                  "Unlimited playlist & curator submissions",
                  "Fan CRM with segment exports & campaign link tracking",
                  "Pro EPK, press kits & release planning workspace",
                  "10 Creative Dept briefs / month · 5 revision rounds",
                  "25% off every Single, 2-Track, EP & Album Release Kit",
                ];

            return (
              <div
                key={planItem.plan}
                className={`bento-card p-5 sm:p-6 flex flex-col justify-between gap-5 ${
                  isCurrent
                    ? "ring-1 ring-[var(--accent-color)] border-[var(--accent-color)]"
                    : isPremier
                    ? "border-amber-500/40"
                    : ""
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
                        {isPremier ? "Active Drops & Teams" : "Everyday Artist OS"}
                      </p>
                      <h3 className="text-xl font-bold text-[var(--bento-text)] tracking-tight mt-0.5">
                        {planItem.name}
                      </h3>
                    </div>
                    {isCurrent && (
                      <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold uppercase">
                        {isDemo ? "Previewing" : "Current"}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {planItem.audienceDescription}
                  </p>

                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-3xl font-bold text-[var(--bento-text)] tabular-nums tracking-tight">
                      {formatMoney(price, currency)}
                    </span>
                    <span className="text-xs text-[var(--bento-muted)]">
                      / {billingInterval === "annual" ? "year" : "month"}
                    </span>
                    {billingInterval === "annual" && savings.amount > 0 && (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        Save {formatMoney(savings.amount, currency)}
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-2.5 flex items-center gap-2 text-xs">
                    <Tag className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="font-semibold text-[var(--bento-text)]">
                      Includes {discountPct}% off every Release Campaign Kit
                    </span>
                  </div>

                  <ul className="space-y-2.5 pt-1">
                    {outcomes.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-xs text-[var(--bento-text)]">
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-4 border-t border-[var(--bento-border)]">
                  {isDemo ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={demoSwitching || isCurrent}
                        onClick={() => void handleSwitchDemoTier(planItem.tier as "pro" | "premier")}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                          isCurrent
                            ? "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                            : "bg-amber-500 text-black hover:brightness-105"
                        }`}
                      >
                        <span>
                          {isCurrent
                            ? `Previewing ${planItem.name}`
                            : `Switch Demo to ${planItem.name}`}
                        </span>
                      </button>
                      {sandboxAvailable && (
                        <button
                          type="button"
                          disabled={sandboxLoading}
                          onClick={() => {
                            setCheckoutPlan(planItem);
                            setCheckoutError(null);
                            setPendingCheckoutRef(null);
                            setPendingAuthUrl(null);
                          }}
                          className="w-full py-2 px-4 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-bold text-amber-500 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FlaskConical className="w-3.5 h-3.5" />
                          <span>Try Test Payment</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutPlan(planItem);
                        setCheckoutError(null);
                        setPendingCheckoutRef(null);
                        setPendingAuthUrl(null);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110"
                    >
                      <span>
                        {isCurrent
                          ? `Renew ${planItem.name}`
                          : effectiveTier === "premier" && planItem.tier === "pro"
                          ? `Switch to ${planItem.name}`
                          : `Choose ${planItem.name}`}
                      </span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  )}
                  <p className="text-[11px] text-[var(--bento-subtle)] text-center">
                    Cancel anytime. Your releases, Artist DNA, and delivered work are always preserved.
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Pay-Per-Release Campaign Kit Pricing Table */}
        {releaseActivationPackages.length > 0 && (
          <div className="bento-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  Pay-Per-Release Campaign Kits
                </h3>
                <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                  Planning releases is free. Only pay when you activate a rollout kit — members automatically save 25% (Pro) or 50% (Premier).
                </p>
              </div>
              <span className="text-[11px] text-[var(--bento-subtle)]">
                One-time fee per release · DSP distribution separate
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {releaseActivationPackages.map((pkgItem) => {
                const listFee = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
                const yourFee = applyDiscount(listFee, currentDiscountPct, currency);
                const proFee = applyDiscount(listFee, 25, currency);
                const premierFee = applyDiscount(listFee, 50, currency);
                return (
                  <div
                    key={pkgItem.key}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 p-3.5 space-y-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-[var(--bento-text)]">{pkgItem.label}</p>
                      <p className="text-[11px] text-[var(--bento-muted)]">{pkgItem.trackRangeLabel}</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-[var(--bento-text)] tabular-nums tracking-tight">
                        {pkgItem.isFromPrice ? "From " : ""}
                        {formatMoney(yourFee, currency)}
                      </p>
                      {currentDiscountPct > 0 ? (
                        <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          <span className="line-through text-[var(--bento-subtle)] mr-1.5">
                            {formatMoney(listFee, currency)}
                          </span>
                          Your {currentDiscountPct}% member price
                        </p>
                      ) : (
                        <p className="text-[10px] text-[var(--bento-muted)] tabular-nums">
                          Pro {formatMoney(proFee, currency)} · Premier {formatMoney(premierFee, currency)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. QUIET PAYMENT HISTORY & RECEIPTS DRAWER */}
      <section className="bento-card overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenHistory((prev) => !prev)}
          className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
          aria-expanded={openHistory}
        >
          <div className="flex items-center gap-2.5">
            <Receipt className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-[var(--bento-text)] tabular-nums">
                Payment History &amp; Receipts ({transactions.length})
              </h2>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Download receipts for memberships and release activations
              </p>
            </div>
          </div>
          {openHistory ? (
            <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          )}
        </button>

        {openHistory && (
          <div className="border-t border-[var(--bento-border)] p-5 space-y-4">
            {transactions.length === 0 ? (
              <p className="text-xs text-[var(--bento-muted)] text-center py-4">
                No payments yet. Receipts will appear here after your first membership or release kit checkout.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--bento-border)] text-[10px] uppercase text-[var(--bento-muted)]">
                      <th className="py-2 pr-3">Reference</th>
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bento-border)]">
                    {transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--bento-text)]">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{tx.reference}</span>
                            {(tx.isSandbox || tx.isTestTransaction || tx.paymentMode === "test") && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-bold text-amber-500">
                                TEST
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--bento-text)] capitalize">
                          {(tx as any).purchaseType === "release_activation"
                            ? `Release Kit (${String((tx as any).activationPackageKey || "single").replace("_", " ")})`
                            : `${tx.planCode.replace("_", " ")} (${tx.billingInterval})`}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold tabular-nums text-[var(--bento-text)]">
                          {formatMoney(tx.amount, tx.currency)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${statusBadgeStyle(
                              tx.status === "succeeded" ? "active" : tx.status === "pending" ? "pending" : "refunded"
                            )}`}
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center justify-end gap-2.5">
                            {tx.status === "pending" && (
                              <button
                                type="button"
                                onClick={() => handleVerifyReference(undefined, tx.reference)}
                                disabled={verifying}
                                className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setActiveReceipt(buildReceiptFromTx(tx))}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>Receipt</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Quiet payment reference lookup only when needed or toggled */}
            {hasPendingTransaction || showRefLookup ? (
              <form
                onSubmit={(e) => handleVerifyReference(e)}
                className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-[var(--bento-border)]"
              >
                <input
                  type="text"
                  value={verifyRefInput}
                  onChange={(e) => setVerifyRefInput(e.target.value)}
                  placeholder="Enter payment reference to verify (e.g. ref_kdh_...)"
                  className="flex-1 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] font-mono focus:outline-none focus:border-[var(--accent-color)]"
                />
                <button
                  type="submit"
                  disabled={verifying}
                  className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {verifying ? "Checking..." : "Verify Payment"}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowRefLookup(true)}
                className="text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Missing a recent payment? Verify by reference
              </button>
            )}
          </div>
        )}
      </section>

      {/* Checkout Modal */}
      {checkoutPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => !checkoutLoading && setCheckoutPlan(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 space-y-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[var(--bento-text)] tracking-tight">
                  {checkoutPlan.name}
                </h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  Secure checkout verified directly with your payment provider.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[var(--bento-text)] capitalize">
                  {billingInterval} · {currency}
                </p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Content Studio, unlimited pitches &amp; {getMemberDiscountPct(checkoutPlan.tier)}% off release kits
                </p>
              </div>
              <p className="text-xl font-bold text-[var(--bento-text)] tabular-nums tracking-tight shrink-0">
                {formatMoney(
                  currency === "NGN"
                    ? billingInterval === "annual"
                      ? checkoutPlan.pricing.annualNGN
                      : checkoutPlan.pricing.monthlyNGN
                    : billingInterval === "annual"
                    ? checkoutPlan.pricing.annualUSD
                    : checkoutPlan.pricing.monthlyUSD,
                  currency
                )}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--bento-text)]">Payment Method</p>
              <div className="grid grid-cols-2 gap-2.5">
                {providers.map((p) => (
                  <button
                    key={p.provider}
                    type="button"
                    onClick={() => setSelectedProvider(p.provider)}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      selectedProvider === p.provider
                        ? "border-[var(--accent-color)] bg-[var(--bento-card)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-elevated)]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--bento-text)]">{p.label}</span>
                      <CreditCard className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                    </div>
                    <p className="text-[10px] mt-1 text-[var(--bento-muted)]">
                      {p.configured ? (p.mode === "test" ? "Test mode" : "Available") : "Temporarily unavailable"}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {selectedProviderMeta && selectedProviderMeta.configured && selectedProviderMeta.mode === "test" && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1 flex-1">
                  <p className="font-bold">{selectedProviderMeta.label} Test Mode</p>
                  <p className="text-[11px]">
                    Uses test cards only — no real funds are charged.
                  </p>
                </div>
              </div>
            )}

            {selectedProviderMeta && !selectedProviderMeta.configured && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1 flex-1">
                  <p className="font-bold">{selectedProviderMeta.label} is temporarily unavailable</p>
                  {sandboxAvailable && !data?.paystackRestrictedToTestAccounts && (
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      You can preview the full checkout flow using Test Payment below (no charge).
                    </p>
                  )}
                </div>
              </div>
            )}

            {checkoutError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                {checkoutError}
              </div>
            )}

            {pendingAuthUrl && pendingCheckoutRef && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Checkout Ready ({pendingCheckoutRef})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={pendingAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    <span>Proceed to {selectedProvider}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleVerifyReference(undefined, pendingCheckoutRef)}
                    disabled={verifying}
                    className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                  >
                    {verifying ? "Checking..." : "I Paid — Verify"}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="px-4 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Close
              </button>
              {sandboxAvailable && (isDemo || !selectedProviderMeta?.configured) && (
                <button
                  type="button"
                  onClick={() => void handleStartSandboxCheckout()}
                  disabled={sandboxLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{sandboxLoading ? "Opening..." : "Test Payment"}</span>
                </button>
              )}
              {!isDemo && selectedProviderMeta?.configured && (
                <button
                  type="button"
                  onClick={handleStartCheckout}
                  disabled={checkoutLoading}
                  className="px-5 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {checkoutLoading ? "Initializing..." : `Pay with ${selectedProvider}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {sandboxSession && workspaceId && (
        <SandboxCheckoutModal
          open={Boolean(sandboxSession)}
          onClose={() => setSandboxSession(null)}
          provider={sandboxSession.provider}
          reference={sandboxSession.reference}
          itemTitle={sandboxSession.planName}
          itemSubtitle={`KeedoHub Membership · ${sandboxSession.billingInterval}`}
          billingCycleLabel={sandboxSession.billingInterval === "annual" ? "Annual billing" : "Monthly billing"}
          amount={sandboxSession.amount}
          currency={sandboxSession.currency}
          customerName={user?.fullName || data?.workspace?.name}
          customerEmail={user?.email}
          workspaceName={data?.workspace?.name}
          continueLabel="Continue to Membership"
          onComplete={async (outcome) => {
            const res = await api.billing.completeSandboxPayment(workspaceId, {
              reference: sandboxSession.reference,
              outcome,
            });
            return {
              verified: Boolean(res.verified),
              message: res.message,
              error: res.error,
            };
          }}
          onSucceeded={async () => {
            onNotify?.(`Test payment approved — ${sandboxSession.planName} activated!`, "success");
            await syncAfterBillingChange();
            await loadMembership();
          }}
        />
      )}

      <PaymentReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
        primaryCtaLabel="Done"
      />

      {/* Cancel / Downgrade Confirmation Modal */}
      {showCancelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => !lifecycleBusy && setShowCancelModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 space-y-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[var(--bento-text)] tracking-tight">
              {showCancelModal === "downgrade" ? "Switch to Starter" : "Cancel Subscription Renewal"}
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Your releases, Artist DNA, saved content, and delivered work are never deleted. Your{" "}
              {effectiveTier === "premier" ? "Premier" : "Pro"} benefits stay active through the end of your current period unless you switch immediately.
            </p>

            {showCancelModal === "downgrade" && (
              <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={immediateDowngrade}
                  onChange={(e) => setImmediateDowngrade(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-color)]"
                />
                <span>Switch immediately instead of waiting for period end</span>
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                Optional reason
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Pausing between releases"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(null)}
                className="px-4 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Keep Current Plan
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelOrDowngrade}
                disabled={lifecycleBusy}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {lifecycleBusy ? "Updating..." : "Confirm Change"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MembershipView;
