export type BusinessDocumentFieldType = "text" | "textarea" | "date" | "number" | "select";

export type BusinessDocumentType =
  | "company-profile"
  | "proposal"
  | "sales-proposal"
  | "capability-statement"
  | "quotation"
  | "invoice"
  | "receipt"
  | "purchase-order"
  | "delivery-note"
  | "service-agreement"
  | "contract"
  | "nda"
  | "business-letter"
  | "letterhead"
  | "email-signature"
  | "business-card"
  | "company-presentation"
  | "pitch-deck"
  | "product-presentation"
  | "investor-deck"
  | "brand-guidelines"
  | "social-media-kit"
  | "marketing-kit"
  | "media-kit"
  | "press-kit"
  | "epk"
  | "release-schedule"
  | "artist-profile"
  | "split-sheet"
  | "booking-agreement"
  | "press-release";

export type BusinessDocumentStyle =
  | "editorial"
  | "minimal"
  | "bold"
  | "classic"
  | "modern"
  | "studio";

export type BusinessDocumentLayout = BusinessDocumentStyle;

export type DocumentDesignFamily =
  | "editorial"
  | "minimal"
  | "prestige"
  | "studio"
  | "expressive"
  | "classic";

export type DocumentLifecycle =
  | "draft"
  | "review"
  | "published"
  | "unpublished"
  | "archived";

export type DocumentAudience = "artist" | "brand" | "shared";

export type DocumentPageFormat = "A4" | "Letter" | "Card" | "Signature" | "Deck";

export type DocumentAccessTier = "all" | "pro";

export interface DocumentDesignFamilyMeta {
  id: DocumentDesignFamily;
  name: string;
  tagline: string;
  description: string;
  headingFont: string;
  bodyFont: string;
  defaultAccent: string;
  surfaceTint: string;
  inkColor: string;
}

export const DOCUMENT_DESIGN_FAMILIES: DocumentDesignFamilyMeta[] = [
  {
    id: "editorial",
    name: "Editorial Modern",
    tagline: "Serif masthead, airy margins, balanced editorial rhythm",
    description:
      "Warm ivory or crisp paper stock paired with Playfair Display headings, Plus Jakarta Sans body copy, and restrained hairline rules.",
    headingFont: "Playfair Display",
    bodyFont: "Plus Jakarta Sans",
    defaultAccent: "#9B1B1B",
    surfaceTint: "#FAF8F4",
    inkColor: "#141417",
  },
  {
    id: "minimal",
    name: "Architectural Minimal",
    tagline: "Grid-locked Swiss precision, clean sans hierarchy",
    description:
      "Bright pure-white architectural layout built with Space Grotesk headings, monospace metadata indices, and tabular financial rules.",
    headingFont: "Space Grotesk",
    bodyFont: "Plus Jakarta Sans",
    defaultAccent: "#18181B",
    surfaceTint: "#FFFFFF",
    inkColor: "#0F172A",
  },
  {
    id: "prestige",
    name: "Corporate Prestige",
    tagline: "Double-ruled executive framing, institutional serif gravitas",
    description:
      "Designed for tender submissions, legal agreements, investor dossiers, and board-level profiles with Cormorant Garamond headings.",
    headingFont: "Cormorant Garamond",
    bodyFont: "Plus Jakarta Sans",
    defaultAccent: "#1E3A5F",
    surfaceTint: "#FCFBF8",
    inkColor: "#111827",
  },
  {
    id: "studio",
    name: "Contemporary Studio",
    tagline: "Split chromatic rail, high-contrast studio index",
    description:
      "Built for modern creative agencies, artist press kits, and visual identity handbooks with an asymmetric brand rail.",
    headingFont: "Space Grotesk",
    bodyFont: "Plus Jakarta Sans",
    defaultAccent: "#DC2626",
    surfaceTint: "#FFFFFF",
    inkColor: "#111827",
  },
  {
    id: "expressive",
    name: "Expressive Typography",
    tagline: "Statement cover masthead for artists, launches & decks",
    description:
      "Dramatic typographic scale with bold chromatic bands built for EPKs, release rollouts, and keynote pitch outlines.",
    headingFont: "Space Grotesk",
    bodyFont: "Plus Jakarta Sans",
    defaultAccent: "#B91C1C",
    surfaceTint: "#121216",
    inkColor: "#FAFAFA",
  },
  {
    id: "classic",
    name: "Refined Classic",
    tagline: "Timeless stationery proportions & ledger alignment",
    description:
      "Clean formal ledger geometry for invoices, official receipts, formal business letters, and enduring correspondence.",
    headingFont: "Playfair Display",
    bodyFont: "Plus Jakarta Sans",
    defaultAccent: "#1D4ED8",
    surfaceTint: "#FFFFFF",
    inkColor: "#1E293B",
  },
];

export interface BusinessDocumentField {
  key: string;
  label: string;
  type: BusinessDocumentFieldType;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  /** Human-readable source shown when the field is auto-filled from Workspace Identity. */
  autoFill?: string;
  /** Canonical server binding key e.g. 'workspace.name', 'brandCore.tagline', 'artistDna.stageName'. */
  binding?: string;
  /** Whether the workspace requester can edit this field prior to submission. */
  editableByUser?: boolean;
}

export interface DocumentVersionHistoryEntry {
  version: number;
  updatedAt: string;
  updatedBy: string;
  note: string;
}

export interface BusinessDocumentTemplate {
  id: string;
  name: string;
  description: string;
  category:
    | "company"
    | "sales"
    | "finance"
    | "communication"
    | "identity"
    | "legal"
    | "decks"
    | "brand"
    | "media"
    | "artist_press"
    | "release";
  documentType?: BusinessDocumentType;
  icon: string;
  style?: BusinessDocumentStyle;
  layout?: BusinessDocumentLayout;
  styleLabel?: string;
  suitedIndustries?: string[];
  fields: BusinessDocumentField[];
  isCustom?: boolean;
  enabled?: boolean;
  lifecycle?: DocumentLifecycle;
  audience?: DocumentAudience;
  designFamily?: DocumentDesignFamily;
  pageFormat?: DocumentPageFormat;
  accessTier?: DocumentAccessTier;
  requiresApproval?: boolean;
  watermarkEnabled?: boolean;
  version?: number;
  versionHistory?: DocumentVersionHistoryEntry[];
  legacyAliases?: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export const businessDocumentTypeLabels: Record<BusinessDocumentType, string> = {
  "company-profile": "Company Profile",
  proposal: "Proposal",
  "sales-proposal": "Sales Proposal",
  "capability-statement": "Capability Statement",
  quotation: "Quotation",
  invoice: "Invoice",
  receipt: "Receipt",
  "purchase-order": "Purchase Order",
  "delivery-note": "Delivery Note",
  "service-agreement": "Service Agreement",
  contract: "Contract",
  nda: "Non-Disclosure Agreement",
  "business-letter": "Business Letter",
  letterhead: "Letterhead",
  "email-signature": "Email Signature",
  "business-card": "Business Card",
  "company-presentation": "Company Presentation",
  "pitch-deck": "Pitch Deck",
  "product-presentation": "Product Presentation",
  "investor-deck": "Investor Deck",
  "brand-guidelines": "Brand Guidelines",
  "social-media-kit": "Social Media Brand Kit",
  "marketing-kit": "Marketing Kit",
  "media-kit": "Media Kit",
  "press-kit": "Press Kit",
  epk: "Artist EPK / One-Sheet",
  "release-schedule": "Release Rollout Schedule",
  "artist-profile": "Artist Profile & Bio",
  "split-sheet": "Split Sheet & Royalty Agreement",
  "booking-agreement": "Live Performance & Booking Contract",
  "press-release": "Official Press Release",
};

export const businessDocumentTypeOrder: BusinessDocumentType[] = [
  "company-profile",
  "proposal",
  "sales-proposal",
  "capability-statement",
  "quotation",
  "invoice",
  "receipt",
  "purchase-order",
  "delivery-note",
  "service-agreement",
  "contract",
  "nda",
  "business-letter",
  "letterhead",
  "business-card",
  "email-signature",
  "company-presentation",
  "pitch-deck",
  "product-presentation",
  "investor-deck",
  "brand-guidelines",
  "social-media-kit",
  "marketing-kit",
  "media-kit",
  "press-kit",
  "epk",
  "release-schedule",
  "artist-profile",
  "split-sheet",
  "booking-agreement",
  "press-release",
];

export const businessDocumentCategoryLabels: Record<BusinessDocumentTemplate["category"], string> = {
  company: "Company",
  sales: "Sales & Proposals",
  finance: "Finance & Billing",
  communication: "Correspondence",
  identity: "Stationery & Identity",
  legal: "Legal & Agreements",
  decks: "Presentations & Decks",
  brand: "Brand Systems",
  media: "Media & Press",
  artist_press: "Artist EPK & Press",
  release: "Release Operations",
};

// =============================================================================
// REUSABLE BOUND FIELD GROUPS
// =============================================================================
const brandIdentityFields: BusinessDocumentField[] = [
  { key: "companyName", label: "Organization / Brand Name", type: "text", required: true, autoFill: "Brand OS / Workspace", binding: "identity.displayName", editableByUser: false },
  { key: "tagline", label: "Tagline / Value Line", type: "text", autoFill: "Brand OS", binding: "identity.tagline", editableByUser: true },
  { key: "industry", label: "Sector / Niche", type: "text", autoFill: "Brand OS", binding: "identity.sector", editableByUser: true },
  { key: "website", label: "Official Website", type: "text", placeholder: "https://", autoFill: "Workspace Profile", binding: "identity.website", editableByUser: true },
  { key: "email", label: "Official Email", type: "text", autoFill: "Verified Account", binding: "identity.email", editableByUser: true },
  { key: "phone", label: "Direct Phone", type: "text", placeholder: "+234 ...", autoFill: "Workspace Contact", binding: "identity.phone", editableByUser: true },
  { key: "address", label: "Registered Address", type: "textarea", placeholder: "Office street, city, country", autoFill: "Workspace Contact", binding: "identity.address", editableByUser: true },
];

const artistIdentityFields: BusinessDocumentField[] = [
  { key: "artistName", label: "Artist / Project Name", type: "text", required: true, autoFill: "Artist DNA / Workspace", binding: "identity.displayName", editableByUser: false },
  { key: "genre", label: "Genre & Sonic Profile", type: "text", autoFill: "Artist DNA", binding: "identity.sector", editableByUser: true },
  { key: "releaseTitle", label: "Featured Release", type: "text", autoFill: "Latest Release", binding: "release.title", editableByUser: true },
  { key: "releaseDate", label: "Release Date", type: "date", autoFill: "Latest Release", binding: "release.releaseDate", editableByUser: true },
  { key: "email", label: "Management / Booking Email", type: "text", autoFill: "Verified Account", binding: "identity.email", editableByUser: true },
  { key: "website", label: "EPK / Streaming Link", type: "text", autoFill: "Workspace Profile", binding: "identity.website", editableByUser: true },
];

const counterpartyFields: BusinessDocumentField[] = [
  { key: "recipientName", label: "Recipient / Client Name", type: "text", required: true, placeholder: "Full name & title", editableByUser: true },
  { key: "recipientCompany", label: "Recipient Organization", type: "text", placeholder: "Company, label, or venue", editableByUser: true },
  { key: "recipientEmail", label: "Recipient Email", type: "text", placeholder: "recipient@organization.com", editableByUser: true },
  { key: "recipientAddress", label: "Recipient Address", type: "textarea", placeholder: "Billing or correspondence address", editableByUser: true },
];

const commercialTableFields = (includeValidUntil = true): BusinessDocumentField[] => [
  { key: "reference", label: "Document Reference #", type: "text", placeholder: "REF-2026-001", editableByUser: true },
  { key: "date", label: "Issue Date", type: "date", binding: "system.today", editableByUser: true },
  ...(includeValidUntil
    ? [{ key: "validUntil", label: "Valid / Due Date", type: "date" as const, editableByUser: true }]
    : [{ key: "dueDate", label: "Payment Due Date", type: "date" as const, editableByUser: true }]),
  { key: "currency", label: "Currency", type: "select", options: ["USD", "NGN", "GBP", "EUR"], binding: "identity.currency", editableByUser: true },
  {
    key: "lineItems",
    label: "Line Items (Description | Qty | Unit Price)",
    type: "textarea",
    required: true,
    placeholder: "Creative Direction & Identity System | 1 | 2500\nExecutive Stationery Suite | 1 | 950",
    editableByUser: true,
  },
  { key: "taxRate", label: "Tax Rate (%)", type: "number", placeholder: "0", editableByUser: true },
  { key: "paymentTerms", label: "Payment & Remittance Terms", type: "textarea", placeholder: "50% mobilization upon approval; 50% upon delivery.", editableByUser: true },
  { key: "notes", label: "Authorized Notes", type: "textarea", placeholder: "Thank you note or wire reference instructions", editableByUser: true },
];

const fieldSets: Record<BusinessDocumentType, BusinessDocumentField[]> = {
  "company-profile": [
    ...brandIdentityFields,
    { key: "foundedYear", label: "Established & Headquarters", type: "text", placeholder: "Est. 2024 · Lagos, Nigeria", editableByUser: true },
    { key: "overview", label: "Executive Overview", type: "textarea", required: true, autoFill: "Brand OS Positioning", binding: "identity.bio", editableByUser: true },
    { key: "mission", label: "Mission & Strategic Purpose", type: "textarea", autoFill: "Brand OS Value Proposition", binding: "brandCore.valueProposition", editableByUser: true },
    { key: "services", label: "Core Capabilities & Offers", type: "textarea", autoFill: "Brand OS USPs", binding: "brandCore.services", editableByUser: true },
    { key: "leadership", label: "Leadership & Key Contacts", type: "textarea", autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
  ],
  proposal: [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Proposal Reference", type: "text", placeholder: "PRP-2026-01", editableByUser: true },
    { key: "date", label: "Proposal Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "validUntil", label: "Valid Until", type: "date", editableByUser: true },
    { key: "title", label: "Engagement Title", type: "text", required: true, placeholder: "Strategic Creative & Brand Mandate", editableByUser: true },
    { key: "executiveSummary", label: "Executive Summary", type: "textarea", required: true, autoFill: "Brand OS Positioning", binding: "identity.bio", editableByUser: true },
    { key: "scope", label: "Deliverables & Scope of Work", type: "textarea", required: true, placeholder: "Phase 1: Brand Architecture\nPhase 2: Production & Rollout", editableByUser: true },
    { key: "timeline", label: "Delivery Schedule", type: "textarea", placeholder: "Weeks 1-2: Strategy\nWeeks 3-4: Execution", editableByUser: true },
    { key: "investment", label: "Proposed Commercial Investment", type: "text", placeholder: "$4,500 USD", editableByUser: true },
    { key: "paymentTerms", label: "Terms & Sign-Off", type: "textarea", editableByUser: true },
  ],
  "sales-proposal": [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Sales Proposal #", type: "text", placeholder: "SLS-2026-014", editableByUser: true },
    { key: "date", label: "Prepared Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "title", label: "Offer / Package Name", type: "text", required: true, editableByUser: true },
    { key: "executiveSummary", label: "Client Challenge & Opportunity", type: "textarea", required: true, editableByUser: true },
    { key: "scope", label: "Solution Architecture & Deliverables", type: "textarea", required: true, autoFill: "Brand OS Services", binding: "brandCore.services", editableByUser: true },
    { key: "outcomes", label: "Expected Commercial Impact", type: "textarea", editableByUser: true },
    { key: "investment", label: "Commercial Pricing Summary", type: "text", editableByUser: true },
  ],
  "capability-statement": [
    ...brandIdentityFields,
    { key: "companyData", label: "Entity Identifiers (Reg / Tax / NAICS)", type: "text", placeholder: "RC No / EIN / DUNS", editableByUser: true },
    { key: "coreCompetencies", label: "Core Competencies", type: "textarea", required: true, autoFill: "Brand OS Services", binding: "brandCore.services", editableByUser: true },
    { key: "pastPerformance", label: "Verified Track Record & Clients", type: "textarea", placeholder: "Highlight verified deliverables and outcomes", editableByUser: true },
    { key: "differentiators", label: "Key Differentiators", type: "textarea", autoFill: "Brand OS Positioning", binding: "brandCore.valueProposition", editableByUser: true },
  ],
  quotation: [...brandIdentityFields, ...counterpartyFields, ...commercialTableFields(true)],
  invoice: [...brandIdentityFields, ...counterpartyFields, ...commercialTableFields(false)],
  receipt: [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Receipt Number", type: "text", required: true, placeholder: "RCPT-2026-001", editableByUser: true },
    { key: "date", label: "Payment Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "currency", label: "Currency", type: "select", options: ["USD", "NGN", "GBP", "EUR"], binding: "identity.currency", editableByUser: true },
    { key: "paymentFor", label: "Payment Applied To", type: "textarea", required: true, placeholder: "Final milestone settlement for...", editableByUser: true },
    { key: "amountPaid", label: "Amount Paid", type: "number", required: true, placeholder: "1500.00", editableByUser: true },
    { key: "paymentMethod", label: "Settlement Channel", type: "text", placeholder: "Bank Wire / Card / Paystack", editableByUser: true },
    { key: "notes", label: "Official Confirmation Note", type: "textarea", editableByUser: true },
  ],
  "purchase-order": [
    ...brandIdentityFields,
    ...counterpartyFields,
    ...commercialTableFields(true),
  ],
  "delivery-note": [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Delivery Note #", type: "text", placeholder: "DN-2026-01", editableByUser: true },
    { key: "date", label: "Dispatch Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "lineItems", label: "Delivered Assets / Packages (Item | Qty | Format)", type: "textarea", required: true, editableByUser: true },
    { key: "notes", label: "Receipt & Condition Notes", type: "textarea", editableByUser: true },
  ],
  "service-agreement": [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Contract Reference", type: "text", placeholder: "MSA-2026-01", editableByUser: true },
    { key: "date", label: "Effective Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "title", label: "Agreement Title", type: "text", required: true, placeholder: "Master Creative Services Agreement", editableByUser: true },
    { key: "scope", label: "1. Scope of Services & Deliverables", type: "textarea", required: true, editableByUser: true },
    { key: "compensation", label: "2. Commercial Fees & Payment Schedule", type: "textarea", required: true, editableByUser: true },
    { key: "ipTerms", label: "3. Intellectual Property & Licensing", type: "textarea", editableByUser: true },
    { key: "confidentiality", label: "4. Confidentiality & Term", type: "textarea", editableByUser: true },
    { key: "signatory", label: "Provider Signatory", type: "text", autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
  ],
  contract: [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Agreement ID", type: "text", placeholder: "CTR-2026-01", editableByUser: true },
    { key: "date", label: "Effective Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "title", label: "Agreement Subject", type: "text", required: true, editableByUser: true },
    { key: "scope", label: "1. Obligations & Deliverables", type: "textarea", required: true, editableByUser: true },
    { key: "compensation", label: "2. Consideration & Milestones", type: "textarea", editableByUser: true },
    { key: "ipTerms", label: "3. Ownership & Rights", type: "textarea", editableByUser: true },
    { key: "signatory", label: "Authorized Representative", type: "text", autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
  ],
  nda: [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "NDA Reference", type: "text", placeholder: "NDA-2026-01", editableByUser: true },
    { key: "date", label: "Effective Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "purpose", label: "1. Permitted Evaluation Purpose", type: "textarea", required: true, editableByUser: true },
    { key: "confidentiality", label: "2. Confidential Information & Exclusions", type: "textarea", required: true, editableByUser: true },
    { key: "term", label: "3. Survival Term & Jurisdiction", type: "textarea", placeholder: "3 years from Effective Date; governed by applicable commercial law.", editableByUser: true },
    { key: "signatory", label: "Disclosing Signatory", type: "text", autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
  ],
  "business-letter": [
    ...brandIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Our Ref", type: "text", placeholder: "LTR-2026-001", editableByUser: true },
    { key: "date", label: "Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "subject", label: "Subject Line", type: "text", required: true, placeholder: "Re: Partnership Confirmation", editableByUser: true },
    { key: "salutation", label: "Salutation", type: "text", placeholder: "Dear Ms. Adeyemi,", editableByUser: true },
    { key: "body", label: "Correspondence Body", type: "textarea", required: true, editableByUser: true },
    { key: "signoff", label: "Closing Salutation", type: "text", placeholder: "Yours sincerely,", editableByUser: true },
    { key: "signatory", label: "Signatory Name & Title", type: "text", autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
  ],
  letterhead: [
    ...brandIdentityFields,
    { key: "reference", label: "Stationery Edition", type: "text", placeholder: "Official Master A4", editableByUser: true },
    { key: "headerLine", label: "Header Credo / Positioning", type: "text", autoFill: "Brand OS Tagline", binding: "identity.tagline", editableByUser: true },
    { key: "body", label: "Sample Body Block (Editable)", type: "textarea", placeholder: "Official correspondence placeholder body for executive stationery proofing.", editableByUser: true },
    { key: "footerLine", label: "Legal Footer Line", type: "text", placeholder: "Company Registration • Official Domain • Direct Studio Line", editableByUser: true },
  ],
  "business-card": [
    ...brandIdentityFields,
    { key: "contactName", label: "Cardholder Full Name", type: "text", required: true, autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
    { key: "jobTitle", label: "Title / Role", type: "text", placeholder: "Founder & Creative Director", editableByUser: true },
    { key: "socialLinks", label: "Social / Portfolio Handle", type: "text", placeholder: "@keedohub", editableByUser: true },
  ],
  "email-signature": [
    ...brandIdentityFields,
    { key: "contactName", label: "Signatory Full Name", type: "text", required: true, autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
    { key: "jobTitle", label: "Title / Department", type: "text", placeholder: "Managing Partner", editableByUser: true },
    { key: "socialLinks", label: "Verified Social Links", type: "text", placeholder: "linkedin.com/in/...", editableByUser: true },
  ],
  "company-presentation": [
    ...brandIdentityFields,
    { key: "title", label: "Deck Title", type: "text", required: true, editableByUser: true },
    { key: "audience", label: "Prepared For", type: "text", editableByUser: true },
    { key: "slideNarrative", label: "Slide Structure & Key Takeaways", type: "textarea", required: true, editableByUser: true },
    { key: "metrics", label: "Featured Proof Points & Metrics", type: "textarea", editableByUser: true },
  ],
  "pitch-deck": [
    ...brandIdentityFields,
    { key: "title", label: "Pitch Title", type: "text", required: true, editableByUser: true },
    { key: "audience", label: "Target Partner / Investor", type: "text", editableByUser: true },
    { key: "problem", label: "Market Tension & Opportunity", type: "textarea", required: true, editableByUser: true },
    { key: "solution", label: "Solution & Differentiation", type: "textarea", required: true, autoFill: "Brand OS Value Proposition", binding: "brandCore.valueProposition", editableByUser: true },
    { key: "slideNarrative", label: "Slide-by-Slide Arc", type: "textarea", editableByUser: true },
  ],
  "product-presentation": [
    ...brandIdentityFields,
    { key: "title", label: "Product / Offer Launch Name", type: "text", required: true, editableByUser: true },
    { key: "positioning", label: "Product Positioning", type: "textarea", autoFill: "Brand OS Positioning", binding: "identity.bio", editableByUser: true },
    { key: "features", label: "Core Features & Customer Benefits", type: "textarea", required: true, editableByUser: true },
    { key: "pricing", label: "Tiered Commercial Packaging", type: "textarea", editableByUser: true },
  ],
  "investor-deck": [
    ...brandIdentityFields,
    { key: "title", label: "Round / Memorandum Title", type: "text", required: true, editableByUser: true },
    { key: "date", label: "Deck Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "thesis", label: "Investment Thesis & Market Timing", type: "textarea", required: true, editableByUser: true },
    { key: "traction", label: "Verified Traction & Milestones", type: "textarea", editableByUser: true },
    { key: "slideNarrative", label: "Capital Allocation & Roadmap", type: "textarea", editableByUser: true },
  ],
  "brand-guidelines": [
    ...brandIdentityFields,
    { key: "paletteSummary", label: "Palette Tokens & Hex Codes", type: "text", autoFill: "Brand OS Colors", binding: "identity.paletteSummary", editableByUser: true },
    { key: "typography", label: "Typography Hierarchy", type: "text", autoFill: "Brand OS Typography", binding: "identity.typographySummary", editableByUser: true },
    { key: "visualRules", label: "Logo Usage & Visual Direction", type: "textarea", required: true, autoFill: "Brand OS Guidelines", binding: "identity.visualDirection", editableByUser: true },
    { key: "voiceRules", label: "Voice, Tone & Editorial Guardrails", type: "textarea", autoFill: "Brand OS Voice", binding: "identity.voiceSummary", editableByUser: true },
  ],
  "social-media-kit": [
    ...brandIdentityFields,
    { key: "campaignTitle", label: "Campaign / Era Name", type: "text", required: true, editableByUser: true },
    { key: "contentPillars", label: "Content Pillars", type: "textarea", editableByUser: true },
    { key: "assetSpecs", label: "Deliverable Specs (1:1, 4:5, 9:16)", type: "textarea", editableByUser: true },
    { key: "paletteSummary", label: "Visual Tokens", type: "text", autoFill: "Brand OS Colors", binding: "identity.paletteSummary", editableByUser: true },
  ],
  "marketing-kit": [
    ...brandIdentityFields,
    { key: "campaignTitle", label: "Campaign Objective", type: "text", required: true, editableByUser: true },
    { key: "targetAudience", label: "Primary ICP / Audience", type: "textarea", autoFill: "Brand OS Audience", binding: "brandCore.audience", editableByUser: true },
    { key: "keyMessaging", label: "Core Messaging Pillars", type: "textarea", required: true, editableByUser: true },
    { key: "channelPlan", label: "Distribution & Channel Matrix", type: "textarea", editableByUser: true },
  ],
  "media-kit": [
    ...brandIdentityFields,
    { key: "overview", label: "Editorial & Brand Story", type: "textarea", required: true, autoFill: "Workspace Bio", binding: "identity.bio", editableByUser: true },
    { key: "audienceStats", label: "Audience Profile & Reach Metrics", type: "textarea", editableByUser: true },
    { key: "partnershipTiers", label: "Sponsorship & Collaboration Tiers", type: "textarea", editableByUser: true },
    { key: "rateCard", label: "Standard Rate Card", type: "text", editableByUser: true },
  ],
  "press-kit": [
    ...brandIdentityFields,
    { key: "headline", label: "Press Headline", type: "text", required: true, editableByUser: true },
    { key: "date", label: "Dateline", type: "date", binding: "system.today", editableByUser: true },
    { key: "pressBody", label: "Official Announcement Copy", type: "textarea", required: true, editableByUser: true },
    { key: "mediaAssets", label: "Approved Media & Photo Links", type: "textarea", editableByUser: true },
  ],
  epk: [
    ...artistIdentityFields,
    { key: "headline", label: "One-Sheet Pitch Headline", type: "text", required: true, editableByUser: true },
    { key: "location", label: "Origin / Territory", type: "text", placeholder: "Lagos / London", editableByUser: true },
    { key: "bio", label: "Artist Press Biography", type: "textarea", required: true, autoFill: "Artist DNA Narrative", binding: "identity.bio", editableByUser: true },
    { key: "highlights", label: "Career Highlights, Press & Radio", type: "textarea", autoFill: "Artist DNA Highlights", binding: "artistDna.highlights", editableByUser: true },
    { key: "trackFocus", label: "Focus Single / Credits / Streaming Note", type: "textarea", autoFill: "Release Story", binding: "release.narrative", editableByUser: true },
    { key: "bookingContact", label: "Booking, Management & Press Liaison", type: "text", autoFill: "Account Holder", binding: "identity.ownerName", editableByUser: true },
  ],
  "release-schedule": [
    ...artistIdentityFields,
    { key: "campaignWindow", label: "Campaign Window", type: "text", placeholder: "T-21 Days through T+42 Days", editableByUser: true },
    { key: "milestones", label: "Rollout Schedule Milestones (Phase | Timing | Deliverable)", type: "textarea", required: true, editableByUser: true },
    { key: "dspStrategy", label: "DSP & Editorial Pitch Priorities", type: "textarea", editableByUser: true },
    { key: "teamCredits", label: "Production & Visual Team", type: "textarea", editableByUser: true },
  ],
  "artist-profile": [
    ...artistIdentityFields,
    { key: "bio", label: "Artistic Narrative & Positioning", type: "textarea", required: true, autoFill: "Artist DNA", binding: "identity.bio", editableByUser: true },
    { key: "sonicSignature", label: "Sonic & Visual Worldbuilding", type: "textarea", autoFill: "Artist DNA Palette & Traits", binding: "artistDna.visualIdentity", editableByUser: true },
    { key: "discography", label: "Selected Releases & Credits", type: "textarea", autoFill: "Releases Catalog", binding: "artistDna.discography", editableByUser: true },
    { key: "bookingContact", label: "Management & Representation", type: "text", autoFill: "Verified Account", binding: "identity.email", editableByUser: true },
  ],
  "split-sheet": [
    ...artistIdentityFields,
    { key: "reference", label: "Work / ISRC Reference", type: "text", placeholder: "ISRC / Catalog #", binding: "release.isrc", editableByUser: true },
    { key: "date", label: "Session / Execution Date", type: "date", binding: "system.today", editableByUser: true },
    { key: "trackTitle", label: "Composition & Recording Title", type: "text", required: true, autoFill: "Active Release", binding: "release.title", editableByUser: true },
    { key: "splitsTable", label: "Contributor Splits (Legal Name | Role | Publishing % | Master % | PRO)", type: "textarea", required: true, placeholder: "Adeola Carter | Songwriter & Vocalist | 50% | 50% | ASCAP\nTunde Bello | Producer | 50% | 50% | BMI", editableByUser: true },
    { key: "ipTerms", label: "Master & Publishing Administration Notes", type: "textarea", editableByUser: true },
  ],
  "booking-agreement": [
    ...artistIdentityFields,
    ...counterpartyFields,
    { key: "reference", label: "Booking Contract #", type: "text", placeholder: "BK-2026-01", editableByUser: true },
    { key: "eventDate", label: "Performance Date & Call Time", type: "text", required: true, editableByUser: true },
    { key: "venue", label: "Venue & Territory", type: "text", required: true, editableByUser: true },
    { key: "feeAndTerms", label: "Performance Fee, Deposit & Travel Rider", type: "textarea", required: true, editableByUser: true },
    { key: "techRider", label: "Stage, Sound & Hospitality Requirements", type: "textarea", editableByUser: true },
  ],
  "press-release": [
    ...artistIdentityFields,
    { key: "date", label: "Embargo / Release Dateline", type: "date", binding: "system.today", editableByUser: true },
    { key: "headline", label: "Press Release Headline", type: "text", required: true, editableByUser: true },
    { key: "subheadline", label: "Deck / Subheadline", type: "text", editableByUser: true },
    { key: "pressBody", label: "Announcement Narrative & Quotes", type: "textarea", required: true, editableByUser: true },
    { key: "mediaAssets", label: "Streaming, Artwork & Press Photo Links", type: "textarea", editableByUser: true },
  ],
};

// =============================================================================
// CURATED MASTER TEMPLATE CATALOG (NO FALLBACK DUPLICATES, FULL ARTIST + BRAND)
// =============================================================================
export const defaultBusinessDocumentTemplates: BusinessDocumentTemplate[] = [
  // =========================================================================
  // BRAND DOCUMENTS (EXACTLY 10)
  // =========================================================================
  {
    id: "brand-letterhead",
    name: "Premium Business Letterhead",
    description: "Print-calibrated A4 letterhead masthead with balanced margins, brand mark header, and subtle registration footer.",
    category: "identity",
    documentType: "letterhead",
    icon: "FileText",
    style: "classic",
    layout: "classic",
    designFamily: "prestige",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Corporate Prestige",
    suitedIndustries: ["Executive Offices", "Legal", "Studios", "Management"],
    fields: fieldSets["letterhead"],
    legacyAliases: ["letterhead"],
    enabled: true,
  },
  {
    id: "brand-company-profile",
    name: "Company Profile",
    description: "Editorial multi-section company dossier crafted for partnerships, tenders, and stakeholder introductions.",
    category: "company",
    documentType: "company-profile",
    icon: "Building2",
    style: "editorial",
    layout: "editorial",
    designFamily: "editorial",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Editorial Modern",
    suitedIndustries: ["Consulting", "Creative Studios", "Technology", "B2B Services"],
    fields: fieldSets["company-profile"],
    legacyAliases: ["company_profile", "company-profile-editorial"],
    enabled: true,
  },
  {
    id: "brand-proposal",
    name: "Business Proposal",
    description: "Outcome-led strategic proposal structuring scope, rollout timeline, and commercial investment clearly.",
    category: "sales",
    documentType: "proposal",
    icon: "Presentation",
    style: "modern",
    layout: "modern",
    designFamily: "studio",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Contemporary Studio",
    suitedIndustries: ["Agencies", "Creative Studios", "Consulting"],
    fields: fieldSets["proposal"],
    legacyAliases: ["proposal", "brand_proposal", "proposal-modern"],
    enabled: true,
  },
  {
    id: "brand-quotation",
    name: "Quotation",
    description: "Structured itemized price schedule with calculated subtotals, tax breakdown, validity window, and client acceptance.",
    category: "sales",
    documentType: "quotation",
    icon: "ReceiptText",
    style: "minimal",
    layout: "minimal",
    designFamily: "minimal",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Architectural Minimal",
    suitedIndustries: ["Studios", "Freelancers", "Consulting", "Production"],
    fields: fieldSets["quotation"],
    legacyAliases: ["quotation", "quote", "quotation-minimal"],
    enabled: true,
  },
  {
    id: "brand-invoice",
    name: "Invoice",
    description: "Authoritative itemized tax invoice with structured billing table, remittance instructions, and clear balance hierarchy.",
    category: "finance",
    documentType: "invoice",
    icon: "FileSpreadsheet",
    style: "classic",
    layout: "classic",
    designFamily: "classic",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Refined Classic",
    suitedIndustries: ["All Businesses", "Independent Studios"],
    fields: fieldSets["invoice"],
    legacyAliases: ["invoice", "invoice-classic"],
    enabled: true,
  },
  {
    id: "brand-receipt",
    name: "Payment Receipt",
    description: "Verified settlement voucher documenting received amount, payment channel, reference number, and issuance stamp.",
    category: "finance",
    documentType: "receipt",
    icon: "BadgeCheck",
    style: "classic",
    layout: "classic",
    designFamily: "classic",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Refined Classic",
    suitedIndustries: ["Finance", "Commerce", "Studios"],
    fields: fieldSets["receipt"],
    legacyAliases: ["receipt", "receipt-classic"],
    enabled: true,
  },
  {
    id: "brand-purchase-order",
    name: "Purchase Order",
    description: "Authorized procurement order specifying approved quantities, unit pricing, and vendor delivery terms.",
    category: "finance",
    documentType: "purchase-order",
    icon: "FileSpreadsheet",
    style: "minimal",
    layout: "minimal",
    designFamily: "minimal",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Architectural Minimal",
    suitedIndustries: ["Production", "Retail", "Operations"],
    fields: fieldSets["purchase-order"],
    legacyAliases: ["purchase-order-minimal"],
    enabled: true,
  },
  {
    id: "brand-service-agreement",
    name: "Service Agreement",
    description: "Formal multi-clause commercial contract covering scope, payment milestones, IP assignment, and dual execution.",
    category: "legal",
    documentType: "service-agreement",
    icon: "FileText",
    style: "classic",
    layout: "classic",
    designFamily: "prestige",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Corporate Prestige",
    suitedIndustries: ["Agencies", "Consultancies", "Production Houses"],
    fields: fieldSets["service-agreement"],
    legacyAliases: ["agreements", "service-agreement-prestige"],
    enabled: true,
  },
  {
    id: "brand-nda",
    name: "Non-Disclosure Agreement",
    description: "Institutional non-disclosure covenant safeguarding unreleased masters, pitch decks, and strategic partnerships.",
    category: "legal",
    documentType: "nda",
    icon: "FileText",
    style: "classic",
    layout: "classic",
    designFamily: "prestige",
    pageFormat: "A4",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Corporate Prestige",
    suitedIndustries: ["Product Launches", "Enterprise"],
    fields: fieldSets["nda"],
    legacyAliases: ["nda", "nda-prestige"],
    enabled: true,
  },
  {
    id: "brand-stationery",
    name: "Business Identity Stationery",
    description: "Front & reverse business card specification and clean HTML email signature block anchored to brand identity.",
    category: "identity",
    documentType: "business-card",
    icon: "Contact",
    style: "studio",
    layout: "studio",
    designFamily: "studio",
    pageFormat: "Card",
    audience: "brand",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Contemporary Studio",
    suitedIndustries: ["Founders", "Studios"],
    fields: fieldSets["business-card"],
    legacyAliases: ["business-card-studio", "email-signature-minimal"],
    enabled: true,
  },

  // =========================================================================
  // ARTIST DOCUMENTS (EXACTLY 10)
  // =========================================================================
  {
    id: "artist-epk",
    name: "Electronic Press Kit",
    description: "Magazine-grade one-sheet dossier pairing Artist DNA bio, sonic tags, release highlights, and booking contacts.",
    category: "artist_press",
    documentType: "epk",
    icon: "Presentation",
    style: "bold",
    layout: "bold",
    designFamily: "expressive",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Expressive Typography",
    suitedIndustries: ["Recording Artists", "Bands", "Producers"],
    fields: fieldSets["epk"],
    legacyAliases: ["epk", "epk-expressive"],
    enabled: true,
  },
  {
    id: "artist-biography",
    name: "Artist Profile and Biography",
    description: "Curated artistic identity profile documenting sonic thesis, discography milestones, and visual DNA.",
    category: "artist_press",
    documentType: "artist-profile",
    icon: "Contact",
    style: "editorial",
    layout: "editorial",
    designFamily: "editorial",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Editorial Modern",
    suitedIndustries: ["Recording Artists", "Management"],
    fields: fieldSets["artist-profile"],
    legacyAliases: ["artist-profile", "artist-profile-editorial"],
    enabled: true,
  },
  {
    id: "artist-press-release",
    name: "Music Press Release",
    description: "Newsroom-formatted 'For Immediate Release' announcement sheet calibrated for DSP, media, and editorial desks.",
    category: "media",
    documentType: "press-release",
    icon: "Mail",
    style: "minimal",
    layout: "minimal",
    designFamily: "editorial",
    pageFormat: "Letter",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Editorial Modern",
    suitedIndustries: ["Music Releases", "PR"],
    fields: fieldSets["press-release"],
    legacyAliases: ["press_kit", "press-kit", "press-release-minimal"],
    enabled: true,
  },
  {
    id: "artist-release-onesheet",
    name: "Music Release One-Sheet",
    description: "Chronological T-minus countdown matrix coordinating master lock, DSP pitch, press embargo, and post-drop momentum.",
    category: "release",
    documentType: "release-schedule",
    icon: "FileSpreadsheet",
    style: "studio",
    layout: "studio",
    designFamily: "minimal",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Architectural Minimal",
    suitedIndustries: ["Music Releases", "Label Operations"],
    fields: fieldSets["release-schedule"],
    legacyAliases: ["schedule", "release-schedule-studio"],
    enabled: true,
  },
  {
    id: "artist-collaboration-agreement",
    name: "Music Collaboration Agreement",
    description: "Clear structured creative services contract protecting deliverables, usage rights, and collaborator obligations.",
    category: "legal",
    documentType: "contract",
    icon: "FileText",
    style: "classic",
    layout: "classic",
    designFamily: "classic",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Refined Classic",
    suitedIndustries: ["Artists", "Managers", "Collaborators"],
    fields: fieldSets["contract"],
    legacyAliases: ["contract", "contract-classic"],
    enabled: true,
  },
  {
    id: "artist-split-sheet",
    name: "Songwriter Split Sheet",
    description: "Structured songwriter, producer, and master ownership split schedule with PRO identifiers and multi-party sign-off.",
    category: "legal",
    documentType: "split-sheet",
    icon: "FileSpreadsheet",
    style: "classic",
    layout: "classic",
    designFamily: "prestige",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Corporate Prestige",
    suitedIndustries: ["Music Publishing", "Studios", "Collaborators"],
    fields: fieldSets["split-sheet"],
    legacyAliases: ["split-sheet", "split-sheet-classic"],
    enabled: true,
  },
  {
    id: "artist-management-agreement",
    name: "Artist Management Agreement",
    description: "Formal representation contract defining commission terms, managerial responsibilities, and term duration.",
    category: "legal",
    documentType: "service-agreement",
    icon: "FileText",
    style: "classic",
    layout: "classic",
    designFamily: "prestige",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Corporate Prestige",
    suitedIndustries: ["Artists", "Managers"],
    fields: fieldSets["service-agreement"],
    legacyAliases: ["artist-management"],
    enabled: true,
  },
  {
    id: "artist-performance-agreement",
    name: "Performance Agreement",
    description: "Promoter-ready performance agreement specifying show call time, venue territory, performance fee, and rider terms.",
    category: "legal",
    documentType: "booking-agreement",
    icon: "FileText",
    style: "classic",
    layout: "classic",
    designFamily: "classic",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Refined Classic",
    suitedIndustries: ["Live Touring", "Festivals", "Booking Agents"],
    fields: fieldSets["booking-agreement"],
    legacyAliases: ["booking-agreement", "booking-agreement-classic"],
    enabled: true,
  },
  {
    id: "artist-booking-proposal",
    name: "Booking and Appearance Proposal",
    description: "Outcome-led touring and appearance proposal structuring live set scope, tech requirements, and fee offer.",
    category: "sales",
    documentType: "proposal",
    icon: "Presentation",
    style: "modern",
    layout: "modern",
    designFamily: "studio",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Contemporary Studio",
    suitedIndustries: ["Booking Agents", "Touring Artists"],
    fields: fieldSets["proposal"],
    legacyAliases: ["booking-proposal"],
    enabled: true,
  },
  {
    id: "artist-tour-rider",
    name: "Artist Tour and Technical Rider",
    description: "Signed dispatch & technical rider manifest confirming stage, sound, lighting, and hospitality requirements.",
    category: "release",
    documentType: "delivery-note",
    icon: "FileText",
    style: "minimal",
    layout: "minimal",
    designFamily: "minimal",
    pageFormat: "A4",
    audience: "artist",
    lifecycle: "published",
    accessTier: "all",
    requiresApproval: true,
    watermarkEnabled: true,
    version: 1,
    styleLabel: "Architectural Minimal",
    suitedIndustries: ["Live Touring", "Production Studios"],
    fields: fieldSets["delivery-note"],
    legacyAliases: ["tour-rider", "delivery-note-minimal"],
    enabled: true,
  },
];

// =============================================================================
// NORMALIZATION & LEGACY ALIAS RESOLUTION
// =============================================================================
export const LEGACY_TEMPLATE_ID_MAP: Record<string, string> = defaultBusinessDocumentTemplates.reduce<Record<string, string>>(
  (acc, tpl) => {
    acc[tpl.id] = tpl.id;
    for (const alias of tpl.legacyAliases || []) {
      acc[alias] = tpl.id;
    }
    return acc;
  },
  {
    // Brand 10 mappings
    "brand-letterhead": "brand-letterhead",
    "letterhead-prestige": "brand-letterhead",
    "business-letter-editorial": "brand-letterhead",
    letterhead: "brand-letterhead",
    business_letter: "brand-letterhead",
    company_letter: "brand-letterhead",

    "brand-company-profile": "brand-company-profile",
    "company-profile-editorial": "brand-company-profile",
    "company-profile-minimal": "brand-company-profile",
    "capability-statement-prestige": "brand-company-profile",
    "capability-statement-editorial": "brand-company-profile",
    company_profile: "brand-company-profile",
    capability_statement: "brand-company-profile",
    "brand-guidelines-editorial": "brand-company-profile",
    "brand-guidelines-modern": "brand-company-profile",
    guidelines: "brand-company-profile",
    "media-kit-editorial": "brand-company-profile",
    media_kit: "brand-company-profile",

    "brand-proposal": "brand-proposal",
    "proposal-modern": "brand-proposal",
    "proposal-editorial": "brand-proposal",
    "sales-proposal-prestige": "brand-proposal",
    "sales-proposal-modern": "brand-proposal",
    "company-presentation-studio": "brand-proposal",
    "pitch-deck-expressive": "brand-proposal",
    "investor-deck-prestige": "brand-proposal",
    "marketing-kit-modern": "brand-proposal",
    proposal: "brand-proposal",
    brand_proposal: "brand-proposal",
    "sales-proposal": "brand-proposal",
    marketing_documents: "brand-proposal",
    brief: "brand-proposal",
    presentation: "brand-proposal",
    deck: "brand-proposal",

    "brand-quotation": "brand-quotation",
    "quotation-minimal": "brand-quotation",
    quotation: "brand-quotation",
    quote: "brand-quotation",

    "brand-invoice": "brand-invoice",
    "invoice-classic": "brand-invoice",
    "invoice-minimal": "brand-invoice",
    invoice: "brand-invoice",

    "brand-receipt": "brand-receipt",
    "receipt-classic": "brand-receipt",
    receipt: "brand-receipt",

    "brand-purchase-order": "brand-purchase-order",
    "purchase-order-minimal": "brand-purchase-order",
    "delivery-note-minimal": "brand-purchase-order",
    "purchase-order": "brand-purchase-order",
    "delivery-note": "brand-purchase-order",

    "brand-service-agreement": "brand-service-agreement",
    "service-agreement-prestige": "brand-service-agreement",
    "service-agreement-classic": "brand-service-agreement",
    "service-agreement": "brand-service-agreement",
    agreements: "brand-service-agreement",

    "brand-nda": "brand-nda",
    "nda-prestige": "brand-nda",
    nda: "brand-nda",

    "brand-stationery": "brand-stationery",
    "business-card-studio": "brand-stationery",
    "email-signature-minimal": "brand-stationery",
    "social-media-kit-studio": "brand-stationery",
    "business-card": "brand-stationery",
    "email-signature": "brand-stationery",
    social_kit: "brand-stationery",

    // Artist 10 mappings
    "artist-epk": "artist-epk",
    "epk-expressive": "artist-epk",
    "epk-editorial": "artist-epk",
    epk: "artist-epk",

    "artist-biography": "artist-biography",
    "artist-profile-editorial": "artist-biography",
    "artist-profile": "artist-biography",

    "artist-press-release": "artist-press-release",
    "press-release-minimal": "artist-press-release",
    "press-kit-editorial": "artist-press-release",
    "press-release": "artist-press-release",
    press_kit: "artist-press-release",
    "press-kit": "artist-press-release",

    "artist-release-onesheet": "artist-release-onesheet",
    "release-schedule-studio": "artist-release-onesheet",
    "release-schedule": "artist-release-onesheet",
    schedule: "artist-release-onesheet",

    "artist-collaboration-agreement": "artist-collaboration-agreement",
    "contract-classic": "artist-collaboration-agreement",
    contract: "artist-collaboration-agreement",
    "artist-collaboration": "artist-collaboration-agreement",

    "artist-split-sheet": "artist-split-sheet",
    "split-sheet-classic": "artist-split-sheet",
    "split-sheet": "artist-split-sheet",

    "artist-management-agreement": "artist-management-agreement",
    "artist-management": "artist-management-agreement",

    "artist-performance-agreement": "artist-performance-agreement",
    "booking-agreement-classic": "artist-performance-agreement",
    "booking-agreement": "artist-performance-agreement",

    "artist-booking-proposal": "artist-booking-proposal",
    "booking-proposal": "artist-booking-proposal",

    "artist-tour-rider": "artist-tour-rider",
    "tour-rider": "artist-tour-rider",
    "tour-rider-draft": "artist-tour-rider",
  }
);

export function normalizeDocumentTemplate(raw: any): BusinessDocumentTemplate {
  const safe = raw && typeof raw === "object" ? { ...raw } : {};
  const enabledBool = safe.enabled !== false;
  const lifecycle: DocumentLifecycle =
    safe.lifecycle && ["draft", "review", "published", "unpublished", "archived"].includes(safe.lifecycle)
      ? safe.lifecycle
      : enabledBool
      ? "published"
      : "unpublished";

  const designFamily: DocumentDesignFamily =
    safe.designFamily && ["editorial", "minimal", "prestige", "studio", "expressive", "classic"].includes(safe.designFamily)
      ? safe.designFamily
      : safe.style === "bold"
      ? "expressive"
      : safe.style === "modern"
      ? "studio"
      : safe.style === "minimal"
      ? "minimal"
      : safe.style === "classic"
      ? "classic"
      : safe.style === "studio"
      ? "studio"
      : "editorial";

  const audience: DocumentAudience =
    safe.audience && ["artist", "brand", "shared"].includes(safe.audience)
      ? safe.audience
      : safe.documentType === "epk" ||
        safe.documentType === "release-schedule" ||
        safe.documentType === "artist-profile" ||
        safe.documentType === "split-sheet" ||
        safe.documentType === "booking-agreement"
      ? "artist"
      : "shared";

  return {
    id: String(safe.id || `tpl_${Date.now()}`),
    name: String(safe.name || "Untitled Template"),
    description: String(safe.description || "Master document template."),
    category: safe.category || "company",
    documentType: safe.documentType || "company-profile",
    icon: safe.icon || "FileText",
    style: safe.style || (designFamily === "expressive" ? "bold" : designFamily === "prestige" ? "classic" : (designFamily as BusinessDocumentStyle)),
    layout: safe.layout || safe.style || "editorial",
    styleLabel: safe.styleLabel || DOCUMENT_DESIGN_FAMILIES.find((f) => f.id === designFamily)?.name || "Editorial Modern",
    suitedIndustries: Array.isArray(safe.suitedIndustries) ? safe.suitedIndustries : [],
    fields: Array.isArray(safe.fields) && safe.fields.length > 0 ? safe.fields : fieldSets["company-profile"],
    isCustom: Boolean(safe.isCustom),
    enabled: lifecycle === "published" && enabledBool,
    lifecycle,
    audience,
    designFamily,
    pageFormat: safe.pageFormat || "A4",
    accessTier: safe.accessTier === "pro" ? "pro" : "all",
    requiresApproval: typeof safe.requiresApproval === "boolean" ? safe.requiresApproval : true,
    watermarkEnabled: typeof safe.watermarkEnabled === "boolean" ? safe.watermarkEnabled : true,
    version: typeof safe.version === "number" && safe.version >= 1 ? safe.version : 1,
    versionHistory: Array.isArray(safe.versionHistory) ? safe.versionHistory : [],
    legacyAliases: Array.isArray(safe.legacyAliases) ? safe.legacyAliases : [],
    updatedAt: safe.updatedAt,
    updatedBy: safe.updatedBy,
  };
}

export function resolveTemplateByAnyId(
  templates: BusinessDocumentTemplate[],
  templateId: string
): BusinessDocumentTemplate | undefined {
  const direct = templates.find((t) => t.id === templateId);
  if (direct) return direct;
  const aliasMatch = templates.find((t) => (t.legacyAliases || []).includes(templateId));
  if (aliasMatch) return aliasMatch;
  const mappedId = LEGACY_TEMPLATE_ID_MAP[templateId];
  if (mappedId) {
    return templates.find((t) => t.id === mappedId);
  }
  return undefined;
}

const templateStorageKey = "keedohub_business_document_templates_v3";

export function getBusinessDocumentTemplates(): BusinessDocumentTemplate[] {
  try {
    const stored = localStorage.getItem(templateStorageKey);
    if (!stored) return defaultBusinessDocumentTemplates;
    const parsed = JSON.parse(stored) as BusinessDocumentTemplate[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(normalizeDocumentTemplate)
      : defaultBusinessDocumentTemplates;
  } catch {
    return defaultBusinessDocumentTemplates;
  }
}

export function saveBusinessDocumentTemplates(templates: BusinessDocumentTemplate[]) {
  try {
    localStorage.setItem(templateStorageKey, JSON.stringify(templates));
  } catch {
    // ignore storage errors
  }
}

export function resetBusinessDocumentTemplates() {
  saveBusinessDocumentTemplates(defaultBusinessDocumentTemplates);
}
