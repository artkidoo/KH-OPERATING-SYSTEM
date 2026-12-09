import { jsPDF } from "jspdf";
import { api } from "../services/api";

function slugify(name: string): string {
  return (
    String(name || "keedohub-document")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "keedohub-document"
  );
}

export async function exportAuthorizedDocumentPdf(
  workspaceId: string,
  docId: string,
  _element?: HTMLElement | null
): Promise<void> {
  const { document } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  let y = 54;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text(String(document.title || document.templateName || "Authorized Document"), 44, y);
  y += 22;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(90, 90, 100);
  const idLabel = `${(document.identitySnapshot as any)?.displayName || "KeedoHub"} · ${document.pageFormat || "A4"} · Approved ${String(document.approvedAt || "").slice(0, 10)}`;
  pdf.text(idLabel, 44, y);
  y += 24;

  pdf.setDrawColor(220, 38, 38);
  pdf.setLineWidth(1.5);
  pdf.line(44, y, pageWidth - 44, y);
  y += 22;

  pdf.setTextColor(20, 20, 24);
  for (const field of document.templateSnapshot?.fields || []) {
    const val = document.resolvedValues?.[field.key];
    if (!val) continue;
    if (y > 760) {
      pdf.addPage();
      y = 54;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text(String(field.label).toUpperCase(), 44, y);
    y += 14;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    const lines = pdf.splitTextToSize(String(val), pageWidth - 88) as string[];
    pdf.text(lines, 44, y);
    y += lines.length * 14 + 12;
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
