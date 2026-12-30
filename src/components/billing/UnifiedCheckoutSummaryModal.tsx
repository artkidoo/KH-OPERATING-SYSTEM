import React from "react";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FlaskConical,
  Repeat,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { formatReceiptMoney } from "../../utils/paymentReceipt";
import type {
  BillingCurrency,
  BillingInterval,
  PaymentProviderStatusItem,
} from "../../types";

export interface UnifiedCheckoutSummaryModalProps {
  open: boolean;
  onClose: () => void;
  purchaseType: "membership" | "release_activation";
  productName: string;
  packageLabel?: string;
  releaseTitle?: string;
  billingInterval?: BillingInterval;
  currency: BillingCurrency;
  baseAmount: number;
  discountPct?: number;
  discountLabel?: string;
  finalAmount: number;
  includesSummary: string;
  excludesSummary: string;
  provider?: PaymentProviderStatusItem | null;
  checkoutError?: string | null;
  pendingRef?: string | null;
  pendingAuthUrl?: string | null;
  manualRef?: string;
  onManualRefChange?: (val: string) => void;
  showManualRefLookup?: boolean;
  verifying?: boolean;
  onVerify?: (ref?: string) => void;
  busy?: boolean;
  onPay?: () => void;
  showPayButton?: boolean;
  sandboxAvailable?: boolean;
  sandboxBusy?: boolean;
  onStartSandbox?: () => void;
  showSandboxButton?: boolean;
  payLabel?: string;
}

/**
 * Single shared KeedoHub checkout summary modal for both:
 * - Artist Membership (recurring monthly / annual subscription)
 * - Release Campaign Kit Activation (one-time per-release payment)
 *
 * Uses Paystack exclusively. Server remains authoritative for all final charges,
 * discounts, and entitlement activation.
 */
export function UnifiedCheckoutSummaryModal({
  open,
  onClose,
  purchaseType,
  productName,
  packageLabel,
  releaseTitle,
  billingInterval,
  currency,
  baseAmount,
  discountPct = 0,
  discountLabel,
  finalAmount,
  includesSummary,
  excludesSummary,
  provider,
  checkoutError,
  pendingRef,
  pendingAuthUrl,
  manualRef = "",
  onManualRefChange,
  showManualRefLookup = false,
  verifying = false,
  onVerify,
  busy = false,
  onPay,
  showPayButton = true,
  sandboxAvailable = false,
  sandboxBusy = false,
  onStartSandbox,
  showSandboxButton = false,
  payLabel,
}: UnifiedCheckoutSummaryModalProps) {
  if (!open) return null;

  const isRecurring = purchaseType === "membership";
  const discountAmount = Math.max(0, Math.round((baseAmount - finalAmount) * 100) / 100);
  const effectiveProvider: PaymentProviderStatusItem = provider || {
    provider: "paystack",
    label: "Paystack",
    configured: false,
    webhookConfigured: false,
    mode: "unconfigured",
    missingEnvVars: [],
    supportedCurrencies: ["NGN", "USD"],
    supportsDirectCheckout: false,
    summary: "Awaiting Paystack server configuration.",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={isRecurring ? "Membership Checkout Summary" : "Release Campaign Kit Checkout Summary"}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with unmistakable Payment Type indicator */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div
              className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${
                isRecurring ? "text-sky-400" : "text-emerald-400"
              }`}
            >
              {isRecurring ? <Repeat className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>
                {isRecurring
                  ? `Recurring Membership · ${billingInterval === "annual" ? "Annual" : "Monthly"}`
                  : "One-Time Release Purchase · Does Not Renew"}
              </span>
            </div>
            <h3 className="text-lg font-bold tracking-tight text-[var(--bento-text)]">
              {isRecurring ? productName : `Activate ${releaseTitle || productName}`}
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              {isRecurring
                ? "Your ongoing access to KeedoHub tools, limits, and member campaign-kit discounts."
                : "Creative production and campaign deliverables strictly for this release."}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Exact Order Breakdown (Server-Authoritative Summary) */}
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden text-xs">
          <div className="px-4 py-2 border-b border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--bento-muted)]">
            <span>Purchase Summary</span>
            <span>{currency}</span>
          </div>
          <div className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[var(--bento-muted)]">Product</span>
              <span className="font-semibold text-[var(--bento-text)] text-right">{productName}</span>
            </div>
            {packageLabel && (
              <div className="flex items-start justify-between gap-3">
                <span className="text-[var(--bento-muted)]">Package</span>
                <span className="font-medium text-[var(--bento-text)] text-right">{packageLabel}</span>
              </div>
            )}
            {releaseTitle && (
              <div className="flex items-start justify-between gap-3">
                <span className="text-[var(--bento-muted)]">Release</span>
                <span className="font-semibold text-[var(--bento-text)] text-right">{releaseTitle}</span>
              </div>
            )}
            <div className="flex items-start justify-between gap-3">
              <span className="text-[var(--bento-muted)]">Payment Type</span>
              <span className="font-semibold text-[var(--bento-text)] text-right">
                {isRecurring
                  ? `Subscription (${billingInterval === "annual" ? "billed annually" : "billed monthly"})`
                  : "One-time payment (non-recurring)"}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 pt-2 border-t border-[var(--bento-border)]">
              <span className="text-[var(--bento-muted)]">Base Price</span>
              <span className="font-mono tabular-nums text-[var(--bento-text)]">
                {formatReceiptMoney(baseAmount, currency)}
              </span>
            </div>
            {discountPct > 0 && discountAmount > 0 && (
              <div className="flex items-start justify-between gap-3 text-emerald-500">
                <span>{discountLabel || `${discountPct}% Membership Discount`}</span>
                <span className="font-mono font-semibold tabular-nums">
                  −{formatReceiptMoney(discountAmount, currency)}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3 pt-2.5 border-t border-[var(--bento-border)]">
              <span className="font-bold text-[var(--bento-text)]">Final Payable Amount</span>
              <span className="text-xl font-black font-mono tabular-nums text-[var(--bento-text)]">
                {formatReceiptMoney(finalAmount, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Unambiguous Scope Notice */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1">
            <p className="font-bold text-emerald-500">Included</p>
            <p className="text-[var(--bento-muted)] leading-snug">{includesSummary}</p>
          </div>
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-1">
            <p className="font-bold text-[var(--bento-text)]">Not Included</p>
            <p className="text-[var(--bento-muted)] leading-snug">{excludesSummary}</p>
          </div>
        </div>

        {/* Single Paystack Gateway Block */}
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
            <div>
              <p className="font-bold text-[var(--bento-text)]">Paystack Checkout</p>
              <p className="text-[11px] text-[var(--bento-muted)]">
                {effectiveProvider.configured
                  ? effectiveProvider.mode === "test"
                    ? "Test mode active — test cards only (no real charge)."
                    : "Server-verified checkout & HMAC webhook confirmation."
                  : "Currently unavailable on this server."}
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)] shrink-0">
            {effectiveProvider.configured
              ? effectiveProvider.mode === "test"
                ? "TEST"
                : "READY"
              : "UNCONFIGURED"}
          </span>
        </div>

        {effectiveProvider.configured && effectiveProvider.mode === "test" && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-start gap-2">
            <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>Paystack Test Mode is enabled. Use test cards only — no real funds are charged.</span>
          </div>
        )}

        {!effectiveProvider.configured && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <div className="space-y-1">
              <p className="font-bold">Paystack server key not configured</p>
              <p className="text-[11px] opacity-90">{effectiveProvider.summary}</p>
              {sandboxAvailable && (
                <p className="text-[11px] font-semibold">
                  Use Sandbox Test Payment below to preview checkout without real charges.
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
                <span>Proceed to Paystack</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {onVerify && (
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => onVerify(pendingRef)}
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  {verifying ? "Checking..." : "I Paid — Verify"}
                </button>
              )}
            </div>
          </div>
        )}

        {showManualRefLookup && onManualRefChange && onVerify && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--bento-border)]">
            <label className="text-[11px] font-semibold text-[var(--bento-muted)] block">
              Already paid? Verify by Paystack reference
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualRef}
                onChange={(e) => onManualRefChange(e.target.value)}
                placeholder="ref_kdh_..."
                className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs font-mono text-[var(--bento-text)]"
              />
              <button
                type="button"
                disabled={verifying || !manualRef.trim()}
                onClick={() => onVerify()}
                className="rounded-lg border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
              >
                {verifying ? "..." : "Verify"}
              </button>
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            Close
          </button>
          {showSandboxButton && onStartSandbox && (
            <button
              type="button"
              disabled={sandboxBusy}
              onClick={onStartSandbox}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-black cursor-pointer disabled:opacity-50"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>{sandboxBusy ? "Opening..." : "Test Payment (Sandbox)"}</span>
            </button>
          )}
          {showPayButton && effectiveProvider.configured && onPay && (
            <button
              type="button"
              disabled={busy}
              onClick={onPay}
              className="rounded-xl bg-[#FF1E1E] hover:bg-[#e01919] px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Initializing..."
                : payLabel || `Pay ${formatReceiptMoney(finalAmount, currency)} with Paystack`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
