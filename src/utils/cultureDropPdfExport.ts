import { jsPDF } from "jspdf";
import type { CultureResourceDrop } from "../types";

export function exportCultureDropPdf(drop: CultureResourceDrop): void {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;

  let y = 48;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 50) {
      doc.addPage();
      y = 48;
      // Header strip on new pages
      doc.setFillColor(255, 30, 30);
      doc.rect(0, 0, pageWidth, 4, "F");
    }
  };

  // Top accent bar (Signal Red)
  doc.setFillColor(255, 30, 30);
  doc.rect(0, 0, pageWidth, 6, "F");

  // Masthead / Category
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(255, 30, 30);
  doc.text(`KEEDOHUB PLAYBOOK & CHECKLIST  ·  ${(drop.category || "Creative Operations").toUpperCase()}`, margin, y);
  y += 18;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(drop.title, maxWidth) as string[];
  for (const line of titleLines) {
    ensureSpace(22);
    doc.text(line, margin, y);
    y += 22;
  }
  y += 4;

  // Summary box
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const summaryLines = doc.splitTextToSize(drop.summary || "", maxWidth) as string[];
  for (const line of summaryLines) {
    ensureSpace(16);
    doc.text(line, margin, y);
    y += 15;
  }
  y += 12;

  // Divider line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // Deliverable Items / Scope box if available
  if (Array.isArray(drop.deliverableItems) && drop.deliverableItems.length > 0) {
    ensureSpace(30 + drop.deliverableItems.length * 20);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.75);
    const boxHeight = 28 + drop.deliverableItems.length * 20;
    doc.roundedRect(margin, y, maxWidth, boxHeight, 4, 4, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("INCLUDED PLAYBOOK MODULES & DELIVERABLES:", margin + 12, y + 18);
    y += 26;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    for (const item of drop.deliverableItems) {
      doc.text(`✓   ${item}`, margin + 16, y);
      y += 18;
    }
    y += 16;
  }

  // Content Markdown / Body Parsing
  const rawText = drop.contentMarkdown || "";
  const lines = rawText.split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      y += 8;
      continue;
    }

    if (line.startsWith("# ")) {
      ensureSpace(28);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      const clean = line.replace(/^#\s+/, "");
      doc.text(clean, margin, y);
      y += 18;
    } else if (line.startsWith("## ")) {
      ensureSpace(24);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(255, 30, 30);
      const clean = line.replace(/^##\s+/, "");
      doc.text(clean, margin, y);
      y += 16;
    } else if (line.startsWith("- [ ]") || line.startsWith("- [x]")) {
      ensureSpace(16);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      const clean = `[  ] ${line.replace(/^- \[[ x]\]\s*/, "")}`;
      const wrapped = doc.splitTextToSize(clean, maxWidth - 16) as string[];
      for (const w of wrapped) {
        ensureSpace(16);
        doc.text(w, margin + 8, y);
        y += 14;
      }
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      ensureSpace(16);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const clean = `•  ${line.replace(/^[-*]\s*/, "")}`;
      const wrapped = doc.splitTextToSize(clean, maxWidth - 12) as string[];
      for (const w of wrapped) {
        ensureSpace(16);
        doc.text(w, margin + 6, y);
        y += 14;
      }
    } else {
      ensureSpace(16);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      const wrapped = doc.splitTextToSize(line, maxWidth) as string[];
      for (const w of wrapped) {
        ensureSpace(16);
        doc.text(w, margin, y);
        y += 14;
      }
    }
  }

  // Footer across all pages
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("KeedoHub — Artist Career Operating Platform · Owned & Published by KeedoHub Studio", margin, pageHeight - 24);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 24, { align: "right" });
  }

  const cleanSlug = drop.slug || "keedohub-playbook";
  doc.save(`${cleanSlug}-pro.pdf`);
}
