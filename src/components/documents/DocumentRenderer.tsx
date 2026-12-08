import React, { useMemo } from "react";
import {
  BusinessDocumentTemplate,
  BusinessDocumentType,
  DOCUMENT_DESIGN_FAMILIES,
  DocumentDesignFamily,
  DocumentPageFormat,
  businessDocumentTypeLabels,
} from "../../data/businessDocuments";
import type { DocumentIdentityContextDto } from "../../services/api";

export interface DocumentRendererProps {
  template: BusinessDocumentTemplate;
  values?: Record<string, string>;
  workspaceName?: string;
  brandLogo?: string;
  designFamily?: DocumentDesignFamily | string;
  pageFormat?: DocumentPageFormat | string;
  mode?: "thumbnail" | "preview" | "print";
  watermarked?: boolean;
  identityContext?: Partial<DocumentIdentityContextDto> | null;
  accentColor?: string;
  documentId?: string;
  approvedAt?: string;
}

interface ParsedLineItem {
  description: string;
  qty: number;
  unitPrice: number;
  rawQty: string;
  rawUnit: string;
}

interface SplitRow {
  name: string;
  role: string;
  publishing: string;
  master: string;
  pro: string;
}

function currencySymbol(code: string): string {
  switch (String(code || "USD").toUpperCase()) {
    case "NGN":
      return "₦";
    case "GBP":
      return "£";
    case "EUR":
      return "€";
    default:
      return "$";
  }
}

function formatMoney(amount: number, code: string): string {
  const sym = currencySymbol(code);
  return `${sym}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function parseLineItems(raw: string): ParsedLineItem[] {
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return [
      {
        description: "Creative Direction & Visual Architecture",
        qty: 1,
        unitPrice: 2400,
        rawQty: "1",
        rawUnit: "2400",
      },
      {
        description: "Production Deliverable Suite & Licensing",
        qty: 2,
        unitPrice: 650,
        rawQty: "2",
        rawUnit: "650",
      },
    ];
  }

  return lines.map((line) => {
    const parts = line.split("|").map((p) => p.trim());
    const description = parts[0] || line;
    const rawQty = parts[1] || "1";
    const rawUnit = parts[2] || "0";
    const qty = Number(rawQty.replace(/[^0-9.-]/g, "")) || 1;
    const unitPrice = Number(rawUnit.replace(/[^0-9.-]/g, "")) || 0;
    return { description, qty, unitPrice, rawQty, rawUnit };
  });
}

function parseSplits(raw: string): SplitRow[] {
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return [
      { name: "Primary Songwriter / Artist", role: "Lead Vocalist & Writer", publishing: "50%", master: "50%", pro: "ASCAP" },
      { name: "Executive Producer", role: "Composition & Production", publishing: "50%", master: "50%", pro: "BMI" },
    ];
  }
  return lines.map((line) => {
    const p = line.split("|").map((s) => s.trim());
    return {
      name: p[0] || line,
      role: p[1] || "Contributor",
      publishing: p[2] || "—",
      master: p[3] || "—",
      pro: p[4] || "—",
    };
  });
}

function parseMilestones(raw: string): Array<{ phase: string; timing: string; deliverable: string }> {
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return [
      { phase: "01. Master Lock", timing: "T-21 Days", deliverable: "ISRC assignment, artwork & DSP pitch upload" },
      { phase: "02. Press Embargo", timing: "T-10 Days", deliverable: "EPK dispatch, premieres & radio servicing" },
      { phase: "03. Release Day", timing: "Day 0", deliverable: "DSP launch, visualizers & editorial social blitz" },
      { phase: "04. Tour & Remix", timing: "T+21 Days", deliverable: "Live session capture & deluxe acoustic follow-up" },
    ];
  }
  return lines.map((line, i) => {
    const parts = line.split("|").map((p) => p.trim());
    if (parts.length >= 3) {
      return { phase: parts[0], timing: parts[1], deliverable: parts[2] };
    }
    if (parts.length === 2) {
      return { phase: `0${i + 1}`, timing: parts[0], deliverable: parts[1] };
    }
    return { phase: `0${i + 1}. Milestone`, timing: "Scheduled", deliverable: parts[0] };
  });
}

function getFamilyConfig(family?: string) {
  const meta =
    DOCUMENT_DESIGN_FAMILIES.find((f) => f.id === family) || DOCUMENT_DESIGN_FAMILIES[0];
  switch (meta.id) {
    case "minimal":
      return {
        meta,
        sheetBg: "#FFFFFF",
        ink: "#0F172A",
        muted: "#64748B",
        rule: "#E2E8F0",
        subSurface: "#F8FAFC",
        headingClass: "font-doc-display",
        bodyClass: "font-doc-sans",
        isDark: false,
      };
    case "prestige":
      return {
        meta,
        sheetBg: "#FCFBF8",
        ink: "#111827",
        muted: "#57534E",
        rule: "#D6D3CD",
        subSurface: "#F5F2EC",
        headingClass: "font-doc-prestige",
        bodyClass: "font-doc-sans",
        isDark: false,
      };
    case "studio":
      return {
        meta,
        sheetBg: "#FFFFFF",
        ink: "#111827",
        muted: "#52525B",
        rule: "#E4E4E7",
        subSurface: "#F4F4F5",
        headingClass: "font-doc-display",
        bodyClass: "font-doc-sans",
        isDark: false,
      };
    case "expressive":
      return {
        meta,
        sheetBg: "#141418",
        ink: "#FAFAFA",
        muted: "#A1A1AA",
        rule: "rgba(255,255,255,0.14)",
        subSurface: "rgba(255,255,255,0.05)",
        headingClass: "font-doc-display",
        bodyClass: "font-doc-sans",
        isDark: true,
      };
    case "classic":
      return {
        meta,
        sheetBg: "#FFFFFF",
        ink: "#1E293B",
        muted: "#64748B",
        rule: "#CBD5E1",
        subSurface: "#F8FAFC",
        headingClass: "font-doc-serif",
        bodyClass: "font-doc-sans",
        isDark: false,
      };
    case "editorial":
    default:
      return {
        meta,
        sheetBg: "#FAF8F4",
        ink: "#141417",
        muted: "#57534E",
        rule: "#E7E2D8",
        subSurface: "#F3EFE7",
        headingClass: "font-doc-serif",
        bodyClass: "font-doc-sans",
        isDark: false,
      };
  }
}

export const DocumentRenderer: React.FC<DocumentRendererProps> = ({
  template,
  values = {},
  workspaceName,
  brandLogo,
  designFamily,
  pageFormat,
  mode = "preview",
  watermarked = false,
  identityContext,
  accentColor,
  documentId,
  approvedAt,
}) => {
  const activeFamily = (designFamily || template.designFamily || "editorial") as DocumentDesignFamily;
  const activeFormat = (pageFormat || template.pageFormat || "A4") as DocumentPageFormat;
  const docType: BusinessDocumentType = (template.documentType || "company-profile") as BusinessDocumentType;
  const family = getFamilyConfig(activeFamily);

  const resolvedAccent =
    accentColor ||
    identityContext?.primaryColor ||
    family.meta.defaultAccent ||
    "#9B1B1B";

  const entityName =
    values.companyName ||
    values.artistName ||
    identityContext?.displayName ||
    workspaceName ||
    "KeedoHub Studio";
  const tagline =
    values.tagline ||
    values.genre ||
    identityContext?.tagline ||
    identityContext?.sector ||
    "Independent Creative Organization";
  const email = values.email || identityContext?.email || "studio@keedohub.com";
  const website = values.website || identityContext?.website || "keedohub.com";
  const phone = values.phone || identityContext?.phone || "+1 (555) 240-8810";
  const address =
    values.address || identityContext?.address || "Creative District · Verified Workspace";
  const logo = brandLogo || identityContext?.logoUrl || "";
  const currency = values.currency || identityContext?.currency || "USD";
  const todayStr = values.date || new Date().toISOString().slice(0, 10);
  const typeLabel = businessDocumentTypeLabels[docType] || template.name;

  const isFinancialLedger = ["invoice", "quotation", "purchase-order", "receipt", "delivery-note"].includes(docType);
  const isCorrespondence = ["letterhead", "business-letter", "press-release"].includes(docType);
  const isLegal = ["service-agreement", "contract", "nda", "split-sheet", "booking-agreement"].includes(docType);
  const isArtistSheet = ["epk", "artist-profile", "release-schedule"].includes(docType);
  const isDeck = ["company-presentation", "pitch-deck", "product-presentation", "investor-deck"].includes(docType);
  const isCard = docType === "business-card";
  const isSignature = docType === "email-signature";

  const paletteSwatches = useMemo(() => {
    const raw = values.paletteSummary || identityContext?.paletteSummary || "";
    const hexes = raw.match(/#[0-9A-Fa-f]{6}/g) || [];
    if (hexes.length > 0) return hexes.slice(0, 4);
    return [
      resolvedAccent,
      identityContext?.secondaryColor || "#18181B",
      identityContext?.accentColor || "#D4D4D8",
    ];
  }, [values.paletteSummary, identityContext, resolvedAccent]);

  const HeaderMark = (
    <div className="flex items-center gap-3 min-w-0">
      {logo ? (
        <img
          src={logo}
          alt={entityName}
          referrerPolicy="no-referrer"
          className="h-9 w-9 rounded object-cover shrink-0 border"
          style={{ borderColor: family.rule }}
        />
      ) : (
        <div
          className="h-9 w-9 flex items-center justify-center text-sm font-bold text-white shrink-0"
          style={{ backgroundColor: resolvedAccent }}
        >
          {entityName.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <div className={`text-sm font-bold tracking-tight truncate ${family.headingClass}`}>
          {entityName}
        </div>
        <div className="text-[11px] truncate" style={{ color: family.muted }}>
          {tagline}
        </div>
      </div>
    </div>
  );

  const WatermarkLayer = watermarked ? (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden flex flex-col justify-around items-center opacity-[0.11] rotate-[-24deg]"
    >
      {[0, 1, 2, 3].map((row) => (
        <div
          key={row}
          className="font-doc-mono text-xs sm:text-sm font-bold tracking-[0.28em] uppercase whitespace-nowrap"
          style={{ color: family.isDark ? "#FFFFFF" : "#111827" }}
        >
          KEEDOHUB PROTECTED PREVIEW · APPROVAL REQUIRED · KEEDOHUB
        </div>
      ))}
    </div>
  ) : null;

  // ===========================================================================
  // COMPOSE PURPOSE-BUILT DOCUMENT BODY PER TYPE
  // ===========================================================================
  const renderSheetInner = () => {
    // 1. BUSINESS CARD FRONT & BACK SHEET
    if (isCard) {
      const holder = values.contactName || identityContext?.ownerName || entityName;
      const role = values.jobTitle || tagline;
      return (
        <div className="p-8 sm:p-10 space-y-6">
          <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: family.rule }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: resolvedAccent }}>
                Print Stationery Proof · 3.5 × 2 in
              </div>
              <h2 className={`text-xl font-bold mt-1 ${family.headingClass}`}>{template.name}</h2>
            </div>
            <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>
              {activeFamily.toUpperCase()}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {/* Front */}
            <div
              className="aspect-[1.75/1] p-6 flex flex-col justify-between border shadow-sm"
              style={{
                backgroundColor: family.isDark ? "#1E1E24" : resolvedAccent,
                color: "#FFFFFF",
                borderColor: "rgba(255,255,255,0.12)",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="font-doc-mono text-[10px] tracking-[0.18em] uppercase opacity-80">
                  {entityName}
                </span>
                <span className="h-2.5 w-2.5 border border-white/60" />
              </div>
              <div>
                <div className={`text-lg font-bold tracking-tight ${family.headingClass}`}>{holder}</div>
                <div className="text-[11px] opacity-85 mt-0.5">{role}</div>
              </div>
            </div>

            {/* Back */}
            <div
              className="aspect-[1.75/1] p-6 flex flex-col justify-between border shadow-sm"
              style={{
                backgroundColor: family.subSurface,
                color: family.ink,
                borderColor: family.rule,
              }}
            >
              <div className="flex items-center justify-between">
                {HeaderMark}
              </div>
              <div className="space-y-1 font-doc-mono text-[10px]" style={{ color: family.muted }}>
                <div style={{ color: family.ink }}>{email}</div>
                <div>{phone}</div>
                <div>{website}</div>
                {values.socialLinks && <div>{values.socialLinks}</div>}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 2. EMAIL SIGNATURE INBOX SPECIFICATION
    if (isSignature) {
      const holder = values.contactName || identityContext?.ownerName || entityName;
      const role = values.jobTitle || "Managing Director";
      return (
        <div className="p-8 sm:p-10 space-y-6">
          <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: family.rule }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: resolvedAccent }}>
                HTML Signature Specification
              </div>
              <h2 className={`text-xl font-bold mt-1 ${family.headingClass}`}>{template.name}</h2>
            </div>
            <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>
              600px Client Safe
            </div>
          </div>

          <div className="border p-6 space-y-4" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="text-xs leading-relaxed opacity-70">
              <p>Hello Partner Team,</p>
              <p className="mt-2">
                Please find the approved creative dossier attached for your review. Let us know when you would like to confirm next steps.
              </p>
              <p className="mt-2">Warm regards,</p>
            </div>

            <div className="pt-4 border-t flex flex-col sm:flex-row sm:items-center gap-4" style={{ borderColor: family.rule }}>
              <div
                className="h-14 w-14 flex items-center justify-center text-white text-lg font-bold shrink-0"
                style={{ backgroundColor: resolvedAccent }}
              >
                {logo ? (
                  <img src={logo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                ) : (
                  entityName.charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className={`text-base font-bold ${family.headingClass}`}>{holder}</div>
                <div className="text-xs font-medium" style={{ color: resolvedAccent }}>
                  {role} · {entityName}
                </div>
                <div className="font-doc-mono text-[11px] flex flex-wrap gap-x-3 gap-y-0.5" style={{ color: family.muted }}>
                  <span>{email}</span>
                  <span>·</span>
                  <span>{phone}</span>
                  <span>·</span>
                  <span>{website}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 3. FINANCIAL LEDGERS: INVOICE / QUOTATION / PURCHASE ORDER / RECEIPT / DELIVERY NOTE
    if (isFinancialLedger) {
      const items = parseLineItems(values.lineItems || "");
      const taxRate = Number(values.taxRate || 0) || 0;
      const subtotal = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
      const taxAmount = subtotal * (taxRate / 100);
      const total = subtotal + taxAmount;
      const refNum =
        values.reference ||
        (docType === "invoice" ? "INV-2026-042" : docType === "quotation" ? "QT-2026-019" : docType === "receipt" ? "RCPT-2026-088" : "PO-2026-011");

      return (
        <div className="p-8 sm:p-11 space-y-7">
          {/* Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b" style={{ borderColor: family.rule }}>
            {HeaderMark}
            <div className="text-right">
              <div className="font-doc-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: resolvedAccent }}>
                {typeLabel}
              </div>
              <div className={`text-2xl font-bold tracking-tight mt-0.5 font-doc-mono tabular-nums`} style={{ color: family.ink }}>
                {refNum}
              </div>
              <div className="font-doc-mono text-[11px] mt-1 tabular-nums" style={{ color: family.muted }}>
                Issued {todayStr}
                {(values.dueDate || values.validUntil) && ` · Due ${values.dueDate || values.validUntil}`}
              </div>
            </div>
          </div>

          {/* Parties Grid */}
          <div className="grid grid-cols-2 gap-6 text-xs">
            <div className="space-y-1">
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                Issued By
              </div>
              <div className="font-bold">{entityName}</div>
              <div className="whitespace-pre-line leading-relaxed" style={{ color: family.muted }}>
                {address}
              </div>
              <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>
                {email} · {website}
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                {docType === "purchase-order" ? "Vendor / Supplier" : "Bill To"}
              </div>
              <div className="font-bold">{values.recipientName || "Client Partner Representative"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || "Partner Organization"}</div>
              {values.recipientAddress && (
                <div className="whitespace-pre-line leading-relaxed" style={{ color: family.muted }}>
                  {values.recipientAddress}
                </div>
              )}
              <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>
                {values.recipientEmail || "billing@partner.org"}
              </div>
            </div>
          </div>

          {/* Receipt Banner OR Tabular Financial Schedule */}
          {docType === "receipt" ? (
            <div className="border p-6 space-y-4" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4" style={{ borderColor: family.rule }}>
                <div>
                  <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                    Settlement Status
                  </div>
                  <div className={`text-xl font-bold mt-0.5 ${family.headingClass}`}>Payment Received in Full</div>
                </div>
                <div className="text-right">
                  <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                    Amount Settled
                  </div>
                  <div className="text-2xl font-bold font-doc-mono tabular-nums" style={{ color: resolvedAccent }}>
                    {formatMoney(Number(values.amountPaid || 1850), currency)}
                  </div>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Applied To</div>
                  <p className="mt-1 leading-relaxed">{values.paymentFor || "Creative Strategy & Production Milestone Settlement"}</p>
                </div>
                <div>
                  <div className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Channel</div>
                  <p className="mt-1">{values.paymentMethod || "Commercial Wire Transfer"}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b-2" style={{ borderColor: resolvedAccent }}>
                    <th className="py-2.5 text-left font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                      Description
                    </th>
                    <th className="py-2.5 text-right font-doc-mono text-[10px] uppercase tracking-wider tabular-nums" style={{ color: family.muted }}>
                      Qty
                    </th>
                    {docType !== "delivery-note" && (
                      <>
                        <th className="py-2.5 text-right font-doc-mono text-[10px] uppercase tracking-wider tabular-nums" style={{ color: family.muted }}>
                          Unit ({currency})
                        </th>
                        <th className="py-2.5 text-right font-doc-mono text-[10px] uppercase tracking-wider tabular-nums" style={{ color: family.muted }}>
                          Line Total
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={idx} className="border-b" style={{ borderColor: family.rule }}>
                      <td className="py-3 pr-4 font-medium">{item.description}</td>
                      <td className="py-3 text-right font-doc-mono tabular-nums">{item.qty}</td>
                      {docType !== "delivery-note" && (
                        <>
                          <td className="py-3 text-right font-doc-mono tabular-nums" style={{ color: family.muted }}>
                            {formatMoney(item.unitPrice, currency)}
                          </td>
                          <td className="py-3 text-right font-bold font-doc-mono tabular-nums">
                            {formatMoney(item.qty * item.unitPrice, currency)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>

              {docType !== "delivery-note" && (
                <div className="flex justify-end">
                  <div className="w-full max-w-[260px] space-y-2 text-xs pt-2">
                    <div className="flex justify-between" style={{ color: family.muted }}>
                      <span>Subtotal</span>
                      <span className="font-doc-mono tabular-nums">{formatMoney(subtotal, currency)}</span>
                    </div>
                    <div className="flex justify-between" style={{ color: family.muted }}>
                      <span>Tax ({taxRate}%)</span>
                      <span className="font-doc-mono tabular-nums">{formatMoney(taxAmount, currency)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t-2 font-bold text-sm" style={{ borderColor: resolvedAccent }}>
                      <span>Total Due ({currency})</span>
                      <span className="font-doc-mono tabular-nums" style={{ color: resolvedAccent }}>
                        {formatMoney(total, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Payment Terms & Authorization */}
          <div className="grid sm:grid-cols-[1.4fr_1fr] gap-6 pt-5 border-t text-xs" style={{ borderColor: family.rule }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-wider mb-1" style={{ color: family.muted }}>
                Remittance &amp; Notes
              </div>
              <p className="leading-relaxed whitespace-pre-line" style={{ color: family.muted }}>
                {values.paymentTerms || values.notes || "Net 14 days from issue date. Please reference document number on wire."}
              </p>
            </div>
            <div className="flex flex-col justify-end items-end text-right">
              <div className="w-40 border-b pb-5" style={{ borderColor: family.rule }} />
              <div className="font-doc-mono text-[10px] mt-1.5" style={{ color: family.muted }}>
                Authorized Financial Issuance · {entityName}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 4. LEGAL AGREEMENTS, NDA, SPLIT SHEET & BOOKING CONTRACT
    if (isLegal) {
      const splitRows = docType === "split-sheet" ? parseSplits(values.splitsTable || "") : [];
      const clauses = [
        { title: "1. Scope & Engagement Obligations", body: values.scope || values.purpose || values.feeAndTerms },
        { title: "2. Commercial Terms & Compensation", body: values.compensation || values.confidentiality || values.techRider },
        { title: "3. Intellectual Property, Ownership & Confidentiality", body: values.ipTerms || values.term },
        { title: "4. Governing Jurisdiction & General Provisions", body: values.confidentiality || "Executed under mutual commercial good faith and binding signatory consent." },
      ].filter((c) => Boolean(c.body));

      return (
        <div className="p-8 sm:p-11 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-[0.22em]" style={{ color: resolvedAccent }}>
                {typeLabel}
              </div>
              <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mt-1 ${family.headingClass}`}>
                {values.title || values.trackTitle || template.name}
              </h1>
              <div className="font-doc-mono text-[11px] mt-1" style={{ color: family.muted }}>
                Ref: {values.reference || "AGR-2026-01"} · Effective Date: {values.eventDate || todayStr}
              </div>
            </div>
            {logo ? (
              <img src={logo} alt={entityName} referrerPolicy="no-referrer" className="h-10 w-10 object-cover border" style={{ borderColor: family.rule }} />
            ) : (
              <div className="h-10 w-10 flex items-center justify-center text-white font-bold" style={{ backgroundColor: resolvedAccent }}>
                §
              </div>
            )}
          </div>

          {/* Contracting Parties */}
          <div className="grid grid-cols-2 gap-4 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                First Party / Provider
              </div>
              <div className="font-bold mt-1">{entityName}</div>
              <div style={{ color: family.muted }}>{email} · {address}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                {docType === "booking-agreement" ? "Promoter / Venue" : "Second Party / Collaborator"}
              </div>
              <div className="font-bold mt-1">{values.recipientName || values.venue || "Authorized Counterparty"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || values.recipientEmail || "Pending signature completion"}</div>
            </div>
          </div>

          {/* Split Sheet Ownership Matrix */}
          {docType === "split-sheet" && (
            <div className="space-y-2">
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                Master &amp; Publishing Split Schedule
              </div>
              <table className="w-full border-collapse text-xs border" style={{ borderColor: family.rule }}>
                <thead>
                  <tr style={{ backgroundColor: family.subSurface }}>
                    <th className="p-2.5 text-left font-doc-mono text-[10px] uppercase">Contributor</th>
                    <th className="p-2.5 text-left font-doc-mono text-[10px] uppercase">Role</th>
                    <th className="p-2.5 text-right font-doc-mono text-[10px] uppercase tabular-nums">Pub %</th>
                    <th className="p-2.5 text-right font-doc-mono text-[10px] uppercase tabular-nums">Master %</th>
                    <th className="p-2.5 text-right font-doc-mono text-[10px] uppercase">PRO</th>
                  </tr>
                </thead>
                <tbody>
                  {splitRows.map((row, idx) => (
                    <tr key={idx} className="border-t" style={{ borderColor: family.rule }}>
                      <td className="p-2.5 font-semibold">{row.name}</td>
                      <td className="p-2.5" style={{ color: family.muted }}>{row.role}</td>
                      <td className="p-2.5 text-right font-doc-mono tabular-nums font-bold">{row.publishing}</td>
                      <td className="p-2.5 text-right font-doc-mono tabular-nums font-bold">{row.master}</td>
                      <td className="p-2.5 text-right font-doc-mono">{row.pro}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Clauses */}
          <div className="space-y-4">
            {(clauses.length > 0
              ? clauses
              : [
                  {
                    title: "1. Engagement Mandate & Deliverables",
                    body: "The Parties agree to execute the scoped creative, production, or licensing deliverables outlined in this agreement according to agreed delivery dates.",
                  },
                  {
                    title: "2. Ownership & Rights Governance",
                    body: "Upon full commercial settlement, licensed usage rights transfer as enumerated while moral attribution and master provenance remain documented.",
                  },
                ]
            ).map((clause) => (
              <section key={clause.title} className="space-y-1">
                <h3 className="font-doc-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                  {clause.title}
                </h3>
                <p className="text-xs leading-relaxed whitespace-pre-line">{clause.body}</p>
              </section>
            ))}
          </div>

          {/* Dual Execution Signature Block */}
          <div className="grid grid-cols-2 gap-8 pt-6 border-t text-xs" style={{ borderColor: family.rule }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                First Party Execution
              </div>
              <div className="h-10 border-b" style={{ borderColor: family.rule }} />
              <div className="mt-1.5 font-semibold">{values.signatory || identityContext?.ownerName || entityName}</div>
              <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: {todayStr}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                Counterparty Execution
              </div>
              <div className="h-10 border-b" style={{ borderColor: family.rule }} />
              <div className="mt-1.5 font-semibold">{values.recipientName || "Counterparty Signatory"}</div>
              <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: ____ / ____ / 2026</div>
            </div>
          </div>
        </div>
      );
    }

    // 5. ARTIST EPK, ARTIST PROFILE & 6-WEEK RELEASE SCHEDULE
    if (isArtistSheet) {
      const milestones = docType === "release-schedule" ? parseMilestones(values.milestones || "") : [];
      return (
        <div className="p-8 sm:p-11 space-y-6">
          <div className="pb-6 border-b" style={{ borderColor: family.rule }}>
            <div className="flex flex-wrap items-center justify-between gap-2 font-doc-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: resolvedAccent }}>
              <span>{typeLabel}</span>
              <span>{values.genre || identityContext?.sector || "Contemporary Recording Artist"} · {values.location || "Global"}</span>
            </div>
            <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight mt-2 ${family.headingClass}`}>
              {values.artistName || entityName}
            </h1>
            <p className="text-sm mt-1.5" style={{ color: family.muted }}>
              {values.headline || values.releaseTitle || tagline || "Official Electronic Press & Campaign Dossier"}
            </p>
          </div>

          {docType === "release-schedule" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div>
                  <span className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Featured Project</span>
                  <div className="font-bold text-sm mt-0.5">{values.releaseTitle || identityContext?.releaseTitle || "Upcoming Single"}</div>
                </div>
                <div>
                  <span className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Release Date</span>
                  <div className="font-doc-mono font-bold mt-0.5 tabular-nums">{values.releaseDate || todayStr}</div>
                </div>
                <div>
                  <span className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Window</span>
                  <div className="font-bold mt-0.5">{values.campaignWindow || "T-21 to T+42 Days"}</div>
                </div>
              </div>

              <table className="w-full border-collapse text-xs border" style={{ borderColor: family.rule }}>
                <thead>
                  <tr style={{ backgroundColor: family.subSurface }}>
                    <th className="p-2.5 text-left font-doc-mono text-[10px] uppercase">Phase</th>
                    <th className="p-2.5 text-left font-doc-mono text-[10px] uppercase tabular-nums">Timing</th>
                    <th className="p-2.5 text-left font-doc-mono text-[10px] uppercase">Key Deliverable</th>
                  </tr>
                </thead>
                <tbody>
                  {milestones.map((m, i) => (
                    <tr key={i} className="border-t" style={{ borderColor: family.rule }}>
                      <td className="p-2.5 font-bold" style={{ color: resolvedAccent }}>{m.phase}</td>
                      <td className="p-2.5 font-doc-mono tabular-nums">{m.timing}</td>
                      <td className="p-2.5 leading-relaxed">{m.deliverable}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {(values.dspStrategy || values.teamCredits) && (
                <div className="grid sm:grid-cols-2 gap-5 text-xs pt-2">
                  {values.dspStrategy && (
                    <div>
                      <div className="font-doc-mono text-[10px] uppercase tracking-wider mb-1" style={{ color: resolvedAccent }}>DSP &amp; Editorial Pitch</div>
                      <p className="leading-relaxed whitespace-pre-line">{values.dspStrategy}</p>
                    </div>
                  )}
                  {values.teamCredits && (
                    <div>
                      <div className="font-doc-mono text-[10px] uppercase tracking-wider mb-1" style={{ color: resolvedAccent }}>Production Team</div>
                      <p className="leading-relaxed whitespace-pre-line">{values.teamCredits}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid md:grid-cols-[1.45fr_1fr] gap-7 items-start">
              <div className="space-y-5">
                <section className="space-y-1.5">
                  <h3 className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                    Press Narrative &amp; Biography
                  </h3>
                  <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line">
                    {values.bio || identityContext?.bio || "Distinctive sonic architecture blending warm analog instrumentation with modern global storytelling."}
                  </p>
                </section>
                <section className="space-y-1.5 pt-4 border-t" style={{ borderColor: family.rule }}>
                  <h3 className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                    {values.trackFocus ? "Focus Single & Story" : "Sonic & Visual Worldbuilding"}
                  </h3>
                  <p className="text-xs leading-relaxed whitespace-pre-line">
                    {values.trackFocus || values.sonicSignature || identityContext?.releaseNarrative || "Engineered for late-night listening rooms, curated editorial playlists, and international festival stages."}
                  </p>
                </section>
              </div>

              <aside className="p-5 border space-y-4 text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div>
                  <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                    {docType === "epk" ? "Press & Career Highlights" : "Discography & Credits"}
                  </div>
                  <p className="mt-2 whitespace-pre-line leading-relaxed">
                    {values.highlights || values.discography || identityContext?.highlights || identityContext?.discography || "• Headline showcase performance\n• Editorial playlist rotation\n• Curated international press coverage"}
                  </p>
                </div>
                <div className="pt-3 border-t space-y-1 font-doc-mono text-[11px]" style={{ borderColor: family.rule, color: family.muted }}>
                  <div className="text-[10px] uppercase" style={{ color: family.ink }}>Management &amp; Booking</div>
                  <div>{values.bookingContact || identityContext?.ownerName || entityName}</div>
                  <div>{email}</div>
                  <div>{website}</div>
                </div>
              </aside>
            </div>
          )}
        </div>
      );
    }

    // 6. CORRESPONDENCE: FORMAL BUSINESS LETTER, LETTERHEAD & PRESS RELEASE
    if (isCorrespondence) {
      return (
        <div className="p-8 sm:p-12 space-y-7">
          <div className="flex items-start justify-between gap-4 pb-5 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right font-doc-mono text-[10px] space-y-0.5" style={{ color: family.muted }}>
              {docType === "press-release" && (
                <div className="font-bold tracking-widest uppercase" style={{ color: resolvedAccent }}>
                  FOR IMMEDIATE RELEASE
                </div>
              )}
              <div>{email}</div>
              <div>{phone}</div>
              <div>{website}</div>
            </div>
          </div>

          {docType === "business-letter" && (
            <div className="flex flex-wrap justify-between gap-4 text-xs">
              <div className="space-y-0.5">
                <div className="font-bold">{values.recipientName || "Ms. Amara Okafor"}</div>
                <div style={{ color: family.muted }}>{values.recipientCompany || "Partner Advisory Group"}</div>
                <div className="whitespace-pre-line" style={{ color: family.muted }}>{values.recipientAddress || "Victoria Island, Lagos"}</div>
              </div>
              <div className="font-doc-mono text-[11px] text-right tabular-nums" style={{ color: family.muted }}>
                <div>Ref: {values.reference || "LTR-2026-01"}</div>
                <div>{todayStr}</div>
              </div>
            </div>
          )}

          <div>
            {values.subject || values.headline || values.headerLine ? (
              <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${family.headingClass}`}>
                {values.subject || values.headline || values.headerLine}
              </h2>
            ) : (
              <h2 className={`text-xl font-bold tracking-tight ${family.headingClass}`}>{typeLabel}</h2>
            )}
            {values.subheadline && <p className="text-xs mt-1" style={{ color: family.muted }}>{values.subheadline}</p>}
          </div>

          <div className="space-y-4 text-xs sm:text-[13.5px] leading-[1.75]">
            {values.salutation && <p className="font-semibold">{values.salutation}</p>}
            <p className="whitespace-pre-line">
              {values.body ||
                values.pressBody ||
                "This verified correspondence confirms our organizational commitment to delivering measured creative strategy, executive design systems, and authoritative brand documentation under KeedoHub governance."}
            </p>
            {values.mediaAssets && (
              <div className="p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="font-doc-mono text-[10px] uppercase mb-1" style={{ color: resolvedAccent }}>Approved Press Assets</div>
                <p className="whitespace-pre-line font-doc-mono text-[11px]">{values.mediaAssets}</p>
              </div>
            )}
          </div>

          <div className="pt-6 space-y-1 text-xs">
            <p style={{ color: family.muted }}>{values.signoff || "Sincerely,"}</p>
            <div className="h-8" />
            <div className="font-bold">{values.signatory || identityContext?.ownerName || entityName}</div>
            <div style={{ color: family.muted }}>{entityName} · {values.footerLine || address}</div>
          </div>
        </div>
      );
    }

    // 7. PRESENTATION & PITCH DECKS (WIDESCREEN COVER + NARRATIVE SLIDE ARC)
    if (isDeck) {
      const narrativeLines = String(
        values.slideNarrative ||
          values.features ||
          "01. Context & Market Opportunity\n02. Architectural Approach & Proof\n03. Commercial Model & Roadmap\n04. Strategic Next Steps"
      )
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 4);

      return (
        <div className="p-8 sm:p-10 space-y-6">
          {/* Widescreen Cover Slide */}
          <div
            className="p-7 sm:p-9 border flex flex-col justify-between min-h-[210px]"
            style={{
              backgroundColor: activeFamily === "expressive" ? resolvedAccent : "#141418",
              color: "#FFFFFF",
              borderColor: "rgba(255,255,255,0.12)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-doc-mono text-[10px] uppercase tracking-[0.22em] opacity-80">
                {entityName} · {typeLabel}
              </span>
              <span className="font-doc-mono text-[10px] opacity-70">{todayStr}</span>
            </div>
            <div className="mt-8">
              <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight ${family.headingClass}`}>
                {values.title || template.name}
              </h1>
              <p className="text-xs opacity-80 mt-2 max-w-xl">
                {values.audience ? `Prepared for ${values.audience} · ` : ""}
                {values.positioning || values.thesis || values.problem || tagline}
              </p>
            </div>
          </div>

          {/* Slide Arc Grid */}
          <div className="grid sm:grid-cols-2 gap-3">
            {narrativeLines.map((slide, idx) => (
              <div key={idx} className="p-4 border space-y-1.5" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="font-doc-mono text-[10px] font-bold" style={{ color: resolvedAccent }}>
                  SLIDE 0{idx + 1}
                </div>
                <div className="text-xs font-semibold leading-snug">{slide}</div>
              </div>
            ))}
          </div>

          {(values.solution || values.traction || values.metrics) && (
            <div className="p-4 border text-xs" style={{ borderColor: family.rule }}>
              <div className="font-doc-mono text-[10px] uppercase mb-1" style={{ color: resolvedAccent }}>
                Core Thesis &amp; Proof Points
              </div>
              <p className="whitespace-pre-line leading-relaxed">{values.solution || values.traction || values.metrics}</p>
            </div>
          )}
        </div>
      );
    }

    // 8. DEFAULT EDITORIAL / STRATEGIC DOSSIER (COMPANY PROFILE, PROPOSAL, BRAND GUIDELINES, MEDIA KIT, CAPABILITY STATEMENT)
    const servicesText =
      values.services ||
      values.coreCompetencies ||
      values.scope ||
      values.contentPillars ||
      values.keyMessaging ||
      identityContext?.services ||
      "Brand Strategy & Architecture\nVisual Identity Systems\nExecutive Communication Design";

    return (
      <div className="flex flex-col md:flex-row min-h-[500px]">
        {/* Studio / Contemporary Left Rail OR Clean Editorial Sidebar */}
        {activeFamily === "studio" && (
          <div className="w-full md:w-12 shrink-0 p-3 flex md:flex-col items-center justify-between text-white" style={{ backgroundColor: resolvedAccent }}>
            <span className="font-doc-mono text-[10px] font-bold tracking-widest uppercase">
              {entityName.slice(0, 2).toUpperCase()}
            </span>
            <span className="font-doc-mono text-[9px] md:-rotate-90 whitespace-nowrap opacity-80">
              {typeLabel}
            </span>
          </div>
        )}

        <div className="flex-1 p-8 sm:p-11 space-y-7">
          {/* Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b" style={{ borderColor: family.rule }}>
            {HeaderMark}
            <div className="text-right font-doc-mono text-[10px]" style={{ color: family.muted }}>
              <div className="font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                {typeLabel}
              </div>
              <div>{values.foundedYear || values.companyData || values.reference || todayStr}</div>
            </div>
          </div>

          {/* Headline */}
          <div>
            <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight ${family.headingClass}`}>
              {values.title || values.campaignTitle || entityName}
            </h1>
            <p className="text-xs sm:text-sm mt-1.5" style={{ color: family.muted }}>
              {tagline || template.description}
            </p>
          </div>

          {/* Asymmetric 2-Column Editorial Grid */}
          <div className="grid md:grid-cols-[1.55fr_1fr] gap-7 items-start">
            <div className="space-y-5">
              <section className="space-y-1.5">
                <h3 className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                  {docType === "brand-guidelines" ? "Visual Direction & Standards" : "Executive Overview"}
                </h3>
                <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line">
                  {values.overview ||
                    values.executiveSummary ||
                    values.visualRules ||
                    identityContext?.bio ||
                    "Built for clarity, commercial trust, and measurable creative output. Every asset reflects verified organizational identity and design precision."}
                </p>
              </section>

              {(values.mission || values.differentiators || values.voiceRules || values.outcomes || identityContext?.valueProposition) && (
                <section className="space-y-1.5 pt-4 border-t" style={{ borderColor: family.rule }}>
                  <h3 className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                    {docType === "brand-guidelines" ? "Voice & Editorial Tone" : "Value Proposition & Mandate"}
                  </h3>
                  <p className="text-xs leading-relaxed whitespace-pre-line">
                    {values.mission || values.differentiators || values.voiceRules || values.outcomes || identityContext?.valueProposition}
                  </p>
                </section>
              )}

              {/* Brand Swatches strip for Brand Guidelines / Social Kit */}
              {(docType === "brand-guidelines" || docType === "social-media-kit") && (
                <section className="pt-3 space-y-2">
                  <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                    Verified Brand Swatches
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {paletteSwatches.map((hex, i) => (
                      <div key={i} className="flex items-center gap-2 border px-2.5 py-1.5 text-[10px] font-doc-mono" style={{ borderColor: family.rule }}>
                        <span className="h-3.5 w-3.5 border border-black/10" style={{ backgroundColor: hex }} />
                        <span>{hex}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Sidebar Column */}
            <aside className="p-5 border space-y-4 text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div>
                <div className="font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: resolvedAccent }}>
                  {docType === "media-kit" ? "Audience & Tiers" : "Capabilities & Scope"}
                </div>
                <ul className="mt-2 space-y-1.5 leading-snug">
                  {servicesText
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .slice(0, 6)
                    .map((line, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="font-doc-mono text-[10px]" style={{ color: resolvedAccent }}>
                          0{i + 1}
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                </ul>
              </div>

              {(values.investment || values.rateCard || values.timeline || values.recipientName) && (
                <div className="pt-3 border-t space-y-1.5" style={{ borderColor: family.rule }}>
                  {values.recipientName && (
                    <div>
                      <div className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Prepared For</div>
                      <div className="font-semibold">{values.recipientName}</div>
                    </div>
                  )}
                  {(values.investment || values.rateCard) && (
                    <div>
                      <div className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Commercial Summary</div>
                      <div className="font-bold font-doc-mono" style={{ color: resolvedAccent }}>
                        {values.investment || values.rateCard}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t font-doc-mono text-[10px] space-y-0.5" style={{ borderColor: family.rule, color: family.muted }}>
                <div style={{ color: family.ink }} className="font-semibold">{values.leadership || identityContext?.ownerName || entityName}</div>
                <div>{email}</div>
                <div>{website}</div>
              </div>
            </aside>
          </div>

          {/* Archival Footer */}
          <div className="pt-4 border-t flex flex-wrap justify-between gap-2 font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
            <span>{entityName} · {address}</span>
            <span>
              {documentId ? `Authorized ${documentId}` : `${activeFormat} Master v${template.version || 1}`}
              {approvedAt ? ` · Issued ${approvedAt.slice(0, 10)}` : ""}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // Thumbnail scaling viewport renders real art-directed miniature without clipping or giant scale
  if (mode === "thumbnail") {
    return (
      <div
        className={`relative w-full overflow-hidden border select-none ${
          isDeck || isCard ? "aspect-[4/3]" : "aspect-[1/1.28]"
        }`}
        style={{
          backgroundColor: family.sheetBg,
          borderColor: family.rule,
          color: family.ink,
        }}
      >
        <div
          className="origin-top-left pointer-events-none"
          style={{
            width: "720px",
            transform: "scale(0.36)",
            transformOrigin: "top left",
          }}
        >
          <article
            className={`${family.bodyClass}`}
            style={{
              backgroundColor: family.sheetBg,
              color: family.ink,
              borderTop: `5px solid ${resolvedAccent}`,
            }}
          >
            {renderSheetInner()}
          </article>
        </div>
        {WatermarkLayer}
      </div>
    );
  }

  return (
    <article
      className={`print-document-sheet relative mx-auto w-full overflow-hidden border shadow-xl ${family.bodyClass} ${
        activeFormat === "Deck" || activeFormat === "Card" ? "max-w-[880px]" : "max-w-[780px]"
      }`}
      style={{
        backgroundColor: family.sheetBg,
        color: family.ink,
        borderColor: family.rule,
        borderTop: `6px solid ${resolvedAccent}`,
        outline: activeFamily === "prestige" ? `1px solid ${family.rule}` : undefined,
        outlineOffset: activeFamily === "prestige" ? "-10px" : undefined,
      }}
    >
      {WatermarkLayer}
      {renderSheetInner()}
    </article>
  );
};
