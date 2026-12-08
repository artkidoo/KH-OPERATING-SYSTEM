import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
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

const MASTER_SHEET_WIDTH = 780;

const ThumbnailViewport: React.FC<{
  bg: string;
  borderColor: string;
  ink: string;
  children: React.ReactNode;
}> = ({ bg, borderColor, ink, children }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(0.34);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setScale(w / MASTER_SHEET_WIDTH);
      }
    };

    update();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-[1/1.22] overflow-hidden border select-none transition-all duration-200 group-hover:shadow-md"
      style={{
        backgroundColor: bg,
        borderColor,
        color: ink,
      }}
    >
      <div
        className="pointer-events-none origin-top-left"
        style={{
          width: `${MASTER_SHEET_WIDTH}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        {children}
      </div>
    </div>
  );
};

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

interface MilestoneRow {
  phase: string;
  timing: string;
  deliverable: string;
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

function parseLineItems(raw: string, defaultItems?: ParsedLineItem[]): ParsedLineItem[] {
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    if (defaultItems && defaultItems.length > 0) return defaultItems;
    return [
      {
        description: "Creative Direction & Visual Identity Architecture",
        qty: 1,
        unitPrice: 2800,
        rawQty: "1",
        rawUnit: "2800",
      },
      {
        description: "Executive Collateral, Stationery & Letterhead Suite",
        qty: 1,
        unitPrice: 1200,
        rawQty: "1",
        rawUnit: "1200",
      },
      {
        description: "Digital Asset Package & Multi-Channel Guidelines",
        qty: 1,
        unitPrice: 1650,
        rawQty: "1",
        rawUnit: "1650",
      },
      {
        description: "Master Production Dossier & Intellectual Property Handover",
        qty: 1,
        unitPrice: 950,
        rawQty: "1",
        rawUnit: "950",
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
      { name: "Primary Artist / Vocalist", role: "Topline & Lyricist", publishing: "50%", master: "50%", pro: "ASCAP / BMI" },
      { name: "Executive Music Producer", role: "Composition & Production", publishing: "25%", master: "25%", pro: "BMI" },
      { name: "Co-Writer / Sound Architect", role: "Melodic Arranger", publishing: "25%", master: "25%", pro: "PRS for Music" },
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

function parseMilestones(raw: string): MilestoneRow[] {
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return [
      { phase: "01. Master Lock", timing: "T-30 Days", deliverable: "Final stereo masters, ISRC assignment & DSP pitch ingestion" },
      { phase: "02. Press Embargo", timing: "T-14 Days", deliverable: "EPK dispatch, tastemaker premiere & broadcast servicing" },
      { phase: "03. Release Day", timing: "Day 0", deliverable: "DSP drop, synchronized visualizer & editorial social rollout" },
      { phase: "04. Tour & Remix", timing: "T+21 Days", deliverable: "Live acoustic session capture & deluxe club remix package" },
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

  const isTourRider = template.id === "artist-tour-rider" || docType === "delivery-note";
  const isQuotation = docType === "quotation" || template.id === "brand-quotation";
  const isCompanyProfile = docType === "company-profile" || template.id === "brand-company-profile";
  const isProposal = (docType === "proposal" || docType === "sales-proposal") && !isQuotation;
  const isInvoice = docType === "invoice" || template.id === "brand-invoice";
  const isReceipt = docType === "receipt" || template.id === "brand-receipt";
  const isPurchaseOrder = docType === "purchase-order" || template.id === "brand-purchase-order";
  const isSplitSheet = docType === "split-sheet" || template.id === "artist-split-sheet";
  const isEpk = docType === "epk" || template.id === "artist-epk";
  const isArtistBio = docType === "artist-profile" || template.id === "artist-biography";
  const isReleaseSchedule = docType === "release-schedule" || template.id === "artist-release-onesheet";
  const isPressRelease = docType === "press-release" || template.id === "artist-press-release";
  const isLetterhead = docType === "letterhead" || docType === "business-letter" || template.id === "brand-letterhead";
  const isLegalAgreement = ["service-agreement", "contract", "nda", "booking-agreement"].includes(docType) && !isSplitSheet && !isTourRider;
  const isCard = docType === "business-card" || template.id === "brand-stationery";
  const isSignature = docType === "email-signature";
  const isDeck = ["company-presentation", "pitch-deck", "product-presentation", "investor-deck"].includes(docType);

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

  // Subtle, secondary watermark layer that never obscures readable content
  const WatermarkLayer = watermarked ? (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden flex items-center justify-center p-4"
    >
      {mode !== "thumbnail" && (
        <div className="absolute top-4 right-4">
          <span
            className="font-doc-mono text-[9px] font-bold tracking-[0.2em] uppercase px-2 py-0.5 rounded border opacity-60"
            style={{
              borderColor: family.isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.15)",
              backgroundColor: family.isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)",
              color: family.ink,
            }}
          >
            PROTECTED PREVIEW
          </span>
        </div>
      )}
      <div className="opacity-[0.035] rotate-[-20deg]">
        <div
          className="font-doc-mono text-xs sm:text-base font-bold tracking-[0.32em] uppercase whitespace-nowrap"
          style={{ color: family.ink }}
        >
          KEEDOHUB VERIFIED TEMPLATE · APPROVAL REQUIRED
        </div>
      </div>
    </div>
  ) : null;

  const HeaderMark = (
    <div className="flex items-center gap-3 min-w-0">
      {logo ? (
        <img
          src={logo}
          alt={entityName}
          referrerPolicy="no-referrer"
          className="h-10 w-10 rounded object-cover shrink-0 border"
          style={{ borderColor: family.rule }}
        />
      ) : (
        <div
          className="h-10 w-10 flex items-center justify-center text-sm font-bold text-white shrink-0 shadow-sm"
          style={{ backgroundColor: resolvedAccent }}
        >
          {entityName.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <div className={`text-base font-bold tracking-tight truncate ${family.headingClass}`}>
          {entityName}
        </div>
        <div className="text-[11px] truncate" style={{ color: family.muted }}>
          {tagline}
        </div>
      </div>
    </div>
  );

  // ===========================================================================
  // 1. DEDICATED PURPOSE-BUILT QUOTATION (SOLVES EMPTY VOID & CRAMPED TOP-LEFT)
  // ===========================================================================
  const renderQuotation = () => {
    const items = parseLineItems(values.lineItems || "");
    const taxRate = Number(values.taxRate || 7.5) || 7.5;
    const subtotal = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const refNum = values.reference || "QT-2026-019";
    const validUntilStr = values.validUntil || values.dueDate || "30 Days from Issuance";

    return (
      <div className="p-8 sm:p-12 space-y-8 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-7">
          {/* Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-6 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              {HeaderMark}
              <div className="mt-3 text-xs space-y-0.5" style={{ color: family.muted }}>
                <div>{address}</div>
                <div className="font-doc-mono text-[11px]">{email} · {phone}</div>
                <div className="font-doc-mono text-[11px]">{website}</div>
              </div>
            </div>

            <div className="text-right">
              <span
                className="inline-block font-doc-mono text-[10px] uppercase font-bold tracking-[0.22em] px-2.5 py-1 mb-2 text-white"
                style={{ backgroundColor: resolvedAccent }}
              >
                Commercial Quotation
              </span>
              <div className="text-2xl sm:text-3xl font-bold font-doc-mono tracking-tight tabular-nums" style={{ color: family.ink }}>
                {refNum}
              </div>
              <div className="font-doc-mono text-xs mt-1.5 space-y-0.5" style={{ color: family.muted }}>
                <div>Date Issued: <span className="font-bold tabular-nums" style={{ color: family.ink }}>{todayStr}</span></div>
                <div>Validity: <span className="font-semibold" style={{ color: resolvedAccent }}>{validUntilStr}</span></div>
              </div>
            </div>
          </div>

          {/* Parties & Client Info Bar */}
          <div className="grid sm:grid-cols-2 gap-4 p-5 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="space-y-1 min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                Issuing Studio / Provider
              </div>
              <div className="font-bold text-sm" style={{ color: family.ink }}>{entityName}</div>
              <div style={{ color: family.muted }}>Verified KeedoHub Production Workspace</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>Direct Contact: {email}</div>
            </div>

            <div className="space-y-1 sm:border-l sm:pl-5 min-w-0" style={{ borderColor: family.rule }}>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                Quotation Prepared For
              </div>
              <div className="font-bold text-sm" style={{ color: family.ink }}>
                {values.recipientName || "Authorized Client Representative"}
              </div>
              <div style={{ color: family.muted }}>
                {values.recipientCompany || "Partner Organization / Client Entity"}
              </div>
              {values.recipientAddress && (
                <div className="whitespace-pre-line leading-relaxed" style={{ color: family.muted }}>
                  {values.recipientAddress}
                </div>
              )}
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>
                {values.recipientEmail || "client.partner@organization.com"}
              </div>
            </div>
          </div>

          {/* Project Scope & Commercial Mandate Brief */}
          <div className="p-4 border text-xs space-y-1.5" style={{ borderColor: family.rule }}>
            <div className="flex items-center justify-between">
              <span className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                Project Scope &amp; Commercial Mandate
              </span>
              <span className="font-doc-mono text-[10px]" style={{ color: family.muted }}>
                Currency: {currency} · Guaranteed Pricing
              </span>
            </div>
            <p className="leading-relaxed whitespace-pre-line" style={{ color: family.ink }}>
              {values.projectScope ||
                values.scope ||
                values.overview ||
                "Comprehensive creative direction, brand identity architecture, and multi-channel asset production deliverable suite. Scoped under verified KeedoHub studio operational standards."}
            </p>
          </div>

          {/* Itemized Quotation Schedule Table */}
          <div className="space-y-2">
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: family.muted }}>
              Itemized Quotation Schedule
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b-2" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
                  <th className="py-2.5 px-3 text-left font-doc-mono text-[10px] uppercase tracking-wider" style={{ color: family.muted }}>
                    Item &amp; Scope Description
                  </th>
                  <th className="py-2.5 px-3 text-right font-doc-mono text-[10px] uppercase tracking-wider tabular-nums" style={{ color: family.muted }}>
                    Qty / Phase
                  </th>
                  <th className="py-2.5 px-3 text-right font-doc-mono text-[10px] uppercase tracking-wider tabular-nums" style={{ color: family.muted }}>
                    Unit Rate ({currency})
                  </th>
                  <th className="py-2.5 px-3 text-right font-doc-mono text-[10px] uppercase tracking-wider tabular-nums" style={{ color: family.muted }}>
                    Line Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={idx} className="border-b hover:bg-black/[0.01]" style={{ borderColor: family.rule }}>
                    <td className="py-3 px-3 pr-4">
                      <div className="font-bold text-[13px]">{item.description}</div>
                      <div className="font-doc-mono text-[10px] mt-0.5" style={{ color: family.muted }}>
                        Phase 0{idx + 1} Deliverable Suite · Sign-off milestone included
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-doc-mono tabular-nums font-semibold">{item.qty}</td>
                    <td className="py-3 px-3 text-right font-doc-mono tabular-nums" style={{ color: family.muted }}>
                      {formatMoney(item.unitPrice, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold font-doc-mono tabular-nums text-sm">
                      {formatMoney(item.qty * item.unitPrice, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Financial Summary Calculation Block */}
            <div className="flex justify-end pt-3">
              <div className="w-full max-w-[320px] space-y-2.5 text-xs p-4 border" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="flex justify-between" style={{ color: family.muted }}>
                  <span>Subtotal Scope</span>
                  <span className="font-doc-mono font-semibold tabular-nums">{formatMoney(subtotal, currency)}</span>
                </div>
                <div className="flex justify-between" style={{ color: family.muted }}>
                  <span>Estimated VAT / Tax ({taxRate}%)</span>
                  <span className="font-doc-mono tabular-nums">{formatMoney(taxAmount, currency)}</span>
                </div>
                <div
                  className="flex justify-between pt-2.5 border-t-2 font-bold text-base"
                  style={{ borderColor: resolvedAccent, color: resolvedAccent }}
                >
                  <span>Total Commercial Investment</span>
                  <span className="font-doc-mono tabular-nums font-extrabold">{formatMoney(total, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Payment Terms & Milestone Schedule */}
          <div className="p-4 border text-xs space-y-2" style={{ borderColor: family.rule }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
              Payment Milestones &amp; Commercial Terms
            </div>
            <div className="grid sm:grid-cols-3 gap-3 text-[11px]">
              <div className="p-2.5 border" style={{ borderColor: family.rule, backgroundColor: family.sheetBg }}>
                <div className="font-bold text-xs" style={{ color: resolvedAccent }}>40% Mobilization</div>
                <p className="mt-1 leading-snug" style={{ color: family.muted }}>Due upon quotation acceptance &amp; project kickoff.</p>
              </div>
              <div className="p-2.5 border" style={{ borderColor: family.rule, backgroundColor: family.sheetBg }}>
                <div className="font-bold text-xs" style={{ color: resolvedAccent }}>40% System Review</div>
                <p className="mt-1 leading-snug" style={{ color: family.muted }}>Due upon visual architecture &amp; draft deliverable review.</p>
              </div>
              <div className="p-2.5 border" style={{ borderColor: family.rule, backgroundColor: family.sheetBg }}>
                <div className="font-bold text-xs" style={{ color: resolvedAccent }}>20% Final Handover</div>
                <p className="mt-1 leading-snug" style={{ color: family.muted }}>Due upon master production release &amp; IP transfer.</p>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed pt-1" style={{ color: family.muted }}>
              {values.paymentTerms || values.notes || "Commercial wire instructions will be provided upon formal quotation acceptance. All creative work remains governed under KeedoHub master licensing until full settlement."}
            </p>
          </div>
        </div>

        {/* Dual Sign-off & Client Acceptance Block */}
        <div className="pt-6 border-t-2 space-y-4" style={{ borderColor: family.rule }}>
          <div className="grid grid-cols-2 gap-8 text-xs">
            <div className="space-y-2">
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: family.muted }}>
                Authorized Studio Issuance
              </div>
              <div className="h-12 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                <span className="font-serif italic text-base opacity-75">{entityName} Creative Office</span>
              </div>
              <div className="space-y-0.5">
                <div className="font-bold">{values.signatory || identityContext?.ownerName || entityName}</div>
                <div className="text-[11px]" style={{ color: family.muted }}>Executive Creative Director</div>
                <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: {todayStr}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                Client Acceptance &amp; Notice to Proceed
              </div>
              <div className="h-12 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                <span className="text-[11px] font-doc-mono opacity-40">Client Signatory Signature</span>
              </div>
              <div className="space-y-0.5">
                <div className="font-bold">{values.recipientName || "Authorized Signatory"}</div>
                <div className="text-[11px]" style={{ color: family.muted }}>{values.recipientCompany || "Partner Organization"}</div>
                <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: ____ / ____ / 2026</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-between items-center text-[10px] font-doc-mono pt-3 border-t" style={{ borderColor: family.rule, color: family.muted }}>
            <span>Verified KeedoHub Document Governance · {entityName}</span>
            <span>{documentId ? `Authorized ${documentId}` : "A4 Master Quotation"} · Page 1 of 1</span>
          </div>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 2. DEDICATED PURPOSE-BUILT ARTIST TOUR & TECHNICAL RIDER
  // ===========================================================================
  const renderTourRider = () => {
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-[0.22em]" style={{ color: resolvedAccent }}>
                Live Production &amp; Staging Spec
              </div>
              <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mt-1 ${family.headingClass}`}>
                {values.title || "Artist Tour and Technical Rider"}
              </h1>
              <div className="font-doc-mono text-xs mt-1" style={{ color: family.muted }}>
                Artist: <span className="font-bold" style={{ color: family.ink }}>{entityName}</span> · Tour Cycle: {todayStr.slice(0, 4)}
              </div>
            </div>

            <div className="text-right font-doc-mono text-xs space-y-0.5" style={{ color: family.muted }}>
              <div className="font-bold text-sm" style={{ color: family.ink }}>REF: RDR-2026-LIVE</div>
              <div>Effective: {todayStr}</div>
              <div style={{ color: resolvedAccent }}>Production Contact: {email}</div>
            </div>
          </div>

          {/* Touring Production Team Overview */}
          <div className="grid sm:grid-cols-3 gap-4 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Tour Manager</div>
              <div className="font-bold mt-0.5 truncate">{values.tourManager || identityContext?.ownerName || "Marcus Vance"}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{email}</div>
            </div>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>FOH Sound Engineer</div>
              <div className="font-bold mt-0.5 truncate">{values.fohEngineer || "Elena Rostova"}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>audio@{website}</div>
            </div>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Stage / LD Lead</div>
              <div className="font-bold mt-0.5 truncate">{values.stageLead || "KeedoHub Touring Ops"}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{phone}</div>
            </div>
          </div>

          {/* Section 01: FOH Audio & Monitor Specs */}
          <div className="border p-5 space-y-3" style={{ borderColor: family.rule }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: family.rule }}>
              <h3 className="font-doc-mono text-xs font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                01. Front of House (FOH) &amp; Monitor Requirements
              </h3>
              <span className="font-doc-mono text-[10px]" style={{ color: family.muted }}>P.A. Calibrated 105dB Clean</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold">Console &amp; PA System</div>
                <p className="leading-relaxed" style={{ color: family.muted }}>
                  DiGiCo SD12 / Quantum 225 or Avid S6L preferred. Minimum 32 channel inputs from stage box with dedicated AES/EBU digital snake. P.A. must be professional line-array (d&amp;b, L-Acoustics, Meyer) capable of even coverage without distortion.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold">Wireless &amp; In-Ear Monitoring</div>
                <p className="leading-relaxed" style={{ color: family.muted }}>
                  Artist tours with custom IEM systems. Venue must provide clean, scanned RF spectrum for 4 wireless IEM channels (Sennheiser G4 / Shure PSM1000) and 2 Shure Axient Digital handheld mic channels with Beta 58 / KSM9 capsules.
                </p>
              </div>
            </div>
          </div>

          {/* Section 02: Stage Plot & Backline Manifest */}
          <div className="border p-5 space-y-3" style={{ borderColor: family.rule }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: family.rule }}>
              <h3 className="font-doc-mono text-xs font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                02. Stage Plot &amp; Backline Inventory
              </h3>
              <span className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Standard Stage 8m × 6m</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 border space-y-1" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="font-bold font-doc-mono text-[11px]" style={{ color: resolvedAccent }}>Center Stage / Lead</div>
                <p style={{ color: family.muted }}>Direct vocal position, 2 wedge monitors for fallback, dedicated wireless receiver drop, power 240V/120V.</p>
              </div>
              <div className="p-3 border space-y-1" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="font-bold font-doc-mono text-[11px]" style={{ color: resolvedAccent }}>Stage Left / Keys &amp; Synth</div>
                <p style={{ color: family.muted }}>Nord Stage 3 (88 keys), heavy-duty double-X stand, 2 stereo active DI boxes (Radial J48), boom mic.</p>
              </div>
              <div className="p-3 border space-y-1" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="font-bold font-doc-mono text-[11px]" style={{ color: resolvedAccent }}>Upstage / Drums &amp; SPD-SX</div>
                <p style={{ color: family.muted }}>Yamaha / DW 5-piece kit, Roland SPD-SX sample pad stand with 4 balanced outs, drum riser 2.4m × 2.4m.</p>
              </div>
            </div>
          </div>

          {/* Section 03: Hospitality & Dressing Room Rider */}
          <div className="border p-5 space-y-3 text-xs" style={{ borderColor: family.rule }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: family.rule }}>
              <h3 className="font-doc-mono text-xs font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                03. Hospitality, Security &amp; Green Room Amenities
              </h3>
              <span className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Lockable Room Required</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="font-semibold">Dressing Room Amenities</div>
                <ul className="space-y-1 list-disc list-inside leading-relaxed" style={{ color: family.muted }}>
                  <li>One private, heated/air-conditioned lockable dressing room with key for Tour Manager.</li>
                  <li>6 clean black stage towels and full-length mirror.</li>
                  <li>High-speed secure private WiFi network (min 50 Mbps down/up).</li>
                </ul>
              </div>
              <div className="space-y-1">
                <div className="font-semibold">Catering &amp; Refreshments</div>
                <ul className="space-y-1 list-disc list-inside leading-relaxed" style={{ color: family.muted }}>
                  <li>Still spring water (room temperature &amp; chilled), fresh organic citrus, and honey.</li>
                  <li>Hot catering for 6 touring crew members 2 hours prior to showtime.</li>
                  <li>No unauthorized visitors, cameras, or unbadged personnel backstage.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Dual Acceptance */}
        <div className="pt-6 border-t-2 space-y-3 text-xs" style={{ borderColor: family.rule }}>
          <div className="grid grid-cols-2 gap-8">
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>Touring Production Approval</div>
              <div className="h-10 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                <span className="font-serif italic">{entityName} Production</span>
              </div>
              <div className="font-bold mt-1">{values.signatory || identityContext?.ownerName || entityName}</div>
              <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: {todayStr}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Promoter / Venue Technical Acceptance</div>
              <div className="h-10 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                <span className="font-doc-mono text-[10px] opacity-40">Venue Production Manager Signature</span>
              </div>
              <div className="font-bold mt-1">{values.recipientName || "Venue Technical Director"}</div>
              <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: ____ / ____ / 2026</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 3. DEDICATED PURPOSE-BUILT SONGWRITER SPLIT SHEET
  // ===========================================================================
  const renderSplitSheet = () => {
    const splitRows = parseSplits(values.splitsTable || "");
    const trackTitle = values.trackTitle || values.title || "Master Recording Project";

    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          {/* Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-[0.24em]" style={{ color: resolvedAccent }}>
                Music Publishing &amp; Master Royalty Agreement
              </div>
              <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mt-1 ${family.headingClass}`}>
                Songwriter &amp; Master Split Sheet
              </h1>
              <div className="font-doc-mono text-xs mt-1" style={{ color: family.muted }}>
                Governed under international copyright and publishing attribution standards
              </div>
            </div>
            <div className="text-right font-doc-mono text-xs">
              <div className="font-bold" style={{ color: resolvedAccent }}>SPLIT-2026-PUB</div>
              <div style={{ color: family.muted }}>Effective: {todayStr}</div>
            </div>
          </div>

          {/* Recording & Track Metadata Banner */}
          <div className="grid sm:grid-cols-4 gap-4 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>Track / Song Title</div>
              <div className="font-bold text-sm mt-0.5" style={{ color: family.ink }}>{trackTitle}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>Artist / Project</div>
              <div className="font-bold mt-0.5">{entityName}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>ISRC / Catalog #</div>
              <div className="font-doc-mono font-bold mt-0.5">{values.isrc || "US-KH1-26-00412"}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>Studio / Recording Date</div>
              <div className="mt-0.5">{values.studio || "KeedoHub Studio · 2026"}</div>
            </div>
          </div>

          {/* Contributor Split Matrix */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                Contributor Ownership Schedule
              </div>
              <div className="font-doc-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                ✓ 100% Total Split Verified
              </div>
            </div>
            <table className="w-full border-collapse text-xs border" style={{ borderColor: family.rule }}>
              <thead>
                <tr style={{ backgroundColor: family.subSurface }}>
                  <th className="p-3 text-left font-doc-mono text-[10px] uppercase">Legal Contributor</th>
                  <th className="p-3 text-left font-doc-mono text-[10px] uppercase">Contribution Role</th>
                  <th className="p-3 text-right font-doc-mono text-[10px] uppercase tabular-nums font-bold">Publishing %</th>
                  <th className="p-3 text-right font-doc-mono text-[10px] uppercase tabular-nums font-bold">Master %</th>
                  <th className="p-3 text-right font-doc-mono text-[10px] uppercase">PRO &amp; IPI #</th>
                </tr>
              </thead>
              <tbody>
                {splitRows.map((row, idx) => (
                  <tr key={idx} className="border-t" style={{ borderColor: family.rule }}>
                    <td className="p-3 font-semibold text-[13px]">{row.name}</td>
                    <td className="p-3" style={{ color: family.muted }}>{row.role}</td>
                    <td className="p-3 text-right font-doc-mono tabular-nums font-bold text-sm" style={{ color: resolvedAccent }}>
                      {row.publishing}
                    </td>
                    <td className="p-3 text-right font-doc-mono tabular-nums font-bold text-sm">
                      {row.master}
                    </td>
                    <td className="p-3 text-right font-doc-mono text-[11px]" style={{ color: family.muted }}>
                      {row.pro}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Legal Warranty & Grant */}
          <div className="p-4 border text-xs space-y-1.5" style={{ borderColor: family.rule, backgroundColor: family.sheetBg }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>
              Signatory Warranties &amp; Provenance Covenant
            </div>
            <p className="leading-relaxed" style={{ color: family.muted }}>
              Each undersigned contributor warrants and represents that their respective musical, lyrical, and sound recording contributions to the composition are original, created without infringing any third-party copyrights or uncredited samples, and that they possess full legal right to execute this split agreement.
            </p>
          </div>
        </div>

        {/* Multi-party Signature Matrix */}
        <div className="pt-6 border-t-2 space-y-4 text-xs" style={{ borderColor: family.rule }}>
          <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>
            Execution &amp; Contributor Signatures
          </div>
          <div className="grid sm:grid-cols-3 gap-6">
            {splitRows.map((row, idx) => (
              <div key={idx} className="space-y-1.5 p-3 border" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="font-semibold truncate">{row.name}</div>
                <div className="h-10 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                  <span className="font-doc-mono text-[9px] opacity-40">Signature</span>
                </div>
                <div className="font-doc-mono text-[10px] flex justify-between" style={{ color: family.muted }}>
                  <span>Pub: {row.publishing}</span>
                  <span>Date: {todayStr}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 4. DEDICATED PURPOSE-BUILT ARTIST EPK
  // ===========================================================================
  const renderEpk = () => {
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-7">
          {/* Expressive Artist Masthead */}
          <div className="pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div className="flex flex-wrap items-center justify-between gap-3 font-doc-mono text-[10px] uppercase tracking-[0.25em]" style={{ color: resolvedAccent }}>
              <span>Official Electronic Press Kit</span>
              <span>{values.genre || identityContext?.sector || "Alternative R&B · Global Sonic Architecture"}</span>
            </div>
            <h1 className={`text-4xl sm:text-5xl font-extrabold tracking-tight mt-3 ${family.headingClass}`}>
              {values.artistName || entityName}
            </h1>
            <p className="text-sm sm:text-base mt-2 max-w-2xl leading-relaxed" style={{ color: family.muted }}>
              {values.headline || tagline || "Crafting cinematic, cross-continental soundscapes that unite ancestral rhythms with contemporary modular synthesis."}
            </p>
          </div>

          {/* Narrative & Focus Single Grid */}
          <div className="grid md:grid-cols-[1.5fr_1fr] gap-7 items-start">
            <div className="space-y-6">
              {/* Press Bio */}
              <section className="space-y-2">
                <h3 className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                  Artist Narrative &amp; Sound World
                </h3>
                <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line">
                  {values.bio ||
                    identityContext?.bio ||
                    "Rooted in authentic cultural storytelling and pristine analog engineering, the sound bridges intimate acoustic vulnerability with festival-grade rhythmic power. Recognized by international critics for distinctive vocal phrasing and immaculate live performance integrity."}
                </p>
              </section>

              {/* Focus Single Showcase */}
              <div className="p-5 border space-y-2" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="flex items-center justify-between">
                  <span className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>
                    Featured Release &amp; Lead Campaign
                  </span>
                  <span className="font-doc-mono text-[10px] tabular-nums" style={{ color: family.muted }}>
                    Release: {values.releaseDate || todayStr}
                  </span>
                </div>
                <div className="font-bold text-lg">{values.releaseTitle || "Ascension Protocol (EP)"}</div>
                <p className="text-xs leading-relaxed" style={{ color: family.muted }}>
                  {values.trackFocus ||
                    "Lead single currently serviced to Spotify Editorial (Afro Pop, Global Radar), Apple Music 1 Radio, and curated tastemaker listening rooms worldwide."}
                </p>
              </div>

              {/* Press Accolades */}
              <div className="space-y-2">
                <h3 className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                  Critical Acclaim &amp; Press Quotes
                </h3>
                <div className="grid gap-2.5">
                  <blockquote className="p-3 border-l-2 text-xs italic" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
                    "A visionary artist operating at the bleeding edge of genre evolution."
                    <footer className="font-doc-mono text-[10px] not-italic mt-1 font-bold" style={{ color: family.muted }}>— The FADER Magazine</footer>
                  </blockquote>
                  <blockquote className="p-3 border-l-2 text-xs italic" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
                    "Immense sonic depth matched with unforgettable vocal presence."
                    <footer className="font-doc-mono text-[10px] not-italic mt-1 font-bold" style={{ color: family.muted }}>— Notion Worldwide</footer>
                  </blockquote>
                </div>
              </div>
            </div>

            {/* Aside: Highlights & Contacts */}
            <aside className="p-5 border space-y-5 text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div>
                <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                  Performance &amp; DSP Metrics
                </div>
                <ul className="mt-2.5 space-y-2 font-semibold">
                  <li className="flex justify-between border-b pb-1.5" style={{ borderColor: family.rule }}>
                    <span style={{ color: family.muted }}>Monthly Listeners</span>
                    <span className="font-doc-mono tabular-nums">480K+ Global</span>
                  </li>
                  <li className="flex justify-between border-b pb-1.5" style={{ borderColor: family.rule }}>
                    <span style={{ color: family.muted }}>Festival Appearances</span>
                    <span>Afro Nation, SXSW</span>
                  </li>
                  <li className="flex justify-between border-b pb-1.5" style={{ borderColor: family.rule }}>
                    <span style={{ color: family.muted }}>DSP Editorial Rotation</span>
                    <span>7 Flagship Playlists</span>
                  </li>
                </ul>
              </div>

              <div className="pt-2 border-t space-y-2" style={{ borderColor: family.rule }}>
                <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                  Booking &amp; Management Liaison
                </div>
                <div className="space-y-1 font-doc-mono text-[11px]" style={{ color: family.muted }}>
                  <div className="font-bold text-xs" style={{ color: family.ink }}>{values.bookingContact || identityContext?.ownerName || entityName}</div>
                  <div>Email: {email}</div>
                  <div>Phone: {phone}</div>
                  <div>Web: {website}</div>
                </div>
              </div>

              <div className="pt-2 border-t font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
                KeedoHub Artist DNA Verified Archive
              </div>
            </aside>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Electronic Press Kit</span>
          <span>A4 Press Spec · KeedoHub Governed</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 5. DEDICATED PURPOSE-BUILT COMPANY PROFILE
  // ===========================================================================
  const renderCompanyProfile = () => {
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-7">
          {/* Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right font-doc-mono text-xs space-y-0.5" style={{ color: family.muted }}>
              <div className="font-bold text-sm uppercase tracking-wider" style={{ color: resolvedAccent }}>Company Profile</div>
              <div>{values.foundedYear || "Est. 2024 · Verified Workspace"}</div>
              <div>{address}</div>
            </div>
          </div>

          {/* Strategic Purpose & Positioning Banner */}
          <div className="p-6 border space-y-2" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
              Executive Positioning &amp; Value Proposition
            </div>
            <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${family.headingClass}`}>
              {values.title || tagline || "Building authoritative creative systems and measurable commercial outcomes."}
            </h2>
            <p className="text-xs sm:text-[13px] leading-relaxed pt-1" style={{ color: family.muted }}>
              {values.overview ||
                identityContext?.bio ||
                "An agile, multidisciplinary creative enterprise delivering end-to-end brand strategy, distinctive visual identities, and executive communication collateral. Trusted by founders and industry leaders to shape category-defining brands."}
            </p>
          </div>

          {/* 4 Numbered Capability Cards */}
          <div className="space-y-3">
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
              Core Capabilities &amp; Specialized Services
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 border space-y-1.5" style={{ borderColor: family.rule }}>
                <div className="font-doc-mono text-xs font-bold" style={{ color: resolvedAccent }}>01. Brand Architecture &amp; Strategy</div>
                <p className="leading-relaxed" style={{ color: family.muted }}>
                  Comprehensive market positioning, value proposition framing, brand naming, tone of voice, and competitive whitespace analysis.
                </p>
              </div>
              <div className="p-4 border space-y-1.5" style={{ borderColor: family.rule }}>
                <div className="font-doc-mono text-xs font-bold" style={{ color: resolvedAccent }}>02. Visual Identity &amp; Design Systems</div>
                <p className="leading-relaxed" style={{ color: family.muted }}>
                  Iconic trademark design, custom typography pairing, rigorous colour science, packaging systems, and digital component libraries.
                </p>
              </div>
              <div className="p-4 border space-y-1.5" style={{ borderColor: family.rule }}>
                <div className="font-doc-mono text-xs font-bold" style={{ color: resolvedAccent }}>03. Executive Collateral &amp; Stationery</div>
                <p className="leading-relaxed" style={{ color: family.muted }}>
                  Corporate letterheads, pitch decks, investor memorandums, tender dossiers, and verified print stationery suites.
                </p>
              </div>
              <div className="p-4 border space-y-1.5" style={{ borderColor: family.rule }}>
                <div className="font-doc-mono text-xs font-bold" style={{ color: resolvedAccent }}>04. Production Operations &amp; QC</div>
                <p className="leading-relaxed" style={{ color: family.muted }}>
                  End-to-end multimedia asset execution, packaging prepress supervision, digital asset management, and brand governance.
                </p>
              </div>
            </div>
          </div>

          {/* Institutional Trust & Leadership */}
          <div className="grid sm:grid-cols-2 gap-6 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Executive Leadership</div>
              <div className="font-bold text-sm mt-1">{values.leadership || identityContext?.ownerName || entityName}</div>
              <div className="mt-0.5" style={{ color: family.muted }}>Managing Director &amp; Head of Creative Governance</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Official Headquarters</div>
              <div className="mt-1 font-semibold">{address}</div>
              <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>{email} · {website}</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Verified Company Profile</span>
          <span>A4 Editorial Master · Page 1 of 1</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 6. DEDICATED PURPOSE-BUILT LETTERHEAD
  // ===========================================================================
  const renderLetterhead = () => {
    return (
      <div className="p-8 sm:p-14 space-y-8 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-8">
          {/* Prestigious Stationery Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right font-doc-mono text-xs space-y-0.5" style={{ color: family.muted }}>
              <div>{email}</div>
              <div>{phone}</div>
              <div>{website}</div>
              <div>{address}</div>
            </div>
          </div>

          {/* Date & Formal Recipient Block */}
          <div className="flex flex-wrap justify-between gap-6 text-xs">
            <div className="space-y-1">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>To / Recipient:</div>
              <div className="font-bold text-sm">{values.recipientName || "Ms. Amara Okafor"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || "Executive Advisory Council"}</div>
              <div className="whitespace-pre-line" style={{ color: family.muted }}>
                {values.recipientAddress || "42 Marina Boulevard, Commercial Core"}
              </div>
            </div>

            <div className="text-right font-doc-mono text-xs space-y-1">
              <div>Ref: <span className="font-bold">{values.reference || "LTR-2026-081"}</span></div>
              <div>Date: {todayStr}</div>
            </div>
          </div>

          {/* Letter Subject */}
          <div>
            <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${family.headingClass}`}>
              {values.subject || values.title || "Subject: Official Creative Architecture & Operational Engagement"}
            </h2>
          </div>

          {/* Body Prose with Natural Spacing */}
          <div className="space-y-4 text-xs sm:text-[13.5px] leading-[1.8] text-justify" style={{ color: family.ink }}>
            <p className="font-semibold">{values.salutation || "Dear Partner & Advisory Board,"}</p>
            <p className="whitespace-pre-line">
              {values.body ||
                values.letterBody ||
                "We are writing to confirm our formal engagement and operational roadmap for the upcoming strategic cycle. Under verified KeedoHub governance, our studio team will direct the architectural development of your visual identity, multi-channel communication collateral, and production infrastructure.\n\nOur commitment ensures every deliverable is crafted to the highest international typographic and structural standards, backed by robust intellectual property documentation and measurable commercial clarity. We look forward to realizing category leadership through our partnership."}
            </p>
          </div>

          {/* Formal Sign-off */}
          <div className="pt-6 space-y-1 text-xs">
            <p style={{ color: family.muted }}>{values.signoff || "Yours sincerely in creative partnership,"}</p>
            <div className="h-10 flex items-end">
              <span className="font-serif italic text-lg" style={{ color: resolvedAccent }}>{entityName} Executive Office</span>
            </div>
            <div className="font-bold text-sm mt-1">{values.signatory || identityContext?.ownerName || entityName}</div>
            <div style={{ color: family.muted }}>Managing Director &amp; Authorized Signatory</div>
          </div>
        </div>

        {/* Corporate Registration Footer */}
        <div className="pt-4 border-t flex flex-wrap justify-between items-center text-[10px] font-doc-mono" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Registered Corporate Stationery</span>
          <span>RC / EIN: 849-204-118 · KeedoHub Governed</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 7. DEDICATED PURPOSE-BUILT INVOICE
  // ===========================================================================
  const renderInvoice = () => {
    const items = parseLineItems(values.lineItems || "");
    const taxRate = Number(values.taxRate || 7.5) || 7.5;
    const subtotal = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const refNum = values.reference || "INV-2026-042";

    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-7">
          {/* Masthead */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right">
              <span className="inline-block font-doc-mono text-[10px] uppercase font-bold tracking-[0.2em] px-2.5 py-1 text-white" style={{ backgroundColor: resolvedAccent }}>
                Tax Invoice
              </span>
              <div className="text-2xl sm:text-3xl font-bold font-doc-mono tracking-tight mt-1">{refNum}</div>
              <div className="font-doc-mono text-xs mt-1 space-y-0.5" style={{ color: family.muted }}>
                <div>Issue Date: <span className="font-bold" style={{ color: family.ink }}>{todayStr}</span></div>
                <div>Payment Due: <span className="font-semibold" style={{ color: resolvedAccent }}>{values.dueDate || "Net 14 Days"}</span></div>
              </div>
            </div>
          </div>

          {/* Parties */}
          <div className="grid sm:grid-cols-2 gap-4 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Billed By (Provider)</div>
              <div className="font-bold mt-1">{entityName}</div>
              <div style={{ color: family.muted }}>{address}</div>
              <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>{email} · {phone}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Billed To (Client Partner)</div>
              <div className="font-bold mt-1">{values.recipientName || "Partner Organization"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || "Client Operations"}</div>
              <div className="font-doc-mono text-[11px]" style={{ color: family.muted }}>{values.recipientEmail || "accounts@partner.com"}</div>
            </div>
          </div>

          {/* Table */}
          <div className="space-y-2">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b-2" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
                  <th className="py-2 px-3 text-left font-doc-mono text-[10px] uppercase">Description &amp; Deliverables</th>
                  <th className="py-2 px-3 text-right font-doc-mono text-[10px] uppercase tabular-nums">Qty</th>
                  <th className="py-2 px-3 text-right font-doc-mono text-[10px] uppercase tabular-nums">Rate ({currency})</th>
                  <th className="py-2 px-3 text-right font-doc-mono text-[10px] uppercase tabular-nums">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={idx} className="border-b" style={{ borderColor: family.rule }}>
                    <td className="py-3 px-3 font-semibold">{item.description}</td>
                    <td className="py-3 px-3 text-right font-doc-mono tabular-nums">{item.qty}</td>
                    <td className="py-3 px-3 text-right font-doc-mono tabular-nums" style={{ color: family.muted }}>{formatMoney(item.unitPrice, currency)}</td>
                    <td className="py-3 px-3 text-right font-bold font-doc-mono tabular-nums">{formatMoney(item.qty * item.unitPrice, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end pt-2">
              <div className="w-full max-w-[280px] space-y-2 text-xs p-3 border" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <div className="flex justify-between" style={{ color: family.muted }}>
                  <span>Subtotal</span>
                  <span className="font-doc-mono tabular-nums font-semibold">{formatMoney(subtotal, currency)}</span>
                </div>
                <div className="flex justify-between" style={{ color: family.muted }}>
                  <span>Tax ({taxRate}%)</span>
                  <span className="font-doc-mono tabular-nums">{formatMoney(taxAmount, currency)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t-2 font-bold text-sm" style={{ borderColor: resolvedAccent, color: resolvedAccent }}>
                  <span>Balance Due ({currency})</span>
                  <span className="font-doc-mono tabular-nums font-extrabold">{formatMoney(total, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Wire Remittance */}
          <div className="p-4 border text-xs space-y-1.5" style={{ borderColor: family.rule }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Bank Wire Remittance Instructions</div>
            <p className="font-doc-mono text-[11px] leading-relaxed" style={{ color: family.muted }}>
              Bank: First Commercial Reserve Bank · Account: {entityName} LLC · IBAN: US44FCRB0091823719 · SWIFT: FCRBUS33 · Ref: {refNum}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Official Tax Invoice</span>
          <span>Net 14 Settlement Terms · KeedoHub Governed</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8. DEDICATED PURPOSE-BUILT LEGAL AGREEMENTS (NDA, SERVICE, CONTRACT, BOOKING)
  // ===========================================================================
  const renderLegalAgreement = () => {
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-[0.22em]" style={{ color: resolvedAccent }}>
                Binding Commercial &amp; Legal Instrument
              </div>
              <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mt-1 ${family.headingClass}`}>
                {values.title || template.name}
              </h1>
              <div className="font-doc-mono text-xs mt-1" style={{ color: family.muted }}>
                Ref: {values.reference || "AGR-2026-088"} · Effective Date: {todayStr}
              </div>
            </div>
            {HeaderMark}
          </div>

          {/* Contracting Parties */}
          <div className="grid sm:grid-cols-2 gap-4 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>First Party / Provider</div>
              <div className="font-bold mt-1">{entityName}</div>
              <div style={{ color: family.muted }}>{address}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{email}</div>
            </div>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Second Party / Counterparty</div>
              <div className="font-bold mt-1">{values.recipientName || "Authorized Counterparty"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || "Partner Organization"}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{values.recipientEmail || "legal@partner.com"}</div>
            </div>
          </div>

          {/* Numbered Formal Legal Clauses */}
          <div className="space-y-4 text-xs leading-relaxed">
            <section className="space-y-1">
              <h3 className="font-doc-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                1. Scope of Engagement &amp; Mutual Obligations
              </h3>
              <p style={{ color: family.ink }}>
                {values.scope ||
                  values.purpose ||
                  "The Parties agree to collaborate in good faith towards the timely completion of scoped creative and technical deliverables, abiding by mutual deadlines and professional standards."}
              </p>
            </section>

            <section className="space-y-1">
              <h3 className="font-doc-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                2. Compensation &amp; Milestone Payment Terms
              </h3>
              <p style={{ color: family.ink }}>
                {values.compensation ||
                  values.feeAndTerms ||
                  "Commercial compensation shall be remitted according to verified completion milestones. All undisputed invoices are settled within Net 14 days from presentation."}
              </p>
            </section>

            <section className="space-y-1">
              <h3 className="font-doc-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                3. Intellectual Property, Licensing &amp; Confidentiality
              </h3>
              <p style={{ color: family.ink }}>
                {values.ipTerms ||
                  values.confidentiality ||
                  "Full commercial usage rights to final approved deliverables transfer to the Client upon complete financial settlement, while moral authorship and portfolio exhibition rights are retained."}
              </p>
            </section>

            <section className="space-y-1">
              <h3 className="font-doc-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: resolvedAccent }}>
                4. Governing Law, Dispute Resolution &amp; Jurisdiction
              </h3>
              <p style={{ color: family.muted }}>
                This agreement is governed by the laws of the agreed corporate seat. Any dispute arising under this instrument shall first undergo good-faith mediation prior to binding commercial arbitration.
              </p>
            </section>
          </div>
        </div>

        {/* Dual Signature Block */}
        <div className="pt-6 border-t-2 space-y-3 text-xs" style={{ borderColor: family.rule }}>
          <div className="grid grid-cols-2 gap-8">
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>First Party Execution</div>
              <div className="h-10 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                <span className="font-serif italic">{entityName}</span>
              </div>
              <div className="font-bold mt-1">{values.signatory || identityContext?.ownerName || entityName}</div>
              <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: {todayStr}</div>
            </div>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Counterparty Execution</div>
              <div className="h-10 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
                <span className="font-doc-mono text-[10px] opacity-40">Counterparty Signatory Signature</span>
              </div>
              <div className="font-bold mt-1">{values.recipientName || "Counterparty Representative"}</div>
              <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>Date: ____ / ____ / 2026</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8B. DEDICATED PURPOSE-BUILT PROPOSAL (BUSINESS & BOOKING PROPOSALS)
  // ===========================================================================
  const renderProposal = () => {
    const isBooking = template.id === "artist-booking-proposal";
    const scopeLines = String(
      values.scope ||
        (isBooking
          ? "01. 60-Minute Headline Live Set with Full Touring Band\n02. Soundcheck & Technical Advance Coordination\n03. Curated Press & Social Event Co-Promotion\n04. Meet & Greet VIP Access Allocation"
          : "01. Strategic Brand Architecture & Positioning Matrix\n02. Visual Identity System & Flagship Guidelines\n03. Executive Collateral & Digital Asset Suite\n04. Rollout Governance & Launch QA Review")
    )
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right font-doc-mono text-xs space-y-0.5" style={{ color: family.muted }}>
              <span className="inline-block font-doc-mono text-[10px] uppercase font-bold tracking-[0.2em] px-2.5 py-1 text-white" style={{ backgroundColor: resolvedAccent }}>
                {isBooking ? "Booking & Appearance Proposal" : "Strategic Business Proposal"}
              </span>
              <div className="font-bold mt-1" style={{ color: family.ink }}>REF: {values.reference || "PRP-2026-014"}</div>
              <div>Prepared: {todayStr} · Valid: {values.validUntil || "21 Days"}</div>
            </div>
          </div>

          {/* Prepared For */}
          <div className="p-5 border flex flex-wrap justify-between gap-4 text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Prepared Exclusively For</div>
              <div className="font-bold text-base mt-0.5">{values.recipientName || "Partner Executive Team"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || (isBooking ? "Festival & Venue Promoters" : "Client Partner Organization")}</div>
              <div className="font-doc-mono text-[11px] break-all mt-0.5" style={{ color: family.muted }}>{values.recipientEmail || "partners@organization.com"}</div>
            </div>
            <div className="text-right">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Commercial Investment</div>
              <div className="text-2xl font-extrabold font-doc-mono mt-0.5" style={{ color: resolvedAccent }}>
                {values.investment || "$4,800 USD"}
              </div>
              <div className="text-[11px]" style={{ color: family.muted }}>Structured Milestone Delivery</div>
            </div>
          </div>

          {/* Title & Executive Summary */}
          <div className="space-y-2">
            <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight ${family.headingClass}`}>
              {values.title || (isBooking ? `${entityName} — Live Appearance & Headline Set Mandate` : `${entityName} — Creative Direction & Growth Mandate`)}
            </h1>
            <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line" style={{ color: family.muted }}>
              {values.executiveSummary ||
                "This proposal outlines a focused, high-impact engagement tailored to elevate partner visibility, deliver distinctive creative precision, and guarantee execution certainty under verified KeedoHub operational standards."}
            </p>
          </div>

          {/* Scope Architecture Cards */}
          <div className="space-y-2.5">
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
              Deliverables &amp; Engagement Architecture
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {scopeLines.slice(0, 4).map((line, idx) => (
                <div key={idx} className="p-3.5 border space-y-1" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                  <div className="font-doc-mono text-[10px] font-bold" style={{ color: resolvedAccent }}>DELIVERABLE PHASE 0{idx + 1}</div>
                  <div className="font-semibold leading-snug">{line.replace(/^0?\d+\.\s*/, "")}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Rollout Timeline */}
          <div className="p-4 border text-xs space-y-1.5" style={{ borderColor: family.rule }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Delivery Timeline &amp; Next Steps</div>
            <p className="leading-relaxed whitespace-pre-line" style={{ color: family.muted }}>
              {values.timeline || "Week 1: Kickoff & Discovery Alignment · Week 2-3: Primary Production & Review · Week 4: Final Master Delivery & Sign-off."}
            </p>
          </div>
        </div>

        {/* Sign-off */}
        <div className="pt-5 border-t-2 grid grid-cols-2 gap-8 text-xs" style={{ borderColor: family.rule }}>
          <div>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: family.muted }}>Proposed By</div>
            <div className="h-9 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
              <span className="font-serif italic">{entityName}</span>
            </div>
            <div className="font-bold mt-1">{values.signatory || identityContext?.ownerName || entityName}</div>
          </div>
          <div>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Partner Approval</div>
            <div className="h-9 border-b flex items-end pb-1" style={{ borderColor: family.rule }}>
              <span className="font-doc-mono text-[10px] opacity-40">Authorized Client Signature</span>
            </div>
            <div className="font-bold mt-1">{values.recipientName || "Client Signatory"}</div>
          </div>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8C. DEDICATED PURPOSE-BUILT PAYMENT RECEIPT
  // ===========================================================================
  const renderReceipt = () => {
    const amountPaid = Number(values.amountPaid || 2450);
    const refNum = values.reference || "RCPT-2026-088";
    return (
      <div className="p-8 sm:p-12 space-y-8 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-7">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right">
              <span className="inline-block font-doc-mono text-[10px] uppercase font-bold tracking-[0.2em] px-2.5 py-1 bg-emerald-700 text-white">
                Official Payment Receipt
              </span>
              <div className="text-2xl font-bold font-doc-mono mt-1.5">{refNum}</div>
              <div className="font-doc-mono text-xs mt-0.5" style={{ color: family.muted }}>Settled Date: {todayStr}</div>
            </div>
          </div>

          {/* Settlement Confirmation Box */}
          <div className="p-6 border-2 flex flex-wrap items-center justify-between gap-6" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
            <div className="space-y-1">
              <div className="font-doc-mono text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">✓ Funds Verified &amp; Cleared</div>
              <h2 className={`text-2xl font-bold ${family.headingClass}`}>Payment Received in Full</h2>
              <p className="text-xs" style={{ color: family.muted }}>Acknowledged by {entityName} Financial Governance</p>
            </div>
            <div className="text-right">
              <div className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Total Amount Settled ({currency})</div>
              <div className="text-3xl font-extrabold font-doc-mono tabular-nums" style={{ color: resolvedAccent }}>
                {formatMoney(amountPaid, currency)}
              </div>
            </div>
          </div>

          {/* Payer & Settlement Breakdown */}
          <div className="grid sm:grid-cols-2 gap-4 p-5 border text-xs" style={{ borderColor: family.rule }}>
            <div className="space-y-1 min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Received From (Payer)</div>
              <div className="font-bold text-sm">{values.recipientName || "Authorized Partner Client"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || "Partner Organization"}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{values.recipientEmail || "finance@partner.org"}</div>
            </div>
            <div className="space-y-1 min-w-0 sm:border-l sm:pl-5" style={{ borderColor: family.rule }}>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Settlement Details</div>
              <div><span className="font-semibold">Channel:</span> {values.paymentMethod || "Commercial Wire Transfer"}</div>
              <div><span className="font-semibold">Reference Invoice:</span> {values.invoiceRef || "INV-2026-042"}</div>
              <div><span className="font-semibold">Status:</span> Zero Remaining Balance</div>
            </div>
          </div>

          {/* Purpose */}
          <div className="p-5 border text-xs space-y-1.5" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Payment Applied Toward</div>
            <p className="text-sm font-medium leading-relaxed">
              {values.paymentFor || "Creative Direction, Production Architecture & Verified Brand Collateral Suite Settlement."}
            </p>
          </div>
        </div>

        <div className="pt-6 border-t-2 flex flex-wrap justify-between items-end gap-4 text-xs" style={{ borderColor: family.rule }}>
          <div>
            <div className="font-doc-mono text-[10px] uppercase" style={{ color: family.muted }}>Authorized Treasury Signatory</div>
            <div className="font-serif italic text-base mt-2">{entityName} Treasury</div>
            <div className="font-bold">{values.signatory || identityContext?.ownerName || entityName}</div>
          </div>
          <div className="font-doc-mono text-[10px]" style={{ color: family.muted }}>
            Verified KeedoHub Financial Archive · {refNum}
          </div>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8D. DEDICATED PURPOSE-BUILT PURCHASE ORDER
  // ===========================================================================
  const renderPurchaseOrder = () => {
    const items = parseLineItems(values.lineItems || "", [
      { description: "Custom Print Run — Premium Embossed Packaging Boxes", qty: 500, unitPrice: 4.5, rawQty: "500", rawUnit: "4.50" },
      { description: "Studio Acoustic Treatment Panels & Rigging Hardware", qty: 12, unitPrice: 145, rawQty: "12", rawUnit: "145" },
    ]);
    const taxRate = Number(values.taxRate || 0) || 0;
    const subtotal = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const refNum = values.reference || "PO-2026-011";

    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2" style={{ borderColor: resolvedAccent }}>
            {HeaderMark}
            <div className="text-right">
              <span className="inline-block font-doc-mono text-[10px] uppercase font-bold tracking-[0.2em] px-2.5 py-1 text-white" style={{ backgroundColor: resolvedAccent }}>
                Authorized Purchase Order
              </span>
              <div className="text-2xl font-bold font-doc-mono mt-1">{refNum}</div>
              <div className="font-doc-mono text-xs mt-0.5" style={{ color: family.muted }}>
                Order Date: {todayStr} · Delivery Due: {values.validUntil || "14 Business Days"}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 p-4 border text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Buyer / Ship To</div>
              <div className="font-bold mt-1">{entityName} Procurement</div>
              <div style={{ color: family.muted }}>{address}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{email}</div>
            </div>
            <div className="min-w-0">
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Approved Vendor / Supplier</div>
              <div className="font-bold mt-1">{values.recipientName || "Supply Partner Representative"}</div>
              <div style={{ color: family.muted }}>{values.recipientCompany || "Certified Production Vendor"}</div>
              <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>{values.recipientEmail || "orders@vendor.com"}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b-2" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
                <th className="py-2 px-3 text-left font-doc-mono text-[10px] uppercase">Specification &amp; Item</th>
                <th className="py-2 px-3 text-right font-doc-mono text-[10px] uppercase tabular-nums">Qty</th>
                <th className="py-2 px-3 text-right font-doc-mono text-[10px] uppercase tabular-nums">Unit Cost</th>
                <th className="py-2 px-3 text-right font-doc-mono text-[10px] uppercase tabular-nums">Extended</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className="border-b" style={{ borderColor: family.rule }}>
                  <td className="py-3 px-3 font-semibold">{item.description}</td>
                  <td className="py-3 px-3 text-right font-doc-mono tabular-nums">{item.qty}</td>
                  <td className="py-3 px-3 text-right font-doc-mono tabular-nums" style={{ color: family.muted }}>{formatMoney(item.unitPrice, currency)}</td>
                  <td className="py-3 px-3 text-right font-bold font-doc-mono tabular-nums">{formatMoney(item.qty * item.unitPrice, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end">
            <div className="w-full max-w-[280px] p-3 border space-y-1.5 text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div className="flex justify-between">
                <span style={{ color: family.muted }}>Order Subtotal</span>
                <span className="font-doc-mono font-semibold">{formatMoney(subtotal, currency)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t font-bold text-sm" style={{ borderColor: resolvedAccent, color: resolvedAccent }}>
                <span>Authorized PO Total</span>
                <span className="font-doc-mono">{formatMoney(total, currency)}</span>
              </div>
            </div>
          </div>

          <div className="p-4 border text-xs space-y-1" style={{ borderColor: family.rule }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Dispatch &amp; Invoicing Instructions</div>
            <p style={{ color: family.muted }}>
              {values.paymentTerms || values.notes || `Quote PO number ${refNum} on all packing slips and vendor invoices. Payment processed Net 14 upon QC delivery inspection.`}
            </p>
          </div>
        </div>

        <div className="pt-5 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>Authorized By: {values.signatory || identityContext?.ownerName || entityName}</span>
          <span>Purchase Order · {refNum}</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8E. DEDICATED PURPOSE-BUILT BUSINESS IDENTITY STATIONERY (CARDS + EMAIL SIG)
  // ===========================================================================
  const renderStationery = () => {
    const holder = values.contactName || identityContext?.ownerName || entityName;
    const role = values.jobTitle || "Managing Creative Director";
    return (
      <div className="p-8 sm:p-12 space-y-8 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-8">
          <div className="flex items-center justify-between border-b-2 pb-4" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-[0.2em]" style={{ color: resolvedAccent }}>
                Brand Stationery Specification · Print &amp; Digital
              </div>
              <h1 className={`text-2xl font-bold mt-1 ${family.headingClass}`}>Business Identity Stationery</h1>
            </div>
            <div className="font-doc-mono text-xs" style={{ color: family.muted }}>3.5 × 2 in Card + 600px Signature</div>
          </div>

          {/* Section 1: Business Card Front & Reverse */}
          <div className="space-y-3">
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: family.muted }}>
              01. Executive Print Card Proof (Front &amp; Back)
            </div>
            <div className="grid sm:grid-cols-2 gap-6">
              <div
                className="aspect-[1.75/1] p-6 flex flex-col justify-between border shadow-md"
                style={{ backgroundColor: resolvedAccent, color: "#FFFFFF", borderColor: "rgba(255,255,255,0.15)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-doc-mono text-[10px] tracking-[0.2em] uppercase opacity-85">{entityName}</span>
                  <span className="h-3 w-3 border border-white/70" />
                </div>
                <div>
                  <div className={`text-xl font-bold tracking-tight ${family.headingClass}`}>{holder}</div>
                  <div className="text-xs opacity-90 mt-0.5">{role}</div>
                </div>
              </div>

              <div
                className="aspect-[1.75/1] p-6 flex flex-col justify-between border shadow-md"
                style={{ backgroundColor: family.subSurface, color: family.ink, borderColor: family.rule }}
              >
                {HeaderMark}
                <div className="space-y-1 font-doc-mono text-[10px] break-all" style={{ color: family.muted }}>
                  <div className="font-semibold" style={{ color: family.ink }}>{email}</div>
                  <div>{phone}</div>
                  <div>{website}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: HTML Email Signature Specification */}
          <div className="space-y-3">
            <div className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: family.muted }}>
              02. Standardized Email Signature Block
            </div>
            <div className="border p-6 space-y-4" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div className="text-xs leading-relaxed opacity-70">
                <p>Warm regards,</p>
              </div>
              <div className="pt-4 border-t flex items-center gap-4" style={{ borderColor: family.rule }}>
                <div className="h-14 w-14 flex items-center justify-center text-white text-xl font-bold shrink-0" style={{ backgroundColor: resolvedAccent }}>
                  {entityName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className={`text-base font-bold ${family.headingClass}`}>{holder}</div>
                  <div className="text-xs font-semibold" style={{ color: resolvedAccent }}>{role} · {entityName}</div>
                  <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>
                    {email} · {phone} · {website}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Brand Identity Stationery</span>
          <span>KeedoHub Verified Specification</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8F. DEDICATED PURPOSE-BUILT ARTIST BIOGRAPHY & PROFILE
  // ===========================================================================
  const renderArtistBio = () => {
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-7">
          <div className="pb-6 border-b-2 flex flex-wrap justify-between items-end gap-4" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-[0.22em]" style={{ color: resolvedAccent }}>
                Official Artist Biography &amp; Sonic Profile
              </div>
              <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight mt-2 ${family.headingClass}`}>
                {values.artistName || entityName}
              </h1>
              <div className="text-xs mt-1" style={{ color: family.muted }}>
                {values.genre || identityContext?.sector || "Afro-Fusion · Alternative R&B"} · {values.location || "Lagos / London"}
              </div>
            </div>
            <div className="font-doc-mono text-[11px] text-right" style={{ color: family.muted }}>
              <div>KeedoHub Artist DNA</div>
              <div>Updated: {todayStr}</div>
            </div>
          </div>

          <div className="grid md:grid-cols-[1.5fr_1fr] gap-7">
            <div className="space-y-5">
              <section className="space-y-2">
                <h3 className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                  Official Long-Form Biography
                </h3>
                <p className="text-xs sm:text-[13.5px] leading-[1.8] whitespace-pre-line">
                  {values.bio ||
                    identityContext?.bio ||
                    "Blending rich harmonic storytelling with percussive architectural groove, the artist crafts music built to endure across cultures and eras. Drawing from lived cross-continental influences, each project unites analog warmth with contemporary vocal precision.\n\nFollowing breakout critical acclaim and international festival stages, the upcoming catalog marks an ambitious artistic evolution."}
                </p>
              </section>

              <section className="p-4 border space-y-1.5" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
                <h3 className="font-doc-mono text-[10px] uppercase font-bold tracking-wider" style={{ color: resolvedAccent }}>
                  Sonic Signature &amp; Artistic Thesis
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: family.muted }}>
                  {values.sonicSignature || "Intimate vocal textures anchored by polyrhythmic percussion, warm analog synths, and cinematic spatial depth."}
                </p>
              </section>
            </div>

            <aside className="p-5 border space-y-4 text-xs" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div>
                <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Selected Discography</div>
                <p className="mt-2 whitespace-pre-line leading-relaxed">
                  {values.discography || "• 2026 — Midnight in Lagos (Single)\n• 2025 — Golden Hour Sessions (EP)\n• 2024 — Echoes From Home (Debut)"}
                </p>
              </div>
              <div className="pt-3 border-t space-y-1 font-doc-mono text-[11px] break-all" style={{ borderColor: family.rule, color: family.muted }}>
                <div className="text-[10px] uppercase font-bold" style={{ color: family.ink }}>Representation</div>
                <div>{values.bookingContact || identityContext?.ownerName || entityName}</div>
                <div>{email}</div>
                <div>{website}</div>
              </div>
            </aside>
          </div>
        </div>

        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Official Biography</span>
          <span>KeedoHub Verified Profile</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8G. DEDICATED PURPOSE-BUILT MUSIC PRESS RELEASE
  // ===========================================================================
  const renderPressRelease = () => {
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              <span className="inline-block font-doc-mono text-[10px] uppercase font-bold tracking-[0.25em] px-2.5 py-1 text-white" style={{ backgroundColor: resolvedAccent }}>
                FOR IMMEDIATE RELEASE
              </span>
              <div className="font-doc-mono text-xs mt-2" style={{ color: family.muted }}>
                Date: {todayStr} · Desk: Music &amp; Cultural Press
              </div>
            </div>
            <div className="text-right font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>
              <div className="font-bold text-xs" style={{ color: family.ink }}>{entityName} Press Office</div>
              <div>{email}</div>
              <div>{website}</div>
            </div>
          </div>

          <div className="space-y-2">
            <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight leading-tight ${family.headingClass}`}>
              {values.headline || `${entityName} Announces Highly Anticipated Release "${values.releaseTitle || "Midnight in Lagos"}"`}
            </h1>
            <p className="text-sm font-medium" style={{ color: family.muted }}>
              {values.subheadline || "New release showcases bold cross-continental production and unmistakable vocal artistry ahead of upcoming live showcase dates."}
            </p>
          </div>

          <div className="space-y-4 text-xs sm:text-[13.5px] leading-[1.8] text-justify">
            <p className="whitespace-pre-line">
              {values.pressBody ||
                `GLOBAL RELEASE — Critically acclaimed recording artist ${entityName} officially unveils their latest sonic statement, "${values.releaseTitle || "Midnight in Lagos"}", arriving across all major digital streaming platforms worldwide.\n\nCrafted between late-night studio sessions and live acoustic rooms, the project captures a defining creative chapter — pairing hypnotic percussive patterns with deeply personal lyricism. The release sets the stage for upcoming headline festival appearances and international media features.`}
            </p>
          </div>

          <blockquote className="p-4 border-l-4 text-xs italic" style={{ borderColor: resolvedAccent, backgroundColor: family.subSurface }}>
            "{values.quote || "This record was built to move rooms and linger long after the final chorus fades."}"
            <footer className="font-doc-mono text-[10px] not-italic mt-1 font-bold" style={{ color: resolvedAccent }}>
              — {entityName}
            </footer>
          </blockquote>

          <div className="p-4 border text-xs space-y-1" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
            <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Press Assets &amp; Screener Access</div>
            <div className="font-doc-mono text-[11px] break-all" style={{ color: family.muted }}>
              {values.mediaAssets || `High-res press imagery, WAV masters, and interview inquiries available via ${email} · ${website}`}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>### END OF RELEASE ###</span>
          <span>KeedoHub Verified Media Dispatch</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 8H. DEDICATED PURPOSE-BUILT MUSIC RELEASE ONE-SHEET
  // ===========================================================================
  const renderReleaseOneSheet = () => {
    const milestones = parseMilestones(values.milestones || "");
    return (
      <div className="p-8 sm:p-12 space-y-7 min-h-[920px] flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2" style={{ borderColor: resolvedAccent }}>
            <div>
              <div className="font-doc-mono text-[10px] uppercase font-bold tracking-[0.22em]" style={{ color: resolvedAccent }}>
                Release Campaign &amp; DSP Rollout One-Sheet
              </div>
              <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight mt-1 ${family.headingClass}`}>
                {values.releaseTitle || "Midnight in Lagos"} — Rollout Plan
              </h1>
              <div className="font-doc-mono text-xs mt-1" style={{ color: family.muted }}>
                Artist: <span className="font-bold" style={{ color: family.ink }}>{entityName}</span> · Genre: {values.genre || "Afro-Fusion"}
              </div>
            </div>
            <div className="text-right font-doc-mono text-xs">
              <div className="font-bold" style={{ color: resolvedAccent }}>Release Date: {values.releaseDate || todayStr}</div>
              <div style={{ color: family.muted }}>Campaign Window: {values.campaignWindow || "T-30 to T+45 Days"}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-xs border" style={{ borderColor: family.rule }}>
            <thead>
              <tr style={{ backgroundColor: family.subSurface }}>
                <th className="p-3 text-left font-doc-mono text-[10px] uppercase">Campaign Phase</th>
                <th className="p-3 text-left font-doc-mono text-[10px] uppercase tabular-nums">Timing</th>
                <th className="p-3 text-left font-doc-mono text-[10px] uppercase">Priority Deliverables &amp; Targets</th>
              </tr>
            </thead>
            <tbody>
              {milestones.map((m, idx) => (
                <tr key={idx} className="border-t" style={{ borderColor: family.rule }}>
                  <td className="p-3 font-bold" style={{ color: resolvedAccent }}>{m.phase}</td>
                  <td className="p-3 font-doc-mono tabular-nums font-semibold">{m.timing}</td>
                  <td className="p-3 leading-relaxed">{m.deliverable}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 border space-y-1.5" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>DSP &amp; Editorial Pitch Priorities</div>
              <p className="leading-relaxed" style={{ color: family.muted }}>
                {values.dspStrategy || "Spotify for Artists early pitch submitted T-21 Days; Apple Music New Music Daily & Audiomack editorial features targeted."}
              </p>
            </div>
            <div className="p-4 border space-y-1.5" style={{ borderColor: family.rule, backgroundColor: family.subSurface }}>
              <div className="font-doc-mono text-[10px] uppercase font-bold" style={{ color: resolvedAccent }}>Core Production &amp; Rollout Team</div>
              <p className="leading-relaxed" style={{ color: family.muted }}>
                {values.teamCredits || `Artist: ${entityName} · Management & Distribution governed by KeedoHub Release Ops.`}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t flex justify-between font-doc-mono text-[10px]" style={{ borderColor: family.rule, color: family.muted }}>
          <span>{entityName} · Release Operations One-Sheet</span>
          <span>KeedoHub Verified Campaign</span>
        </div>
      </div>
    );
  };

  // ===========================================================================
  // 9. FULL PREVIEW & PRINT DISPATCHER
  // ===========================================================================
  const renderSheetContent = () => {
    if (isQuotation) return renderQuotation();
    if (isTourRider) return renderTourRider();
    if (isSplitSheet) return renderSplitSheet();
    if (isEpk) return renderEpk();
    if (isCompanyProfile) return renderCompanyProfile();
    if (isLetterhead) return renderLetterhead();
    if (isInvoice) return renderInvoice();
    if (isProposal) return renderProposal();
    if (isReceipt) return renderReceipt();
    if (isPurchaseOrder) return renderPurchaseOrder();
    if (isCard || isSignature) return renderStationery();
    if (isArtistBio) return renderArtistBio();
    if (isPressRelease) return renderPressRelease();
    if (isReleaseSchedule) return renderReleaseOneSheet();
    if (isLegalAgreement) return renderLegalAgreement();

    return renderCompanyProfile();
  };

  // ===========================================================================
  // 10. LIVE SCALED REAL DOCUMENT THUMBNAIL VIEWPORT
  // ===========================================================================
  if (mode === "thumbnail") {
    return (
      <ThumbnailViewport bg={family.sheetBg} borderColor={family.rule} ink={family.ink}>
        <article
          className={`relative w-[780px] overflow-hidden ${family.bodyClass}`}
          style={{
            backgroundColor: family.sheetBg,
            color: family.ink,
            borderTop: `6px solid ${resolvedAccent}`,
            outline: activeFamily === "prestige" ? `1px solid ${family.rule}` : undefined,
            outlineOffset: activeFamily === "prestige" ? "-10px" : undefined,
          }}
        >
          {WatermarkLayer}
          {renderSheetContent()}
        </article>
      </ThumbnailViewport>
    );
  }

  return (
    <article
      className={`print-document-sheet relative mx-auto w-full overflow-hidden border shadow-xl ${family.bodyClass} ${
        activeFormat === "Deck" || activeFormat === "Card" ? "max-w-[880px]" : "max-w-[820px]"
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
      {renderSheetContent()}
    </article>
  );
};
