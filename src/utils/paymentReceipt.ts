import type { BillingCurrency, PaymentProviderId } from "../types";

export interface PaymentReceiptData {
  receiptNumber: string;
  reference: string;
  status: "succeeded" | "failed" | "pending" | "refunded" | "abandoned" | "disputed";
  isSandbox?: boolean;
  provider: PaymentProviderId | "flutterwave";
  purchaseType?: "membership" | "release_activation";
  releaseTitle?: string;
  paymentMethodLabel?: string;
  title: string;
  description?: string;
  billingCycleLabel?: string;
  listAmount?: number;
  discountPct?: number;
  discountAmount?: number;
  discountLabel?: string;
  amount: number;
  currency: BillingCurrency;
  issuedAt: string;
  customerName?: string;
  customerEmail?: string;
  workspaceName?: string;
  failureReason?: string;
  footnote?: string;
}

export function formatReceiptMoney(amount: number, currency: BillingCurrency): string {
  if (currency === "NGN") {
    return `₦${Math.round(amount).toLocaleString("en-NG")}`;
  }
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function buildReceiptNumber(reference: string, issuedAt?: string): string {
  const datePart = (issuedAt || new Date().toISOString()).slice(0, 10).replace(/-/g, "");
  const cleanRef = String(reference || "TX")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  const suffix = cleanRef.slice(-6) || "000001";
  return `KDH-${datePart}-${suffix}`;
}

export function formatReceiptDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getStatusStamp(receipt: PaymentReceiptData): { label: string; color: string; bg: string; border: string } {
  if (receipt.status === "succeeded") {
    return receipt.isSandbox
      ? { label: "TEST PAID", color: "#b45309", bg: "#fef3c7", border: "#f59e0b" }
      : { label: "PAID", color: "#047857", bg: "#d1fae5", border: "#10b981" };
  }
  if (receipt.status === "failed" || receipt.status === "disputed") {
    return { label: "FAILED", color: "#b91c1c", bg: "#fee2e2", border: "#ef4444" };
  }
  if (receipt.status === "refunded") {
    return { label: "REFUNDED", color: "#4338ca", bg: "#e0e7ff", border: "#6366f1" };
  }
  return { label: "PENDING", color: "#92400e", bg: "#fef3c7", border: "#f59e0b" };
}

export function downloadReceiptHtml(receipt: PaymentReceiptData): void {
  const stamp = getStatusStamp(receipt);
  const providerLabel =
    String(receipt.provider || "paystack") === "flutterwave" ? "Flutterwave (Historical)" : "Paystack";
  const formattedAmount = formatReceiptMoney(receipt.amount, receipt.currency);
  const formattedDate = formatReceiptDate(receipt.issuedAt);
  const sandboxBanner = receipt.isSandbox
    ? `<div class="sandbox-bar">SANDBOX TEST RECEIPT — NO REAL PAYMENT OR CARD CHARGE OCCURRED</div>`
    : "";
  const failureBlock = receipt.failureReason
    ? `<div class="failure-box"><strong>Failure Reason:</strong> ${escapeHtml(receipt.failureReason)}</div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>KeedoHub Receipt — ${escapeHtml(receipt.receiptNumber)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f4f4f5; color: #18181b; padding: 32px 16px; }
  .sheet { max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 36px rgba(0,0,0,0.06); }
  .sandbox-bar { background: #fef3c7; color: #92400e; border-bottom: 1px solid #fcd34d; text-align: center; font-size: 11px; font-weight: 800; letter-spacing: 0.12em; padding: 10px 16px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 28px 32px; border-bottom: 1px solid #e4e4e7; }
  .brand { font-size: 20px; font-weight: 900; letter-spacing: -0.02em; color: #09090b; }
  .brand span { color: #e11d48; }
  .subtitle { font-size: 12px; color: #71717a; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.12em; font-weight: 700; }
  .stamp { display: inline-block; padding: 6px 14px; border-radius: 8px; border: 1.5px solid ${stamp.border}; background: ${stamp.bg}; color: ${stamp.color}; font-size: 11px; font-weight: 900; letter-spacing: 0.14em; }
  .body { padding: 28px 32px; }
  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 28px; }
  .meta-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #71717a; margin-bottom: 4px; }
  .meta-value { font-size: 13px; font-weight: 600; color: #18181b; word-break: break-word; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: #71717a; padding: 10px 0; border-bottom: 1px solid #e4e4e7; }
  th:last-child, td:last-child { text-align: right; }
  td { padding: 14px 0; font-size: 13px; border-bottom: 1px solid #f4f4f5; vertical-align: top; }
  .item-desc { font-size: 12px; color: #71717a; margin-top: 3px; }
  .total-row { display: flex; justify-content: space-between; align-items: baseline; padding: 20px 0 8px; margin-top: 8px; }
  .total-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #52525b; }
  .total-amount { font-size: 28px; font-weight: 900; color: #09090b; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .failure-box { margin-top: 18px; padding: 12px 14px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 12px; }
  .footer { padding: 20px 32px; background: #fafafa; border-top: 1px solid #e4e4e7; font-size: 11px; color: #71717a; display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  .print-btn { display: block; margin: 20px auto 0; background: #09090b; color: #ffffff; border: none; border-radius: 10px; padding: 10px 20px; font-size: 12px; font-weight: 700; cursor: pointer; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { border: none; box-shadow: none; border-radius: 0; }
    .print-btn { display: none; }
  }
</style>
</head>
<body>
  <div class="sheet">
    ${sandboxBanner}
    <div class="header">
      <div>
        <div class="brand">KEEDO<span>HUB</span></div>
        <div class="subtitle">Official Payment Receipt</div>
      </div>
      <div style="text-align:right">
        <div class="stamp">${escapeHtml(stamp.label)}</div>
        <div class="mono" style="margin-top:8px;color:#52525b">${escapeHtml(receipt.receiptNumber)}</div>
      </div>
    </div>
    <div class="body">
      <div class="meta-grid">
        <div>
          <div class="meta-label">Billed To</div>
          <div class="meta-value">${escapeHtml(receipt.customerName || receipt.workspaceName || "KeedoHub Artist")}</div>
          ${receipt.customerEmail ? `<div style="font-size:12px;color:#52525b;margin-top:2px">${escapeHtml(receipt.customerEmail)}</div>` : ""}
          ${receipt.workspaceName && receipt.workspaceName !== receipt.customerName ? `<div style="font-size:12px;color:#71717a;margin-top:2px">Workspace: ${escapeHtml(receipt.workspaceName)}</div>` : ""}
        </div>
        <div>
          <div class="meta-label">Payment Details</div>
          <div class="meta-value">${escapeHtml(providerLabel)}${receipt.isSandbox ? " (Sandbox Test)" : ""}</div>
          ${receipt.paymentMethodLabel ? `<div style="font-size:12px;color:#52525b;margin-top:2px">${escapeHtml(receipt.paymentMethodLabel)}</div>` : ""}
          <div style="font-size:12px;color:#71717a;margin-top:2px">${escapeHtml(formattedDate)}</div>
        </div>
        <div style="grid-column: 1 / -1">
          <div class="meta-label">Transaction Reference</div>
          <div class="meta-value mono">${escapeHtml(receipt.reference)}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th>Cycle</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>${escapeHtml(receipt.title)}</strong>
              ${receipt.releaseTitle ? `<div class="item-desc">Release: ${escapeHtml(receipt.releaseTitle)}</div>` : ""}
              ${receipt.description ? `<div class="item-desc">${escapeHtml(receipt.description)}</div>` : ""}
            </td>
            <td>${escapeHtml(receipt.billingCycleLabel || "One-time")}</td>
            <td><strong>${escapeHtml(formattedAmount)}</strong></td>
          </tr>
          ${
            receipt.listAmount && receipt.discountAmount && receipt.discountAmount > 0
              ? `<tr>
                  <td colspan="2" style="color:#047857;font-size:12px;">
                    Base price: ${escapeHtml(formatReceiptMoney(receipt.listAmount, receipt.currency))} · ${escapeHtml(receipt.discountLabel || `${receipt.discountPct || 0}% membership discount`)}
                  </td>
                  <td style="color:#047857;font-size:12px;font-weight:700;">-${escapeHtml(formatReceiptMoney(receipt.discountAmount, receipt.currency))}</td>
                </tr>`
              : ""
          }
        </tbody>
      </table>

      <div class="total-row">
        <div class="total-label">${receipt.status === "succeeded" ? (receipt.isSandbox ? "Total (Test Mode)" : "Total Paid") : "Order Total"} (${escapeHtml(receipt.currency)})</div>
        <div class="total-amount">${escapeHtml(formattedAmount)}</div>
      </div>
      ${failureBlock}
    </div>
    <div class="footer">
      <div>${escapeHtml(receipt.footnote || "KeedoHub Artist Career Operating Platform · Keep this receipt for your records.")}</div>
      <div>Ref: ${escapeHtml(receipt.reference)}</div>
    </div>
  </div>
  <button class="print-btn" onclick="window.print()">Print or Save as PDF</button>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${receipt.receiptNumber}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
