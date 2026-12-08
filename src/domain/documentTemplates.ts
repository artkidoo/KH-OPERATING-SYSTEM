import {
  BusinessDocumentTemplate,
  defaultBusinessDocumentTemplates,
  resolveTemplateByAnyId,
} from "../data/businessDocuments";

// KeedoHub Documents Bridge
// Bridges legacy DOC_TEMPLATES consumers onto the centrally governed canonical registry.

export type DocType =
  | "company_profile"
  | "brand_proposal"
  | "proposal"
  | "quotation"
  | "quote"
  | "invoice"
  | "letterhead"
  | "capability_statement"
  | "business_presentation"
  | "company_presentation"
  | "presentation"
  | "media_kit"
  | "press_kit"
  | "marketing_documents"
  | "agreements"
  | "contract"
  | "social_kit"
  | "guidelines"
  | "schedule"
  | "epk"
  | "brief"
  | "deck"
  | "receipt"
  | "nda";

export interface DocField {
  key: string;
  label: string;
  multiline?: boolean;
  placeholder?: string;
}

export interface DocTemplate {
  type: DocType;
  canonicalTemplateId: string;
  label: string;
  category: "Company" | "Sales" | "Finance" | "Presentations" | "Press" | "Marketing" | "Legal";
  tracks: ("artist" | "brand")[];
  fields: DocField[];
  body: (d: Record<string, string>) => string;
}

function mapCategory(cat: BusinessDocumentTemplate["category"]): DocTemplate["category"] {
  switch (cat) {
    case "sales":
      return "Sales";
    case "finance":
      return "Finance";
    case "decks":
      return "Presentations";
    case "media":
    case "artist_press":
    case "release":
      return "Press";
    case "brand":
      return "Marketing";
    case "legal":
      return "Legal";
    default:
      return "Company";
  }
}

function mapToDocTemplate(type: DocType, canonicalId: string): DocTemplate {
  const tpl =
    resolveTemplateByAnyId(defaultBusinessDocumentTemplates, canonicalId) ||
    defaultBusinessDocumentTemplates[0];
  const tracks: ("artist" | "brand")[] =
    tpl.audience === "artist"
      ? ["artist"]
      : tpl.audience === "brand"
      ? ["brand"]
      : ["artist", "brand"];

  return {
    type,
    canonicalTemplateId: tpl.id,
    label: tpl.name,
    category: mapCategory(tpl.category),
    tracks,
    fields: tpl.fields.map((f) => ({
      key: f.key,
      label: f.label,
      multiline: f.type === "textarea",
      placeholder: f.placeholder,
    })),
    body: (d: Record<string, string>) => {
      const lines = [
        `${tpl.name.toUpperCase()}`,
        tpl.description,
        "",
        ...tpl.fields
          .map((f) => {
            const val = d[f.key];
            return val ? `${f.label}: ${val}` : "";
          })
          .filter(Boolean),
      ];
      return lines.join("\n");
    },
  };
}

const DOC_TYPE_MAPPINGS: Array<[DocType, string]> = [
  ["company_profile", "company-profile-editorial"],
  ["brand_proposal", "proposal-modern"],
  ["proposal", "proposal-modern"],
  ["quotation", "quotation-minimal"],
  ["quote", "quotation-minimal"],
  ["invoice", "invoice-classic"],
  ["letterhead", "letterhead-prestige"],
  ["capability_statement", "capability-statement-prestige"],
  ["business_presentation", "company-presentation-studio"],
  ["company_presentation", "company-presentation-studio"],
  ["presentation", "pitch-deck-expressive"],
  ["media_kit", "media-kit-editorial"],
  ["press_kit", "press-release-minimal"],
  ["marketing_documents", "marketing-kit-modern"],
  ["agreements", "service-agreement-prestige"],
  ["contract", "contract-classic"],
  ["social_kit", "social-media-kit-studio"],
  ["guidelines", "brand-guidelines-editorial"],
  ["schedule", "release-schedule-studio"],
  ["epk", "epk-expressive"],
  ["brief", "proposal-modern"],
  ["deck", "pitch-deck-expressive"],
  ["receipt", "receipt-classic"],
  ["nda", "nda-prestige"],
];

export const DOC_TEMPLATES: DocTemplate[] = DOC_TYPE_MAPPINGS.map(([docType, canonicalId]) =>
  mapToDocTemplate(docType, canonicalId)
);

export const CANONICAL_DOCUMENT_TEMPLATES: BusinessDocumentTemplate[] = defaultBusinessDocumentTemplates;

export function templateFor(t: string): DocTemplate {
  return DOC_TEMPLATES.find((d) => d.type === t || d.canonicalTemplateId === t) ?? DOC_TEMPLATES[0];
}
