import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  FlaskConical,
  Landmark,
  Loader2,
  Lock,
  Receipt,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type { BillingCurrency, PaymentProviderId } from "../../types";
import {
  buildReceiptNumber,
  downloadReceiptHtml,
  formatReceiptMoney,
  type PaymentReceiptData,
} from "../../utils/paymentReceipt";
import { PaymentReceiptModal } from "./PaymentReceiptModal";

type SimulatedMethod = "card_success" | "bank_transfer" | "card_decline";

export interface SandboxCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  provider: PaymentProviderId;
  reference: string;
  itemTitle: string;
  itemSubtitle: string;
  billingCycleLabel?: string;
  amount: number;
  currency: BillingCurrency;
  customerName?: string;
  customerEmail?: string;
  workspaceName?: string;
  footnote?: string;
  continueLabel?: string;
  onComplete: (outcome: "succeeded" | "failed") => Promise<{
    verified: boolean;
    message?: string;
    error?: string;
  }>;
  onSucceeded?: () => Promise<void> | void;
}

export function SandboxCheckoutModal({
  open,
  onClose,
  provider,
  reference,
  itemTitle,
  itemSubtitle,
  billingCycleLabel,
  amount,
  currency,
  customerName,
  customerEmail,
  workspaceName,
  footnote,
  continueLabel = "Continue",
  onComplete,
  onSucceeded,
}: SandboxCheckoutModalProps) {
  const [method, setMethod] = useState<SimulatedMethod>("card_success");
  const [stage, setStage] = useState<"select" | "processing" | "success" | "failed">("select");
  const [statusLine, setStatusLine] = useState("");
  const [resultMessage, setResultMessage] = useState("");
  const [completedAt, setCompletedAt] = useState("");
  const [copiedRef, setCopiedRef] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);

  if (!open) return null;

  const providerLabel = provider === "flutterwave" ? "Flutterwave" : "Paystack";
  const providerColor = provider === "flutterwave" ? "text-amber-400" : "text-sky-400";
  const methodLabel =
    method === "bank_transfer"
      ? "Test Bank Transfer"
      : method === "card_decline"
      ? "Test Card •••• 0002"
      : "Test Card •••• 4081";

  const receiptData: PaymentReceiptData = {
    receiptNumber: buildReceiptNumber(reference, completedAt || undefined),
    reference,
    status: stage === "success" ? "succeeded" : "failed",
    isSandbox: true,
    provider,
    paymentMethodLabel: methodLabel,
    title: itemTitle,
    description: itemSubtitle,
    billingCycleLabel: billingCycleLabel || "One-time",
    amount,
    currency,
    issuedAt: completedAt || new Date().toISOString(),
    customerName: customerName || workspaceName,
    customerEmail,
    workspaceName,
    failureReason: stage === "failed" ? resultMessage : undefined,
    footnote:
      footnote ||
      "Sandbox test receipt generated for preview only. No card was billed and no live payment occurred.",
  };

  const handleAuthorize = async () => {
    setStage("processing");
    setStatusLine(`Connecting to ${providerLabel} Sandbox Simulator…`);
    setResultMessage("");

    await new Promise((r) => setTimeout(r, 450));
    setStatusLine("Authorizing simulated test payment…");
    await new Promise((r) => setTimeout(r, 550));
    setStatusLine("Verifying transaction reference with KeedoHub server…");

    const outcome: "succeeded" | "failed" = method === "card_decline" ? "failed" : "succeeded";
    try {
      const res = await onComplete(outcome);
      setCompletedAt(new Date().toISOString());
      if (res.verified) {
        setResultMessage(res.message || "Simulated payment verified and unlocked.");
        setStage("success");
        // IMPORTANT: Do NOT call onSucceeded() here — parent may unmount this modal immediately
        // when switching locked -> unlocked! Wait until user clicks Continue.
      } else {
        setResultMessage(res.error || res.message || "Simulated test payment was declined.");
        setStage("failed");
      }
    } catch (err: any) {
      setCompletedAt(new Date().toISOString());
      setResultMessage(err?.message || "Simulated test payment was declined.");
      setStage("failed");
    }
  };

  const handleContinueAfterSuccess = async () => {
    setContinuing(true);
    try {
      await onSucceeded?.();
    } finally {
      setContinuing(false);
      setShowReceipt(false);
      setStage("select");
      setMethod("card_success");
      setResultMessage("");
      onClose();
    }
  };

  const handleResetAndClose = () => {
    if (stage === "success") {
      void handleContinueAfterSuccess();
      return;
    }
    setShowReceipt(false);
    setStage("select");
    setMethod("card_success");
    setResultMessage("");
    onClose();
  };

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      /* ignore clipboard refusal */
    }
  };

  if (showReceipt) {
    return (
      <PaymentReceiptModal
        receipt={receiptData}
        onClose={() => setShowReceipt(false)}
        primaryCtaLabel={stage === "success" ? continueLabel : "Back to Checkout"}
        onPrimaryCta={
          stage === "success"
            ? handleContinueAfterSuccess
            : () => {
                setShowReceipt(false);
              }
        }
        secondaryCtaLabel={stage === "success" ? "Back to Summary" : "Try Another Method"}
        onSecondaryCta={() => {
          setShowReceipt(false);
          if (stage === "failed") setStage("select");
        }}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={() => stage !== "processing" && !continuing && handleResetAndClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/[0.16] bg-[#0B0B0E] text-white shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={`${providerLabel} Sandbox Test Checkout`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Mode Banner */}
        <div
          className={`px-4 py-2 border-b flex items-center justify-between gap-2 ${
            stage === "success"
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
              : stage === "failed"
              ? "bg-red-500/15 border-red-500/30 text-red-300"
              : "bg-amber-500/15 border-amber-500/30 text-amber-300"
          }`}
        >
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-[0.16em]">
            {stage === "success" ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Payment Verified · Sandbox Test</span>
              </>
            ) : stage === "failed" ? (
              <>
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Payment Declined · Sandbox Test</span>
              </>
            ) : (
              <>
                <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                <span>Sandbox Test Mode · No Real Charge</span>
              </>
            )}
          </div>
          {stage !== "processing" && !continuing && (
            <button
              type="button"
              onClick={handleResetAndClose}
              className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Close test checkout"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Hosted-style Checkout Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-white/[0.02]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider">
              <span className={providerColor}>{providerLabel} Test Checkout</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400 truncate">KeedoHub</span>
            </div>
            <p className="text-sm font-bold text-white truncate mt-0.5">{itemTitle}</p>
            <p className="text-[11px] text-zinc-400 truncate">{itemSubtitle}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xl font-black tabular-nums tracking-tight text-white">
              {formatReceiptMoney(amount, currency)}
            </p>
            <p className="text-[10px] font-mono text-zinc-500">{currency}</p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {stage === "select" && (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[11px]">
                <span className="text-zinc-400 truncate">{customerEmail || "Test workspace"}</span>
                <span className="font-mono text-[10px] text-zinc-300 shrink-0">{reference}</span>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Choose Test Outcome
                </p>

                <button
                  type="button"
                  onClick={() => setMethod("card_success")}
                  className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                    method === "card_success"
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-white/[0.10] bg-white/[0.02] hover:border-white/[0.20]"
                  }`}
                >
                  <CreditCard className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">Test Card · •••• 4081</span>
                      <span className="font-mono text-[9px] font-bold uppercase text-emerald-400">
                        Approves
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Simulates a verified card payment, shows confirmation, and generates a receipt.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMethod("bank_transfer")}
                  className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                    method === "bank_transfer"
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-white/[0.10] bg-white/[0.02] hover:border-white/[0.20]"
                  }`}
                >
                  <Landmark className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">Test Bank Transfer</span>
                      <span className="font-mono text-[9px] font-bold uppercase text-sky-400">
                        Instant
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Simulates instant bank settlement and generates a receipt.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMethod("card_decline")}
                  className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                    method === "card_decline"
                      ? "border-red-500/60 bg-red-500/10"
                      : "border-white/[0.10] bg-white/[0.02] hover:border-white/[0.20]"
                  }`}
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">Test Card · •••• 0002</span>
                      <span className="font-mono text-[9px] font-bold uppercase text-red-400">
                        Declines
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Simulates a declined card so you can inspect the failure screen and retry flow.
                    </p>
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleAuthorize()}
                className="w-full rounded-xl bg-[#FF1E1E] hover:bg-[#e01919] py-3 px-4 text-xs font-black uppercase tracking-wider text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {method === "card_decline"
                    ? `Simulate Decline · ${formatReceiptMoney(amount, currency)}`
                    : `Pay ${formatReceiptMoney(amount, currency)} (Test)`}
                </span>
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[10px] text-zinc-500">
                <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
                <span>Simulated checkout — no card is billed and no live keys are required.</span>
              </p>
            </>
          )}

          {stage === "processing" && (
            <div className="py-10 flex flex-col items-center text-center space-y-3">
              <Loader2 className="w-9 h-9 text-[#FF1E1E] animate-spin" />
              <p className="text-base font-bold text-white">Processing Test Payment</p>
              <p className="text-xs text-zinc-400 max-w-xs">{statusLine}</p>
            </div>
          )}

          {stage === "success" && (
            <div className="py-2 flex flex-col items-center text-center space-y-4">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-md animate-pulse" />
                <div className="relative w-16 h-16 rounded-full bg-emerald-500/15 border-2 border-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xl font-black tracking-tight text-white">Payment Successful!</p>
                <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
                  {resultMessage}
                </p>
              </div>

              <div className="w-full rounded-xl border border-white/[0.10] bg-white/[0.03] p-3.5 text-left space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Receipt No.</span>
                  <span className="font-mono font-bold text-white">{receiptData.receiptNumber}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Reference</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyRef()}
                    className="inline-flex items-center gap-1 font-mono text-zinc-200 hover:text-white cursor-pointer"
                  >
                    <span className="truncate max-w-[170px]">{reference}</span>
                    {copiedRef ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-zinc-400 shrink-0" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Method</span>
                  <span className="text-zinc-200">{methodLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
                  <span className="text-zinc-400 font-semibold">Amount (Test)</span>
                  <span className="text-base font-black text-emerald-400 tabular-nums">
                    {formatReceiptMoney(amount, currency)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 w-full">
                <button
                  type="button"
                  onClick={() => setShowReceipt(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.10] py-2.5 px-3 text-xs font-bold text-white cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>View Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadReceiptHtml(receiptData)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.10] py-2.5 px-3 text-xs font-bold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>

              <button
                type="button"
                disabled={continuing}
                onClick={() => void handleContinueAfterSuccess()}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-xs font-black uppercase tracking-wider text-white cursor-pointer disabled:opacity-60"
              >
                {continuing ? "Opening…" : continueLabel}
              </button>
            </div>
          )}

          {stage === "failed" && (
            <div className="py-2 flex flex-col items-center text-center space-y-4">
              <div className="relative w-16 h-16 rounded-full bg-red-500/15 border-2 border-red-400 flex items-center justify-center">
                <XCircle className="w-8 h-8 text-red-400" />
              </div>

              <div className="space-y-1">
                <p className="text-xl font-black tracking-tight text-white">Payment Failed</p>
                <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
                  {resultMessage}
                </p>
              </div>

              <div className="w-full rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-left text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-red-200/70">Reference</span>
                  <span className="font-mono text-red-100">{reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-red-200/70">Status</span>
                  <span className="font-mono font-bold text-red-300">DECLINED (TEST)</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 w-full">
                <button
                  type="button"
                  onClick={() => setShowReceipt(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.10] py-2.5 px-3 text-xs font-bold text-white cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Attempt Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadReceiptHtml(receiptData)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.10] py-2.5 px-3 text-xs font-bold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>

              <div className="flex gap-2 w-full">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="flex-1 rounded-xl border border-white/[0.15] py-2.5 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => setStage("select")}
                  className="flex-1 rounded-xl bg-[#FF1E1E] hover:bg-[#e01919] py-2.5 text-xs font-black uppercase tracking-wider text-white cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
