import {
  BusinessDocumentTemplate,
  defaultBusinessDocumentTemplates,
  resolveTemplateByAnyId,
} from "../data/businessDocuments";

// KeedoHub Documents Bridge (Artist-only active surface under ADR-020)
// Bridges legacy DOC_TEMPLATES consumers onto the centrally governed Artist document registry.

export type DocType =
  | "press_kit"
  | "contract"
  | "schedule"
  | "epk"
  | "agreements"
  | "media_kit";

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
  category: "Press" | "Legal" | "Management" | "Live";
  tracks: "artist"[];
  fields: DocField[];
  body: (d: Record<string, string>) => string;
}

function mapCategory(cat: BusinessDocumentTemplate["category"]): DocTemplate["category"] {
  switch (cat) {
    case "legal":
      return "Legal";
    case "sales":
    case "finance":
      return "Management";
    case "decks":
      return "Live";
    default:
      return "Press";
  }
}

const ARTIST_DOCUMENT_TEMPLATES = defaultBusinessDocumentTemplates.filter(
  (tpl) => tpl.audience !== "brand"
);

function mapToDocTemplate(type: DocType, canonicalId: string): DocTemplate {
  const tpl =
    resolveTemplateByAnyId(ARTIST_DOCUMENT_TEMPLATES, canonicalId) ||
    ARTIST_DOCUMENT_TEMPLATES[0];

  return {
    type,
    canonicalTemplateId: tpl.id,
    label: tpl.name,
    category: mapCategory(tpl.category),
    tracks: ["artist"],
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
  ["epk", "artist-epk"],
  ["media_kit", "artist-biography"],
  ["press_kit", "artist-press-release"],
  ["schedule", "artist-release-onesheet"],
  ["contract", "artist-collaboration-agreement"],
  ["agreements", "artist-management-agreement"],
];

export const DOC_TEMPLATES: DocTemplate[] = DOC_TYPE_MAPPINGS.map(([docType, canonicalId]) =>
  mapToDocTemplate(docType, canonicalId)
);

export const CANONICAL_DOCUMENT_TEMPLATES: BusinessDocumentTemplate[] = ARTIST_DOCUMENT_TEMPLATES;

export function templateFor(t: string): DocTemplate {
  return DOC_TEMPLATES.find((d) => d.type === t || d.canonicalTemplateId === t) ?? DOC_TEMPLATES[0];
}
