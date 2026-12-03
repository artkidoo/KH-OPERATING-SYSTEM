// KeedoHub Business Documents Suite
// Finished, branded business documents produced by KeedoHub Studio with editable business fields.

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
  label: string;
  category: "Company" | "Sales" | "Finance" | "Presentations" | "Press" | "Marketing" | "Legal";
  fields: DocField[];
  body: (d: Record<string, string>) => string;
}

export const DOC_TEMPLATES: DocTemplate[] = [
  // 1. Company Profile
  {
    type: "company_profile",
    label: "Company Profile",
    category: "Company",
    fields: [
      { key: "companyName", label: "Company / Organization Name" },
      { key: "tagline", label: "Tagline / Value Proposition" },
      { key: "foundedYear", label: "Year Established & Headquarters" },
      { key: "mission", label: "Mission Statement", multiline: true },
      { key: "coreValues", label: "Core Values & Principles", multiline: true },
      { key: "capabilities", label: "Core Capabilities & Offerings", multiline: true },
      { key: "leadership", label: "Leadership Team & Key Personnel", multiline: true },
      { key: "contactInfo", label: "Official Contact & Web Details" },
    ],
    body: (d) =>
      `======================================================================\n` +
      `                       ${(d.companyName || "COMPANY NAME").toUpperCase()}\n` +
      `          ${d.tagline || "Global Creative & Enterprise Systems"}\n` +
      `======================================================================\n\n` +
      `ESTABLISHED: ${d.foundedYear || "2024 · Global Headquarters"}\n\n` +
      `1. EXECUTIVE SUMMARY & MISSION\n` +
      `----------------------------------------------------------------------\n` +
      `${d.mission || "Delivering uncompromising quality, creative leadership, and operational excellence across modern digital and physical markets."}\n\n` +
      `2. CORE VALUES\n` +
      `----------------------------------------------------------------------\n` +
      `${d.coreValues || "• Precision Craft: Mathematical rigor applied to every creative deliverable.\n• Radical Transparency: Direct communications and shared visibility.\n• Velocity with Purpose: Rapid iteration without sacrificing aesthetic integrity."}\n\n` +
      `3. CORE CAPABILITIES & SERVICES\n` +
      `----------------------------------------------------------------------\n` +
      `${d.capabilities || "• Brand Identity & Visual Systems\n• Executive Collateral & Business Documents\n• Digital Campaign & Motion Production\n• Turnkey Media & Presentation Kits"}\n\n` +
      `4. LEADERSHIP & TEAM\n` +
      `----------------------------------------------------------------------\n` +
      `${d.leadership || "Executive Managing Direction & Senior Creative Architects."}\n\n` +
      `5. CONTACT & CORPORATE REGISTRATION\n` +
      `----------------------------------------------------------------------\n` +
      `${d.contactInfo || "Email: contact@keedohub.com | Web: https://keedohub.com"}\n` +
      `Document produced & verified by KeedoHub Operating System.`,
  },

  // 2. Brand Proposal
  {
    type: "brand_proposal",
    label: "Brand Proposal",
    category: "Sales",
    fields: [
      { key: "fromName", label: "Agency / Issuer (KeedoHub Studio)" },
      { key: "clientName", label: "Client / Brand Organization" },
      { key: "subject", label: "Proposal Title / Objective" },
      { key: "amount", label: "Total Proposed Investment" },
      { key: "validUntil", label: "Valid Until Date" },
      { key: "creativeDirection", label: "Creative Direction & Thesis", multiline: true },
      { key: "deliverables", label: "Itemized Deliverables Suite", multiline: true },
      { key: "timeline", label: "Phased Rollout Timeline", multiline: true },
    ],
    body: (d) =>
      `KEEDOHUB CREATIVE STUDIO\n` +
      `MASTER BRAND PROPOSAL: ${d.subject || "Brand Identity & Creative Systems"}\n\n` +
      `Issued By: ${d.fromName || "KeedoHub Studio"}\n` +
      `Prepared For: ${d.clientName || "Brand Client"}\n` +
      `Valid Until: ${d.validUntil || "30 days from issuance"}\n` +
      `Total Investment: ${d.amount || "Agreed Commercial Fee"}\n\n` +
      `======================================================================\n` +
      `1. STRATEGIC CREATIVE DIRECTION\n` +
      `======================================================================\n` +
      `${d.creativeDirection || "Establishing an authoritative visual identity through deliberate typography, high-contrast palette, and unified digital collateral."}\n\n` +
      `2. DELIVERABLES BREAKDOWN\n` +
      `======================================================================\n` +
      `${d.deliverables || "• Primary, Secondary & Emblem Vector Marks\n• Typography Hierarchy & Color System Dossier\n• Social Media Launch Kit (1:1, 4:5, 9:16)\n• Executive Business Stationery (Letterhead, Invoice, Proposal)\n• Master Pitch Deck & Presentation Architecture"}\n\n` +
      `3. PRODUCTION TIMELINE & PHASES\n` +
      `======================================================================\n` +
      `${d.timeline || "Phase 1 (Week 1): Brand DNA Calibration & Archetype Definition\nPhase 2 (Week 2): Vector Identity & Typographic Layouts\nPhase 3 (Week 3): Collateral Engineering & Document Suite\nPhase 4 (Week 4): Final Quality Assurance & Asset Delivery"}\n\n` +
      `COMMERCIAL ACCEPTANCE:\n` +
      `Client Signature: _______________________ Date: ______________`,
  },

  // 3. Proposal (Standard / Creative)
  {
    type: "proposal",
    label: "Proposal",
    category: "Sales",
    fields: [
      { key: "fromName", label: "Agency / Studio (KeedoHub)" },
      { key: "clientName", label: "Brand / Client Organization" },
      { key: "subject", label: "Proposal Title / Objective" },
      { key: "amount", label: "Investment / Budget (e.g. $4,500)" },
      { key: "validUntil", label: "Valid Until Date" },
      {
        key: "deliverables",
        label: "Deliverables & Kits",
        multiline: true,
      },
      {
        key: "details",
        label: "Strategic Objectives & Scope",
        multiline: true,
      },
    ],
    body: (d) =>
      `KEEDOHUB CREATIVE PRODUCTION\n` +
      `PROJECT PROPOSAL: ${d.subject || "Creative Production Scope"}\n` +
      `Prepared By: ${d.fromName || "KeedoHub Studio"}\n` +
      `Prepared For: ${d.clientName || "Brand Client"}\n` +
      `Valid Until: ${d.validUntil || "30 days from issuance"}\n` +
      `Total Project Investment: ${d.amount || "TBD"}\n\n` +
      `==================================================\n` +
      `EXECUTIVE SUMMARY & STRATEGIC VISION:\n` +
      `${d.details || "Deliver world-class brand positioning and turnkey creative kits to empower market leadership."}\n\n` +
      `==================================================\n` +
      `SCOPE OF DELIVERABLES:\n` +
      `${d.deliverables || "Master Brand Assets, Social Content Kit, Presentation Deck, Corporate Stationery."}\n\n` +
      `==================================================\n` +
      `PRODUCTION TERMS:\n` +
      `Turnkey deliverables engineered and managed via KeedoHub Studio. 50% milestone on commencement, 50% on final delivery sign-off.`,
  },

  // 4. Quotation
  {
    type: "quotation",
    label: "Quotation",
    category: "Finance",
    fields: [
      { key: "fromName", label: "Agency / Issuer (KeedoHub Studio)" },
      { key: "clientName", label: "Client / Business Name" },
      { key: "subject", label: "Quotation Number / Ref (e.g. QUO-2026-001)" },
      { key: "amount", label: "Total Quoted Amount" },
      { key: "validUntil", label: "Quote Expiry Date" },
      {
        key: "details",
        label: "Itemized Services, Unit Rates & Quantities",
        multiline: true,
      },
      { key: "paymentTerms", label: "Payment Terms & Banking Instructions", multiline: true },
    ],
    body: (d) =>
      `KEEDOHUB STUDIO — OFFICIAL COMMERCIAL QUOTATION\n` +
      `Quote Reference: ${d.subject || "QUO-2026-001"}\n` +
      `Date Issued: ${new Date().toLocaleDateString()}\n` +
      `Valid Until: ${d.validUntil || "14 days from date of issue"}\n\n` +
      `ISSUED BY:\n${d.fromName || "KeedoHub Creative Operations"}\n\n` +
      `QUOTED TO:\n${d.clientName || "Client Organization"}\n\n` +
      `======================================================================\n` +
      `ITEMIZED SERVICES & COMMERCIAL SCHEDULE\n` +
      `======================================================================\n` +
      `${d.details || "1. Brand Identity System (Vectors, Guidelines, Color Tokens) — $1,800.00\n2. Corporate Stationery Suite (Letterhead, Invoice, Profile) — $600.00\n3. Social Media Launch Package (12 Multi-Format Assets) — $800.00\n4. Executive Master Deck Template (10 Slide Architecture) — $600.00"}\n\n` +
      `----------------------------------------------------------------------\n` +
      `TOTAL QUOTED AMOUNT: ${d.amount || "$3,800.00"}\n` +
      `----------------------------------------------------------------------\n\n` +
      `TERMS & CONDITIONS:\n` +
      `${d.paymentTerms || "• 50% retainer required upon acceptance to initiate production queue.\n• Balance due upon final deliverable handoff.\n• Quotation includes 2 rounds of creative revisions."}\n\n` +
      `Accepted By (Client Signature): ____________________ Date: ________`,
  },

  // Alias for backward compatibility
  {
    type: "quote",
    label: "Quote / Estimate",
    category: "Finance",
    fields: [
      { key: "fromName", label: "Agency / Issuer" },
      { key: "clientName", label: "Client / Artist Name" },
      { key: "subject", label: "Estimate Number / Ref" },
      { key: "amount", label: "Estimated Total" },
      { key: "validUntil", label: "Valid Until Date" },
      { key: "details", label: "Scope & Line Items", multiline: true },
    ],
    body: (d) =>
      `KEEDOHUB CREATIVE AGENCY\nESTIMATE / QUOTE: ${d.subject || "EST-2026"}\n` +
      `Issued By: ${d.fromName || "KeedoHub Studio"}\n` +
      `Prepared For: ${d.clientName || "Valued Client"}\n` +
      `Valid Until: ${d.validUntil || "14 days from issue"}\n` +
      `Estimated Amount: ${d.amount || "TBD"}\n\n` +
      `LINE ITEMS:\n${d.details || "Creative deliverables and production."}`,
  },

  // 5. Invoice
  {
    type: "invoice",
    label: "Invoice",
    category: "Finance",
    fields: [
      { key: "fromName", label: "Payee / Agency (KeedoHub)" },
      { key: "clientName", label: "Bill To (Client / Organization)" },
      { key: "subject", label: "Invoice Number (e.g. INV-2026-042)" },
      { key: "amount", label: "Total Balance Due" },
      { key: "paymentDetails", label: "Remittance / Wire / Banking Details" },
      {
        key: "details",
        label: "Itemized Deliverables & Milestone Billing",
        multiline: true,
      },
    ],
    body: (d) =>
      `======================================================================\n` +
      `                       COMMERCIAL TAX INVOICE\n` +
      `======================================================================\n\n` +
      `Invoice #: ${d.subject || "INV-2026-001"}\n` +
      `Issue Date: ${new Date().toLocaleDateString()}\n` +
      `Payment Status: PENDING REMITTANCE\n\n` +
      `FROM (Billed By):\n` +
      `${d.fromName || "KeedoHub Creative Group Ltd."}\n\n` +
      `BILL TO (Client):\n` +
      `${d.clientName || "Client Organization"}\n\n` +
      `======================================================================\n` +
      `DESCRIPTION OF DELIVERABLES / SERVICES\n` +
      `======================================================================\n` +
      `${d.details || "1. Studio Creative Production — Milestone Finalization\n2. Brand Assets & Vector Master Delivery\n3. High-Resolution Documentation & Digital Systems"}\n\n` +
      `----------------------------------------------------------------------\n` +
      `TOTAL AMOUNT DUE: ${d.amount || "$0.00"}\n` +
      `----------------------------------------------------------------------\n\n` +
      `PAYMENT INSTRUCTIONS:\n` +
      `${d.paymentDetails || "Stripe Wire Transfer / ACH Direct Deposit: Verified Business Account."}\n\n` +
      `Thank you for building with KeedoHub.`,
  },

  // 6. Letterhead
  {
    type: "letterhead",
    label: "Letterhead",
    category: "Company",
    fields: [
      { key: "fromName", label: "Company / Brand Name" },
      { key: "tagline", label: "Official Address & Registration Details" },
      { key: "recipient", label: "Addressee / Recipient Name & Title" },
      { key: "subject", label: "Letter Reference / Subject" },
      { key: "date", label: "Letter Date" },
      {
        key: "details",
        label: "Official Correspondence Content",
        multiline: true,
      },
      { key: "signatory", label: "Signatory Name & Title" },
    ],
    body: (d) =>
      `======================================================================\n` +
      `                       ${(d.fromName || "COMPANY NAME").toUpperCase()}\n` +
      `          ${d.tagline || "High Impact Design & Creative Operating System"}\n` +
      `======================================================================\n\n` +
      `Date: ${d.date || new Date().toLocaleDateString()}\n` +
      `Ref: ${d.subject || "Executive Statement"}\n\n` +
      `To: ${d.recipient || "Whom It May Concern"}\n\n` +
      `${d.details || "Please accept this official correspondence on behalf of the organization. KeedoHub maintains full operational fidelity across all brand representations."}\n\n` +
      `With regards,\n\n\n` +
      `___________________________________\n` +
      `${d.signatory || "Executive Managing Partner"}\n` +
      `${d.fromName || "Company Name"}`,
  },

  // 7. Capability Statement
  {
    type: "capability_statement",
    label: "Capability Statement",
    category: "Company",
    fields: [
      { key: "companyName", label: "Company Name" },
      { key: "coreCompetencies", label: "Core Competencies", multiline: true },
      { key: "pastPerformance", label: "Past Performance & Track Record", multiline: true },
      { key: "differentiators", label: "Key Differentiators & Advantages", multiline: true },
      { key: "companyData", label: "Corporate Data (Codes, DUNS, Reg)" },
      { key: "contactDetails", label: "Authorized Contact Information" },
    ],
    body: (d) =>
      `======================================================================\n` +
      `                    CAPABILITY STATEMENT\n` +
      `                   ${(d.companyName || "COMPANY NAME").toUpperCase()}\n` +
      `======================================================================\n\n` +
      `1. CORE COMPETENCIES\n` +
      `----------------------------------------------------------------------\n` +
      `${d.coreCompetencies || "• Brand Identity & Visual Architecture\n• Multi-Platform Digital Creative Rollout\n• Corporate Documentation & Investor Decks\n• Production Pipeline & Asset Governance"}\n\n` +
      `2. PAST PERFORMANCE\n` +
      `----------------------------------------------------------------------\n` +
      `${d.pastPerformance || "• Executed turnkey visual systems for 25+ fast-growth ventures.\n• Maintained 100% on-time delivery across all commercial milestones.\n• Awarded top-tier brand consistency ratings across digital channels."}\n\n` +
      `3. KEY DIFFERENTIATORS\n` +
      `----------------------------------------------------------------------\n` +
      `${d.differentiators || "• Direct integration with KeedoHub Studio Creative Operating System.\n• Centralized Brand DNA guarantees absolute typographic and aesthetic fidelity.\n• Zero customer design friction: turnkey, production-grade assets ready for deployment."}\n\n` +
      `4. COMPANY DATA & IDENTIFIERS\n` +
      `----------------------------------------------------------------------\n` +
      `${d.companyData || "Registration: Active Commercial Entity | Certified Creative Provider"}\n\n` +
      `5. CONTACT & LIAISON\n` +
      `----------------------------------------------------------------------\n` +
      `${d.contactDetails || "Executive Office · contact@keedohub.com"}`,
  },

  // 8. Business Presentation
  {
    type: "business_presentation",
    label: "Business Presentation",
    category: "Presentations",
    fields: [
      { key: "presenter", label: "Presenter / Company Name" },
      { key: "audience", label: "Target Audience / Stakeholders" },
      { key: "subject", label: "Presentation Title" },
      { key: "agenda", label: "Executive Agenda & Slide Topics", multiline: true },
      { key: "details", label: "Narrative Arc & Key Talking Points", multiline: true },
    ],
    body: (d) =>
      `BUSINESS PRESENTATION MASTER DOSSIER\n` +
      `Title: ${d.subject || "Executive Strategic Briefing"}\n` +
      `Presenter: ${d.presenter || "Corporate Leadership"}\n` +
      `Audience: ${d.audience || "Strategic Partners & Investors"}\n\n` +
      `======================================================================\n` +
      `EXECUTIVE AGENDA:\n` +
      `======================================================================\n` +
      `${d.agenda || "1. Executive Summary & Market Friction\n2. The Core Solution & Unique Edge\n3. Financial Unit Economics & Performance Metrics\n4. Operational Execution Roadmap\n5. Commercial Objectives & Next Steps"}\n\n` +
      `======================================================================\n` +
      `NARRATIVE OUTLINE & SLIDE SCRIPT:\n` +
      `======================================================================\n` +
      `${d.details || "Slide 1: Vision & Mission\nSlide 2: The Opportunity Window\nSlide 3: Business Architecture\nSlide 4: Competitive Moat\nSlide 5: Closing Summary & Discussion"}\n\n` +
      `Ready for presentation delivery or export to Google Slides / Keynote.`,
  },

  // 9. Company Presentation
  {
    type: "company_presentation",
    label: "Company Presentation",
    category: "Presentations",
    fields: [
      { key: "presenter", label: "Company Name" },
      { key: "subject", label: "Presentation Title" },
      { key: "slideNarrative", label: "Slide Narrative & Deck Architecture", multiline: true },
      { key: "details", label: "Company Highlights & Case Studies", multiline: true },
    ],
    body: (d) =>
      `COMPANY PRESENTATION DECK SPECIFICATION\n` +
      `Company: ${d.presenter || "Company Name"}\n` +
      `Title: ${d.subject || "Corporate Overview & Capabilities"}\n\n` +
      `======================================================================\n` +
      `SLIDE NARRATIVE ARCHITECTURE:\n` +
      `======================================================================\n` +
      `${d.slideNarrative || "Slide 1: Corporate Cover & Identity\nSlide 2: Who We Are & Heritage\nSlide 3: What We Build & Products\nSlide 4: Flagship Case Studies\nSlide 5: Global Partners & Testimonials\nSlide 6: Corporate Governance & Leadership\nSlide 7: Partnership Inquiry & Contact"}\n\n` +
      `======================================================================\n` +
      `KEY CASE STUDIES & METRICS:\n` +
      `======================================================================\n` +
      `${d.details || "Documented business impact, client satisfaction scores, and ongoing enterprise engagements."}`,
  },

  // Alias for presentation
  {
    type: "presentation",
    label: "Google Presentation / Pitch Deck",
    category: "Presentations",
    fields: [
      { key: "fromName", label: "Brand / Company Presenting" },
      { key: "clientName", label: "Target Audience / Investor / Partner" },
      { key: "subject", label: "Deck Title" },
      { key: "details", label: "Slide Outline & Narrative Deck Architecture", multiline: true },
    ],
    body: (d) =>
      `PRESENTATION & PITCH DECK MASTER OUTLINE\n` +
      `Deck Title: ${d.subject || "Executive Presentation Deck"}\n` +
      `Company: ${d.fromName || "Brand Company"}\n` +
      `Presented To: ${d.clientName || "Key Stakeholders & Partners"}\n\n` +
      `SLIDE BY SLIDE NARRATIVE ARCHITECTURE:\n` +
      `${d.details || "1. Cover & Brand Purpose\n2. The Core Problem\n3. Solution & Proposition\n4. Business Architecture\n5. Visual Differentiation\n6. The Commercial Ask"}`,
  },

  // 10. Media Kit
  {
    type: "media_kit",
    label: "Media Kit",
    category: "Press",
    fields: [
      { key: "brandName", label: "Brand / Creator Name" },
      { key: "overview", label: "Brand Editorial Overview", multiline: true },
      { key: "audienceDemographics", label: "Audience Demographics & Reach", multiline: true },
      { key: "reachMetrics", label: "Monthly Impressions & Engagement Stats" },
      { key: "partnershipTiers", label: "Collaboration Packages & Offerings", multiline: true },
      { key: "rateCard", label: "Standard Rate Card / Commercial Fees" },
      { key: "contactInfo", label: "Official PR / Media Contact" },
    ],
    body: (d) =>
      `======================================================================\n` +
      `                         OFFICIAL MEDIA KIT\n` +
      `                  ${(d.brandName || "BRAND NAME").toUpperCase()}\n` +
      `======================================================================\n\n` +
      `1. BRAND EDITORIAL OVERVIEW\n` +
      `----------------------------------------------------------------------\n` +
      `${d.overview || "Delivering culture-defining creative experiences and digital engagement to an influential global audience."}\n\n` +
      `2. AUDIENCE DEMOGRAPHICS & PROFILE\n` +
      `----------------------------------------------------------------------\n` +
      `${d.audienceDemographics || "• Age: 20-36 (68% Millennial & Gen-Z)\n• Geography: North America (42%), Western Europe (30%), Global (28%)\n• High Affinity: Design, Creative Tech, Audio Culture, Premium Lifestyle"}\n\n` +
      `3. REACH & ENGAGEMENT METRICS\n` +
      `----------------------------------------------------------------------\n` +
      `${d.reachMetrics || "250K+ Monthly Impressions | 5.4% Avg. Engagement Rate | 45K Active Community Members"}\n\n` +
      `4. COLLABORATION PACKAGES\n` +
      `----------------------------------------------------------------------\n` +
      `${d.partnershipTiers || "Tier 1: Dedicated Social Integration & Editorial Feature\nTier 2: Co-branded Multi-Format Content Rollout\nTier 3: Full Marquee Sponsorship & Broadcast Campaign"}\n\n` +
      `5. RATE CARD\n` +
      `----------------------------------------------------------------------\n` +
      `${d.rateCard || "Standard Feature: $1,200 | Integrated Campaign: $3,500 | Marquee: Inquire"}\n\n` +
      `PRESS INQUIRIES:\n${d.contactInfo || "press@keedohub.com"}`,
  },

  // 11. Press Kit
  {
    type: "press_kit",
    label: "Press Kit",
    category: "Press",
    fields: [
      { key: "brandName", label: "Brand / Artist Name" },
      { key: "headline", label: "Press Release Headline" },
      { key: "date", label: "Release Date / Dateline" },
      { key: "pressReleaseBody", label: "Official Press Release Statement", multiline: true },
      { key: "mediaAssetsLinks", label: "High-Res Assets & Photo Links" },
      { key: "mediaContact", label: "Press Liaison & Contact Details" },
    ],
    body: (d) =>
      `FOR IMMEDIATE RELEASE\n\n` +
      `${(d.headline || "BRAND ANNOUNCES FLAGSHIP LAUNCH AND EXPANSION").toUpperCase()}\n\n` +
      `Dateline: ${d.date || new Date().toLocaleDateString()}\n` +
      `Organization: ${d.brandName || "Brand Co."}\n\n` +
      `======================================================================\n` +
      `PRESS STATEMENT:\n` +
      `======================================================================\n` +
      `${d.pressReleaseBody || "Today marks a pivotal milestone as the organization unveils its next-generation creative systems, setting a new benchmark for industry leadership and customer experience."}\n\n` +
      `MEDIA ASSETS & BROADCAST ASSETS:\n` +
      `${d.mediaAssetsLinks || "Official logos, high-resolution photography, and executive bios available in the KeedoHub Asset Vault."}\n\n` +
      `MEDIA CONTACT:\n` +
      `${d.mediaContact || "Communications Department · press@keedohub.com"}\n` +
      `###`,
  },

  // 12. Marketing Documents
  {
    type: "marketing_documents",
    label: "Marketing Documents",
    category: "Marketing",
    fields: [
      { key: "campaignTitle", label: "Campaign / Rollout Title" },
      { key: "targetAudience", label: "Target Audience & Customer Persona" },
      { key: "keyMessaging", label: "Core Messaging & Value Proposition", multiline: true },
      { key: "channelPlan", label: "Multi-Channel Distribution Plan", multiline: true },
      { key: "kpis", label: "Key Performance Indicators (KPIs)", multiline: true },
    ],
    body: (d) =>
      `KEEDOHUB STUDIO — MARKETING STRATEGY & COLLATERAL DOSSIER\n` +
      `Campaign: ${d.campaignTitle || "Q4 Integrated Product Rollout"}\n` +
      `Target Audience: ${d.targetAudience || "High-Intent Early Adopters & Design-Conscious Professionals"}\n\n` +
      `1. CORE MESSAGING ARCHITECTURE\n` +
      `----------------------------------------------------------------------\n` +
      `${d.keyMessaging || "Authoritative, uncompromising quality delivered with modern velocity. KeedoHub removes operational friction."}\n\n` +
      `2. MULTI-CHANNEL DISTRIBUTION PLAN\n` +
      `----------------------------------------------------------------------\n` +
      `${d.channelPlan || "• 9:16 Vertical Video (TikTok & Reels Teasers)\n• 4:5 Editorial Carousels (Deep-dive breakdowns)\n• High-Impact Web & Social Banners\n• Targeted Executive Email Newsletter Announcements"}\n\n` +
      `3. PERFORMANCE TARGETS & MEASUREMENT\n` +
      `----------------------------------------------------------------------\n` +
      `${d.kpis || "• Target Impressions: 150,000+\n• Engagement Benchmark: > 4.5%\n• Direct Inquiries / Conversions: +30% Quarter-over-Quarter"}`,
  },

  // 13. Agreements
  {
    type: "agreements",
    label: "Agreements",
    category: "Legal",
    fields: [
      { key: "title", label: "Agreement Title (e.g. Master Services Agreement)" },
      { key: "parties", label: "Contracting Parties (First Party & Second Party)" },
      { key: "effectiveDate", label: "Effective Date" },
      { key: "scope", label: "Scope of Services & Deliverables", multiline: true },
      { key: "ipTerms", label: "Intellectual Property & Ownership Rights", multiline: true },
      { key: "confidentiality", label: "Confidentiality & Non-Disclosure Terms", multiline: true },
      { key: "signatures", label: "Authorized Signatories" },
    ],
    body: (d) =>
      `======================================================================\n` +
      `                 ${(d.title || "MASTER SERVICES AGREEMENT").toUpperCase()}\n` +
      `======================================================================\n\n` +
      `Effective Date: ${d.effectiveDate || new Date().toLocaleDateString()}\n\n` +
      `PARTIES:\n` +
      `${d.parties || "Between KeedoHub Creative Group Ltd. ('Provider') and Client Organization ('Client')."}\n\n` +
      `1. SCOPE OF ENGAGEMENT\n` +
      `----------------------------------------------------------------------\n` +
      `${d.scope || "Provider agrees to engineer and deliver creative production deliverables as defined in the associated Statement of Work (SOW)."}\n\n` +
      `2. INTELLECTUAL PROPERTY RIGHTS\n` +
      `----------------------------------------------------------------------\n` +
      `${d.ipTerms || "Upon full receipt of agreed commercial fees, all right, title, and interest in and to final delivered artwork, vectors, and documents shall transfer exclusively to Client for commercial use."}\n\n` +
      `3. CONFIDENTIALITY\n` +
      `----------------------------------------------------------------------\n` +
      `${d.confidentiality || "Both parties agree to hold in strict confidence all proprietary technical, business, and creative materials exchanged during the engagement."}\n\n` +
      `4. EXECUTION & SIGNATURES\n` +
      `----------------------------------------------------------------------\n` +
      `${d.signatures || "Provider Signature: __________________  Client Signature: __________________"}`,
  },

  // Alias contract
  {
    type: "contract",
    label: "Contract / Agreement",
    category: "Legal",
    fields: [
      { key: "fromName", label: "First Party (Agency)" },
      { key: "clientName", label: "Second Party (Client)" },
      { key: "subject", label: "Agreement Scope / Title" },
      { key: "amount", label: "Total Consideration / Fee" },
      { key: "details", label: "Key Clauses, Rights & Term", multiline: true },
    ],
    body: (d) =>
      `CREATIVE SERVICES AGREEMENT\n` +
      `Scope: ${d.subject || "Creative Production"}\n` +
      `Between: ${d.fromName || "KeedoHub Studio"} ("Agency")\n` +
      `And: ${d.clientName || "Client"} ("Client")\n` +
      `Fee: ${d.amount || "Agreed fee schedule"}\n\n` +
      `TERMS:\n${d.details || "Delivery sign-offs, IP transfer, and confidentiality."}`,
  },

  // Social Kit
  {
    type: "social_kit",
    label: "Social Media Kit & Content Spec",
    category: "Marketing",
    fields: [
      { key: "fromName", label: "Brand Name" },
      { key: "subject", label: "Social Campaign / Kit Name" },
      { key: "contentPillars", label: "Core Content Pillars" },
      { key: "palette", label: "Primary Palette & Color Tokens" },
      { key: "details", label: "Asset Dimensions, Cadence & Template Specs", multiline: true },
    ],
    body: (d) =>
      `KEEDOHUB STUDIO — SOCIAL MEDIA DESIGN KIT SPECIFICATION\n` +
      `Brand: ${d.fromName || "Brand Name"}\n` +
      `Campaign: ${d.subject || "Master Brand Rollout"}\n` +
      `Pillars: ${d.contentPillars || "Design, Innovation, Culture"}\n` +
      `Color Calibration: ${d.palette || "Obsidian (#09090B), Brand Primary, Chalk White"}\n\n` +
      `SPECS & CADENCE:\n${d.details || "1:1 Feed Assets, 9:16 Vertical Motion, 4:5 Editorial Carousels."}`,
  },

  // Brand Guidelines
  {
    type: "guidelines",
    label: "Brand Guidelines",
    category: "Company",
    fields: [
      { key: "fromName", label: "Brand Name" },
      { key: "subject", label: "Brand Purpose / Motto" },
      { key: "palette", label: "Primary Palette Codes" },
      { key: "typography", label: "Typography Rules" },
      { key: "details", label: "Logo Rules & Tone of Voice", multiline: true },
    ],
    body: (d) =>
      `BRAND IDENTITY GUIDELINES: ${d.fromName || "Brand System"}\n` +
      `Core Motto: ${d.subject || "Excellence in Craft"}\n` +
      `Color Codes: ${d.palette || "Obsidian (#09090B), Signal Red (#EF4444), Chalk (#F4F4F5)"}\n` +
      `Typography: ${d.typography || "Space Grotesk (Headings) + Plus Jakarta Sans (Body)"}\n\n` +
      `USAGE & TONE RULES:\n` +
      `${d.details || "Maintain generous negative space. Do not alter logo aspect ratios. Maintain high contrast."}`,
  },

  // Release Schedule
  {
    type: "schedule",
    label: "Release Schedule",
    category: "Press",
    fields: [
      { key: "fromName", label: "Artist / Brand Name" },
      { key: "subject", label: "Release Title" },
      { key: "targetDate", label: "Drop Date" },
      { key: "details", label: "Rollout Milestones (T-minus countdown)", multiline: true },
    ],
    body: (d) =>
      `OFFICIAL ROLLOUT SCHEDULE: ${d.subject || "Project Drop"}\n` +
      `Artist / Brand: ${d.fromName || "Artist"}\n` +
      `Drop Date: ${d.targetDate || "TBD"}\n\n` +
      `MILESTONE TIMELINE:\n` +
      `${d.details || "Chronological roadmap for digital asset release."}`,
  },

  // EPK
  {
    type: "epk",
    label: "EPK / One-Sheet",
    category: "Press",
    fields: [
      { key: "fromName", label: "Artist / Project Name" },
      { key: "subject", label: "Headline / Pitch Angle" },
      { key: "genre", label: "Genre & Sound Classification" },
      { key: "streamingStats", label: "Key Stats / Achievements" },
      { key: "details", label: "Artist Bio & Press Quote", multiline: true },
    ],
    body: (d) =>
      `ELECTRONIC PRESS KIT (EPK) ONE-SHEET\n` +
      `Subject: ${d.fromName || "Artist Name"}\n` +
      `Pitch Angle: ${d.subject || "Breakout Sound of 2026"}\n` +
      `Sound: ${d.genre || "Afro-Fusion / Soul"}\n` +
      `Traction: ${d.streamingStats || "1M+ Global Streams, Featured on Major Playlists"}\n\n` +
      `PRESS BIO & NOTABLE COVERAGE:\n` +
      `${d.details || "Editorial biography and quotes."}\n\n` +
      `Booking & Press Contact: press@keedohub.com`,
  },
];

export function templateFor(t: string): DocTemplate {
  return DOC_TEMPLATES.find((d) => d.type === t) ?? DOC_TEMPLATES[0];
}
