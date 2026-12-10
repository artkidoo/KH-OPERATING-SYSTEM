import { jsPDF } from "jspdf";
import { api } from "../services/api";
import {
  computeFinancialSummary,
  formatMoney,
  parseRolloutMilestones,
  parseSplitSheet,
  resolveDocumentArchetype,
  resolveVisualTokens,
} from "../data/documentLayoutSpecs";

function slugify(name: string): string {
  return (
    String(name || "keedohub-document")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "keedohub-document"
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r || 220, g || 38, b || 38];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [220, 38, 38];
}

export async function exportAuthorizedDocumentPdf(
  workspaceId: string,
  docId: string,
  _element?: HTMLElement | null
): Promise<void> {
  const { document } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const template = (document.templateSnapshot || {}) as any;
  const identity = (document.identitySnapshot || {}) as any;
  const values = (document.resolvedValues || {}) as Record<string, string>;
  const archetype = resolveDocumentArchetype(template.id || document.templateId, template.documentType);
  const tokens = resolveVisualTokens(template, identity, document.designFamily);
  const [ar, ag, ab] = hexToRgb(tokens.accent);
  const [sr, sg, sb] = hexToRgb(tokens.secondary);

  const isLetter = document.pageFormat === "Letter";
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: isLetter ? "letter" : "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  const displayName = String(identity.displayName || values.organizationName || values.stageName || "KeedoHub Workspace");
  const ownerName = String(identity.ownerName || values.issuedBy || "Authorized Signatory");
  const currency = values.currency || identity.currency || "USD";
  const refNum = values.reference || document.id;
  const issueDate = values.date || values.effectiveDate || values.dispatchDate || String(document.approvedAt || "").slice(0, 10);

  let y = 52;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 54) {
      pdf.addPage();
      y = 52;
      if (archetype.isDarkTheme) {
        pdf.setFillColor(17, 18, 22);
        pdf.rect(0, 0, pageWidth, pageHeight, "F");
      }
    }
  };

  if (archetype.isDarkTheme) {
    pdf.setFillColor(17, 18, 22);
    pdf.rect(0, 0, pageWidth, pageHeight, "F");
  }

  // Top accent strip
  pdf.setFillColor(ar, ag, ab);
  pdf.rect(0, 0, pageWidth, 6, "F");

  // Header Masthead
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(ar, ag, ab);
  pdf.text(`${archetype.classificationCode}  ·  ${archetype.classificationLabel}`, margin, y);
  y += 16;

  pdf.setFontSize(20);
  pdf.setTextColor(archetype.isDarkTheme ? 248 : 15, archetype.isDarkTheme ? 250 : 23, archetype.isDarkTheme ? 252 : 42);
  const titleText = String(values.title || values.trackTitle || values.headline || document.title || template.name || displayName);
  pdf.text(titleText, margin, y);
  y += 18;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(archetype.isDarkTheme ? 160 : 100, archetype.isDarkTheme ? 174 : 116, archetype.isDarkTheme ? 192 : 139);
  pdf.text(`${displayName}  ·  Ref: ${refNum}  ·  ${issueDate}`, margin, y);
  y += 14;

  pdf.setDrawColor(ar, ag, ab);
  pdf.setLineWidth(1.5);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 22;

  const writeSection = (label: string, content: string) => {
    if (!content) return;
    ensureSpace(46);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(label.toUpperCase(), margin, y);
    y += 13;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor(archetype.isDarkTheme ? 226 : 30, archetype.isDarkTheme ? 232 : 41, archetype.isDarkTheme ? 240 : 59);
    const lines = pdf.splitTextToSize(content, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(16);
      pdf.text(line, margin, y);
      y += 14;
    }
    y += 10;
  };

  if (archetype.layoutMode === "financial-table") {
    const summary = computeFinancialSummary(values.lineItems, values.taxRate, currency);
    writeSection("Counterparty / Client", `${values.clientName || "Client"}${values.clientEmail ? ` (${values.clientEmail})` : ""}`);

    // Table Header
    ensureSpace(50);
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, maxWidth, 22, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(255, 255, 255);
    pdf.text("DESCRIPTION", margin + 8, y + 14);
    pdf.text("QTY", margin + maxWidth - 190, y + 14, { align: "right" });
    pdf.text("RATE", margin + maxWidth - 95, y + 14, { align: "right" });
    pdf.text("TOTAL", margin + maxWidth - 8, y + 14, { align: "right" });
    y += 26;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    for (const row of summary.rows) {
      ensureSpace(22);
      pdf.setTextColor(15, 23, 42);
      const descLines = pdf.splitTextToSize(row.description, maxWidth - 220) as string[];
      pdf.text(descLines[0] || row.description, margin + 8, y + 10);
      pdf.text(String(row.qty), margin + maxWidth - 190, y + 10, { align: "right" });
      pdf.text(formatMoney(row.unitPrice, summary.currency), margin + maxWidth - 95, y + 10, { align: "right" });
      pdf.text(formatMoney(row.lineTotal, summary.currency), margin + maxWidth - 8, y + 10, { align: "right" });
      y += 20;
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.5);
      pdf.line(margin, y - 4, margin + maxWidth, y - 4);
    }

    y += 10;
    ensureSpace(70);
    const boxX = margin + maxWidth - 210;
    pdf.setFont("helvetica", "normal");
    pdf.text("Subtotal:", boxX, y);
    pdf.text(formatMoney(summary.subtotal, summary.currency), margin + maxWidth - 8, y, { align: "right" });
    y += 16;
    pdf.text(`Tax (${summary.taxRatePct}%):`, boxX, y);
    pdf.text(formatMoney(summary.taxAmount, summary.currency), margin + maxWidth - 8, y, { align: "right" });
    y += 16;
    pdf.setFillColor(ar, ag, ab);
    pdf.rect(boxX - 6, y - 12, 216, 24, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(255, 255, 255);
    pdf.text("TOTAL:", boxX, y + 4);
    pdf.text(formatMoney(summary.grandTotal, summary.currency), margin + maxWidth - 8, y + 4, { align: "right" });
    y += 32;

    if (values.bankDetails || identity.bankSummary) {
      writeSection("Remittance Instructions", values.bankDetails || identity.bankSummary);
    }
    if (values.notes || values.deliveryTerms) {
      writeSection("Notes & Terms", values.notes || values.deliveryTerms);
    }
  } else if (archetype.layoutMode === "split-ledger") {
    const splits = parseSplitSheet(values.splitsTable, ownerName);
    ensureSpace(50);
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, maxWidth, 22, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(255, 255, 255);
    pdf.text("CONTRIBUTOR", margin + 8, y + 14);
    pdf.text("ROLE", margin + 170, y + 14);
    pdf.text("PUB %", margin + maxWidth - 135, y + 14, { align: "right" });
    pdf.text("MASTER %", margin + maxWidth - 75, y + 14, { align: "right" });
    pdf.text("PRO", margin + maxWidth - 8, y + 14, { align: "right" });
    y += 26;
    pdf.setFont("helvetica", "normal");
    for (const r of splits.rows) {
      ensureSpace(22);
      pdf.setTextColor(15, 23, 42);
      pdf.text(r.name, margin + 8, y + 10);
      pdf.text(r.role, margin + 170, y + 10);
      pdf.text(`${r.publishingPct}%`, margin + maxWidth - 135, y + 10, { align: "right" });
      pdf.text(`${r.masterPct}%`, margin + maxWidth - 75, y + 10, { align: "right" });
      pdf.text(r.pro, margin + maxWidth - 8, y + 10, { align: "right" });
      y += 20;
    }
    y += 8;
    pdf.setFont("helvetica", "bold");
    pdf.text(
      `Ownership Verification: ${splits.totalPublishingPct}% Publishing / ${splits.totalMasterPct}% Master (${splits.isBalanced ? "100% Balanced" : "Check Imbalance"})`,
      margin,
      y
    );
    y += 22;
    if (values.ipTerms) writeSection("Master & Publishing Terms", values.ipTerms);
  } else if (archetype.layoutMode === "rollout-matrix") {
    const milestones = parseRolloutMilestones(values.milestones);
    for (const m of milestones) {
      writeSection(`${m.phase} (${m.timing})`, m.deliverable);
    }
    if (values.dspStrategy) writeSection("DSP & Editorial Strategy", values.dspStrategy);
    if (values.teamCredits) writeSection("Team Credits", values.teamCredits);
  } else if (archetype.layoutMode === "stationery-suite") {
    ensureSpace(160);
    pdf.setFillColor(sr, sg, sb);
    pdf.roundedRect(margin, y, 240, 136, 6, 6, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(displayName, margin + 16, y + 32);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(identity.sector || "Brand Identity", margin + 16, y + 48);
    pdf.text("FRONT SPEC · 3.5 × 2.0 IN", margin + 16, y + 120);

    pdf.setDrawColor(ar, ag, ab);
    pdf.roundedRect(margin + 260, y, 240, 136, 6, 6, "S");
    pdf.setTextColor(15, 23, 42);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text(values.contactName || ownerName, margin + 276, y + 32);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(values.jobTitle || "Director", margin + 276, y + 48);
    pdf.text(identity.email || "", margin + 276, y + 76);
    pdf.text(identity.phone || identity.website || "", margin + 276, y + 92);
    y += 160;
    writeSection("Email Signature Block", `${values.contactName || ownerName} — ${values.jobTitle || "Director"} · ${displayName}\n${[identity.email, identity.phone, identity.website].filter(Boolean).join(" | ")}`);
  } else {
    for (const field of template.fields || []) {
      const val = values[field.key];
      if (!val) continue;
      writeSection(field.label, val);
    }
  }

  if (archetype.requiresSignatures) {
    ensureSpace(80);
    y += 12;
    pdf.setDrawColor(100, 116, 139);
    pdf.setLineWidth(0.75);
    pdf.line(margin, y + 24, margin + 190, y + 24);
    pdf.line(margin + 250, y + 24, margin + 440, y + 24);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(archetype.isDarkTheme ? 248 : 15, archetype.isDarkTheme ? 250 : 23, archetype.isDarkTheme ? 252 : 42);
    pdf.text(ownerName, margin, y + 38);
    pdf.text(values.clientName || values.receivedBy || "Counterparty Signatory", margin + 250, y + 38);
  }

  // Page numbers & clean footer across every page
  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 128, 140);
    pdf.text(`${displayName} · Authorized ${document.id}`, margin, pageHeight - 24);
    pdf.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 24, { align: "right" });
  }

  pdf.save(`${slugify(document.title)}.pdf`);
}

export async function downloadAuthorizedDocumentHtmlFile(
  workspaceId: string,
  docId: string
): Promise<void> {
  const { document, html } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement("a");
  a.href = url;
  a.download = `${slugify(document.title)}.html`;
  window.document.body.appendChild(a);
  a.click();
  window.document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function printAuthorizedDocumentById(
  workspaceId: string,
  docId: string
): Promise<void> {
  const { html } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const iframe = window.document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.srcdoc = html;
  window.document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  };
}
