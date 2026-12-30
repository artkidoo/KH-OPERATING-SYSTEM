import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FlaskConical,
  Printer,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import {
  downloadReceiptHtml,
  formatReceiptDate,
  formatReceiptMoney,
  type PaymentReceiptData,
} from "../../utils/paymentReceipt";

interface PaymentReceiptModalProps {
  receipt: PaymentReceiptData | null;
  onClose: () => void;
  primaryCtaLabel?: string;
  onPrimaryCta?: () => Promise<void> | void;
  secondaryCtaLabel?: string;
  onSecondaryCta?: () => void;
}

export function PaymentReceiptModal({
  receipt,
  onClose,
  primaryCtaLabel,
  onPrimaryCta,
  secondaryCtaLabel,
  onSecondaryCta,
}: PaymentReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!receipt) return null;

  const isSuccess = receipt.status === "succeeded";
  const isFailed = receipt.status === "failed" || receipt.status === "disputed";
  const isRefunded = receipt.status === "refunded";
  const providerLabel =
    String(receipt.provider || "paystack") === "flutterwave" ? "Flutterwave (Historical)" : "Paystack";
  const paymentTypeLabel =
    receipt.purchaseType === "release_activation"
      ? "One-Time Release Purchase"
      : receipt.purchaseType === "membership"
      ? "Recurring Membership"
      : receipt.billingCycleLabel || "Payment";

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(receipt.reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard refusal */
    }
  };

  const handlePrimary = async () => {
    if (!onPrimaryCta) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await onPrimaryCta();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/[0.15] bg-[#0B0B0E] text-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="Official Payment Receipt"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Status Banner */}
        <div
          className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${
            receipt.isSandbox
              ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
              : isSuccess
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
              : isFailed
              ? "bg-red-500/15 border-red-500/30 text-red-300"
              : "bg-white/[0.04] border-white/[0.10] text-zinc-300"
          }`}
        >
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-[0.16em]">
            {receipt.isSandbox ? (
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            ) : isSuccess ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : isFailed ? (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            ) : isRefunded ? (
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Clock className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {receipt.isSandbox
                ? `Sandbox Test Receipt · ${isSuccess ? "Test Paid" : receipt.status}`
                : isSuccess
                ? "Verified Official Receipt"
                : isFailed
                ? "Payment Failed — Attempt Receipt"
                : `Receipt · ${receipt.status}`}
            </span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* Header with Brand + Stamp */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.10]">
            <div>
              <p className="text-lg font-black tracking-tight text-white">
                KEEDO<span className="text-[#FF1E1E]">HUB</span>
              </p>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400 mt-0.5">
                Payment Receipt
              </p>
              <p className="font-mono text-[11px] text-zinc-300 mt-1">{receipt.receiptNumber}</p>
            </div>
            <div className="text-right space-y-1.5">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-md border font-mono text-[10px] font-black uppercase tracking-[0.14em] ${
                  isSuccess
                    ? receipt.isSandbox
                      ? "bg-amber-500/15 border-amber-500/50 text-amber-300"
                      : "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                    : isFailed
                    ? "bg-red-500/15 border-red-500/50 text-red-300"
                    : "bg-white/[0.06] border-white/[0.16] text-zinc-200"
                }`}
              >
                {isSuccess ? (receipt.isSandbox ? "TEST PAID" : "PAID") : receipt.status.toUpperCase()}
              </span>
              <p className="text-[11px] text-zinc-400">{formatReceiptDate(receipt.issuedAt)}</p>
            </div>
          </div>

          {/* Parties & Gateway */}
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-1 min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Billed To</p>
              <p className="font-bold text-white truncate">
                {receipt.customerName || receipt.workspaceName || "KeedoHub Artist"}
              </p>
              {receipt.customerEmail && (
                <p className="text-[11px] text-zinc-400 truncate">{receipt.customerEmail}</p>
              )}
              {receipt.workspaceName && receipt.workspaceName !== receipt.customerName && (
                <p className="text-[11px] text-zinc-500 truncate">{receipt.workspaceName}</p>
              )}
            </div>
            <div className="space-y-1 min-w-0 text-right">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Gateway</p>
              <p className="font-bold text-white">
                {providerLabel}
                {receipt.isSandbox ? " (Test)" : ""}
              </p>
              {receipt.paymentMethodLabel && (
                <p className="text-[11px] text-zinc-400 truncate">{receipt.paymentMethodLabel}</p>
              )}
              <p className="text-[11px] text-zinc-500">{receipt.currency}</p>
            </div>
          </div>

          {/* Transaction Reference */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                Transaction Reference
              </p>
              <p className="font-mono text-xs text-zinc-200 truncate">{receipt.reference}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyRef()}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.10] px-2.5 py-1.5 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>

          {/* Line Item Breakdown */}
          <div className="rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="bg-white/[0.03] px-3.5 py-2 flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-400">
              <span>Item</span>
              <span>Amount</span>
            </div>
            <div className="px-3.5 py-3 flex items-start justify-between gap-3 border-t border-white/[0.06]">
              <div className="min-w-0">
                <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-400 mb-0.5">
                  {paymentTypeLabel}
                </p>
                <p className="text-xs font-bold text-white">{receipt.title}</p>
                {receipt.releaseTitle && (
                  <p className="text-[11px] text-zinc-300 mt-0.5">Release: {receipt.releaseTitle}</p>
                )}
                {receipt.description && (
                  <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{receipt.description}</p>
                )}
                {receipt.billingCycleLabel && (
                  <p className="font-mono text-[10px] text-zinc-500 mt-1">{receipt.billingCycleLabel}</p>
                )}
              </div>
              <p className="text-sm font-bold text-white tabular-nums shrink-0">
                {formatReceiptMoney(
                  receipt.listAmount && receipt.listAmount > receipt.amount
                    ? receipt.listAmount
                    : receipt.amount,
                  receipt.currency
                )}
              </p>
            </div>
            {receipt.listAmount && receipt.discountAmount && receipt.discountAmount > 0 && (
              <div className="px-3.5 py-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-emerald-400">
                <span>{receipt.discountLabel || `${receipt.discountPct || 0}% Membership Discount`}</span>
                <span className="font-semibold tabular-nums">
                  −{formatReceiptMoney(receipt.discountAmount, receipt.currency)}
                </span>
              </div>
            )}
            <div className="px-3.5 py-3 bg-white/[0.03] border-t border-white/[0.08] flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-300">
                {isSuccess ? (receipt.isSandbox ? "Total (Test Mode)" : "Final Amount Paid") : "Final Payable Total"}
              </span>
              <span className="text-xl font-black text-white tabular-nums tracking-tight">
                {formatReceiptMoney(receipt.amount, receipt.currency)}
              </span>
            </div>
          </div>

          {receipt.failureReason && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 leading-relaxed">
              <span className="font-bold">Reason: </span>
              {receipt.failureReason}
            </div>
          )}

          {receipt.footnote && (
            <p className="text-[10px] text-zinc-500 leading-relaxed">{receipt.footnote}</p>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-4 sm:px-6 border-t border-white/[0.10] bg-white/[0.02] space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => downloadReceiptHtml(receipt)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.10] px-3 py-2.5 text-xs font-bold text-white cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Receipt</span>
            </button>
            <button
              type="button"
              onClick={() => {
                downloadReceiptHtml(receipt);
                try {
                  window.print();
                } catch {
                  /* ignore print block inside sandboxed iframe */
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.10] px-3 py-2.5 text-xs font-bold text-white cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
          <div className="flex gap-2">
            {secondaryCtaLabel && onSecondaryCta && (
              <button
                type="button"
                disabled={busy}
                onClick={onSecondaryCta}
                className="flex-1 rounded-xl border border-white/[0.14] py-2.5 px-4 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
              >
                {secondaryCtaLabel}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePrimary()}
              className={`flex-1 rounded-xl py-2.5 px-4 text-xs font-black uppercase tracking-wider text-white cursor-pointer transition-colors disabled:opacity-60 ${
                isSuccess
                  ? "bg-emerald-600 hover:bg-emerald-500"
                  : isFailed
                  ? "bg-[#FF1E1E] hover:bg-[#e01919]"
                  : "bg-[#FF1E1E] hover:bg-[#e01919]"
              }`}
            >
              {busy ? "Opening…" : primaryCtaLabel || "Done"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
