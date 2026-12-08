import type {
  ArtistDNARecord,
  BrandCoreRecord,
  BrandDNARecord,
  DocumentRequestRecord,
  GeneratedDocumentRecord,
  ReleaseRecord,
  UserRecord,
  WorkspaceRecord,
} from "../db";
import {
  BusinessDocumentTemplate,
  DOCUMENT_DESIGN_FAMILIES,
  defaultBusinessDocumentTemplates,
  normalizeDocumentTemplate,
  resolveTemplateByAnyId,
} from "../../src/data/businessDocuments";

export interface WorkspaceDocumentIdentityContext {
  identityType: "artist" | "brand";
  workspaceId: string;
  workspaceName: string;
  displayName: string;
  ownerName: string;
  tagline: string;
  sector: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  bio: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  currency: string;
  valueProposition: string;
  services: string;
  paletteSummary: string;
  typographySummary: string;
  visualDirection: string;
  voiceSummary: string;
  audience: string;
  highlights: string;
  visualIdentity: string;
  discography: string;
  releaseTitle: string;
  releaseDate: string;
  releaseNarrative: string;
  releaseIsrc: string;
  verifiedFields: string[];
  missingProfileFields: Array<{ key: string; label: string; hint: string }>;
  bindings: Record<string, string>;
}

export function getMasterTemplatesCatalog(override?: any[] | null): BusinessDocumentTemplate[] {
  if (Array.isArray(override) && override.length > 0) {
    return override.map(normalizeDocumentTemplate);
  }
  return defaultBusinessDocumentTemplates.map(normalizeDocumentTemplate);
}

export function resolveMasterTemplate(
  templateId: string,
  override?: any[] | null
): BusinessDocumentTemplate | undefined {
  const catalog = getMasterTemplatesCatalog(override);
  return resolveTemplateByAnyId(catalog, templateId);
}

export function isTemplatePublished(tpl: BusinessDocumentTemplate): boolean {
  const norm = normalizeDocumentTemplate(tpl);
  return norm.lifecycle === "published" && norm.enabled !== false;
}

export function isTemplateVisibleToIdentity(
  tpl: BusinessDocumentTemplate,
  identityType: "artist" | "brand"
): boolean {
  const aud = tpl.audience || "shared";
  return aud === "shared" || aud === identityType;
}

export function resolveWorkspaceDocumentIdentity(params: {
  workspace: WorkspaceRecord;
  user?: UserRecord;
  brandCore?: BrandCoreRecord;
  brandDna?: (BrandDNARecord & Record<string, any>) | null;
  artistDna?: (ArtistDNARecord & Record<string, any>) | null;
  releases?: ReleaseRecord[];
}): WorkspaceDocumentIdentityContext {
  const { workspace, user, brandCore, brandDna, artistDna, releases = [] } = params;
  const identityType: "artist" | "brand" = workspace.identityType === "artist" ? "artist" : "brand";
  const sortedReleases = [...releases].sort((a, b) =>
    (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "")
  );
  const latestRelease = sortedReleases[0];

  const isArtist = identityType === "artist";
  const displayName = isArtist
    ? String(artistDna?.stageName || workspace.name || "").trim()
    : String(brandCore?.brandName || brandDna?.identity || workspace.name || "").trim();

  const tagline = isArtist
    ? String(artistDna?.tagline || workspace.bio || "").trim()
    : String(brandCore?.tagline || brandDna?.tagline || workspace.bio || "").trim();

  const sector = isArtist
    ? String(artistDna?.primaryGenre || workspace.genreOrNiche || "").trim()
    : String(brandCore?.industry || brandDna?.businessCategory || workspace.genreOrNiche || "").trim();

  const website = String(workspace.website || artistDna?.website || "").trim();
  const email = String(user?.email || "").trim();
  const phone = String((workspace.settings as any)?.phone || "").trim();
  const address = String((brandDna as any)?.location || (workspace.settings as any)?.address || "").trim();
  const ownerName = String(user?.fullName || "").trim();
  const bio = isArtist
    ? String(artistDna?.bio || workspace.bio || "").trim()
    : String(brandCore?.positioning?.positioningStatement || brandDna?.positioning || workspace.bio || "").trim();

  const logoUrl = isArtist
    ? String(workspace.avatarUrl || "").trim()
    : String(brandCore?.logoAssets?.primaryLogoUrl || (brandDna as any)?.logoUrl || workspace.avatarUrl || "").trim();

  const primaryColor = isArtist
    ? String(artistDna?.brandColors?.[0] || "#DC2626")
    : String(brandCore?.colorPalette?.[0]?.hex || (brandDna as any)?.primaryColor || "#9B1B1B");

  const secondaryColor = isArtist
    ? String(artistDna?.brandColors?.[1] || "#18181B")
    : String(brandCore?.colorPalette?.[1]?.hex || (brandDna as any)?.secondaryColor || "#18181B");

  const accentColor = String(
    brandCore?.colorPalette?.[2]?.hex || (brandDna as any)?.accentColor || primaryColor
  );

  const headingFont = isArtist
    ? "Space Grotesk"
    : String(brandCore?.typographyPairing?.heading || (brandDna as any)?.headingFont || "Playfair Display").split("(")[0].trim();
  const bodyFont = isArtist
    ? "Plus Jakarta Sans"
    : String(brandCore?.typographyPairing?.body || (brandDna as any)?.bodyFont || "Plus Jakarta Sans").split("(")[0].trim();

  const currency = String((workspace.settings as any)?.defaultCurrency || (workspace.settings as any)?.currency || "USD");

  const valueProposition = String(
    brandCore?.positioning?.valueProposition || brandDna?.valueProposition || ""
  ).trim();
  const services = Array.isArray(brandCore?.positioning?.uniqueSellingPoints) && brandCore.positioning.uniqueSellingPoints.length > 0
    ? brandCore.positioning.uniqueSellingPoints.join("\n")
    : Array.isArray(brandDna?.offers) && brandDna.offers.length > 0
    ? brandDna.offers.join("\n")
    : "";

  const paletteSummary = !isArtist && Array.isArray(brandCore?.colorPalette) && brandCore.colorPalette.length > 0
    ? brandCore.colorPalette.map((c) => `${c.name}: ${c.hex}`).join(" · ")
    : isArtist && Array.isArray(artistDna?.brandColors) && artistDna.brandColors.length > 0
    ? artistDna.brandColors.join(" · ")
    : primaryColor;

  const typographySummary = `${headingFont} (Headings) / ${bodyFont} (Body)`;
  const visualDirection = String(
    brandCore?.visualDirection?.moodSummary ||
      brandCore?.visualDirection?.imageryGuidelines ||
      brandDna?.visualIdentity ||
      artistDna?.aestheticDirection ||
      ""
  ).trim();

  const voiceSummary = String(
    brandCore?.voiceAndTone?.traits?.join(", ") ||
      brandDna?.voice ||
      artistDna?.toneOfVoice ||
      ""
  ).trim();

  const audience = String(
    brandCore?.audience?.primaryICP || brandDna?.audience || artistDna?.targetListeners || ""
  ).trim();

  const highlights = Array.isArray(artistDna?.careerHighlights)
    ? artistDna.careerHighlights.join("\n")
    : String(artistDna?.highlights || "").trim();

  const visualIdentity = String(artistDna?.aestheticDirection || artistDna?.visualWorld || "").trim();
  const discography = sortedReleases.length > 0
    ? sortedReleases
        .slice(0, 6)
        .map((r) => `${r.title} (${r.releaseType || "Single"} · ${r.releaseDate || "Scheduled"})`)
        .join("\n")
    : "";

  const releaseTitle = String(latestRelease?.title || "").trim();
  const releaseDate = String(latestRelease?.releaseDate || "").trim();
  const releaseNarrative = String(latestRelease?.narrative || latestRelease?.songStory || "").trim();
  const releaseIsrc = String(latestRelease?.isrc || "").trim();

  const bindings: Record<string, string> = {
    "identity.displayName": displayName,
    "identity.ownerName": ownerName,
    "identity.tagline": tagline,
    "identity.sector": sector,
    "identity.website": website,
    "identity.email": email,
    "identity.phone": phone,
    "identity.address": address,
    "identity.bio": bio,
    "identity.currency": currency,
    "identity.paletteSummary": paletteSummary,
    "identity.typographySummary": typographySummary,
    "identity.visualDirection": visualDirection,
    "identity.voiceSummary": voiceSummary,
    "brandCore.valueProposition": valueProposition,
    "brandCore.services": services,
    "brandCore.audience": audience,
    "artistDna.highlights": highlights,
    "artistDna.visualIdentity": visualIdentity,
    "artistDna.discography": discography,
    "release.title": releaseTitle,
    "release.releaseDate": releaseDate,
    "release.narrative": releaseNarrative,
    "release.isrc": releaseIsrc,
    "system.today": new Date().toISOString().slice(0, 10),
  };

  const verifiedFields: string[] = [];
  for (const [k, v] of Object.entries(bindings)) {
    if (v && v.trim()) verifiedFields.push(k);
  }

  const missingProfileFields: Array<{ key: string; label: string; hint: string }> = [];
  if (!tagline) {
    missingProfileFields.push({
      key: "identity.tagline",
      label: isArtist ? "Artist Tagline / Positioning" : "Brand Tagline",
      hint: isArtist ? "Add in Artist DNA profile" : "Add in Brand Profile & DNA",
    });
  }
  if (!logoUrl) {
    missingProfileFields.push({
      key: "identity.logoUrl",
      label: isArtist ? "Artist Photo / Emblem" : "Brand Primary Logo",
      hint: isArtist ? "Upload in Workspace / Artist Profile" : "Upload logo in Brand Profile",
    });
  }
  if (!website) {
    missingProfileFields.push({
      key: "identity.website",
      label: "Website / Official Link",
      hint: "Configure in Workspace Settings",
    });
  }
  if (!bio) {
    missingProfileFields.push({
      key: "identity.bio",
      label: isArtist ? "Artist Press Bio" : "Brand Overview / Positioning",
      hint: isArtist ? "Add narrative in Artist DNA" : "Complete positioning in Brand Profile",
    });
  }

  return {
    identityType,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    displayName,
    ownerName,
    tagline,
    sector,
    website,
    email,
    phone,
    address,
    bio,
    logoUrl,
    primaryColor,
    secondaryColor,
    accentColor,
    headingFont,
    bodyFont,
    currency,
    valueProposition,
    services,
    paletteSummary,
    typographySummary,
    visualDirection,
    voiceSummary,
    audience,
    highlights,
    visualIdentity,
    discography,
    releaseTitle,
    releaseDate,
    releaseNarrative,
    releaseIsrc,
    verifiedFields,
    missingProfileFields,
    bindings,
  };
}

export function buildResolvedDocumentValues(
  template: BusinessDocumentTemplate,
  identityCtx: WorkspaceDocumentIdentityContext,
  userSupplied: Record<string, string> = {}
): Record<string, string> {
  const result: Record<string, string> = {};
  const today = new Date().toISOString().slice(0, 10);

  for (const field of template.fields || []) {
    const boundVal = field.binding ? identityCtx.bindings[field.binding] || "" : "";
    const supplied = typeof userSupplied[field.key] === "string" ? userSupplied[field.key].trim() : "";

    if (field.editableByUser === false) {
      // Strictly server-authoritative verified identity fields cannot be forged
      result[field.key] = boundVal || identityCtx.displayName;
    } else if (supplied) {
      result[field.key] = supplied;
    } else if (boundVal) {
      result[field.key] = boundVal;
    } else if (field.type === "date" && field.key === "date") {
      result[field.key] = today;
    } else if (field.key === "currency") {
      result[field.key] = identityCtx.currency || "USD";
    }
  }

  // Carry any extra supplied narrative keys cleanly without mutating template structure
  for (const [k, v] of Object.entries(userSupplied)) {
    if (typeof v === "string" && v.trim() && !(k in result)) {
      result[k] = v.trim();
    }
  }

  return result;
}

const ALLOWED_REQUEST_TRANSITIONS: Record<DocumentRequestRecord["status"], Set<DocumentRequestRecord["status"]>> = {
  not_requested: new Set(["requested"]),
  requested: new Set(["under_review", "needs_information", "approved", "in_production", "ready", "rejected", "cancelled"]),
  under_review: new Set(["needs_information", "approved", "in_production", "ready", "rejected", "cancelled"]),
  needs_information: new Set(["under_review", "approved", "in_production", "ready", "rejected", "cancelled"]),
  approved: new Set(["in_production", "ready", "rejected"]),
  in_production: new Set(["ready", "approved", "rejected"]),
  ready: new Set(["ready"]),
  rejected: new Set(["under_review"]),
  cancelled: new Set([]),
};

export function isValidDocumentRequestTransition(
  fromStatus: DocumentRequestRecord["status"],
  toStatus: DocumentRequestRecord["status"]
): boolean {
  if (fromStatus === toStatus) return true;
  return ALLOWED_REQUEST_TRANSITIONS[fromStatus]?.has(toStatus) ?? false;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return ch;
    }
  });
}

export function generateAuthorizedDocumentHtml(doc: GeneratedDocumentRecord): string {
  const familyMeta =
    DOCUMENT_DESIGN_FAMILIES.find((f) => f.id === doc.designFamily) ||
    DOCUMENT_DESIGN_FAMILIES[0];
  const tpl = doc.templateSnapshot as BusinessDocumentTemplate;
  const accent = String(doc.identitySnapshot?.primaryColor || familyMeta.defaultAccent || "#9B1B1B");
  const displayName = String(doc.identitySnapshot?.displayName || "Workspace");
  const tagline = String(doc.identitySnapshot?.tagline || doc.identitySnapshot?.sector || "");
  const values = doc.resolvedValues || {};
  const pageRule = doc.pageFormat === "Letter" ? "letter portrait" : "A4 portrait";

  const isFinancial = ["quotation", "invoice", "receipt", "purchase-order"].includes(tpl?.documentType || "") || tpl?.id?.includes("quotation") || tpl?.id?.includes("invoice");
  const currency = String(values.currency || doc.identitySnapshot?.currency || "USD");

  const rowsHtml = (tpl?.fields || [])
    .filter((f: any) => {
      const val = values[f.key];
      return Boolean(val && String(val).trim()) && !["companyName", "artistName", "tagline", "industry", "genre", "email", "website", "phone", "address"].includes(f.key);
    })
    .map((f: any) => {
      const raw = String(values[f.key] || "");
      if (f.key === "lineItems") {
        const parsed = raw
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => {
            const parts = line.split("|").map((p) => p.trim());
            const desc = parts[0] || line;
            const qty = Number(parts[1]?.replace(/[^0-9.-]/g, "")) || 1;
            const unit = Number(parts[2]?.replace(/[^0-9.-]/g, "")) || 0;
            const lineTotal = qty * unit;
            return { desc, qty, unit, lineTotal };
          });

        const subtotal = parsed.reduce((sum, item) => sum + item.lineTotal, 0);
        const taxRate = Number(values.taxRate || 7.5) || 7.5;
        const taxAmount = subtotal * (taxRate / 100);
        const grandTotal = subtotal + taxAmount;

        const tableRows = parsed
          .map(
            (item) =>
              `<tr><td>${escapeHtml(item.desc)}</td><td class="num">${item.qty}</td><td class="num">${currency} ${item.unit.toFixed(2)}</td><td class="num font-bold">${currency} ${item.lineTotal.toFixed(2)}</td></tr>`
          )
          .join("");

        return `<section class="block">
          <h3>${escapeHtml(f.label)}</h3>
          <table>
            <thead><tr><th>Description &amp; Deliverables</th><th class="num">Qty</th><th class="num">Unit Rate</th><th class="num">Total</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
          <div class="summary-box">
            <div class="summary-row"><span>Subtotal:</span><span class="num">${currency} ${subtotal.toFixed(2)}</span></div>
            <div class="summary-row"><span>Tax (${taxRate}%):</span><span class="num">${currency} ${taxAmount.toFixed(2)}</span></div>
            <div class="summary-row total"><span>Total Investment:</span><span class="num">${currency} ${grandTotal.toFixed(2)}</span></div>
          </div>
        </section>`;
      }

      if (f.key === "splitsTable") {
        const splitRows = raw
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => {
            const p = line.split("|").map((s) => s.trim());
            return `<tr><td>${escapeHtml(p[0] || line)}</td><td>${escapeHtml(p[1] || "Contributor")}</td><td class="num font-bold">${escapeHtml(p[2] || "—")}</td><td class="num font-bold">${escapeHtml(p[3] || "—")}</td><td class="num">${escapeHtml(p[4] || "—")}</td></tr>`;
          })
          .join("");

        return `<section class="block">
          <h3>${escapeHtml(f.label)}</h3>
          <table>
            <thead><tr><th>Contributor</th><th>Role</th><th class="num">Pub %</th><th class="num">Master %</th><th class="num">PRO</th></tr></thead>
            <tbody>${splitRows}</tbody>
          </table>
        </section>`;
      }

      return `<section class="block"><h3>${escapeHtml(f.label)}</h3><p>${escapeHtml(raw).replace(/\n/g, "<br/>")}</p></section>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title)} — ${escapeHtml(displayName)}</title>
  <style>
    @page { size: ${pageRule}; margin: 18mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 24px;
      background: #f4f4f5;
      color: #141417;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: ${familyMeta.id === "expressive" ? "#141418" : familyMeta.surfaceTint};
      color: ${familyMeta.id === "expressive" ? "#fafafa" : "#141417"};
      padding: 48px 52px;
      border-top: 6px solid ${accent};
      box-shadow: 0 20px 50px rgba(0,0,0,0.08);
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 24px;
      border-bottom: 1px solid ${familyMeta.id === "expressive" ? "rgba(255,255,255,0.16)" : "#e4e4e7"};
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; margin: 0; }
    .tagline { font-size: 12px; opacity: 0.7; margin-top: 4px; }
    .meta { text-align: right; font-family: 'JetBrains Mono', monospace; font-size: 11px; opacity: 0.75; }
    .doc-title {
      margin: 28px 0 6px;
      font-size: 28px;
      font-weight: 700;
      font-family: '${escapeHtml(familyMeta.headingFont)}', Georgia, serif;
      letter-spacing: -0.02em;
    }
    .doc-sub { font-size: 13px; opacity: 0.72; margin-bottom: 28px; }
    .block { margin-bottom: 22px; }
    .block h3 {
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: ${accent};
      margin: 0 0 8px;
    }
    .block p { font-size: 13.5px; line-height: 1.68; margin: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th, td { padding: 10px 8px; border-bottom: 1px solid rgba(128,128,128,0.22); text-align: left; }
    th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.7; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .font-bold { font-weight: 700; }
    .summary-box { margin-top: 16px; margin-left: auto; max-width: 320px; border-top: 2px solid ${accent}; padding-top: 12px; }
    .summary-row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px; }
    .summary-row.total { font-size: 15px; font-weight: 800; color: ${accent}; border-top: 1px solid rgba(128,128,128,0.2); padding-top: 8px; margin-top: 8px; }
    footer {
      margin-top: 42px;
      padding-top: 18px;
      border-top: 1px solid rgba(128,128,128,0.22);
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      opacity: 0.72;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { box-shadow: none; max-width: none; padding: 0; }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <header>
      <div>
        <div class="brand">${escapeHtml(displayName)}</div>
        ${tagline ? `<div class="tagline">${escapeHtml(tagline)}</div>` : ""}
      </div>
      <div class="meta">
        <div>${escapeHtml(doc.templateName)}</div>
        <div>v${escapeHtml(doc.templateVersion)} · ${escapeHtml(doc.pageFormat)}</div>
        <div>Approved ${escapeHtml((doc.approvedAt || "").slice(0, 10))}</div>
      </div>
    </header>
    <h1 class="doc-title">${escapeHtml(doc.title)}</h1>
    <div class="doc-sub">${escapeHtml(doc.identitySnapshot?.email || "")}${doc.identitySnapshot?.website ? " · " + escapeHtml(doc.identitySnapshot.website) : ""}</div>
    ${rowsHtml}
    <footer>
      <span>Issued for ${escapeHtml(displayName)}</span>
      <span>Doc ID ${escapeHtml(doc.id)} · Verified Version v${escapeHtml(doc.templateVersion)}</span>
    </footer>
  </article>
</body>
</html>`;
}
