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
  HardDrive,
  Info,
  Layers,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
  MembershipDiscoverySummary,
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

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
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
    case "cancelled":
      return "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]";
    default:
      return "bg-[var(--bento-elevated)] text-[var(--bento-text)] border-[var(--bento-border)]";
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
  const [discovery, setDiscovery] = useState<MembershipDiscoverySummary | null>(null);
  const [evergreenCatalog, setEvergreenCatalog] = useState<{
    engineApproved: boolean;
    products: Array<{
      id: string;
      title: string;
      tierAccess: "free" | "pro";
      accessState?: "locked_admin_approval" | "upgrade_required" | "available";
      accessReason?: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [currency, setCurrency] = useState<BillingCurrency>("USD");
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderId>("paystack");

  // Collapsible disclosure sections
  const [openBenefits, setOpenBenefits] = useState(false);
  const [openPlans, setOpenPlans] = useState(true);
  const [openVerification, setOpenVerification] = useState(false);
  const [openHistory, setOpenHistory] = useState(false);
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
          ? "Per-Release Campaign Kit Activation"
          : "KeedoHub Artist Workspace Membership",
        billingCycleLabel: isRelease
          ? "One-time release activation"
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
          : "KeedoHub Artist Career Operating Platform · Keep this receipt for your records.",
      };
    },
    [user?.fullName, user?.email, data?.workspace?.name, activeWorkspace?.name]
  );

  const loadMembership = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const [res, discRes, catRes] = await Promise.all([
        api.billing.getWorkspaceMembership(workspaceId),
        api.lifecycle.getMembershipDiscovery(workspaceId).catch(() => null),
        api.creativeCatalog.get(workspaceId).catch(() => null),
      ]);
      setData(res);
      setDiscovery(discRes?.discovery || null);
      if (catRes) {
        setEvergreenCatalog({
          engineApproved: Boolean(catRes.evergreenAccess?.engineApproved),
          products: (catRes.products || []).filter((p: any) => p.published !== false),
        });
      }
      const preferredCur = activeWorkspace?.settings?.defaultCurrency === "NGN" ? "NGN" : "USD";
      setCurrency((prev) => prev || preferredCur);

      if (!disclosureInitializedRef.current) {
        disclosureInitializedRef.current = true;
        const hasPendingTx = (res.transactions || []).some((t) => t.status === "pending");
        const needsVerify =
          Boolean(res.entitlements?.inGracePeriod) ||
          res.entitlements?.subscriptionStatus === "past_due" ||
          hasPendingTx;
        setOpenVerification(needsVerify);
        setOpenHistory((res.transactions || []).length > 0);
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

  // Handle verified redirect callback query (?billingCallback=1&reference=...) without ever trusting URL flags
  useEffect(() => {
    if (!workspaceId) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("billingCallback") === "1") {
      const ref = params.get("reference") || params.get("trxref") || params.get("tx_ref") || "";
      const txId = params.get("transaction_id") || undefined;
      if (ref) {
        setVerifyRefInput(ref);
        setOpenVerification(true);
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
  }, [workspaceId, loadMembership, onNotify, syncAfterBillingChange]);

  const entitlements = data?.entitlements;
  const usage = data?.usage;
  const subscription = data?.subscription;
  const providers = data?.providers || [];
  const transactions = data?.transactions || [];

  const isDemo = Boolean(data?.isDemo);
  const sandboxAvailable = Boolean(data?.sandboxPaymentsAvailable);
  const releaseActivationPackages = data?.releaseActivationPackages || [];

  const activeCatalogPlans = useMemo(
    () => (data?.availablePlans || []).filter((p) => p.availability === "active" && p.purchasable),
    [data?.availablePlans]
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

  const selectedProviderMeta = useMemo(
    () => providers.find((p) => p.provider === selectedProvider),
    [providers, selectedProvider]
  );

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
      setOpenVerification(true);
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
        onNotify?.("Subscription cancellation updated cleanly.", "success");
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
          ? "Auto-renewal resumed cleanly."
          : "Subscription period resumed cleanly.";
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

  const storagePct =
    entitlements && usage
      ? Math.min(100, Math.round((usage.storageBytesUsed / Math.max(1, entitlements.limits.storageBytes)) * 100))
      : 0;
  const requestsPct =
    entitlements && usage
      ? Math.min(100, Math.round((usage.requestsUsedThisCycle / Math.max(1, entitlements.limits.productionRequests)) * 100))
      : 0;

  return (
    <div className="workspace-page space-y-4">
      {/* 1. CURRENT MEMBERSHIP SUMMARY */}
      <section className="bento-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-semibold">
                Current Membership
              </div>
              <h1 className="text-xl md:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
                Membership &amp; Billing
              </h1>
              <p className="text-xs text-[var(--bento-muted)]">
                Workspace: <span className="font-semibold text-[var(--bento-text)]">{data?.workspace.name}</span> · Artist Workspace
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {entitlements && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold uppercase tracking-wider ${statusBadgeStyle(
                  entitlements.subscriptionStatus
                )}`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {entitlements.effectivePlanCode.replace(/_/g, " ")} · {entitlements.subscriptionStatus.replace(/_/g, " ")}
              </span>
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

        {/* Demo Sandbox Banner & Tier Toggle */}
        {isDemo && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--bento-text)]">
                  Demo Sandbox — Isolated Preview Workspace
                </p>
                <p className="text-[var(--bento-muted)] mt-0.5">
                  Explore both Pro and Premier features freely. Real payments, studio orders, and external publishing are disabled in demo mode.
                </p>
              </div>
            </div>
            <div className="inline-flex rounded-xl border border-amber-500/30 bg-[var(--bento-bg)] p-1 text-xs">
              {(["pro", "premier"] as const).map((t) => {
                const active = entitlements?.effectiveTier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={demoSwitching || active}
                    onClick={() => void handleSwitchDemoTier(t)}
                    className={`px-3 py-1.5 rounded-lg font-bold capitalize transition-colors cursor-pointer disabled:cursor-default ${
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

        {/* Legacy Free Preservation Notice */}
        {!isDemo && entitlements?.effectiveTier === "free" && (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex items-start gap-2.5 text-xs">
            <Info className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
            <p className="text-[var(--bento-muted)] leading-relaxed">
              Your workspace is on a <span className="font-bold text-[var(--bento-text)]">Legacy Free</span> record. Existing projects, releases, Artist DNA, and payment history remain preserved. Choose <span className="font-bold text-[var(--bento-text)]">Artist Pro</span> or <span className="font-bold text-[var(--bento-text)]">Artist Premier</span> below for full membership capacity.
            </p>
          </div>
        )}

        {/* Status Alerts when Needed */}
        {entitlements && (entitlements.inGracePeriod || entitlements.subscriptionStatus === "past_due") && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--bento-text)]">Payment Action Required — Grace Window Active</p>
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

        {entitlements?.cancelAtPeriodEnd && entitlements.hasPaidEntitlement && (
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <CalendarClock className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--bento-text)]">Cancellation Scheduled at Period End</p>
                <p className="text-[var(--bento-muted)] mt-0.5">
                  {entitlements.renewalSummary} All projects, Artist DNA, releases, and delivered assets remain preserved.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResumeSubscription}
              disabled={lifecycleBusy}
              className="px-3.5 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {entitlements.effectiveTier === "premier"
                ? "Resume Premier Access"
                : "Resume Pro Access"}
            </button>
          </div>
        )}

        {/* Active Entitlement & Capacity Snapshot */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--bento-border)] pt-4 border-t border-[var(--bento-border)]">
          <div className="py-3 md:pr-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-[var(--bento-muted)]">
              <span className="font-semibold">Plan Status</span>
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            </div>
            <p className="text-sm font-bold text-[var(--bento-text)]">
              {entitlements?.effectiveTier === "premier"
                ? isDemo
                  ? "Premier Demo Preview"
                  : "Artist Premier Active"
                : entitlements?.effectiveTier === "pro"
                ? isDemo
                  ? "Pro Demo Preview"
                  : "Artist Pro Active"
                : "Legacy Free Record"}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">
              {entitlements?.entitlementReason}
            </p>
            {subscription?.manualOverride && (
              <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                Admin override active
                {subscription.manualOverride.expiresAt
                  ? ` until ${subscription.manualOverride.expiresAt.slice(0, 10)}`
                  : ""}
              </p>
            )}
          </div>

          <div className="py-3 md:px-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--bento-muted)]">
              <span className="font-semibold">Library Storage</span>
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
            </div>
            <p className="text-sm font-bold text-[var(--bento-text)] tabular-nums">
              {formatBytes(usage?.storageBytesUsed || 0)}{" "}
              <span className="text-xs font-normal text-[var(--bento-muted)]">
                / {entitlements ? `${(entitlements.limits.storageMB / 1024).toFixed(0)} GB` : "2 GB"}
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
              <div className="h-full bg-[var(--accent-color)] transition-all" style={{ width: `${storagePct}%` }} />
            </div>
            <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
              {usage?.assetCount || 0} saved files in Library
            </p>
          </div>

          <div className="py-3 md:pl-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--bento-muted)]">
              <span className="font-semibold">Studio Brief Cycle</span>
              <Layers className="w-3.5 h-3.5 shrink-0" />
            </div>
            <p className="text-sm font-bold text-[var(--bento-text)] tabular-nums">
              {usage?.requestsUsedThisCycle || 0}{" "}
              <span className="text-xs font-normal text-[var(--bento-muted)]">
                / {entitlements?.limits.productionRequests || 3} briefs (30d)
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${requestsPct}%` }} />
            </div>
            <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
              {entitlements?.limits.revisions || 2} revision rounds per Studio job
            </p>
          </div>
        </div>
      </section>

      {/* 2. UPGRADE OR MANAGE PLAN (Collapsible) */}
      <section className="bento-card overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenPlans((prev) => !prev)}
          className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
          aria-expanded={openPlans}
        >
          <div>
            <h2 className="text-sm font-bold text-[var(--bento-text)]">
              Upgrade or Manage Plan
            </h2>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Compare Artist Pro and Artist Premier plans or manage renewal preferences
            </p>
          </div>
          {openPlans ? (
            <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          )}
        </button>

        {openPlans && (
          <div className="border-t border-[var(--bento-border)] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--bento-muted)]">
                Switch between Pro and Premier anytime—releases, Artist DNA, and saved assets always remain intact.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1 text-xs">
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
                        <span className="text-[10px] font-bold opacity-90">Save ~17%</span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1 text-xs">
                  {(["USD", "NGN"] as BillingCurrency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        currency === cur
                          ? "bg-[var(--bento-card)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                          : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {activeCatalogPlans.map((planItem) => {
                const isCurrent = entitlements?.effectivePlanCode === planItem.plan;
                const price =
                  currency === "NGN"
                    ? billingInterval === "annual"
                      ? planItem.pricing.annualNGN
                      : planItem.pricing.monthlyNGN
                    : billingInterval === "annual"
                    ? planItem.pricing.annualUSD
                    : planItem.pricing.monthlyUSD;
                const savings = computePlanSavings(planItem, currency);
                const monthlyStudioLimit =
                  typeof (planItem as any).contentStudioMonthlyLimit === "number"
                    ? (planItem as any).contentStudioMonthlyLimit
                    : planItem.tier === "premier"
                    ? 100
                    : 25;

                return (
                  <div
                    key={planItem.plan}
                    className={`rounded-2xl border p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0 ${
                      isCurrent
                        ? "border-[var(--accent-color)] bg-[var(--bento-elevated)]/40"
                        : planItem.tier === "premier"
                        ? "border-amber-500/40 bg-[var(--bento-card)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-card)]"
                    }`}
                  >
                    <div className="space-y-3 sm:space-y-4 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                        <div className="min-w-0">
                          <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                            {planItem.tier === "premier" ? "Expanded OS" : "Core OS"}
                          </p>
                          <h3 className="text-sm sm:text-lg font-bold text-[var(--bento-text)] mt-0.5 tracking-tight truncate">
                            {planItem.name}
                          </h3>
                        </div>
                        {isCurrent && (
                          <span className="self-start px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] sm:text-[11px] font-bold whitespace-nowrap">
                            {isDemo ? "Demo" : "Active"}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2">{planItem.audienceDescription}</p>

                      <div className="space-y-0.5 sm:space-y-1">
                        <div className="flex flex-wrap items-baseline gap-1">
                          <span className="text-xl sm:text-3xl font-bold text-[var(--bento-text)] tabular-nums tracking-tight">
                            {formatMoney(price, currency)}
                          </span>
                          <span className="text-[10px] sm:text-xs text-[var(--bento-muted)]">
                            {billingInterval === "annual" ? "/yr" : "/mo"}
                          </span>
                        </div>
                        {billingInterval === "annual" && savings.amount > 0 && (
                          <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-500 tabular-nums leading-snug">
                            Save {formatMoney(savings.amount, currency)} ({savings.pct}% off)
                          </p>
                        )}
                        {billingInterval === "monthly" && savings.amount > 0 && (
                          <p className="text-[10px] sm:text-[11px] text-[var(--bento-subtle)] tabular-nums leading-snug">
                            {formatMoney(currency === "NGN" ? planItem.pricing.annualNGN : planItem.pricing.annualUSD, currency)}/yr · save {formatMoney(savings.amount, currency)}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2 sm:p-3 text-center">
                        <div>
                          <p className="text-[9px] sm:text-[10px] text-[var(--bento-muted)]">Storage</p>
                          <p className="text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                            {Math.round(planItem.storageMB / 1024)} GB
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-muted)]">Briefs/mo</p>
                          <p className="text-xs font-bold text-[var(--bento-text)] tabular-nums">
                            {planItem.productionRequests}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-muted)]">Revisions</p>
                          <p className="text-xs font-bold text-[var(--bento-text)] tabular-nums">
                            {planItem.revisions}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-muted)]">Studio/mo</p>
                          <p className="text-xs font-bold text-[var(--bento-text)] tabular-nums">
                            {monthlyStudioLimit}
                          </p>
                        </div>
                      </div>

                      <ul className="space-y-2">
                        {planItem.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2 text-xs text-[var(--bento-text)]">
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[var(--bento-border)]">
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
                                ? `Currently Previewing ${planItem.name}`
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
                              className="w-full py-2 px-4 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-bold text-amber-500 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <FlaskConical className="w-3.5 h-3.5" />
                              <span>Try Test Payment Flow</span>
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
                              ? `Renew or Extend ${planItem.name}`
                              : entitlements?.effectiveTier === "premier" && planItem.tier === "pro"
                              ? `Switch to ${planItem.name}`
                              : `Choose ${planItem.name}`}
                          </span>
                          <ArrowUpRight className="w-4 h-4" />
                        </button>
                      )}

                      {!isDemo &&
                        isCurrent &&
                        (entitlements?.effectiveTier === "pro" || entitlements?.effectiveTier === "premier") &&
                        !entitlements.cancelAtPeriodEnd && (
                          <button
                            type="button"
                            onClick={() => setShowCancelModal("cancel")}
                            className="w-full py-2 px-4 rounded-xl text-[11px] font-semibold text-[var(--bento-muted)] hover:text-red-500 cursor-pointer"
                          >
                            Cancel Renewal
                          </button>
                        )}

                      <p className="text-[11px] text-[var(--bento-subtle)] leading-snug">
                        {planItem.downgradePolicy}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Separate Release Activation Pricing */}
            {releaseActivationPackages.length > 0 && (
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                      Per-Release Campaign Activation
                    </p>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] mt-0.5">
                      Separate from membership — pay only when you activate a release campaign
                    </h3>
                    <p className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                      Creating and viewing releases is always free. Release activation unlocks the full campaign kit, promo pack, and downloadable assets. DSP distribution is separate and not included.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-[var(--bento-subtle)] uppercase tracking-wider">
                    Same fee for Pro &amp; Premier
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {releaseActivationPackages.map((pkgItem) => {
                    const fee = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
                    return (
                      <div
                        key={pkgItem.key}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 sm:p-3.5 space-y-1 min-w-0"
                      >
                        <p className="text-[11px] sm:text-xs font-bold text-[var(--bento-text)] truncate">{pkgItem.label}</p>
                        <p className="text-base sm:text-lg font-bold text-[var(--bento-text)] tabular-nums tracking-tight">
                          {pkgItem.isFromPrice ? "From " : ""}
                          {formatMoney(fee, currency)}
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] leading-snug">
                          {pkgItem.trackRangeLabel}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. BENEFITS & ACCESS (Collapsible) */}
      <section className="bento-card overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenBenefits((prev) => !prev)}
          className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
          aria-expanded={openBenefits}
        >
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                Benefits &amp; Access
              </h2>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Usage headroom, included workspace allowances, Pro &amp; Premier unlocks, and Studio production scope
              </p>
            </div>
          </div>
          {openBenefits ? (
            <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          )}
        </button>

        {openBenefits && (
          <div className="border-t border-[var(--bento-border)] p-5 space-y-4">
            {discovery ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] border-b border-[var(--bento-border)] pb-4">
                  {[
                    { label: "Vault Storage", pct: discovery.usageHeadroom.storagePct },
                    { label: "Studio Briefs", pct: discovery.usageHeadroom.requestsPct },
                    { label: "Studio Generations", pct: discovery.usageHeadroom.generationsPct },
                    { label: "Clean Exports", pct: discovery.usageHeadroom.exportsPct },
                  ].map((meter) => (
                    <div
                      key={meter.label}
                      className="py-2 sm:px-4 first:sm:pl-0 last:sm:pr-0 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[var(--bento-muted)]">{meter.label}</span>
                        <span className="font-mono font-bold text-[var(--bento-text)] tabular-nums">{meter.pct}%</span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            meter.pct >= 80 ? "bg-[var(--accent-color)]" : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.min(100, meter.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {discovery.usageHeadroom.nearLimitReasons.length > 0 && (
                  <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-color)]/5 px-3 py-2 text-[11px] text-[var(--bento-text)]">
                    <span className="font-bold">Headroom Notice: </span>
                    {discovery.usageHeadroom.nearLimitReasons.join(" · ")}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--bento-border)]">
                  {[
                    {
                      title: "Included in Current Plan",
                      items: discovery.breakdown.includedInCurrentPlan,
                    },
                    {
                      title: "Unlocked with Pro",
                      items: discovery.breakdown.unlockedWithPro,
                    },
                    {
                      title: "Bespoke Studio Production",
                      items: discovery.breakdown.bespokeStudioServices,
                    },
                  ].map((col) => (
                    <div
                      key={col.title}
                      className="py-3 lg:py-0 lg:px-4 first:lg:pl-0 last:lg:pr-0 space-y-2.5"
                    >
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-text)]">
                        {col.title}
                      </h3>
                      <ul className="space-y-2">
                        {col.items.map((item) => (
                          <li key={item.label} className="text-[11px] leading-snug">
                            <span className="font-semibold text-[var(--bento-text)] block">{item.label}</span>
                            <span className="text-[var(--bento-muted)]">{item.detail}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--bento-muted)]">
                Workspace membership unlocks Creative Brain depth, release storage, monthly Studio briefs, and document exports.
              </p>
            )}
            {evergreenCatalog && evergreenCatalog.products.length > 0 && (
              <div className="border-t border-[var(--bento-border)] pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                      Artist Content Studio Entitlements
                    </h3>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Synced directly with Admin approval and your current membership tier.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    {evergreenCatalog.engineApproved
                      ? "Workspace Approved by Admin"
                      : "Pending Admin Approval"}
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {evergreenCatalog.products.map((prod) => {
                    const state = prod.accessState || "locked_admin_approval";
                    const label =
                      state === "available"
                        ? "Unlocked"
                        : state === "upgrade_required"
                        ? "Upgrade to Pro"
                        : "Pending Approval";
                    const tone =
                      state === "available"
                        ? "text-emerald-400"
                        : state === "upgrade_required"
                        ? "text-amber-400"
                        : "text-[var(--bento-subtle)]";
                    return (
                      <div
                        key={prod.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 p-3 space-y-1"
                      >
                        <p className="text-xs font-bold text-[var(--bento-text)] line-clamp-1">
                          {prod.title}
                        </p>
                        <p className={`text-[10px] font-mono font-bold uppercase ${tone}`}>
                          {prod.tierAccess} · {label}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. BILLING & PAYMENT VERIFICATION (Collapsible) */}
      <section className="bento-card overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenVerification((prev) => !prev)}
          className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
          aria-expanded={openVerification}
        >
          <div className="flex items-center gap-2.5">
            <RotateCcw className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                Billing &amp; Payment Verification
              </h2>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Verify a Paystack checkout reference and inspect gateway readiness
              </p>
            </div>
          </div>
          {openVerification ? (
            <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
          )}
        </button>

        {openVerification && (
          <div className="border-t border-[var(--bento-border)] p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <p className="text-xs text-[var(--bento-muted)]">
                Returned from checkout or hit a timeout? Enter your transaction reference to confirm status directly with your payment provider.
              </p>
              <form onSubmit={(e) => handleVerifyReference(e)} className="space-y-2.5">
                <input
                  type="text"
                  value={verifyRefInput}
                  onChange={(e) => setVerifyRefInput(e.target.value)}
                  placeholder="e.g. ref_kdh_..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] font-mono focus:outline-none focus:border-[var(--accent-color)]"
                />
                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full py-2 px-3 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {verifying ? "Verifying with Provider..." : "Verify Transaction Status"}
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                Gateway Readiness
              </p>
              {providers.map((p) => (
                <div key={p.provider} className="flex items-center justify-between text-xs py-1">
                  <span className="font-semibold text-[var(--bento-text)]">{p.label}</span>
                  <span
                    className={
                      p.configured
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-amber-600 dark:text-amber-400 font-medium"
                    }
                  >
                    {p.configured ? `Ready (${p.mode})` : "Not configured in env"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5. PAYMENT HISTORY (Collapsible, auto-collapsed when empty) */}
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
                Payment History ({transactions.length})
              </h2>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Verified checkouts, renewals, and transaction reference tracking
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
          <div className="border-t border-[var(--bento-border)] p-5">
            {transactions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-1">
                <p className="text-xs font-semibold text-[var(--bento-text)]">No billing transactions yet</p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Verified checkout attempts and renewals for this workspace will appear here with reference tracking.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--bento-border)] text-[10px] uppercase text-[var(--bento-muted)]">
                      <th className="py-2 pr-3">Reference</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Action</th>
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
                        <td className="py-2.5 pr-3 capitalize text-[var(--bento-muted)]">{tx.provider}</td>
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
                          <div className="flex items-center gap-2.5">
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
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
                              title="View & download receipt"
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
                  Upgrade to {checkoutPlan.name}
                </h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  Server-verified payment via Paystack.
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

            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[var(--bento-text)] capitalize">
                  {billingInterval} · {currency}
                </p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Unlocks {Math.round(checkoutPlan.storageMB / 1024)} GB &amp; {checkoutPlan.revisions} revisions
                </p>
              </div>
              <p className="text-xl font-bold text-[var(--bento-text)] tabular-nums tracking-tight">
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
              <p className="text-xs font-bold text-[var(--bento-text)]">Choose Payment Gateway</p>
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
                      {p.configured ? `Active (${p.mode})` : "Awaiting server keys"}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {selectedProviderMeta && selectedProviderMeta.configured && selectedProviderMeta.mode === "test" && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1 flex-1">
                  <p className="font-bold">{selectedProviderMeta.label} Test Mode Active</p>
                  <p className="text-[11px]">
                    Uses {selectedProviderMeta.label} test checkout and test cards (no real funds charged).
                    {data?.paystackRestrictedToTestAccounts
                      ? " Restricted to designated admin and allowlisted test accounts."
                      : ""}
                  </p>
                </div>
              </div>
            )}

            {selectedProviderMeta && !selectedProviderMeta.configured && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1.5 flex-1">
                  <p className="font-bold">
                    {selectedProviderMeta.configError
                      ? `${selectedProviderMeta.label} Configuration Blocked`
                      : `${selectedProviderMeta.label} Server Key Not Configured`}
                  </p>
                  <p className="text-[11px]">{selectedProviderMeta.summary}</p>
                  {sandboxAvailable && !data?.paystackRestrictedToTestAccounts && (
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      You can preview the complete checkout and verification flow right now using Sandbox Test Mode (no real charge).
                    </p>
                  )}
                </div>
              </div>
            )}

            {isDemo && sandboxAvailable && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div>
                  <p className="font-bold">Demo Sandbox Payment Flow</p>
                  <p className="text-[11px] mt-0.5">
                    Test approving or declining a simulated {selectedProvider} payment without live keys or real charges.
                  </p>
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
                  <span>Checkout Session Ready ({pendingCheckoutRef})</span>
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
                    {verifying ? "Checking..." : "I Completed Payment — Verify"}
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
                  <span>{sandboxLoading ? "Opening Test..." : "Test Payment (Sandbox)"}</span>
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
            onNotify?.(`Sandbox test payment approved — ${sandboxSession.planName} activated!`, "success");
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
              {showCancelModal === "downgrade" ? "Switch to Starter Plan" : "Cancel Subscription Renewal"}
            </h3>
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
              Your projects, releases, Artist DNA, uploaded files, and delivered KeedoHub Studio work are never
              deleted. Active {entitlements?.effectiveTier === "premier" ? "Premier" : "Pro"} access remains through your paid period unless you choose an immediate switch.
            </p>

            {showCancelModal === "downgrade" && (
              <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={immediateDowngrade}
                  onChange={(e) => setImmediateDowngrade(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-color)]"
                />
                <span>Switch to Starter allowances immediately instead of waiting for period end</span>
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                Optional Feedback Reason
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
