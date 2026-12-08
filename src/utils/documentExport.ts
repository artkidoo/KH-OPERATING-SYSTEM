import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { api, GeneratedDocumentDto } from "../services/api";

export function sanitizeDocumentFilename(raw: string, ext: string): string {
  const base = String(raw || "keedohub-document")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "keedohub-document"}.${ext}`;
}

export function downloadDocumentBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Isolated print frame (avoids window.alert/window.open and omits dashboard navigation chrome).
 */
export function printAuthorizedDocumentHtml(html: string): boolean {
  try {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      iframe.remove();
      return false;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1500);
      }
    }, 250);
    return true;
  } catch {
    return false;
  }
}

async function renderStructuredFallbackPdf(doc: GeneratedDocumentDto, filename: string): Promise<void> {
  const format = doc.pageFormat === "Letter" ? "letter" : "a4";
  const orientation = doc.pageFormat === "Deck" || doc.pageFormat === "Card" ? "landscape" : "portrait";
  const pdf = new jsPDF({ orientation, unit: "mm", format });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 18;
  const maxWidth = pageWidth - margin * 2;
  let y = 22;

  const displayName = String(doc.identitySnapshot?.displayName || "KeedoHub Workspace");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(155, 27, 27);
  pdf.text(displayName.toUpperCase(), margin, y);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    `${doc.templateName} · v${doc.templateVersion} · ${doc.pageFormat}`,
    pageWidth - margin,
    y,
    { align: "right" }
  );

  y += 6;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 12;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.setTextColor(15, 23, 42);
  const titleLines = pdf.splitTextToSize(doc.title || doc.templateName, maxWidth);
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 8 + 4;

  const sub = [doc.identitySnapshot?.email, doc.identitySnapshot?.website].filter(Boolean).join(" · ");
  if (sub) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(100, 116, 139);
    pdf.text(sub, margin, y);
    y += 10;
  }

  const fields = doc.templateSnapshot?.fields || [];
  const skip = new Set(["companyName", "artistName", "tagline", "industry", "genre", "email", "website", "phone", "address"]);
  for (const field of fields) {
    if (skip.has(field.key)) continue;
    const raw = doc.resolvedValues?.[field.key];
    if (!raw || !String(raw).trim()) continue;

    if (y > pdf.internal.pageSize.getHeight() - 30) {
      pdf.addPage();
      y = 22;
    }

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(155, 27, 27);
    pdf.text(field.label.toUpperCase(), margin, y);
    y += 5;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor(30, 41, 59);
    const wrapped = pdf.splitTextToSize(String(raw), maxWidth);
    pdf.text(wrapped, margin, y);
    y += wrapped.length * 5 + 6;
  }

  const footerY = pdf.internal.pageSize.getHeight() - 12;
  pdf.setFontSize(8);
  pdf.setTextColor(148, 163, 184);
  pdf.text(`Authorized Document ${doc.id} · Issued for ${displayName}`, margin, footerY);

  pdf.save(filename);
}

/**
 * Authorizes via server download endpoint first (enforces 403 & tracks audit count),
 * then emits a clean PDF file matching A4 / Letter / Deck page dimensions.
 */
export async function exportAuthorizedDocumentPdf(
  workspaceId: string,
  docId: string,
  previewElement?: HTMLElement | null
): Promise<GeneratedDocumentDto> {
  const { document: authorizedDoc } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const filename = sanitizeDocumentFilename(
    `${authorizedDoc.identitySnapshot?.displayName || "keedohub"}-${authorizedDoc.title}`,
    "pdf"
  );

  if (previewElement) {
    try {
      const canvas = await html2canvas(previewElement, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
      });
      const format = authorizedDoc.pageFormat === "Letter" ? "letter" : "a4";
      const orientation =
        authorizedDoc.pageFormat === "Deck" || authorizedDoc.pageFormat === "Card"
          ? "landscape"
          : "portrait";
      const pdf = new jsPDF({ orientation, unit: "mm", format });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgData = canvas.toDataURL("image/png");
      const imgRatio = canvas.height / canvas.width;
      const renderW = pdfW;
      const renderH = pdfW * imgRatio;

      let heightLeft = renderH;
      let position = 0;
      pdf.addImage(imgData, "PNG", 0, position, renderW, renderH, undefined, "FAST");
      heightLeft -= pdfH;
      while (heightLeft > 2) {
        position = heightLeft - renderH;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, renderW, renderH, undefined, "FAST");
        heightLeft -= pdfH;
      }
      pdf.save(filename);
      return authorizedDoc;
    } catch {
      await renderStructuredFallbackPdf(authorizedDoc, filename);
      return authorizedDoc;
    }
  }

  await renderStructuredFallbackPdf(authorizedDoc, filename);
  return authorizedDoc;
}

export async function downloadAuthorizedDocumentHtmlFile(
  workspaceId: string,
  docId: string
): Promise<GeneratedDocumentDto> {
  const { document: authorizedDoc, html } = await api.documentStudio.downloadGeneratedDocument(
    workspaceId,
    docId
  );
  const filename = sanitizeDocumentFilename(
    `${authorizedDoc.identitySnapshot?.displayName || "keedohub"}-${authorizedDoc.title}`,
    "html"
  );
  downloadDocumentBlob(html, filename, "text/html;charset=utf-8");
  return authorizedDoc;
}

export async function printAuthorizedDocumentById(
  workspaceId: string,
  docId: string
): Promise<GeneratedDocumentDto> {
  const { document: authorizedDoc, html } = await api.documentStudio.downloadGeneratedDocument(
    workspaceId,
    docId
  );
  const printed = printAuthorizedDocumentHtml(html);
  if (!printed) {
    const filename = sanitizeDocumentFilename(
      `${authorizedDoc.identitySnapshot?.displayName || "keedohub"}-${authorizedDoc.title}`,
      "html"
    );
    downloadDocumentBlob(html, filename, "text/html;charset=utf-8");
  }
  return authorizedDoc;
}
