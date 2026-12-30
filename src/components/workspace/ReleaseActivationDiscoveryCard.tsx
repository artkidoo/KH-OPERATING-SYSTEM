import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FlaskConical,
  Layers,
  Lock,
  Receipt,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import { api } from "../../services/api";
import { SandboxCheckoutModal } from "../billing/SandboxCheckoutModal";
import { PaymentReceiptModal } from "../billing/PaymentReceiptModal";
import {
  buildReceiptNumber,
  type PaymentReceiptData,
} from "../../utils/paymentReceipt";
import type {
  BillingCurrency,
  PaymentProviderId,
  PaymentProviderStatusItem,
  Release,
  ReleaseActivationPackageItem,
} from "../../types";

interface ReleaseActivationDiscoveryCardProps {
  workspaceId: string;
  release: Release;
  packages: ReleaseActivationPackageItem[];
  inferredPackageKey: "single" | "two_track" | "ep" | "album";
  statusReason?: string;
  statusLabel?: string;
  distributionNote?: string;
  lockedPreviewItems?: Array<{
    key: string;
    title: string;
    stage?: string;
    format?: string;
    aspectRatio?: string;
    captionExcerpt?: string;
  }>;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onActivated: () => Promise<void> | void;
}

const DEFAULT_UNLOCK_HIGHLIGHTS = [
  "30-day release rollout campaign kit & stage schedule",
  "10-post social promo pack tailored to your Artist DNA",
  "High-resolution PNG, PDF brief & motion export access",
  "Individual & full-kit download protection tied to this release",
];

function getMemberDiscountPct(tier?: string | null): number {
  if (tier === "premier") return 50;
  if (tier === "pro") return 25;
  return 0;
}

function applyDiscount(amount: number, discountPct: number, currency: BillingCurrency): number {
  if (discountPct <= 0) return amount;
  const factor = (100 - discountPct) / 100;
  return currency === "NGN" ? Math.round(amount * factor) : Math.round(amount * factor * 100) / 100;
}

function formatMoney(amount: number, currency: BillingCurrency): string {
  if (currency === "NGN") {
    return `₦${Math.round(amount).toLocaleString("en-NG")}`;
  }
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function ReleaseActivationDiscoveryCard({
  workspaceId,
  release,
  packages,
  inferredPackageKey,
  statusReason,
  statusLabel,
  distributionNote,
  lockedPreviewItems = [],
  onNotify,
  onActivated,
}: ReleaseActivationDiscoveryCardProps) {
  const { user, activeWorkspace } = useAuth();
  const { tier: membershipTier } = useMembership();
  const memberDiscountPct = getMemberDiscountPct(membershipTier);
  const [selectedKey, setSelectedKey] = useState<"single" | "two_track" | "ep" | "album">(
    inferredPackageKey
  );
  const [currency, setCurrency] = useState<BillingCurrency>(() =>
    activeWorkspace?.settings?.defaultCurrency === "NGN" ? "NGN" : "USD"
  );
  const currencyTouchedRef = React.useRef(false);
  useEffect(() => {
    if (currencyTouchedRef.current) return;
    if (activeWorkspace?.settings?.defaultCurrency === "NGN") {
      setCurrency("NGN");
    } else if (activeWorkspace?.settings?.defaultCurrency === "USD") {
      setCurrency("USD");
    }
  }, [activeWorkspace?.settings?.defaultCurrency]);
  const [modalOpen, setModalOpen] = useState(false);
  const [providers, setProviders] = useState<PaymentProviderStatusItem[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderId>("paystack");
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const [pendingAuthUrl, setPendingAuthUrl] = useState<string | null>(null);
  const [manualRef, setManualRef] = useState("");
  const [sandboxAvailable, setSandboxAvailable] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [sandboxSession, setSandboxSession] = useState<{
    reference: string;
    provider: PaymentProviderId;
    amount: number;
    currency: BillingCurrency;
    label: string;
  } | null>(null);
  const [outcomeReceipt, setOutcomeReceipt] = useState<PaymentReceiptData | null>(null);

  const selectedPackage = useMemo(
    () => packages.find((p) => p.key === selectedKey) || packages[0] || null,
    [packages, selectedKey]
  );

  const selectedProviderMeta = useMemo(
    () => providers.find((p) => p.provider === selectedProvider),
    [providers, selectedProvider]
  );

  const openCheckoutModal = async () => {
    setModalOpen(true);
    setCheckoutError(null);
    setPendingRef(null);
    setPendingAuthUrl(null);
    if (providers.length === 0) {
      try {
        const wsMem = await api.billing.getWorkspaceMembership(workspaceId);
        setProviders(wsMem.providers || []);
        setSandboxAvailable(Boolean(wsMem.sandboxPaymentsAvailable));
      } catch {
        try {
          const cat = await api.billing.getCatalog("artist");
          setProviders(cat.providers || []);
          setSandboxAvailable(Boolean(cat.sandboxPaymentsAvailable));
        } catch {
          setProviders([]);
          setSandboxAvailable(false);
        }
      }
    }
  };

  const handleStartSandboxCheckout = async () => {
    if (!selectedPackage) return;
    setSandboxBusy(true);
    setCheckoutError(null);
    try {
      const res = await api.billing.startSandboxReleaseActivationCheckout(workspaceId, release.id, {
        packageKey: selectedPackage.key,
        currency,
        provider: selectedProvider,
      });
      setModalOpen(false);
      setSandboxSession({
        reference: res.reference,
        provider: res.provider,
        amount: res.amount,
        currency: res.currency,
        label: res.package.label,
      });
      onNotify(`Sandbox test checkout ready (${res.reference}). No real charge.`, "info");
    } catch (err: any) {
      const msg = err?.message || "Unable to start sandbox test checkout.";
      setCheckoutError(msg);
      onNotify(msg, "error");
    } finally {
      setSandboxBusy(false);
    }
  };

  const handleStartCheckout = async () => {
    if (!selectedPackage) return;
    setBusy(true);
    setCheckoutError(null);
    try {
      const res = await api.billing.startReleaseActivationCheckout(workspaceId, release.id, {
        packageKey: selectedPackage.key,
        currency,
        provider: selectedProvider,
      });
      setPendingRef(res.reference);
      setManualRef(res.reference);
      setPendingAuthUrl(res.authorizationUrl);
      onNotify(`Activation checkout created (${res.reference}). Complete payment with ${selectedProvider}.`, "info");
    } catch (err: any) {
      const msg = err?.message || "Unable to initiate release activation checkout.";
      setCheckoutError(msg);
      onNotify(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (explicitRef?: string) => {
    const ref = (explicitRef || manualRef || pendingRef || "").trim();
    if (!ref) {
      setCheckoutError("Enter your payment reference to verify activation.");
      return;
    }
    setVerifying(true);
    setCheckoutError(null);
    try {
      const res = await api.billing.verifyReleaseActivation(workspaceId, release.id, {
        reference: ref,
      });
      if (res.verified) {
        const tx = res.transaction || {};
        const issuedAt = tx.verifiedAt || new Date().toISOString();
        setModalOpen(false);
        setOutcomeReceipt({
          receiptNumber: buildReceiptNumber(ref, issuedAt),
          reference: ref,
          status: "succeeded",
          isSandbox: Boolean(tx.isSandbox),
          provider: (tx.provider || selectedProvider) as PaymentProviderId,
          title: `${release.title} — ${selectedPackage?.label || "Campaign Kit"}`,
          description: "Per-Release Campaign Kit Activation",
          billingCycleLabel: "One-time release activation",
          amount: Number(tx.amount || (currency === "NGN" ? selectedPackage?.priceNGN : selectedPackage?.priceUSD) || 0),
          currency: (tx.currency || currency) as BillingCurrency,
          issuedAt,
          customerName: user?.fullName || activeWorkspace?.name,
          customerEmail: user?.email,
          workspaceName: activeWorkspace?.name,
          footnote:
            "DSP distribution is separate and not included in release campaign activation.",
        });
      } else {
        onNotify(res.message || "Payment is still awaiting confirmation.", "info");
      }
    } catch (err: any) {
      const msg = err?.message || "Unable to verify activation payment.";
      setCheckoutError(msg);
      setOutcomeReceipt({
        receiptNumber: buildReceiptNumber(ref),
        reference: ref,
        status: "failed",
        provider: selectedProvider,
        title: `${release.title} — ${selectedPackage?.label || "Campaign Kit"}`,
        description: "Per-Release Campaign Kit Activation",
        billingCycleLabel: "One-time release activation",
        amount: Number((currency === "NGN" ? selectedPackage?.priceNGN : selectedPackage?.priceUSD) || 0),
        currency,
        issuedAt: new Date().toISOString(),
        customerName: user?.fullName || activeWorkspace?.name,
        customerEmail: user?.email,
        workspaceName: activeWorkspace?.name,
        failureReason: msg,
      });
    } finally {
      setVerifying(false);
    }
  };

  const previewSlots =
    lockedPreviewItems.length > 0
      ? lockedPreviewItems.slice(0, 4)
      : [
          {
            key: "out_now_hero",
            title: "Out Now Hero Artwork",
            stage: "Launch Day",
            format: "PNG · 1080×1080",
          },
          {
            key: "presave_card",
            title: "Pre-Save Smartlink Card",
            stage: "Pre-Release",
            format: "PNG · 1080×1350",
          },
          {
            key: "promo_pack_grid",
            title: "10-Post Social Promo Pack",
            stage: "30-Day Rollout",
            format: "PNG + Captions",
          },
          {
            key: "spotify_canvas",
            title: "Motion Canvas & Teaser Story",
            stage: "Streaming Motion",
            format: "MP4 · 9:16",
          },
        ];

  const isRefunded = statusReason === "refunded";

  return (
    <div className="space-y-5">
      {/* Header & Status Banner */}
      <section className="rounded-2xl border border-white/[0.10] bg-[#0B0B0E] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isRefunded ? "Campaign Activation Refunded" : "Campaign Kit Discovery"}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Unlock the rollout kit for &ldquo;{release.title}&rdquo;
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Creating and viewing releases is always free. Preview what is included below, select the package that matches your release format, and activate once to unlock high-resolution campaign assets and downloads for this release.
            </p>
            {statusLabel && (
              <p className="text-[11px] font-mono font-semibold text-amber-400">
                Status: {statusLabel}
              </p>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-white/[0.12] bg-white/[0.04] p-1 text-xs self-start">
            {(["USD", "NGN"] as BillingCurrency[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => {
                  currencyTouchedRef.current = true;
                  setCurrency(cur);
                }}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                  currency === cur
                    ? "bg-[#FF1E1E] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>

        {/* Locked Safe Preview Cards (no protected full-res URLs) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            <Layers className="w-3.5 h-3.5 text-[#FF1E1E]" />
            <span>Included Asset Preview ({previewSlots.length} highlights)</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {previewSlots.map((item) => (
              <div
                key={item.key}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5 sm:p-3.5 space-y-2 min-w-0"
              >
                <div className="relative h-20 sm:h-24 rounded-lg border border-white/[0.08] bg-gradient-to-br from-zinc-900 via-[#15151a] to-[#1f0c11] flex flex-col items-center justify-center gap-1 overflow-hidden">
                  <Lock className="w-4 h-4 text-zinc-400" />
                  <span className="font-mono text-[8px] sm:text-[9px] font-bold uppercase tracking-wider text-zinc-400 text-center px-1">
                    Protected Preview
                  </span>
                </div>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[11px] sm:text-xs font-bold text-white line-clamp-1">{item.title}</p>
                  <p className="text-[10px] text-zinc-400 truncate">
                    {[item.stage, item.format || item.aspectRatio].filter(Boolean).join(" · ")}
                  </p>
                  {item.captionExcerpt && (
                    <p className="text-[10px] text-zinc-500 line-clamp-2 pt-0.5">
                      {item.captionExcerpt}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Package Selector */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
          {packages.map((pkgItem) => {
            const active = selectedKey === pkgItem.key;
            const suggested = inferredPackageKey === pkgItem.key;
            const listAmount = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
            const amount = applyDiscount(listAmount, memberDiscountPct, currency);
            return (
              <button
                key={pkgItem.key}
                type="button"
                onClick={() => setSelectedKey(pkgItem.key)}
                className={`text-left rounded-xl border p-3 sm:p-4 space-y-2 transition-all cursor-pointer min-w-0 ${
                  active
                    ? "border-[#FF1E1E] bg-[#FF1E1E]/10"
                    : "border-white/[0.10] bg-white/[0.02] hover:border-white/[0.22]"
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <p className="text-[11px] sm:text-xs font-bold text-white truncate">{pkgItem.label}</p>
                    <p className="text-[10px] text-zinc-400 truncate">{pkgItem.trackRangeLabel}</p>
                  </div>
                  {suggested && (
                    <span className="font-mono text-[8px] sm:text-[9px] font-bold uppercase tracking-wider text-emerald-400 shrink-0">
                      Match
                    </span>
                  )}
                </div>
                <div className="space-y-0.5">
                  <p className="text-base sm:text-xl font-black text-white tabular-nums tracking-tight">
                    {pkgItem.isFromPrice ? "From " : ""}
                    {formatMoney(amount, currency)}
                  </p>
                  {memberDiscountPct > 0 && (
                    <p className="text-[10px] text-emerald-400 font-semibold tabular-nums">
                      <span className="line-through text-zinc-500 mr-1.5">{formatMoney(listAmount, currency)}</span>
                      {memberDiscountPct}% {membershipTier === "premier" ? "Premier" : "Pro"} off
                    </p>
                  )}
                </div>
                <ul className="space-y-1">
                  {pkgItem.deliverables.slice(0, 3).map((inc) => (
                    <li key={inc} className="flex items-start gap-1.5 text-[10px] text-zinc-300">
                      <Check className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{inc}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {/* Summary & Primary CTA */}
        {selectedPackage && (
          <div className="rounded-xl border border-white/[0.10] bg-white/[0.03] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-white">
                What activation unlocks for {selectedPackage.label}:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                {DEFAULT_UNLOCK_HIGHLIGHTS.map((line) => (
                  <p key={line} className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{line}</span>
                  </p>
                ))}
              </div>
              <p className="text-[11px] text-zinc-500 pt-1">
                {distributionNote ||
                  (memberDiscountPct > 0
                    ? `DSP distribution is separate. Your ${memberDiscountPct}% ${membershipTier === "premier" ? "Premier" : "Pro"} member discount is applied automatically at checkout.`
                    : "DSP distribution is separate. Artist Pro members save 25% and Artist Premier members save 50% on every release kit.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void openCheckoutModal()}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF1E1E] hover:bg-[#e01919] px-5 py-3 text-xs font-black uppercase tracking-wider text-white transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                Activate · {selectedPackage.isFromPrice ? "From " : ""}
                {formatMoney(
                  applyDiscount(
                    currency === "NGN" ? selectedPackage.priceNGN : selectedPackage.priceUSD,
                    memberDiscountPct,
                    currency
                  ),
                  currency
                )}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Activation Checkout Modal */}
      {modalOpen && selectedPackage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => !busy && setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/[0.14] bg-[#0B0B0E] p-6 space-y-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-white tracking-tight">
                  Activate {release.title}
                </h3>
                <p className="text-xs text-zinc-400">
                  One-time release activation via server-verified payment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-white/[0.10] bg-white/[0.03] p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-white">{selectedPackage.label}</p>
                <p className="text-[11px] text-zinc-400">{selectedPackage.trackRangeLabel}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-black text-white tabular-nums">
                  {formatMoney(
                    applyDiscount(
                      currency === "NGN" ? selectedPackage.priceNGN : selectedPackage.priceUSD,
                      memberDiscountPct,
                      currency
                    ),
                    currency
                  )}
                </p>
                {memberDiscountPct > 0 && (
                  <p className="text-[10px] font-semibold text-emerald-400 tabular-nums">
                    {memberDiscountPct}% member discount applied
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-zinc-200">Choose Payment Provider</p>
              <div className="grid grid-cols-2 gap-2.5">
                {(providers.length > 0
                  ? providers
                  : ([
                      { provider: "paystack", label: "Paystack", configured: false, mode: "unconfigured", summary: "Awaiting server keys" },
                    ] as PaymentProviderStatusItem[])
                ).map((p) => (
                  <button
                    key={p.provider}
                    type="button"
                    onClick={() => setSelectedProvider(p.provider)}
                    className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
                      selectedProvider === p.provider
                        ? "border-[#FF1E1E] bg-[#FF1E1E]/10"
                        : "border-white/[0.10] bg-white/[0.02]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">{p.label}</span>
                      <CreditCard className="w-3.5 h-3.5 text-zinc-400" />
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1">
                      {p.configured ? (p.mode === "test" ? "Test mode" : "Available") : "Temporarily unavailable"}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {selectedProviderMeta && selectedProviderMeta.configured && selectedProviderMeta.mode === "test" && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
                <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="space-y-1">
                  <p className="font-bold">{selectedProviderMeta.label} Test Mode Active</p>
                  <p className="text-[11px] opacity-90">
                    Uses {selectedProviderMeta.label} test checkout and test cards (no real charge).
                  </p>
                </div>
              </div>
            )}

            {selectedProviderMeta && !selectedProviderMeta.configured && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="space-y-1">
                  <p className="font-bold">{selectedProviderMeta.label} Server Key Not Configured</p>
                  <p className="text-[11px] opacity-90">{selectedProviderMeta.summary}</p>
                  {sandboxAvailable && (
                    <p className="text-[11px] font-semibold text-amber-300">
                      Use Sandbox Test Mode below to preview the full checkout and campaign unlock flow without real charges.
                    </p>
                  )}
                </div>
              </div>
            )}

            {checkoutError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                {checkoutError}
              </div>
            )}

            {pendingAuthUrl && pendingRef && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Checkout Ready ({pendingRef})</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={pendingAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    <span>Proceed to {selectedProvider}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleVerify(pendingRef)}
                    className="rounded-lg border border-white/[0.15] bg-white/[0.06] px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    {verifying ? "Checking..." : "Verify Payment"}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-1 border-t border-white/[0.08]">
              <label className="text-[11px] font-semibold text-zinc-400 block">
                Already paid? Verify reference
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                  placeholder="ref_rel_..."
                  className="flex-1 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  disabled={verifying || !manualRef.trim()}
                  onClick={() => void handleVerify()}
                  className="rounded-lg border border-white/[0.16] px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {verifying ? "..." : "Verify"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-white/[0.14] px-4 py-2 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Close
              </button>
              {sandboxAvailable && !selectedProviderMeta?.configured && (
                <button
                  type="button"
                  disabled={sandboxBusy}
                  onClick={() => void handleStartSandboxCheckout()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-black cursor-pointer disabled:opacity-50"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{sandboxBusy ? "Opening Test..." : "Test Payment (Sandbox)"}</span>
                </button>
              )}
              {selectedProviderMeta?.configured && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStartCheckout()}
                  className="rounded-xl bg-[#FF1E1E] hover:bg-[#e01919] px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {busy ? "Initializing..." : `Pay with ${selectedProvider}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {sandboxSession && (
        <SandboxCheckoutModal
          open={Boolean(sandboxSession)}
          onClose={() => setSandboxSession(null)}
          provider={sandboxSession.provider}
          reference={sandboxSession.reference}
          itemTitle={`${release.title} — ${sandboxSession.label}`}
          itemSubtitle="Per-Release Campaign Kit Activation"
          billingCycleLabel="One-time release activation"
          amount={sandboxSession.amount}
          currency={sandboxSession.currency}
          customerName={user?.fullName || activeWorkspace?.name}
          customerEmail={user?.email}
          workspaceName={activeWorkspace?.name}
          footnote="Sandbox test receipt for release activation preview. DSP distribution is separate and not included."
          continueLabel="Open Unlocked Campaign Kit"
          onComplete={async (outcome) => {
            const res = await api.billing.completeSandboxReleaseActivation(
              workspaceId,
              release.id,
              {
                reference: sandboxSession.reference,
                outcome,
              }
            );
            return {
              verified: Boolean(res.verified),
              message: res.message,
              error: res.error,
            };
          }}
          onSucceeded={async () => {
            onNotify("Campaign kit unlocked and ready!", "success");
            await onActivated();
          }}
        />
      )}

      {outcomeReceipt && (
        <PaymentReceiptModal
          receipt={outcomeReceipt}
          onClose={async () => {
            const wasSuccess = outcomeReceipt.status === "succeeded";
            setOutcomeReceipt(null);
            if (wasSuccess) {
              onNotify("Campaign kit unlocked and ready!", "success");
              await onActivated();
            }
          }}
          primaryCtaLabel={
            outcomeReceipt.status === "succeeded" ? "Open Unlocked Campaign Kit" : "Close"
          }
          onPrimaryCta={async () => {
            const wasSuccess = outcomeReceipt.status === "succeeded";
            setOutcomeReceipt(null);
            if (wasSuccess) {
              onNotify("Campaign kit unlocked and ready!", "success");
              await onActivated();
            }
          }}
        />
      )}
    </div>
  );
}
