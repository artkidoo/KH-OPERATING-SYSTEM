import {
  BusinessDocumentTemplate,
  defaultBusinessDocumentTemplates,
  normalizeDocumentTemplate,
  resolveTemplateByAnyId,
} from "../../src/data/businessDocuments";
import {
  computeFinancialSummary,
  formatMoney,
  isSafeHttpOrDataImageUrl,
  parseRolloutMilestones,
  parseSplitSheet,
  resolveDocumentArchetype,
  resolveVisualTokens,
} from "../../src/data/documentLayoutSpecs";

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
  accentColor?: string;
  headingFont?: string;
  bodyFont?: string;
  logoUrl?: string;
  registrationNumber?: string;
  taxId?: string;
  bankSummary?: string;
  currency: string;
  bio: string;
  valueProposition?: string;
  services?: string;
  paletteSummary?: string;
  typographySummary?: string;
  visualDirection?: string;
  voiceSummary?: string;
  highlights?: string;
  discography?: string;
  socialLinks?: string;
  releaseId?: string;
  releaseTitle?: string;
  releaseDate?: string;
  releaseNarrative?: string;
  releaseIsrc?: string;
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

function formatMultilineHtml(str: unknown): string {
  return escapeHtml(str).replace(/\r?\n/g, "<br/>");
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
    if (!raw || typeof raw !== "object") continue;
    const norm = normalizeDocumentTemplate(raw);
    // Exclude retired Brand-only templates from active Admin & Artist catalogs (ADR-020 / unified 10-template artist catalog)
    if (norm.audience === "brand" || String(norm.id || "").startsWith("brand-")) {
      continue;
    }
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
  releaseId?: string;
}): DocumentIdentityContext {
  const ws = input.workspace || {};
  const u = input.user || {};
  const isArtist = ws.identityType === "artist";
  const bCore = input.brandCore || {};
  const bDna = input.brandDna || {};
  const aDna = input.artistDna || {};
  const aPrefs = aDna.preferences || {};
  const releasesArr = Array.isArray(input.releases) ? input.releases : [];
  const latestRel =
    (input.releaseId ? releasesArr.find((r: any) => r.id === input.releaseId) : null) ||
    (releasesArr.length > 0 ? releasesArr[0] : null);

  const displayName = String(
    (isArtist ? aDna.stageName || aPrefs.stageName || aDna.artistName || aDna.artistIdentity : bCore.brandName || bDna.brandName || bDna.identity) ||
      ws.name ||
      "KeedoHub Workspace"
  ).trim();
  const ownerName = String(u.fullName || u.name || ws.ownerName || "Workspace Owner").trim();
  const tagline = String(
    (isArtist
      ? aPrefs.tagline ||
        aDna.subgenre ||
        aDna.soundDescription ||
        aDna.creativeDirection?.visualMood ||
        aDna.visualDirection
      : bCore.tagline || bDna.positioning) ||
      ws.bio ||
      ""
  ).trim();
  const sector = String(
    (isArtist ? aDna.genre || ws.genreOrNiche : bCore.industry || bDna.businessCategory || ws.genreOrNiche) ||
      (isArtist ? "Recording Artist" : "Creative Brand")
  ).trim();
  const email = String(bCore.contactEmail || bDna.email || aPrefs.email || u.email || "").trim();
  const website = String(bCore.website || bDna.website || aPrefs.website || ws.website || "").trim();
  const phone = String(bCore.phone || bDna.phone || aPrefs.phone || "").trim();
  const address = String(bCore.location || bCore.address || bDna.location || aPrefs.location || "").trim();

  const artistPrimary = aPrefs.preferredColours?.primary;
  const artistSecondary = aPrefs.preferredColours?.accent || aPrefs.preferredColours?.secondary;
  const primaryColor = String(
    (isArtist ? artistPrimary : bCore.primaryColor || bDna.primaryColor || bDna.colors?.[0]) || "#DC2626"
  ).trim();
  const secondaryColor = String(
    (isArtist ? artistSecondary : bCore.secondaryColor || bDna.secondaryColor || bDna.colors?.[1]) || "#111318"
  ).trim();

  const headingFont = String(
    (isArtist ? aPrefs.typographyPreferences?.heading || aDna.creativeDirection?.typographyCharacter : bCore.headingFont || bDna.headingFont) || ""
  ).trim() || undefined;
  const bodyFont = String(
    (isArtist ? aPrefs.typographyPreferences?.body : bCore.bodyFont || bDna.bodyFont) || ""
  ).trim() || undefined;
  const logoUrlRaw = String((isArtist ? aPrefs.logoUrl : bCore.logoUrl || bDna.logoUrl) || "").trim();
  const logoUrl = isSafeHttpOrDataImageUrl(logoUrlRaw) ? logoUrlRaw : undefined;

  const registrationNumber = String(bDna.rc || bCore.registrationNumber || "").trim() || undefined;
  const taxId = String(bDna.tax || bCore.taxId || "").trim() || undefined;
  const bankSummary = String(bDna.bank || bCore.bankDetails || "").trim() || undefined;
  const currency = String(bCore.currency || "USD").trim();
  const bio = String(
    (isArtist ? aPrefs.bio || aDna.story : bCore.mission || bDna.story || bDna.positioning) || ws.bio || ""
  ).trim();
  const valueProposition = String(bCore.valueProposition || bDna.valueProposition || "").trim();
  const services = Array.isArray(bCore.services)
    ? bCore.services.join("\n")
    : Array.isArray(bDna.offers) && bDna.offers.length > 0
    ? bDna.offers.map((o: any) => `${o.name}${o.price ? ` (${o.price})` : ""}${o.description ? ` — ${o.description}` : ""}`).join("\n")
    : String(bCore.services || "").trim();
  const highlights = Array.isArray(aDna.highlights)
    ? aDna.highlights.join("\n")
    : Array.isArray(aDna.recurringThemes) && aDna.recurringThemes.length > 0
    ? aDna.recurringThemes.join("\n")
    : String(aDna.highlights || aPrefs.recurringCreativePreferences || aDna.goals || "").trim();

  const discography =
    releasesArr.length > 0
      ? releasesArr
          .slice(0, 6)
          .map((r: any) => `${r.title} (${r.releaseType || "Release"}${r.releaseDate ? ` · ${r.releaseDate}` : ""})`)
          .join("\n")
      : undefined;

  const socialsObj = aPrefs.socialLinks || bDna.socialLinks || {};
  const socialLinks = Object.entries(socialsObj)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ") || undefined;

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
    accentColor: primaryColor,
    headingFont,
    bodyFont,
    logoUrl,
    registrationNumber,
    taxId,
    bankSummary,
    currency,
    bio,
    valueProposition: valueProposition || undefined,
    services: services || undefined,
    paletteSummary: `${primaryColor} · ${secondaryColor}`,
    typographySummary: headingFont ? `${headingFont}${bodyFont ? ` + ${bodyFont}` : ""}` : undefined,
    visualDirection: String((isArtist ? aDna.visualDirection : bCore.visualDirection || bDna.visualDirection) || "").trim() || undefined,
    voiceSummary: String((isArtist ? aDna.voiceAndLanguage : bDna.voiceTone) || "").trim() || undefined,
    highlights: highlights || undefined,
    discography,
    socialLinks,
    releaseId: latestRel?.id || undefined,
    releaseTitle: latestRel?.title || undefined,
    releaseDate: latestRel?.releaseDate || undefined,
    releaseNarrative: latestRel?.songStory || latestRel?.description || undefined,
    releaseIsrc: latestRel?.isrc || latestRel?.tracks?.[0]?.isrc || undefined,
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
  const todayStr = new Date().toISOString().slice(0, 10);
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
    "identity.typographySummary": identityCtx.typographySummary,
    "identity.visualDirection": identityCtx.visualDirection,
    "identity.voiceSummary": identityCtx.voiceSummary,
    "identity.highlights": identityCtx.highlights,
    "brandCore.audience": identityCtx.sector,
    "brandCore.valueProposition": identityCtx.valueProposition,
    "artistDna.highlights": identityCtx.highlights,
    "artistDna.visualIdentity": identityCtx.visualDirection || identityCtx.paletteSummary,
    "artistDna.discography": identityCtx.discography,
    "release.title": identityCtx.releaseTitle,
    "release.releaseDate": identityCtx.releaseDate,
    "release.isrc": identityCtx.releaseIsrc,
    "identity.releaseTitle": identityCtx.releaseTitle,
    "identity.releaseDate": identityCtx.releaseDate,
    "release.narrative": identityCtx.releaseNarrative,
    "identity.releaseNarrative": identityCtx.releaseNarrative,
    "system.today": todayStr,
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

function renderHtmlBodyByArchetype(
  doc: any,
  template: Partial<BusinessDocumentTemplate>,
  identity: Partial<DocumentIdentityContext>,
  values: Record<string, string>,
  accent: string,
  secondary: string
): string {
  const archetype = resolveDocumentArchetype(template.id || doc.templateId, template.documentType);
  const displayName = escapeHtml(identity.displayName || values.organizationName || values.stageName || "KeedoHub Workspace");
  const ownerName = escapeHtml(identity.ownerName || values.issuedBy || "Authorized Signatory");
  const currency = values.currency || identity.currency || "USD";
  const docTitle = escapeHtml(values.title || values.trackTitle || values.headline || doc.title || template.name || "Authorized Document");
  const refNum = escapeHtml(values.reference || doc.id || "DRAFT");
  const issueDate = escapeHtml(values.date || values.effectiveDate || values.dispatchDate || String(doc.approvedAt || "").slice(0, 10) || new Date().toISOString().slice(0, 10));

  switch (archetype.layoutMode) {
    case "letterhead":
      return `
        <header class="lh-masthead">
          <div class="lh-brand">
            ${isSafeHttpOrDataImageUrl(identity.logoUrl) ? `<img class="brand-logo" src="${escapeHtml(identity.logoUrl)}" alt="${displayName} logo"/>` : `<div class="brand-monogram" style="background:${accent}">${displayName.slice(0, 2).toUpperCase()}</div>`}
            <div>
              <h1 class="lh-name">${displayName}</h1>
              <p class="lh-tagline">${escapeHtml(values.headerLine || values.tagline || identity.tagline || identity.sector || "")}</p>
            </div>
          </div>
          <div class="lh-contact-rail">
            ${identity.email ? `<div>${escapeHtml(identity.email)}</div>` : ""}
            ${identity.phone ? `<div>${escapeHtml(identity.phone)}</div>` : ""}
            ${identity.website ? `<div>${escapeHtml(identity.website)}</div>` : ""}
            ${identity.address ? `<div>${escapeHtml(identity.address)}</div>` : ""}
          </div>
        </header>
        <div class="lh-rule"></div>
        <div class="lh-meta-row">
          <span>REF: ${refNum}</span>
          <span>DATE: ${issueDate}</span>
        </div>
        <article class="lh-letter-body">
          ${values.salutation ? `<p class="salutation">${escapeHtml(values.salutation)}</p>` : ""}
          <div class="letter-copy">${formatMultilineHtml(values.body || "Official correspondence prepared on verified master stationery.")}</div>
          <div class="signoff-block">
            <p class="salutation">${escapeHtml(values.signoff || "Sincerely,")}</p>
            <div class="sig-line"></div>
            <p class="sig-name">${ownerName}</p>
            <p class="sig-sub">${displayName}</p>
          </div>
        </article>
        <div class="lh-footer-line">${escapeHtml(values.footerLine || [identity.registrationNumber ? `Reg: ${identity.registrationNumber}` : "", identity.taxId ? `Tax ID: ${identity.taxId}` : "", identity.address || ""].filter(Boolean).join(" • ") || displayName)}</div>
      `;

    case "editorial-profile":
      return `
        <header class="ed-cover-band" style="border-bottom: 2px solid ${accent}">
          <div class="eyebrow">${archetype.classificationCode} · ${escapeHtml(identity.sector || values.sector || "Enterprise Profile")}</div>
          <h1 class="ed-title">${displayName}</h1>
          <p class="ed-deck">${escapeHtml(values.tagline || identity.tagline || "")}</p>
        </header>
        <div class="two-col-editorial">
          <section class="col-main">
            <h2 class="sec-h2">Executive Overview</h2>
            <p class="prose">${formatMultilineHtml(values.overview || identity.bio || "")}</p>
            ${values.mission ? `<h2 class="sec-h2">Mission &amp; Mandate</h2><p class="prose">${formatMultilineHtml(values.mission)}</p>` : ""}
          </section>
          <aside class="col-side">
            <div class="side-box">
              <div class="side-kicker">Core Capabilities</div>
              <div class="prose-sm">${formatMultilineHtml(values.services || identity.services || "")}</div>
            </div>
            ${values.leadership ? `<div class="side-box"><div class="side-kicker">Leadership</div><div class="prose-sm">${formatMultilineHtml(values.leadership)}</div></div>` : ""}
            ${values.highlights ? `<div class="side-box"><div class="side-kicker">Selected Credentials</div><div class="prose-sm">${formatMultilineHtml(values.highlights)}</div></div>` : ""}
          </aside>
        </div>
      `;

    case "commercial-proposal":
      return `
        <div class="studio-split-shell">
          <div class="studio-accent-rail" style="background:${accent}">
            <div class="rail-code">${archetype.classificationCode}</div>
            <div class="rail-brand">${displayName}</div>
          </div>
          <div class="studio-main">
            <header class="studio-head">
              <div class="eyebrow">${archetype.classificationLabel} · VALID: ${escapeHtml(values.validity || "30 Days")}</div>
              <h1>${docTitle}</h1>
              ${values.clientName ? `<div class="prepared-for">Prepared exclusively for <strong>${escapeHtml(values.clientName)}</strong>${values.clientEmail ? ` (${escapeHtml(values.clientEmail)})` : ""}</div>` : ""}
            </header>
            <section class="clause-card">
              <h3>01 · Strategic Objective &amp; Diagnosis</h3>
              <p class="prose">${formatMultilineHtml(values.summary || identity.valueProposition || "")}</p>
            </section>
            <div class="two-col-grid">
              <section class="clause-card">
                <h3>02 · Scope &amp; Deliverables</h3>
                <p class="prose-sm">${formatMultilineHtml(values.scope || "")}</p>
              </section>
              <section class="clause-card">
                <h3>03 · Rollout &amp; Milestones</h3>
                <p class="prose-sm">${formatMultilineHtml(values.timeline || "")}</p>
              </section>
            </div>
            <section class="commercial-highlight" style="border-left: 4px solid ${accent}">
              <div class="eyebrow">04 · Commercial Investment &amp; Terms</div>
              <div class="prose">${formatMultilineHtml(values.pricing || "As itemized in approved scope schedule.")}</div>
            </section>
            <div class="dual-sign-grid">
              <div class="sign-box">
                <div class="sig-line"></div>
                <div class="sig-name">${ownerName}</div>
                <div class="sig-sub">For ${displayName}</div>
              </div>
              <div class="sign-box">
                <div class="sig-line"></div>
                <div class="sig-name">${escapeHtml(values.clientName || "Client Authorized Signatory")}</div>
                <div class="sig-sub">Acceptance Date: _______________</div>
              </div>
            </div>
          </div>
        </div>
      `;

    case "financial-table": {
      const summary = computeFinancialSummary(values.lineItems, values.taxRate, currency);
      const isInvoice = archetype.id === "brand-invoice";
      const isPo = archetype.id === "brand-purchase-order";
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode}</div>
            <h1 class="fin-brand">${displayName}</h1>
            <div class="fin-sub">${[identity.address, identity.email, identity.phone].filter(Boolean).map(escapeHtml).join(" · ")}</div>
            ${identity.taxId ? `<div class="fin-sub">Tax ID: ${escapeHtml(identity.taxId)}</div>` : ""}
          </div>
          <div class="fin-doc-badge">
            <div class="fin-type" style="color:${accent}">${archetype.defaultBadge}</div>
            <div class="fin-meta-kv"><span>Reference</span><strong>${refNum}</strong></div>
            <div class="fin-meta-kv"><span>Issued</span><strong>${issueDate}</strong></div>
            ${(values.dueDate || values.validUntil) ? `<div class="fin-meta-kv"><span>${isInvoice ? "Due Date" : "Valid Until"}</span><strong>${escapeHtml(values.dueDate || values.validUntil)}</strong></div>` : ""}
          </div>
        </header>
        <div class="party-band">
          <div class="party-box">
            <div class="side-kicker">${isPo ? "Vendor / Supplier" : "Billed / Quoted To"}</div>
            <div class="party-name">${escapeHtml(values.clientName || "Client Organization")}</div>
            ${values.clientEmail ? `<div class="fin-sub">${escapeHtml(values.clientEmail)}</div>` : ""}
          </div>
          <div class="party-box">
            <div class="side-kicker">${isPo ? "Ship / Deliver To" : "Issuing Account"}</div>
            <div class="party-name">${displayName}</div>
            <div class="fin-sub">${escapeHtml(identity.website || identity.email || "")}</div>
          </div>
        </div>
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Description</th>
              <th class="num">Qty</th>
              <th class="num">Unit Rate</th>
              <th class="num">Line Total</th>
            </tr>
          </thead>
          <tbody>
            ${summary.rows
              .map(
                (r) => `
              <tr>
                <td>${escapeHtml(r.description)}</td>
                <td class="num">${r.qty}</td>
                <td class="num">${formatMoney(r.unitPrice, summary.currency)}</td>
                <td class="num">${formatMoney(r.lineTotal, summary.currency)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
        <div class="totals-row">
          <div class="notes-col">
            ${values.bankDetails || identity.bankSummary ? `<div class="side-kicker">Remittance / Bank Instructions</div><p class="prose-sm">${formatMultilineHtml(values.bankDetails || identity.bankSummary)}</p>` : ""}
            ${(values.notes || values.deliveryTerms) ? `<div class="side-kicker" style="margin-top:10px">${isPo ? "Delivery & Inspection Terms" : "Commercial Notes"}</div><p class="prose-sm">${formatMultilineHtml(values.notes || values.deliveryTerms)}</p>` : ""}
          </div>
          <div class="totals-box">
            <div class="tot-line"><span>Subtotal</span><span>${formatMoney(summary.subtotal, summary.currency)}</span></div>
            <div class="tot-line"><span>Tax / VAT (${summary.taxRatePct}%)</span><span>${formatMoney(summary.taxAmount, summary.currency)}</span></div>
            <div class="tot-grand" style="background:${accent};color:#ffffff"><span>Total ${isInvoice ? "Due" : ""}</span><span>${formatMoney(summary.grandTotal, summary.currency)}</span></div>
          </div>
        </div>
      `;
    }

    case "settlement-voucher":
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · OFFICIAL SETTLEMENT VOUCHER</div>
            <h1 class="fin-brand">${displayName}</h1>
            <div class="fin-sub">${[identity.address, identity.email].filter(Boolean).map(escapeHtml).join(" · ")}</div>
          </div>
          <div class="paid-stamp">PAID · VERIFIED</div>
        </header>
        <div class="receipt-card">
          <div class="receipt-amount-band" style="border-left: 5px solid ${accent}">
            <div>
              <div class="side-kicker">Amount Received</div>
              <div class="receipt-amount">${escapeHtml(values.amountPaid || formatMoney(0, currency))}</div>
            </div>
            <div class="fin-doc-badge">
              <div class="fin-meta-kv"><span>Receipt #</span><strong>${refNum}</strong></div>
              <div class="fin-meta-kv"><span>Date</span><strong>${issueDate}</strong></div>
              <div class="fin-meta-kv"><span>Channel</span><strong>${escapeHtml(values.paymentMethod || "Verified Transfer")}</strong></div>
            </div>
          </div>
          <div class="two-col-grid" style="margin-top:18px">
            <div class="clause-card">
              <h3>Received From</h3>
              <p class="prose">${escapeHtml(values.clientName || "Payer")}${values.clientEmail ? `<br/>${escapeHtml(values.clientEmail)}` : ""}</p>
            </div>
            <div class="clause-card">
              <h3>Settlement Purpose</h3>
              <p class="prose">${formatMultilineHtml(values.paymentPurpose || "Authorized settlement of services rendered.")}</p>
            </div>
          </div>
          <div class="dual-sign-grid" style="margin-top:26px">
            <div class="sign-box">
              <div class="sig-line"></div>
              <div class="sig-name">${escapeHtml(values.issuedBy || ownerName)}</div>
              <div class="sig-sub">Authorized Issuing Officer · ${displayName}</div>
            </div>
          </div>
        </div>
      `;

    case "legal-covenant": {
      const clauses: Array<{ num: string; title: string; body: string }> = [];
      if (archetype.id === "brand-nda") {
        clauses.push(
          { num: "Clause 1", title: "Permitted Confidential Purpose", body: values.purpose || "Evaluation and execution of prospective creative and commercial collaboration." },
          { num: "Clause 2", title: "Non-Disclosure & Standard of Care", body: "Receiving Party shall hold Confidential Information in strict confidence using at least the same degree of care it applies to its own proprietary assets, and shall not disclose, publish, or reverse-engineer unreleased works, masters, pitch materials, or pricing structures." },
          { num: "Clause 3", title: "Confidentiality Term & Survival", body: `Obligations shall remain binding for ${escapeHtml(values.termYears || "3 Years")} from the Effective Date of ${issueDate}, surviving completion or termination of discussions.` },
          { num: "Clause 4", title: "Governing Law & Jurisdiction", body: `This Agreement shall be governed by and construed in accordance with the laws of ${escapeHtml(values.jurisdiction || "the agreed governing jurisdiction")}.` }
        );
      } else if (archetype.id === "artist-collaboration-agreement") {
        clauses.push(
          { num: "Clause 1", title: "Creative Contributions & Deliverables", body: values.deliverables || "Collaborating parties agree to deliver vocal, production, engineering, and/or visual deliverables per project brief." },
          { num: "Clause 2", title: "Fees, Royalties & Consideration", body: values.fees || "Financial compensation, royalty participation, and recoupment structure as agreed by both parties." },
          { num: "Clause 3", title: "Intellectual Property & Credit", body: values.ipTerms || "Master and publishing ownership shares and credit attribution remain governed by executed Split Sheet schedules." },
          { num: "Clause 4", title: "Dispute Resolution", body: `All disputes arising out of this Agreement shall be resolved in ${escapeHtml(values.disputeVenue || "good-faith mediation / binding arbitration")}.` }
        );
      } else {
        clauses.push(
          { num: "Clause 1", title: "Scope & Mandate", body: values.scope || "Engagement of services and representative creative responsibilities as detailed in approved briefs." },
          { num: "Clause 2", title: "Consideration, Commission & Payment Schedule", body: values.paymentTerms || "Commercial fee milestones, commission accounting, and settlement windows." },
          { num: "Clause 3", title: "Intellectual Property & Authority", body: values.ipClause || "Upon full settlement, agreed usage rights or assignments transfer as specified herein; underlying background methodologies remain protected." },
          { num: "Clause 4", title: "Term, Notice & Termination", body: values.termination || "Either party may terminate upon written notice period subject to settlement of accrued milestones." }
        );
      }
      return `
        <header class="prestige-head">
          <div class="eyebrow">${archetype.classificationCode} · ${archetype.classificationLabel}</div>
          <h1 class="prestige-title">${escapeHtml(template.name || "Legal Agreement")}</h1>
          <div class="prestige-meta">Reference ${refNum} · Effective ${issueDate}</div>
        </header>
        <div class="double-rule" style="border-top-color:${accent};border-bottom-color:${secondary}"></div>
        <p class="legal-preamble">
          This Agreement is entered into as of <strong>${issueDate}</strong> between <strong>${displayName}</strong> ("First Party") and <strong>${escapeHtml(values.clientName || "Counterparty")}</strong>${values.clientEmail ? ` (${escapeHtml(values.clientEmail)})` : ""} ("Counterparty").
        </p>
        <div class="clauses-stack">
          ${clauses
            .map(
              (c) => `
            <section class="legal-clause">
              <h3><span class="clause-num" style="color:${accent}">${c.num}</span> — ${c.title}</h3>
              <p class="prose-sm">${formatMultilineHtml(c.body)}</p>
            </section>`
            )
            .join("")}
        </div>
        <div class="dual-sign-grid" style="margin-top:24px">
          <div class="sign-box">
            <div class="side-kicker">Executed By First Party</div>
            <div class="sig-line"></div>
            <div class="sig-name">${ownerName}</div>
            <div class="sig-sub">${displayName} · Date: ______________</div>
          </div>
          <div class="sign-box">
            <div class="side-kicker">Executed By Counterparty</div>
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.clientName || "Authorized Counterparty")}</div>
            <div class="sig-sub">Title / Role · Date: ______________</div>
          </div>
        </div>
      `;
    }

    case "stationery-suite":
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · PRINT &amp; DIGITAL IDENTITY SUITE</div>
            <h1 class="fin-brand">${displayName} — Identity Stationery</h1>
          </div>
        </header>
        <div class="stationery-cards-grid">
          <div class="biz-card card-front" style="background:${secondary};color:#FFFFFF;border-top:5px solid ${accent}">
            <div class="card-brand-top">
              <div class="card-logo-mark" style="background:${accent}">${displayName.slice(0, 2).toUpperCase()}</div>
              <div>
                <div class="card-org">${displayName}</div>
                <div class="card-sector">${escapeHtml(identity.sector || values.sector || "")}</div>
              </div>
            </div>
            <div class="card-tagline">${escapeHtml(identity.tagline || values.tagline || "")}</div>
            <div class="card-dims">FRONT SPEC · 3.5" × 2.0" (89 × 51 mm)</div>
          </div>
          <div class="biz-card card-back" style="border-left:5px solid ${accent}">
            <div>
              <div class="card-holder">${escapeHtml(values.contactName || ownerName)}</div>
              <div class="card-role" style="color:${accent}">${escapeHtml(values.jobTitle || "Director")}</div>
            </div>
            <div class="card-details">
              ${identity.email ? `<div>E: ${escapeHtml(identity.email)}</div>` : ""}
              ${identity.phone ? `<div>T: ${escapeHtml(identity.phone)}</div>` : ""}
              ${identity.website ? `<div>W: ${escapeHtml(identity.website)}</div>` : ""}
              ${values.socialLinks ? `<div>S: ${escapeHtml(values.socialLinks)}</div>` : ""}
            </div>
            <div class="card-dims-light">REVERSE SPEC · 300 DPI CMYK + BLEED</div>
          </div>
        </div>
        <div class="email-sig-preview">
          <div class="side-kicker">Email Signature Block Specification</div>
          <div class="esig-box" style="border-left:3px solid ${accent}">
            <div class="esig-name">${escapeHtml(values.contactName || ownerName)}</div>
            <div class="esig-role">${escapeHtml(values.jobTitle || "Director")} · <strong>${displayName}</strong></div>
            <div class="esig-links">${[identity.email, identity.phone, identity.website, values.socialLinks].filter(Boolean).map(escapeHtml).join("  |  ")}</div>
          </div>
        </div>
      `;

    case "artist-epk-spread":
      return `
        <div class="epk-dark-sheet">
          <header class="epk-hero" style="border-bottom:2px solid ${accent}">
            <div class="epk-badge" style="color:${accent}">${archetype.classificationCode} · ELECTRONIC PRESS KIT</div>
            <h1 class="epk-name">${escapeHtml(values.stageName || displayName)}</h1>
            <p class="epk-headline">${escapeHtml(values.headline || identity.tagline || "Official Artist Dossier")}</p>
            <div class="epk-tags">
              <span>${escapeHtml(values.genre || identity.sector || "Recording Artist")}</span>
              ${values.location ? `<span>${escapeHtml(values.location)}</span>` : ""}
              ${identity.releaseTitle ? `<span>Focus Release: ${escapeHtml(identity.releaseTitle)}</span>` : ""}
            </div>
          </header>
          <div class="epk-cols">
            <div class="epk-col-main">
              <div class="epk-sec-title" style="color:${accent}">PRESS BIOGRAPHY</div>
              <p class="epk-prose">${formatMultilineHtml(values.bio || identity.bio || "")}</p>
              ${values.trackFocus ? `<div class="epk-sec-title" style="color:${accent};margin-top:16px">FOCUS RECORD &amp; CREDITS</div><p class="epk-prose">${formatMultilineHtml(values.trackFocus)}</p>` : ""}
            </div>
            <aside class="epk-col-side">
              <div class="epk-card">
                <div class="epk-sec-title" style="color:${accent}">PRESS &amp; MILESTONES</div>
                <p class="epk-prose-sm">${formatMultilineHtml(values.highlights || identity.highlights || "Verified streaming, radio & editorial milestones.")}</p>
              </div>
              <div class="epk-card">
                <div class="epk-sec-title" style="color:${accent}">PALETTE &amp; VISUAL DNA</div>
                <div class="swatch-row">
                  <span class="swatch-dot" style="background:${accent}"></span>
                  <span class="swatch-dot" style="background:${secondary}"></span>
                  <span class="epk-prose-sm">${escapeHtml(identity.paletteSummary || `${accent} · ${secondary}`)}</span>
                </div>
              </div>
              <div class="epk-card">
                <div class="epk-sec-title" style="color:${accent}">BOOKING &amp; PRESS DESK</div>
                <p class="epk-prose-sm">${escapeHtml(values.bookingContact || ownerName)}<br/>${escapeHtml(identity.email || "")}</p>
              </div>
            </aside>
          </div>
        </div>
      `;

    case "editorial-monograph":
      return `
        <header class="ed-cover-band" style="border-bottom: 2px solid ${accent}">
          <div class="eyebrow">${archetype.classificationCode} · ${escapeHtml(values.genre || identity.sector || "ARTIST PROFILE")}</div>
          <h1 class="ed-title">${escapeHtml(values.stageName || displayName)}</h1>
          <p class="ed-deck">${escapeHtml(identity.tagline || "Official Artistic Monograph & Biography")}</p>
        </header>
        <div class="two-col-editorial">
          <section class="col-main">
            <h2 class="sec-h2">Artistic Narrative</h2>
            <p class="prose drop-cap">${formatMultilineHtml(values.bio || identity.bio || "")}</p>
            ${values.sonicSignature ? `<h2 class="sec-h2">Sonic &amp; Visual Worldbuilding</h2><p class="prose">${formatMultilineHtml(values.sonicSignature)}</p>` : ""}
          </section>
          <aside class="col-side">
            <div class="side-box">
              <div class="side-kicker">Discography &amp; Releases</div>
              <div class="prose-sm">${formatMultilineHtml(values.discography || identity.discography || "Selected master recordings")}</div>
            </div>
            <div class="side-box">
              <div class="side-kicker">Representation</div>
              <div class="prose-sm">${escapeHtml(values.bookingContact || identity.email || ownerName)}</div>
            </div>
          </aside>
        </div>
      `;

    case "press-wire":
      return `
        <header class="wire-head">
          <div class="wire-kicker" style="background:${accent};color:#fff">FOR IMMEDIATE RELEASE</div>
          <div class="wire-meta">${issueDate} · ${escapeHtml(values.genre || identity.sector || "MUSIC WIRE")} · ${escapeHtml(values.stageName || displayName)}</div>
        </header>
        <h1 class="wire-headline">${escapeHtml(values.headline || values.title || "Official Announcement")}</h1>
        ${values.subheadline ? `<p class="wire-deck">${escapeHtml(values.subheadline)}</p>` : ""}
        <div class="wire-body prose">${formatMultilineHtml(values.pressBody || "")}</div>
        ${values.mediaAssets ? `<div class="wire-assets"><div class="side-kicker">Approved Streaming, Artwork &amp; Press Kit Links</div><div class="prose-sm">${formatMultilineHtml(values.mediaAssets)}</div></div>` : ""}
        <footer class="wire-footer">### — Press Liaison: ${escapeHtml(identity.email || ownerName)} · ${displayName}</footer>
      `;

    case "rollout-matrix": {
      const milestones = parseRolloutMilestones(values.milestones);
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · ${escapeHtml(values.campaignWindow || "CAMPAIGN TIMELINE")}</div>
            <h1 class="fin-brand">${escapeHtml(values.stageName || displayName)} — Release Rollout One-Sheet</h1>
            ${identity.releaseTitle ? `<div class="fin-sub">Active Project: ${escapeHtml(identity.releaseTitle)}${identity.releaseDate ? ` · Target ${escapeHtml(identity.releaseDate)}` : ""}</div>` : ""}
          </div>
        </header>
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Rollout Phase</th>
              <th>Timing Window</th>
              <th>Primary Deliverable &amp; Channel</th>
            </tr>
          </thead>
          <tbody>
            ${
              milestones.length > 0
                ? milestones
                    .map(
                      (m) => `<tr><td><strong>${escapeHtml(m.phase)}</strong></td><td>${escapeHtml(m.timing)}</td><td>${escapeHtml(m.deliverable)}</td></tr>`
                    )
                    .join("")
                : `<tr><td colspan="3">No rollout milestones supplied yet.</td></tr>`
            }
          </tbody>
        </table>
        <div class="two-col-grid" style="margin-top:16px">
          <div class="clause-card">
            <h3>DSP &amp; Editorial Pitch Priorities</h3>
            <p class="prose-sm">${formatMultilineHtml(values.dspStrategy || "Spotify for Artists, Apple Music editorial pitch & pre-save activation.")}</p>
          </div>
          <div class="clause-card">
            <h3>Production &amp; Visual Credits</h3>
            <p class="prose-sm">${formatMultilineHtml(values.teamCredits || ownerName)}</p>
          </div>
        </div>
      `;
    }

    case "split-ledger": {
      const splits = parseSplitSheet(values.splitsTable, ownerName);
      return `
        <header class="prestige-head">
          <div class="eyebrow">${archetype.classificationCode} · SONGWRITER &amp; MASTER SPLIT SHEET</div>
          <h1 class="prestige-title">${escapeHtml(values.trackTitle || identity.releaseTitle || "Musical Work")}</h1>
          <div class="prestige-meta">ISRC / Catalog Ref: ${refNum} · Execution Date: ${issueDate} · ${escapeHtml(values.stageName || displayName)}</div>
        </header>
        <div class="double-rule" style="border-top-color:${accent};border-bottom-color:${secondary}"></div>
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Contributor Legal Name</th>
              <th>Creative Role</th>
              <th class="num">Publishing %</th>
              <th class="num">Master %</th>
              <th>PRO</th>
            </tr>
          </thead>
          <tbody>
            ${splits.rows
              .map(
                (r) => `
              <tr>
                <td><strong>${escapeHtml(r.name)}</strong></td>
                <td>${escapeHtml(r.role)}</td>
                <td class="num">${r.publishingPct}%</td>
                <td class="num">${r.masterPct}%</td>
                <td>${escapeHtml(r.pro)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr>
              <th colspan="2">Verified Ownership Totals (${splits.isBalanced ? "100% Balanced" : "Check Imbalance"})</th>
              <th class="num">${splits.totalPublishingPct}%</th>
              <th class="num">${splits.totalMasterPct}%</th>
              <th></th>
            </tr>
          </tfoot>
        </table>
        ${values.ipTerms ? `<section class="clause-card" style="margin-top:14px"><h3>Master &amp; Publishing Administration</h3><p class="prose-sm">${formatMultilineHtml(values.ipTerms)}</p></section>` : ""}
        <div class="dual-sign-grid" style="margin-top:20px">
          ${splits.rows
            .slice(0, 4)
            .map(
              (r) => `
            <div class="sign-box">
              <div class="sig-line"></div>
              <div class="sig-name">${escapeHtml(r.name)}</div>
              <div class="sig-sub">${escapeHtml(r.role)} (${r.publishingPct}% Pub / ${r.masterPct}% Master)</div>
            </div>`
            )
            .join("")}
        </div>
      `;
    }

    case "performance-contract":
      return `
        <header class="prestige-head">
          <div class="eyebrow">${archetype.classificationCode} · LIVE PERFORMANCE AGREEMENT</div>
          <h1 class="prestige-title">Live Appearance &amp; Booking Contract</h1>
          <div class="prestige-meta">Booking #${refNum} · Artist: ${escapeHtml(values.stageName || displayName)} · Promoter: ${escapeHtml(values.clientName || "Promoter")}</div>
        </header>
        <div class="double-rule" style="border-top-color:${accent};border-bottom-color:${secondary}"></div>
        <div class="two-col-grid">
          <div class="clause-card">
            <h3>Performance Date &amp; Call Time</h3>
            <p class="prose">${escapeHtml(values.eventDate || "TBA")}</p>
          </div>
          <div class="clause-card">
            <h3>Venue &amp; Territory</h3>
            <p class="prose">${escapeHtml(values.venue || "TBA")}</p>
          </div>
        </div>
        <section class="clause-card" style="margin-top:12px">
          <h3>Performance Fee, Deposit &amp; Travel Rider</h3>
          <p class="prose-sm">${formatMultilineHtml(values.feeAndTerms || "")}</p>
        </section>
        ${values.techRider ? `<section class="clause-card" style="margin-top:12px"><h3>Stage, Audio &amp; Hospitality Provisions</h3><p class="prose-sm">${formatMultilineHtml(values.techRider)}</p></section>` : ""}
        <div class="dual-sign-grid" style="margin-top:22px">
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.stageName || ownerName)}</div>
            <div class="sig-sub">Artist / Authorized Agent</div>
          </div>
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.clientName || "Promoter / Venue")}</div>
            <div class="sig-sub">Authorized Promoter</div>
          </div>
        </div>
      `;

    case "technical-rider":
      return `
        <header class="fin-head">
          <div>
            <div class="eyebrow">${archetype.classificationCode} · TOUR &amp; TECHNICAL RIDER</div>
            <h1 class="fin-brand">${escapeHtml(values.stageName || displayName)} — Stage &amp; Technical Rider</h1>
            <div class="fin-sub">Ref ${refNum} · Effective ${issueDate} · Venue/Promoter: ${escapeHtml(values.clientName || "Production Contact")}</div>
          </div>
        </header>
        <section class="clause-card">
          <h3>Technical, Sound, Lighting &amp; Stage Checklist</h3>
          <div class="rider-list">
            ${String(values.manifest || "FOH Console, In-Ear Monitors, Stage Plot & Hospitality Requirements")
              .split(/\r?\n/)
              .filter(Boolean)
              .map((line) => `<div class="rider-item"><span class="rider-box"></span><span>${escapeHtml(line)}</span></div>`)
              .join("")}
          </div>
        </section>
        <div class="dual-sign-grid" style="margin-top:22px">
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${ownerName}</div>
            <div class="sig-sub">Tour / Production Manager</div>
          </div>
          <div class="sign-box">
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(values.receivedBy || values.clientName || "Venue Technical Lead")}</div>
            <div class="sig-sub">Site Confirmation Sign-off</div>
          </div>
        </div>
      `;
  }
}

export function generateAuthorizedDocumentHtml(doc: any): string {
  const identity = (doc.identitySnapshot || {}) as Partial<DocumentIdentityContext>;
  const values = (doc.resolvedValues || {}) as Record<string, string>;
  const template = (doc.templateSnapshot || {}) as Partial<BusinessDocumentTemplate>;
  const tokens = resolveVisualTokens(template, identity, doc.designFamily);
  const accent = tokens.accent;
  const secondary = tokens.secondary;
  const isApproved = Boolean(doc.approvedAt) || doc.downloadAllowed === true;
  const archetype = resolveDocumentArchetype(template.id || doc.templateId, template.documentType);

  const pageSizeCss =
    doc.pageFormat === "Letter"
      ? "letter portrait"
      : doc.pageFormat === "Card"
      ? "89mm 51mm"
      : "A4 portrait";

  const bodyHtml = renderHtmlBodyByArchetype(doc, template, identity, values, accent, secondary);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title || template.name || "Authorized Document")}</title>
  <style>
    @page {
      size: ${pageSizeCss};
      margin: ${doc.pageFormat === "Card" ? "8mm" : "18mm 16mm 20mm 16mm"};
      @bottom-left { content: "${escapeHtml(identity.displayName || "KeedoHub")} · ${escapeHtml(archetype.classificationCode)}"; font-size: 9px; color: #64748b; }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 9px; color: #64748b; }
    }
    * { box-sizing: border-box; }
    body {
      font-family: '${escapeHtml(tokens.bodyFont)}', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      margin: 0;
      padding: 28px;
      color: #111827;
      background: #f3f4f6;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      position: relative;
      max-width: 820px;
      margin: 0 auto;
      background: ${archetype.isDarkTheme ? "#0F1014" : tokens.family.surfaceTint};
      color: ${archetype.isDarkTheme ? "#F8FAFC" : tokens.family.inkColor};
      padding: 40px 44px;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
      border-top: 4px solid ${accent};
    }
    .watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      font-family: monospace;
      font-size: 42px;
      font-weight: 800;
      letter-spacing: 0.25em;
      transform: rotate(-28deg);
      color: rgba(15, 23, 42, 0.08);
    }
    h1, h2, h3 { font-family: '${escapeHtml(tokens.headingFont)}', Georgia, serif; margin: 0; }
    .eyebrow { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: ${accent}; margin-bottom: 6px; }
    .prose { font-size: 13px; line-height: 1.65; margin: 0; }
    .prose-sm { font-size: 12px; line-height: 1.55; margin: 0; }
    .side-kicker { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: ${accent}; margin-bottom: 5px; }
    /* Letterhead */
    .lh-masthead { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
    .lh-brand { display: flex; align-items: center; gap: 14px; }
    .brand-logo { width: 46px; height: 46px; object-fit: contain; border-radius: 6px; }
    .brand-monogram { width: 44px; height: 44px; border-radius: 8px; color: #fff; font-weight: 800; font-size: 16px; display: flex; align-items: center; justify-content: center; }
    .lh-name { font-size: 22px; font-weight: 700; }
    .lh-tagline { font-size: 11px; color: #64748b; margin: 3px 0 0; }
    .lh-contact-rail { text-align: right; font-size: 11px; color: #475569; line-height: 1.5; }
    .lh-rule { height: 2px; background: linear-gradient(90deg, ${accent}, ${secondary}); margin: 18px 0 12px; }
    .lh-meta-row { display: flex; justify-content: space-between; font-family: monospace; font-size: 10px; color: #64748b; margin-bottom: 24px; }
    .lh-letter-body { min-height: 360px; font-size: 13.5px; line-height: 1.7; }
    .salutation { font-weight: 600; margin: 0 0 14px; }
    .letter-copy { margin-bottom: 28px; }
    .signoff-block { margin-top: 32px; page-break-inside: avoid; }
    .lh-footer-line { margin-top: 36px; padding-top: 12px; border-top: 1px solid #cbd5e1; font-size: 10px; text-align: center; color: #64748b; letter-spacing: 0.05em; }
    /* Editorial & Monograph */
    .ed-cover-band { padding-bottom: 18px; margin-bottom: 24px; }
    .ed-title { font-size: 32px; letter-spacing: -0.02em; }
    .ed-deck { font-size: 14px; color: #475569; margin: 8px 0 0; }
    .two-col-editorial { display: grid; grid-template-columns: 1.5fr 1fr; gap: 26px; }
    .sec-h2 { font-size: 15px; margin: 16px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #e2e8f0; }
    .side-box { background: rgba(15, 23, 42, 0.03); border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-bottom: 12px; }
    .drop-cap::first-letter { float: left; font-size: 40px; line-height: 0.85; padding-right: 8px; font-weight: 700; color: ${accent}; }
    /* Commercial Proposal */
    .studio-split-shell { display: grid; grid-template-columns: 28px 1fr; gap: 24px; }
    .studio-accent-rail { color: #fff; border-radius: 4px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 14px 4px; }
    .rail-code, .rail-brand { writing-mode: vertical-rl; transform: rotate(180deg); font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
    .studio-head h1 { font-size: 26px; margin-bottom: 6px; }
    .prepared-for { font-size: 12.5px; color: #475569; margin-bottom: 18px; }
    .two-col-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .clause-card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; background: rgba(255,255,255,0.65); margin-bottom: 10px; page-break-inside: avoid; }
    .clause-card h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: ${accent}; margin-bottom: 6px; font-family: monospace; }
    .commercial-highlight { background: rgba(15, 23, 42, 0.04); padding: 14px 16px; border-radius: 6px; margin: 12px 0 18px; page-break-inside: avoid; }
    /* Financial tables */
    .fin-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 18px; }
    .fin-brand { font-size: 22px; }
    .fin-sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .fin-doc-badge { text-align: right; min-width: 190px; }
    .fin-type { font-size: 18px; font-weight: 800; letter-spacing: 0.08em; margin-bottom: 6px; }
    .fin-meta-kv { display: flex; justify-content: space-between; gap: 16px; font-size: 11px; padding: 2px 0; }
    .fin-meta-kv span { color: #64748b; }
    .party-band { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    .party-box { border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; }
    .party-name { font-weight: 700; font-size: 13px; }
    .ledger-table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 12px; }
    .ledger-table th { background: #0f172a; color: #fff; text-align: left; padding: 8px 10px; font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; }
    .ledger-table td { border-bottom: 1px solid #e2e8f0; padding: 9px 10px; vertical-align: top; }
    .ledger-table tfoot th { background: #f1f5f9; color: #0f172a; }
    .ledger-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .totals-row { display: grid; grid-template-columns: 1.3fr 1fr; gap: 24px; align-items: start; margin-top: 12px; page-break-inside: avoid; }
    .totals-box { border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; }
    .tot-line { display: flex; justify-content: space-between; padding: 8px 12px; font-size: 12px; border-bottom: 1px solid #e2e8f0; }
    .tot-grand { display: flex; justify-content: space-between; padding: 11px 12px; font-size: 14px; font-weight: 800; }
    /* Receipt */
    .paid-stamp { border: 3px solid #059669; color: #059669; font-family: monospace; font-weight: 800; font-size: 14px; padding: 6px 14px; border-radius: 6px; transform: rotate(-6deg); }
    .receipt-amount-band { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; padding: 16px 20px; border-radius: 6px; }
    .receipt-amount { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; }
    /* Legal */
    .prestige-head { text-align: center; padding-bottom: 14px; }
    .prestige-title { font-size: 26px; margin-bottom: 6px; }
    .prestige-meta { font-family: monospace; font-size: 11px; color: #64748b; }
    .double-rule { border-top: 2px solid ${accent}; border-bottom: 1px solid ${secondary}; height: 5px; margin: 12px 0 18px; }
    .legal-preamble { font-size: 13px; line-height: 1.6; margin-bottom: 16px; }
    .legal-clause { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; }
    .legal-clause h3 { font-size: 13px; margin-bottom: 5px; }
    .dual-sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 18px; page-break-inside: avoid; }
    .sign-box { padding-top: 8px; }
    .sig-line { border-bottom: 1px solid #334155; height: 28px; margin-bottom: 6px; }
    .sig-name { font-size: 12px; font-weight: 700; }
    .sig-sub { font-size: 10.5px; color: #64748b; }
    /* Stationery */
    .stationery-cards-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 18px 0 24px; }
    .biz-card { border-radius: 8px; padding: 20px; min-height: 190px; display: flex; flex-direction: column; justify-content: space-between; border: 1px solid #cbd5e1; }
    .card-brand-top { display: flex; align-items: center; gap: 10px; }
    .card-logo-mark { width: 32px; height: 32px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 12px; color: #fff; }
    .card-org { font-weight: 700; font-size: 15px; }
    .card-sector { font-size: 10px; opacity: 0.75; text-transform: uppercase; letter-spacing: 0.08em; }
    .card-tagline { font-size: 11px; opacity: 0.85; line-height: 1.5; }
    .card-dims, .card-dims-light { font-family: monospace; font-size: 9px; opacity: 0.65; }
    .card-holder { font-size: 16px; font-weight: 700; }
    .card-role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
    .card-details { font-size: 11px; line-height: 1.6; color: #334155; }
    .esig-box { background: #fff; border: 1px solid #e2e8f0; padding: 14px 16px; border-radius: 6px; }
    .esig-name { font-weight: 700; font-size: 14px; }
    .esig-role { font-size: 12px; color: #475569; margin: 2px 0 6px; }
    .esig-links { font-size: 11px; color: ${accent}; }
    /* Artist EPK Dark */
    .epk-hero { padding-bottom: 18px; margin-bottom: 20px; }
    .epk-badge { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.16em; }
    .epk-name { font-size: 34px; color: #ffffff; margin: 6px 0; }
    .epk-headline { font-size: 14px; color: #cbd5e1; margin: 0 0 12px; }
    .epk-tags { display: flex; flex-wrap: wrap; gap: 10px; font-family: monospace; font-size: 10px; color: #94a3b8; }
    .epk-cols { display: grid; grid-template-columns: 1.4fr 1fr; gap: 22px; }
    .epk-sec-title { font-family: monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; margin-bottom: 8px; }
    .epk-prose { font-size: 13px; line-height: 1.65; color: #e2e8f0; margin: 0; }
    .epk-prose-sm { font-size: 11.5px; line-height: 1.55; color: #cbd5e1; margin: 0; }
    .epk-card { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; padding: 12px; margin-bottom: 12px; }
    .swatch-row { display: flex; align-items: center; gap: 8px; }
    .swatch-dot { width: 14px; height: 14px; border-radius: 3px; display: inline-block; border: 1px solid rgba(255,255,255,0.25); }
    /* Press Wire */
    .wire-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px; }
    .wire-kicker { padding: 4px 10px; font-family: monospace; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; }
    .wire-meta { font-family: monospace; font-size: 10.5px; color: #475569; }
    .wire-headline { font-size: 28px; line-height: 1.2; margin-bottom: 10px; }
    .wire-deck { font-size: 15px; color: #334155; font-style: italic; margin: 0 0 18px; }
    .wire-assets { margin-top: 20px; padding: 12px; background: #f8fafc; border-left: 3px solid ${accent}; }
    .wire-footer { margin-top: 24px; text-align: center; font-family: monospace; font-size: 10.5px; color: #64748b; }
    /* Technical Rider */
    .rider-item { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; border-bottom: 1px solid #e2e8f0; font-size: 12.5px; }
    .rider-box { width: 13px; height: 13px; border: 1.5px solid ${accent}; border-radius: 2px; margin-top: 2px; flex-shrink: 0; }
    .doc-footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid ${archetype.isDarkTheme ? "rgba(255,255,255,0.14)" : "#e2e8f0"};
      font-size: 10px;
      font-family: monospace;
      color: ${archetype.isDarkTheme ? "#94a3b8" : "#64748b"};
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    @media print {
      body { background: transparent; padding: 0; }
      .sheet { box-shadow: none; max-width: none; margin: 0; }
    }
  </style>
</head>
<body>
  ${!isApproved ? `<div class="watermark">PREVIEW · WATERMARKED</div>` : ""}
  <main class="sheet">
    ${bodyHtml}
    <footer class="doc-footer">
      <span>${escapeHtml(identity.displayName || "KeedoHub")} · ${escapeHtml(archetype.classificationCode)}</span>
      <span>${isApproved ? `Verified &amp; Approved ${escapeHtml(String(doc.approvedAt || "").slice(0, 10))}` : "Pre-Approval Draft"}</span>
    </footer>
  </main>
</body>
</html>`;
}
