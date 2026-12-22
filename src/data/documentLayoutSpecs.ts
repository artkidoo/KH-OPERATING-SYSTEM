import type {
  BusinessDocumentTemplate,
  DocumentDesignFamily,
  DocumentPageFormat,
} from "./businessDocuments";
import { DOCUMENT_DESIGN_FAMILIES } from "./businessDocuments";

export type DocumentArchetypeId =
  | "brand-letterhead"
  | "brand-company-profile"
  | "brand-proposal"
  | "brand-quotation"
  | "brand-invoice"
  | "brand-receipt"
  | "brand-purchase-order"
  | "brand-service-agreement"
  | "brand-nda"
  | "brand-stationery"
  | "artist-epk"
  | "artist-biography"
  | "artist-press-release"
  | "artist-release-onesheet"
  | "artist-collaboration-agreement"
  | "artist-split-sheet"
  | "artist-management-agreement"
  | "artist-performance-agreement"
  | "artist-booking-proposal"
  | "artist-tour-rider";

export interface DocumentArchetypeMeta {
  id: DocumentArchetypeId;
  classificationLabel: string;
  classificationCode: string;
  layoutMode:
    | "letterhead"
    | "editorial-profile"
    | "commercial-proposal"
    | "financial-table"
    | "settlement-voucher"
    | "legal-covenant"
    | "stationery-suite"
    | "artist-epk-spread"
    | "editorial-monograph"
    | "press-wire"
    | "rollout-matrix"
    | "split-ledger"
    | "performance-contract"
    | "technical-rider";
  defaultBadge: string;
  requiresSignatures: boolean;
  isDarkTheme: boolean;
}

export const DOCUMENT_ARCHETYPE_CATALOG: Record<DocumentArchetypeId, DocumentArchetypeMeta> = {
  "brand-letterhead": {
    id: "brand-letterhead",
    classificationLabel: "EXECUTIVE STATIONERY",
    classificationCode: "BR-01 · A4",
    layoutMode: "letterhead",
    defaultBadge: "MASTER LETTERHEAD",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-company-profile": {
    id: "brand-company-profile",
    classificationLabel: "CORPORATE DOSSIER",
    classificationCode: "BR-02 · A4",
    layoutMode: "editorial-profile",
    defaultBadge: "COMPANY PROFILE",
    requiresSignatures: false,
    isDarkTheme: false,
  },
  "brand-proposal": {
    id: "brand-proposal",
    classificationLabel: "COMMERCIAL PROPOSAL",
    classificationCode: "BR-03 · A4",
    layoutMode: "commercial-proposal",
    defaultBadge: "STRATEGIC PROPOSAL",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-quotation": {
    id: "brand-quotation",
    classificationLabel: "PRICE SCHEDULE",
    classificationCode: "BR-04 · A4",
    layoutMode: "financial-table",
    defaultBadge: "OFFICIAL QUOTATION",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-invoice": {
    id: "brand-invoice",
    classificationLabel: "TAX INVOICE",
    classificationCode: "BR-05 · A4",
    layoutMode: "financial-table",
    defaultBadge: "TAX INVOICE",
    requiresSignatures: false,
    isDarkTheme: false,
  },
  "brand-receipt": {
    id: "brand-receipt",
    classificationLabel: "SETTLEMENT VOUCHER",
    classificationCode: "BR-06 · A4",
    layoutMode: "settlement-voucher",
    defaultBadge: "PAYMENT RECEIPT",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-purchase-order": {
    id: "brand-purchase-order",
    classificationLabel: "PROCUREMENT ORDER",
    classificationCode: "BR-07 · A4",
    layoutMode: "financial-table",
    defaultBadge: "PURCHASE ORDER",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-service-agreement": {
    id: "brand-service-agreement",
    classificationLabel: "MASTER SERVICE CONTRACT",
    classificationCode: "BR-08 · A4",
    layoutMode: "legal-covenant",
    defaultBadge: "SERVICE AGREEMENT",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-nda": {
    id: "brand-nda",
    classificationLabel: "CONFIDENTIALITY COVENANT",
    classificationCode: "BR-09 · A4",
    layoutMode: "legal-covenant",
    defaultBadge: "MUTUAL NDA",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "brand-stationery": {
    id: "brand-stationery",
    classificationLabel: "IDENTITY STATIONERY",
    classificationCode: "BR-10 · 3.5×2",
    layoutMode: "stationery-suite",
    defaultBadge: "CARD + SIGNATURE",
    requiresSignatures: false,
    isDarkTheme: false,
  },
  "artist-epk": {
    id: "artist-epk",
    classificationLabel: "ARTIST EPK · 8-PAGE PUBLICATION",
    classificationCode: "AR-01 · A4",
    layoutMode: "artist-epk-spread",
    defaultBadge: "ARTIST EPK",
    requiresSignatures: false,
    isDarkTheme: true,
  },
  "artist-biography": {
    id: "artist-biography",
    classificationLabel: "ARTIST MONOGRAPH",
    classificationCode: "AR-02 · A4",
    layoutMode: "editorial-monograph",
    defaultBadge: "PRESS BIOGRAPHY",
    requiresSignatures: false,
    isDarkTheme: false,
  },
  "artist-press-release": {
    id: "artist-press-release",
    classificationLabel: "FOR IMMEDIATE RELEASE",
    classificationCode: "AR-03 · LTR",
    layoutMode: "press-wire",
    defaultBadge: "PRESS WIRE",
    requiresSignatures: false,
    isDarkTheme: false,
  },
  "artist-release-onesheet": {
    id: "artist-release-onesheet",
    classificationLabel: "RELEASE EPK & ONE-SHEET",
    classificationCode: "AR-04 · A4",
    layoutMode: "rollout-matrix",
    defaultBadge: "RELEASE EPK",
    requiresSignatures: false,
    isDarkTheme: true,
  },
  "artist-collaboration-agreement": {
    id: "artist-collaboration-agreement",
    classificationLabel: "CREATIVE COLLABORATION CONTRACT",
    classificationCode: "AR-05 · A4",
    layoutMode: "legal-covenant",
    defaultBadge: "COLLABORATION CONTRACT",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "artist-split-sheet": {
    id: "artist-split-sheet",
    classificationLabel: "PUBLISHING & MASTER OWNERSHIP",
    classificationCode: "AR-06 · A4",
    layoutMode: "split-ledger",
    defaultBadge: "ROYALTY SPLIT SHEET",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "artist-management-agreement": {
    id: "artist-management-agreement",
    classificationLabel: "REPRESENTATION AGREEMENT",
    classificationCode: "AR-07 · A4",
    layoutMode: "legal-covenant",
    defaultBadge: "ARTIST MANAGEMENT",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "artist-performance-agreement": {
    id: "artist-performance-agreement",
    classificationLabel: "LIVE APPEARANCE CONTRACT",
    classificationCode: "AR-08 · A4",
    layoutMode: "performance-contract",
    defaultBadge: "PERFORMANCE CONTRACT",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "artist-booking-proposal": {
    id: "artist-booking-proposal",
    classificationLabel: "LIVE & APPEARANCE DOSSIER",
    classificationCode: "AR-09 · A4",
    layoutMode: "commercial-proposal",
    defaultBadge: "BOOKING PROPOSAL",
    requiresSignatures: true,
    isDarkTheme: false,
  },
  "artist-tour-rider": {
    id: "artist-tour-rider",
    classificationLabel: "STAGE & TECHNICAL SPECIFICATION",
    classificationCode: "AR-10 · A4",
    layoutMode: "technical-rider",
    defaultBadge: "TOUR & TECH RIDER",
    requiresSignatures: true,
    isDarkTheme: false,
  },
};

export function resolveDocumentArchetype(
  templateId?: string,
  documentType?: string
): DocumentArchetypeMeta {
  if (templateId && templateId in DOCUMENT_ARCHETYPE_CATALOG) {
    return DOCUMENT_ARCHETYPE_CATALOG[templateId as DocumentArchetypeId];
  }
  switch (documentType) {
    case "letterhead":
    case "business-letter":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-letterhead"];
    case "company-profile":
    case "capability-statement":
    case "brand-guidelines":
    case "media-kit":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-company-profile"];
    case "proposal":
    case "sales-proposal":
    case "company-presentation":
    case "pitch-deck":
    case "investor-deck":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-proposal"];
    case "quotation":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-quotation"];
    case "invoice":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-invoice"];
    case "receipt":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-receipt"];
    case "purchase-order":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-purchase-order"];
    case "service-agreement":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-service-agreement"];
    case "nda":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-nda"];
    case "business-card":
    case "email-signature":
      return DOCUMENT_ARCHETYPE_CATALOG["brand-stationery"];
    case "epk":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-epk"];
    case "artist-profile":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-biography"];
    case "press-release":
    case "press-kit":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-press-release"];
    case "release-schedule":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-release-onesheet"];
    case "contract":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-collaboration-agreement"];
    case "split-sheet":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-split-sheet"];
    case "booking-agreement":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-performance-agreement"];
    case "delivery-note":
      return DOCUMENT_ARCHETYPE_CATALOG["artist-tour-rider"];
    default:
      return DOCUMENT_ARCHETYPE_CATALOG["brand-company-profile"];
  }
}

export interface ParsedFinancialRow {
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface FinancialSummary {
  rows: ParsedFinancialRow[];
  currency: string;
  taxRatePct: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
}

export function parseNumberSafe(raw: unknown, fallback = 0): number {
  const cleaned = String(raw ?? "").replace(/[^0-9.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function formatMoney(amount: number, currency = "USD"): string {
  const code = (currency || "USD").toUpperCase();
  const prefix = code === "NGN" ? "₦" : code === "EUR" ? "€" : code === "GBP" ? "£" : "$";
  return `${prefix}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function computeFinancialSummary(
  rawLineItems: string | undefined,
  rawTaxRate: string | undefined,
  currency = "USD",
  fallbackDescription = "Creative Production & Studio Services"
): FinancialSummary {
  const lines = String(rawLineItems || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedFinancialRow[] = [];
  for (const line of lines) {
    if (line.includes("|")) {
      const parts = line.split("|").map((p) => p.trim());
      const description = parts[0] || fallbackDescription;
      const qty = Math.max(1, parseNumberSafe(parts[1], 1));
      const unitPrice = Math.max(0, parseNumberSafe(parts[2], 0));
      rows.push({
        description,
        qty,
        unitPrice,
        lineTotal: qty * unitPrice,
      });
    } else {
      const numMatch = line.match(/([0-9,.]+)$/);
      const amount = numMatch ? parseNumberSafe(numMatch[1], 0) : 0;
      const desc = numMatch ? line.slice(0, numMatch.index).replace(/[-–:]+$/, "").trim() : line;
      rows.push({
        description: desc || line,
        qty: 1,
        unitPrice: amount,
        lineTotal: amount,
      });
    }
  }

  if (rows.length === 0) {
    rows.push({
      description: fallbackDescription,
      qty: 1,
      unitPrice: 0,
      lineTotal: 0,
    });
  }

  const taxRatePct = Math.max(0, Math.min(100, parseNumberSafe(rawTaxRate, 0)));
  const subtotal = rows.reduce((sum, r) => sum + r.lineTotal, 0);
  const taxAmount = Number(((subtotal * taxRatePct) / 100).toFixed(2));
  const grandTotal = subtotal + taxAmount;

  return {
    rows,
    currency: (currency || "USD").toUpperCase(),
    taxRatePct,
    subtotal,
    taxAmount,
    grandTotal,
  };
}

export interface SplitContributorRow {
  name: string;
  role: string;
  publishingPct: number;
  masterPct: number;
  pro: string;
}

export interface SplitSheetSummary {
  rows: SplitContributorRow[];
  totalPublishingPct: number;
  totalMasterPct: number;
  isBalanced: boolean;
}

export function parseSplitSheet(raw: string | undefined, ownerFallback = "Primary Artist"): SplitSheetSummary {
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: SplitContributorRow[] = [];
  for (const line of lines) {
    if (line.includes("|")) {
      const [name, role, pub, master, pro] = line.split("|").map((s) => s.trim());
      rows.push({
        name: name || "Contributor",
        role: role || "Songwriter / Producer",
        publishingPct: Math.max(0, Math.min(100, parseNumberSafe(pub, 0))),
        masterPct: Math.max(0, Math.min(100, parseNumberSafe(master, 0))),
        pro: pro || "Pending PRO",
      });
    } else {
      rows.push({
        name: line,
        role: "Contributor",
        publishingPct: 100,
        masterPct: 100,
        pro: "—",
      });
    }
  }

  if (rows.length === 0) {
    rows.push({
      name: ownerFallback,
      role: "Lead Songwriter & Master Owner",
      publishingPct: 100,
      masterPct: 100,
      pro: "—",
    });
  }

  const totalPublishingPct = Number(rows.reduce((acc, r) => acc + r.publishingPct, 0).toFixed(1));
  const totalMasterPct = Number(rows.reduce((acc, r) => acc + r.masterPct, 0).toFixed(1));

  return {
    rows,
    totalPublishingPct,
    totalMasterPct,
    isBalanced: Math.abs(totalPublishingPct - 100) < 0.2 && Math.abs(totalMasterPct - 100) < 0.2,
  };
}

export interface RolloutMilestoneRow {
  phase: string;
  timing: string;
  deliverable: string;
}

export function parseRolloutMilestones(raw: string | undefined): RolloutMilestoneRow[] {
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: RolloutMilestoneRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes("|")) {
      const [phase, timing, deliverable] = line.split("|").map((s) => s.trim());
      rows.push({
        phase: phase || `Phase ${i + 1}`,
        timing: timing || "TBD",
        deliverable: deliverable || "Rollout Deliverable",
      });
    } else {
      rows.push({
        phase: `Phase ${i + 1}`,
        timing: "Scheduled",
        deliverable: line,
      });
    }
  }
  return rows;
}

export function resolveVisualTokens(
  template: Partial<BusinessDocumentTemplate>,
  identityContext?: Record<string, any> | null,
  designFamilyOverride?: DocumentDesignFamily | string
) {
  const familyId = (designFamilyOverride || template.designFamily || "editorial") as DocumentDesignFamily;
  const family =
    DOCUMENT_DESIGN_FAMILIES.find((f) => f.id === familyId) || DOCUMENT_DESIGN_FAMILIES[0];
  const rawPrimary = String(identityContext?.primaryColor || "").trim();
  const rawSecondary = String(identityContext?.secondaryColor || "").trim();
  const accent = /^#[0-9a-f]{3,8}$/i.test(rawPrimary) ? rawPrimary : family.defaultAccent;
  const secondary = /^#[0-9a-f]{3,8}$/i.test(rawSecondary) ? rawSecondary : "#111827";
  const headingFont = String(identityContext?.headingFont || family.headingFont);
  const bodyFont = String(identityContext?.bodyFont || family.bodyFont);
  const pageFormat = (template.pageFormat || "A4") as DocumentPageFormat;

  return {
    family,
    accent,
    secondary,
    headingFont,
    bodyFont,
    pageFormat,
  };
}

export function isSafeHttpOrDataImageUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  if (trimmed.startsWith("/")) return true;
  return false;
}
