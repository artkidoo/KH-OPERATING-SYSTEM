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
  ["company_profile", "brand-company-profile"],
  ["brand_proposal", "brand-proposal"],
  ["proposal", "brand-proposal"],
  ["quotation", "brand-quotation"],
  ["quote", "brand-quotation"],
  ["invoice", "brand-invoice"],
  ["letterhead", "brand-letterhead"],
  ["capability_statement", "brand-company-profile"],
  ["business_presentation", "brand-proposal"],
  ["company_presentation", "brand-proposal"],
  ["presentation", "brand-proposal"],
  ["media_kit", "brand-company-profile"],
  ["press_kit", "artist-press-release"],
  ["marketing_documents", "brand-proposal"],
  ["agreements", "brand-service-agreement"],
  ["contract", "artist-collaboration-agreement"],
  ["social_kit", "brand-stationery"],
  ["guidelines", "brand-company-profile"],
  ["schedule", "artist-release-onesheet"],
  ["epk", "artist-epk"],
  ["brief", "brand-proposal"],
  ["deck", "brand-proposal"],
  ["receipt", "brand-receipt"],
  ["nda", "brand-nda"],
];

export const DOC_TEMPLATES: DocTemplate[] = DOC_TYPE_MAPPINGS.map(([docType, canonicalId]) =>
  mapToDocTemplate(docType, canonicalId)
);

export const CANONICAL_DOCUMENT_TEMPLATES: BusinessDocumentTemplate[] = defaultBusinessDocumentTemplates;

export function templateFor(t: string): DocTemplate {
  return DOC_TEMPLATES.find((d) => d.type === t || d.canonicalTemplateId === t) ?? DOC_TEMPLATES[0];
}
