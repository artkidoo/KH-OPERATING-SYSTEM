import {
  BusinessDocumentTemplate,
  defaultBusinessDocumentTemplates,
  normalizeDocumentTemplate,
  resolveTemplateByAnyId,
} from "../../src/data/businessDocuments";

export interface DocumentIdentityContext {
  identityType: "artist" | "brand";
  workspaceId: string;
  workspaceName: string;
  displayName: string;
  ownerName: string;
  tagline: string;
  sector: string;
  email: string;
  website: string;
  phone: string;
  address: string;
  primaryColor: string;
  secondaryColor: string;
  currency: string;
  bio: string;
  valueProposition?: string;
  services?: string;
  paletteSummary?: string;
  highlights?: string;
  releaseTitle?: string;
  releaseDate?: string;
  releaseNarrative?: string;
  verifiedFields: string[];
  missingProfileFields: Array<{ key: string; label: string }>;
}

function escapeHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getMasterTemplatesCatalog(
  overrides?: BusinessDocumentTemplate[] | null
): BusinessDocumentTemplate[] {
  const base = defaultBusinessDocumentTemplates.map((t) => normalizeDocumentTemplate(t));
  if (!Array.isArray(overrides) || overrides.length === 0) {
    return base;
  }
  const byId = new Map<string, BusinessDocumentTemplate>();
  for (const tpl of base) byId.set(tpl.id, tpl);
  for (const raw of overrides) {
    const norm = normalizeDocumentTemplate(raw);
    byId.set(norm.id, norm);
  }
  return Array.from(byId.values());
}

export function resolveMasterTemplate(
  templateId: string,
  overrides?: BusinessDocumentTemplate[] | null
): BusinessDocumentTemplate | undefined {
  return resolveTemplateByAnyId(getMasterTemplatesCatalog(overrides), templateId);
}

export function isTemplatePublished(tpl: BusinessDocumentTemplate): boolean {
  if (tpl.lifecycle) return tpl.lifecycle === "published";
  return tpl.enabled !== false;
}

export function isTemplateVisibleToIdentity(
  tpl: BusinessDocumentTemplate,
  identityType: "artist" | "brand"
): boolean {
  if (!tpl.audience || tpl.audience === "shared") return true;
  return tpl.audience === identityType;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  not_requested: ["requested"],
  requested: ["under_review", "needs_information", "in_production", "approved", "ready", "rejected", "cancelled"],
  under_review: ["needs_information", "in_production", "approved", "ready", "rejected", "cancelled"],
  needs_information: ["under_review", "in_production", "approved", "ready", "rejected", "cancelled"],
  in_production: ["needs_information", "approved", "ready", "rejected", "cancelled"],
  approved: ["ready", "rejected"],
  ready: ["ready"],
  rejected: ["under_review", "requested"],
  cancelled: [],
};

export function isValidDocumentRequestTransition(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = VALID_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

export function resolveWorkspaceDocumentIdentity(input: {
  workspace: any;
  user?: any;
  brandCore?: any;
  brandDna?: any;
  artistDna?: any;
  releases?: any[];
}): DocumentIdentityContext {
  const ws = input.workspace || {};
  const u = input.user || {};
  const isArtist = ws.identityType === "artist";
  const bCore = input.brandCore || {};
  const bDna = input.brandDna || {};
  const aDna = input.artistDna || {};
  const latestRel = Array.isArray(input.releases) && input.releases.length > 0 ? input.releases[0] : null;

  const displayName = String(
    (isArtist ? aDna.stageName : bCore.brandName || bDna.brandName) || ws.name || "KeedoHub Workspace"
  ).trim();
  const ownerName = String(u.fullName || u.name || ws.ownerName || "Workspace Owner").trim();
  const tagline = String(
    (isArtist ? aDna.tagline || aDna.sonicIdentity : bCore.tagline || bDna.positioning) || ws.bio || ""
  ).trim();
  const sector = String(
    (isArtist ? aDna.genre || ws.genreOrNiche : bCore.industry || bDna.sector || ws.genreOrNiche) ||
      (isArtist ? "Recording Artist" : "Creative Brand")
  ).trim();
  const email = String(bCore.contactEmail || u.email || "").trim();
  const website = String(bCore.website || ws.website || "").trim();
  const phone = String(bCore.phone || "").trim();
  const address = String(bCore.location || bCore.address || "").trim();
  const primaryColor = String(bCore.primaryColor || "#DC2626").trim();
  const secondaryColor = String(bCore.secondaryColor || "#111318").trim();
  const currency = String(bCore.currency || "USD").trim();
  const bio = String(
    (isArtist ? aDna.bio : bCore.mission || bDna.story) || ws.bio || ""
  ).trim();
  const valueProposition = String(bCore.valueProposition || bDna.valueProposition || "").trim();
  const services = Array.isArray(bCore.services)
    ? bCore.services.join("\n")
    : String(bCore.services || "").trim();
  const highlights = Array.isArray(aDna.highlights)
    ? aDna.highlights.join("\n")
    : String(aDna.highlights || "").trim();

  const verifiedFields: string[] = [];
  const missingProfileFields: Array<{ key: string; label: string }> = [];

  for (const [k, label, val] of [
    ["displayName", "Display Name", displayName],
    ["email", "Contact Email", email],
    ["sector", isArtist ? "Genre" : "Industry", sector],
    ["bio", "Bio / Overview", bio],
  ] as const) {
    if (val) verifiedFields.push(k);
    else missingProfileFields.push({ key: k, label });
  }

  return {
    identityType: isArtist ? "artist" : "brand",
    workspaceId: String(ws.id || ""),
    workspaceName: String(ws.name || displayName),
    displayName,
    ownerName,
    tagline,
    sector,
    email,
    website,
    phone,
    address,
    primaryColor,
    secondaryColor,
    currency,
    bio,
    valueProposition: valueProposition || undefined,
    services: services || undefined,
    paletteSummary: `${primaryColor} · ${secondaryColor}`,
    highlights: highlights || undefined,
    releaseTitle: latestRel?.title || undefined,
    releaseDate: latestRel?.releaseDate || undefined,
    releaseNarrative: latestRel?.description || undefined,
    verifiedFields,
    missingProfileFields,
  };
}

export function buildResolvedDocumentValues(
  template: BusinessDocumentTemplate,
  identityCtx: DocumentIdentityContext,
  requestedFields: Record<string, any> = {}
): Record<string, string> {
  const out: Record<string, string> = {};
  const ctxMap: Record<string, string | undefined> = {
    "identity.displayName": identityCtx.displayName,
    "identity.ownerName": identityCtx.ownerName,
    "identity.tagline": identityCtx.tagline,
    "identity.sector": identityCtx.sector,
    "identity.email": identityCtx.email,
    "identity.website": identityCtx.website,
    "identity.phone": identityCtx.phone,
    "identity.address": identityCtx.address,
    "identity.bio": identityCtx.bio,
    "identity.valueProposition": identityCtx.valueProposition,
    "identity.services": identityCtx.services,
    "identity.paletteSummary": identityCtx.paletteSummary,
    "identity.highlights": identityCtx.highlights,
    "identity.releaseTitle": identityCtx.releaseTitle,
    "identity.releaseDate": identityCtx.releaseDate,
    "identity.releaseNarrative": identityCtx.releaseNarrative,
  };

  for (const field of template.fields || []) {
    const reqVal = requestedFields[field.key];
    const boundVal = field.binding ? ctxMap[field.binding] : undefined;
    if (field.editableByUser === false && boundVal) {
      out[field.key] = String(boundVal);
    } else if (reqVal !== undefined && reqVal !== null && String(reqVal).trim() !== "") {
      out[field.key] = String(reqVal);
    } else if (boundVal) {
      out[field.key] = String(boundVal);
    } else {
      out[field.key] = "";
    }
  }

  for (const [k, v] of Object.entries(requestedFields)) {
    if (!(k in out) && v !== undefined && v !== null) {
      out[k] = String(v);
    }
  }
  return out;
}

export function generateAuthorizedDocumentHtml(doc: any): string {
  const identity = (doc.identitySnapshot || {}) as Partial<DocumentIdentityContext>;
  const values = (doc.resolvedValues || {}) as Record<string, string>;
  const template = (doc.templateSnapshot || {}) as Partial<BusinessDocumentTemplate>;
  const accent = /^#[0-9a-f]{3,8}$/i.test(String(identity.primaryColor || ""))
    ? String(identity.primaryColor)
    : "#DC2626";

  const rowsHtml = (template.fields || [])
    .map((f) => {
      const v = values[f.key];
      if (!v) return "";
      return `<section class="field-block"><h3>${escapeHtml(f.label)}</h3><p>${escapeHtml(v).replace(/\n/g, "<br/>")}</p></section>`;
    })
    .filter(Boolean)
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title || template.name || "Authorized Document")}</title>
  <style>
    body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; margin: 0; padding: 48px; color: #111827; background: #ffffff; }
    .sheet { max-width: 780px; margin: 0 auto; border-top: 4px solid ${accent}; padding-top: 28px; }
    .meta { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #6b7280; margin-bottom: 10px; }
    h1 { font-size: 28px; margin: 0 0 8px 0; color: #09090b; }
    .sub { font-size: 14px; color: #4b5563; margin-bottom: 28px; }
    .field-block { margin-bottom: 20px; padding-bottom: 14px; border-bottom: 1px solid #e5e7eb; }
    .field-block h3 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: ${accent}; margin: 0 0 6px 0; }
    .field-block p { font-size: 14px; line-height: 1.6; margin: 0; color: #1f2937; }
    .footer { margin-top: 32px; font-size: 11px; color: #6b7280; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <main class="sheet">
    <div class="meta">${escapeHtml(identity.displayName || "KeedoHub")} · ${escapeHtml(doc.pageFormat || "A4")} · Authorized ${escapeHtml(doc.id || "")}</div>
    <h1>${escapeHtml(doc.title || template.name || "Document")}</h1>
    <div class="sub">${escapeHtml(identity.tagline || template.description || "")}</div>
    ${rowsHtml}
    <footer class="footer">
      <span>${escapeHtml(identity.email || "")} ${identity.website ? " · " + escapeHtml(identity.website) : ""}</span>
      <span>Approved ${escapeHtml(String(doc.approvedAt || "").slice(0, 10))}</span>
    </footer>
  </main>
</body>
</html>`;
}
