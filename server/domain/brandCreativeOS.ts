import crypto from "node:crypto";
import type {
  AssetRecord,
  BrandCoreRecord,
  BrandDNARecord,
  CreativeMemoryItemRecord,
  CreativeRequestRecord,
  MilestoneRecord,
  ProductServiceRecord,
  ProductionJobRecord,
  WorkspaceRecord,
} from "../db.js";
import { validateReleaseDateInput } from "./artistReleaseOS.js";

export type CanonicalBrandIndustry =
  | "restaurant_hospitality"
  | "fashion_retail"
  | "beauty_wellness"
  | "real_estate"
  | "professional_services"
  | "technology_saas"
  | "education_coaching"
  | "events_entertainment"
  | "automotive"
  | "creator_media"
  | "general_business";

export type BrandOpportunityStatus =
  | "suggested_opportunity"
  | "planned"
  | "deferred"
  | "dismissed"
  | "requested"
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "delivered";

export type BrandOpportunityDecisionAction = "pursue" | "plan" | "defer" | "dismiss" | "restore";

export type BrandMomentCategory =
  | "anniversary"
  | "product_launch"
  | "menu_collection"
  | "seasonal"
  | "holiday"
  | "promotion"
  | "event"
  | "customer_appreciation"
  | "recurring"
  | "business_milestone";

export type BrandMomentStatus = "pending" | "in-progress" | "achieved" | "postponed" | "cancelled";

export interface BrandIndustryDefinition {
  id: CanonicalBrandIndustry;
  label: string;
  shortLabel: string;
  description: string;
  typicalSubIndustries: string[];
  priorityKitIds: string[];
  recommendedServices: string[];
  typicalMoments: {
    title: string;
    category: BrandMomentCategory;
    recurrence: "one_time" | "monthly" | "quarterly" | "seasonal" | "annual";
    rationale: string;
  }[];
  opportunityTemplates: {
    key: string;
    title: string;
    category: string;
    serviceId: string;
    serviceName: string;
    requestType: string;
    assignedStudio: string;
    format: string;
    rationale: string;
    briefHint: string;
    recommendedPlatforms: string[];
    proRecommended?: boolean;
  }[];
}

export interface SanitizedProductionJob
  extends Omit<ProductionJobRecord, "internalNotes" | "assignedAdminId" | "intelligenceSnapshot" | "qcReviews" | "blockedBy"> {
  internalNotes?: never;
  assignedAdminId?: never;
  intelligenceSnapshot?: never;
  qcReviews?: never;
  blockedBy?: never;
}

export function sanitizeJobForClient(job: ProductionJobRecord): SanitizedProductionJob {
  const copy: any = { ...job };
  delete copy.internalNotes;
  delete copy.assignedAdminId;
  delete copy.intelligenceSnapshot;
  delete copy.qcReviews;
  delete copy.blockedBy;
  if (copy.adminApproval && typeof copy.adminApproval === "object") {
    copy.adminApproval = {
      approvedAt: copy.adminApproval.approvedAt,
      approvedByName: copy.adminApproval.approvedByName,
    };
  }
  if (copy.creativeDirection && typeof copy.creativeDirection === "object") {
    const dirCopy = { ...copy.creativeDirection };
    delete dirCopy.selectedBy;
    copy.creativeDirection = dirCopy;
  }
  if (Array.isArray(copy.assignmentHistory)) {
    copy.assignmentHistory = copy.assignmentHistory.map((entry: any) => ({
      studio: entry.studio,
      producer: entry.producer,
      assignedAt: entry.assignedAt,
    }));
  }
  if (Array.isArray(copy.history)) {
    copy.history = copy.history.filter((h: any) => h.visibility !== "internal");
  }
  if (Array.isArray(copy.deliverables)) {
    copy.deliverables = copy.deliverables
      .filter((d: any) => d.status !== "internal" && d.status !== "internal_review")
      .map((d: any) => ({
        ...d,
        versions: Array.isArray(d.versions)
          ? d.versions
              .filter((v: any) => v.status !== "internal" && v.status !== "internal_review")
              .map((v: any) => ({
                ...v,
                comments: Array.isArray(v.comments)
                  ? v.comments.filter((c: any) => c.authorRole !== "internal")
                  : [],
              }))
          : [],
      }));
  }
  return copy as SanitizedProductionJob;
}

export const MOMENT_CATEGORIES: BrandMomentCategory[] = [
  "anniversary",
  "product_launch",
  "menu_collection",
  "seasonal",
  "holiday",
  "promotion",
  "event",
  "customer_appreciation",
  "recurring",
  "business_milestone",
];

export const BRAND_INDUSTRIES: BrandIndustryDefinition[] = [
  {
    id: "restaurant_hospitality",
    label: "Restaurant & Hospitality",
    shortLabel: "Hospitality",
    description: "Dining concepts, cafes, hotels, bakeries, catering, and food & beverage brands.",
    typicalSubIndustries: ["Fine Dining", "Fast Casual", "Cafe & Bakery", "Boutique Hotel", "Catering & Events"],
    priorityKitIds: ["brand-foundation-kit", "marketing-kit", "social-media-kit", "business-essentials-kit"],
    recommendedServices: ["menu_design", "promotional_graphics", "social_content_pack", "brand_identity"],
    typicalMoments: [
      { title: "Seasonal Menu Refresh", category: "menu_collection", recurrence: "seasonal", rationale: "Keeps dine-in, QR, and delivery menus aligned with fresh seasonal dishes." },
      { title: "Local Holiday & Weekend Dining Push", category: "holiday", recurrence: "quarterly", rationale: "Drives bookings and festive group dining reservations." },
    ],
    opportunityTemplates: [
      {
        key: "hospitality-seasonal-menu",
        title: "Seasonal Menu & Table Tent Visual Suite",
        category: "Menu & In-Venue Collateral",
        serviceId: "print_design",
        serviceName: "Menu & In-Venue Print Suite",
        requestType: "menu_design",
        assignedStudio: "brand_asset",
        format: "Print Menu PDF + QR Mobile Menu + Table Displays",
        rationale: "Showcases signature dishes with high-contrast typography and appetizing visual hierarchy.",
        briefHint: "Include seasonal dish highlights, pricing tiers, dietary markers, and venue atmosphere.",
        recommendedPlatforms: ["In-Venue", "Instagram", "Google Business"],
      },
      {
        key: "hospitality-food-promo",
        title: "Chef Special & Weekend Dining Reel Pack",
        category: "Promotional & Social",
        serviceId: "social_media",
        serviceName: "Dining Promo & Story Pack",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "4× Feed Graphics + 4× Story Booking Prompts",
        rationale: "Converts local social discovery into table bookings and takeaway orders.",
        briefHint: "Specify booking link, hours, featured dishes, and neighborhood hook.",
        recommendedPlatforms: ["Instagram", "TikTok", "Google Business"],
      },
    ],
  },
  {
    id: "fashion_retail",
    label: "Fashion, Apparel & Retail",
    shortLabel: "Fashion & Retail",
    description: "Clothing labels, streetwear, footwear, accessories, and consumer retail storefronts.",
    typicalSubIndustries: ["Streetwear", "Luxury / Contemporary", "Footwear & Accessories", "E-Commerce Retail"],
    priorityKitIds: ["social-media-kit", "marketing-kit", "brand-foundation-kit", "digital-brand-kit"],
    recommendedServices: ["lookbook_design", "social_content_pack", "marketing_materials", "brand_identity"],
    typicalMoments: [
      { title: "Collection Drop / Lookbook Launch", category: "menu_collection", recurrence: "seasonal", rationale: "Anchors editorial storytelling, pre-orders, and drop countdowns." },
      { title: "End-of-Season Sale & Archive Edit", category: "promotion", recurrence: "seasonal", rationale: "Moves remaining stock cleanly without diluting brand positioning." },
    ],
    opportunityTemplates: [
      {
        key: "fashion-collection-lookbook",
        title: "Capsule Collection Lookbook & Campaign Key Visuals",
        category: "Collection Rollout",
        serviceId: "brand_identity",
        serviceName: "Collection Lookbook & Visual Direction",
        requestType: "lookbook_design",
        assignedStudio: "artwork",
        format: "Digital Lookbook PDF + Hero Storefront Banners",
        rationale: "Unifies editorial storytelling and garment details before launch day.",
        briefHint: "Share garment theme, fabric story, drop date, and key hero silhouettes.",
        recommendedPlatforms: ["Instagram", "TikTok", "Website"],
      },
      {
        key: "fashion-drop-countdown",
        title: "Drop Countdown & Stockist Carousel Kit",
        category: "Social Launch",
        serviceId: "social_media",
        serviceName: "Collection Drop Social Kit",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "4:5 Editorial Carousels + 9:16 Drop Countdown Stories",
        rationale: "Builds pre-drop demand and showcases styling details across mobile feeds.",
        briefHint: "Include drop timestamp, sizing details, and key colorway focus.",
        recommendedPlatforms: ["Instagram", "TikTok", "Pinterest"],
      },
    ],
  },
  {
    id: "beauty_wellness",
    label: "Beauty, Skincare & Wellness",
    shortLabel: "Beauty & Wellness",
    description: "Skincare lines, cosmetics, spas, clinics, salons, fitness studios, and holistic care.",
    typicalSubIndustries: ["Skincare & Cosmetics", "Salon & Spa", "Fitness & Studio", "Wellness Supplements"],
    priorityKitIds: ["brand-foundation-kit", "social-media-kit", "marketing-kit", "digital-brand-kit"],
    recommendedServices: ["packaging_visuals", "social_content_pack", "marketing_materials", "brand_identity"],
    typicalMoments: [
      { title: "New Formula / Treatment Launch", category: "product_launch", recurrence: "quarterly", rationale: "Educates buyers on ingredients, ritual steps, and booking/buying paths." },
      { title: "Self-Care Seasonal Gift Edit", category: "seasonal", recurrence: "annual", rationale: "Captures gifting demand with curated bundle creative." },
    ],
    opportunityTemplates: [
      {
        key: "beauty-ritual-education",
        title: "Product Ritual & Ingredient Carousel Suite",
        category: "Product Education",
        serviceId: "social_media",
        serviceName: "Beauty & Skincare Carousel Kit",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "5× 4:5 Ingredient/Ritual Carousels + Story Cards",
        rationale: "Builds buyer trust through clean typography and visual clarity around outcomes.",
        briefHint: "Include active ingredients, routine order, skin/hair benefits, and claims to avoid.",
        recommendedPlatforms: ["Instagram", "TikTok", "YouTube"],
      },
      {
        key: "beauty-packaging-promo",
        title: "Treatment Guide & Hero Product Banner Suite",
        category: "Storefront & Studio Collateral",
        serviceId: "print_design",
        serviceName: "Treatment Menu & Product Showcase",
        requestType: "marketing_materials",
        assignedStudio: "brand_asset",
        format: "Digital Treatment Guide PDF + Web Hero Banners",
        rationale: "Elevates first impressions across e-commerce product pages and reception desks.",
        briefHint: "Include signature products/treatments, booking CTA, and packaging palette.",
        recommendedPlatforms: ["Website", "Instagram", "In-Studio"],
      },
    ],
  },
  {
    id: "real_estate",
    label: "Real Estate & Property",
    shortLabel: "Real Estate",
    description: "Brokerages, property developers, architectural groups, short-let portfolios, and agencies.",
    typicalSubIndustries: ["Luxury Brokerage", "Commercial Development", "Residential Projects", "Hospitality Properties"],
    priorityKitIds: ["presentation-kit", "business-essentials-kit", "marketing-kit", "brand-foundation-kit"],
    recommendedServices: ["property_brochure", "presentation", "business_documents", "marketing_materials"],
    typicalMoments: [
      { title: "Flagship Property / Development Unveiling", category: "product_launch", recurrence: "quarterly", rationale: "Equips investors and buyers with authoritative architectural brochures and decks." },
      { title: "Open House & Investor Briefing", category: "event", recurrence: "monthly", rationale: "Drives qualified viewing registrations and partner referrals." },
    ],
    opportunityTemplates: [
      {
        key: "realestate-property-brochure",
        title: "Property Showcase Brochure & Floorplan Dossier",
        category: "Listing & Investor Collateral",
        serviceId: "document",
        serviceName: "Architectural Listing Brochure",
        requestType: "presentation",
        assignedStudio: "document",
        format: "Interactive Buyer PDF + Print-Ready Brochure",
        rationale: "Presents floorplans, neighborhood positioning, and specifications with institutional polish.",
        briefHint: "Include property highlights, specs, neighborhood amenities, and viewing contact.",
        recommendedPlatforms: ["Direct Sales", "Email", "LinkedIn"],
      },
      {
        key: "realestate-listing-social",
        title: "Listing Launch Social & Virtual Tour Graphics",
        category: "Property Promotion",
        serviceId: "social_media",
        serviceName: "Listing Spotlight Visual Pack",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "Carousel Walkthrough + Vertical Open House Invites",
        rationale: "Accelerates qualified buyer enquiries across Instagram, LinkedIn, and WhatsApp.",
        briefHint: "Note neighborhood, key architectural features, and enquiry CTA.",
        recommendedPlatforms: ["Instagram", "LinkedIn", "WhatsApp Business"],
      },
    ],
  },
  {
    id: "professional_services",
    label: "Professional Services & Consulting",
    shortLabel: "Professional Services",
    description: "Advisory firms, agencies, legal/financial practices, architecture, and B2B specialists.",
    typicalSubIndustries: ["Management Consulting", "Creative / Marketing Agency", "Legal & Financial", "B2B Advisory"],
    priorityKitIds: ["business-essentials-kit", "presentation-kit", "brand-foundation-kit", "digital-brand-kit"],
    recommendedServices: ["presentation", "business_documents", "brand_identity", "social_content_pack"],
    typicalMoments: [
      { title: "Quarterly Capability & Case Study Refresh", category: "business_milestone", recurrence: "quarterly", rationale: "Keeps proposals, credentials decks, and LinkedIn proof up to date." },
      { title: "Client Appreciation & Annual Briefing", category: "customer_appreciation", recurrence: "annual", rationale: "Strengthens retainer renewals and executive referrals." },
    ],
    opportunityTemplates: [
      {
        key: "proserv-capability-deck",
        title: "Credentials & Enterprise Proposal Deck System",
        category: "Sales & Proposals",
        serviceId: "document",
        serviceName: "Company Credentials & Proposal Deck",
        requestType: "presentation",
        assignedStudio: "document",
        format: "16:9 Executive Pitch Deck + Branded Proposal Template",
        rationale: "Gives partners a cohesive, trustworthy format for high-value client pitches.",
        briefHint: "Include core practice areas, engagement process, and case proof highlights.",
        recommendedPlatforms: ["Direct Sales", "LinkedIn", "Email"],
      },
      {
        key: "proserv-thought-leadership",
        title: "LinkedIn Authority & Case Study Carousel Kit",
        category: "B2B Visibility",
        serviceId: "social_media",
        serviceName: "Executive LinkedIn Visual Pack",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "6× LinkedIn Document Carousels + Header Graphics",
        rationale: "Turns specialist insights into recognizable visual frameworks for decision-makers.",
        briefHint: "Share 3 client problems you solve and your preferred executive tone.",
        recommendedPlatforms: ["LinkedIn", "X / Twitter", "Website"],
      },
    ],
  },
  {
    id: "technology_saas",
    label: "Technology, SaaS & Startups",
    shortLabel: "Technology & SaaS",
    description: "Software platforms, developer tools, fintech, AI products, and digital startups.",
    typicalSubIndustries: ["B2B SaaS", "Consumer App", "Fintech", "AI / Developer Tools"],
    priorityKitIds: ["presentation-kit", "digital-brand-kit", "marketing-kit", "brand-foundation-kit"],
    recommendedServices: ["presentation", "motion_animation", "marketing_materials", "brand_identity"],
    typicalMoments: [
      { title: "Product Release / Major Feature Launch", category: "product_launch", recurrence: "quarterly", rationale: "Coordinates changelog visuals, UI hero graphics, and launch social posts." },
      { title: "Investor Update / Fundraising Window", category: "business_milestone", recurrence: "annual", rationale: "Aligns investor deck narrative and visual metrics templates." },
    ],
    opportunityTemplates: [
      {
        key: "saas-launch-visuals",
        title: "Feature Launch Hero Graphics & UI Frame Kit",
        category: "Product Marketing",
        serviceId: "marketing_materials",
        serviceName: "Product Launch Visual System",
        requestType: "marketing_materials",
        assignedStudio: "artwork",
        format: "Web Hero Frames + Changelog Cards + Launch Social Pack",
        rationale: "Explains product workflows clearly without cluttered screenshots.",
        briefHint: "Specify core feature benefit, target user workflow, and dark/light UI preference.",
        recommendedPlatforms: ["Website", "LinkedIn", "X / Twitter"],
      },
      {
        key: "saas-investor-pitch",
        title: "Series / Seed Narrative Pitch Deck",
        category: "Investor & Enterprise",
        serviceId: "document",
        serviceName: "Startup Pitch & Product Overview Deck",
        requestType: "presentation",
        assignedStudio: "document",
        format: "16:9 Investor Deck + One-Pager Summary PDF",
        rationale: "Structures problem, product architecture, and market positioning cleanly.",
        briefHint: "Provide traction stage, buyer ICP, and key product differentiators.",
        recommendedPlatforms: ["Investor Meetings", "Website", "LinkedIn"],
        proRecommended: true,
      },
    ],
  },
  {
    id: "education_coaching",
    label: "Education, Coaching & Communities",
    shortLabel: "Education & Coaching",
    description: "Academies, cohort courses, executive coaches, training institutes, and paid communities.",
    typicalSubIndustries: ["Cohort Academy", "Executive Coaching", "Skill Bootcamp", "Membership Community"],
    priorityKitIds: ["marketing-kit", "presentation-kit", "social-media-kit", "brand-foundation-kit"],
    recommendedServices: ["presentation", "social_content_pack", "marketing_materials", "business_documents"],
    typicalMoments: [
      { title: "Cohort Enrollment Window", category: "promotion", recurrence: "quarterly", rationale: "Powers enrollment countdowns, syllabus cards, and student proof." },
      { title: "Workshop / Webinar Masterclass", category: "event", recurrence: "monthly", rationale: "Captures registrations with cohesive event promotional graphics." },
    ],
    opportunityTemplates: [
      {
        key: "edu-enrollment-kit",
        title: "Cohort Enrollment & Syllabus Promo Suite",
        category: "Enrollment Marketing",
        serviceId: "social_media",
        serviceName: "Cohort Enrollment Visual Pack",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "Curriculum Carousels + Registration Banners + Story Reminders",
        rationale: "Makes curriculum outcomes tangible and credible to prospective students.",
        briefHint: "Include cohort start date, target learner level, and 3 concrete learning outcomes.",
        recommendedPlatforms: ["Instagram", "LinkedIn", "YouTube"],
      },
      {
        key: "edu-workbook-slides",
        title: "Workshop Slide System & Student Workbook Template",
        category: "Curriculum Collateral",
        serviceId: "document",
        serviceName: "Program Deck & Workbook Design",
        requestType: "presentation",
        assignedStudio: "document",
        format: "Branded Keynote/Slide Deck + Fillable PDF Workbook",
        rationale: "Creates a cohesive learning experience across live sessions and downloads.",
        briefHint: "Specify module structure and visual tone (academic, modern studio, executive).",
        recommendedPlatforms: ["Live Workshops", "Community Portal"],
      },
    ],
  },
  {
    id: "events_entertainment",
    label: "Events, Conferences & Entertainment",
    shortLabel: "Events & Entertainment",
    description: "Live events, festivals, conferences, experiential pop-ups, venues, and cultural brands.",
    typicalSubIndustries: ["Conferences & Summits", "Festivals & Nightlife", "Experiential Pop-Ups", "Event Production"],
    priorityKitIds: ["marketing-kit", "social-media-kit", "digital-brand-kit", "brand-foundation-kit"],
    recommendedServices: ["marketing_materials", "motion_animation", "social_content_pack", "presentation"],
    typicalMoments: [
      { title: "Early-Bird Ticket Announcement", category: "event", recurrence: "quarterly", rationale: "Establishes visual hype and speaker/lineup announcements." },
      { title: "Sponsor Prospectus & Partner Pitch", category: "promotion", recurrence: "quarterly", rationale: "Helps close brand sponsors with a sharp sponsorship deck." },
    ],
    opportunityTemplates: [
      {
        key: "events-key-visual",
        title: "Event Key Visual, Lineup & Flyer Suite",
        category: "Event Identity",
        serviceId: "marketing_materials",
        serviceName: "Event Key Visual & Lineup Pack",
        requestType: "marketing_materials",
        assignedStudio: "artwork",
        format: "Hero Event Poster + Lineup Frames + Ticket Announcement Cuts",
        rationale: "Sets a memorable visual signature across ticketing pages, social feeds, and venue screens.",
        briefHint: "Include event date, venue city, headliners/speakers, and ticket link.",
        recommendedPlatforms: ["Instagram", "TikTok", "Event Ticketing"],
      },
      {
        key: "events-sponsor-deck",
        title: "Sponsorship Prospectus & Partner Deck",
        category: "Partnerships",
        serviceId: "document",
        serviceName: "Sponsor Prospectus Deck",
        requestType: "presentation",
        assignedStudio: "document",
        format: "16:9 Sponsor Deck + Tier Comparison Sheet",
        rationale: "Presents audience profile and activation tiers persuasively to sponsors.",
        briefHint: "Provide expected attendance, audience demographics, and sponsorship packages.",
        recommendedPlatforms: ["Direct Outreach", "Email", "LinkedIn"],
      },
    ],
  },
  {
    id: "automotive",
    label: "Automotive & Mobility",
    shortLabel: "Automotive",
    description: "Dealerships, custom garages, detailing studios, EV mobility, and fleet brands.",
    typicalSubIndustries: ["Luxury Dealership", "Detailing & Customization", "Mobility / Fleet", "Parts & Performance"],
    priorityKitIds: ["digital-brand-kit", "marketing-kit", "social-media-kit", "business-essentials-kit"],
    recommendedServices: ["marketing_materials", "social_content_pack", "business_documents", "brand_identity"],
    typicalMoments: [
      { title: "New Inventory Showcase & Showroom Spotlight", category: "product_launch", recurrence: "monthly", rationale: "Turns fresh arrivals into high-trust enquiry cards and reels." },
      { title: "Seasonal Service / Inspection Offer", category: "promotion", recurrence: "seasonal", rationale: "Drives workshop bookings and repeat owner retention." },
    ],
    opportunityTemplates: [
      {
        key: "auto-showroom-cards",
        title: "Inventory Spotlight & Spec Card Social Pack",
        category: "Showroom Promotion",
        serviceId: "social_media",
        serviceName: "Vehicle Inventory Social Kit",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "Spec Comparison Carousels + Reel Thumbnail Frames",
        rationale: "Helps buyers compare trims, mileage, and financing readiness quickly.",
        briefHint: "Include featured vehicle category, WhatsApp/booking CTA, and showroom city.",
        recommendedPlatforms: ["Instagram", "WhatsApp Business", "TikTok"],
      },
      {
        key: "auto-dealer-dossier",
        title: "Dealership Profile & Corporate Fleet Proposal",
        category: "Sales Collateral",
        serviceId: "document",
        serviceName: "Fleet & Buyer Dossier",
        requestType: "business_documents",
        assignedStudio: "document",
        format: "Company Profile PDF + Branded Quotation Sheet",
        rationale: "Builds buyer and fleet-manager trust on high-ticket enquiries.",
        briefHint: "Specify showroom warranties, inspection standards, and contact desk.",
        recommendedPlatforms: ["Direct Sales", "WhatsApp Business", "Email"],
      },
    ],
  },
  {
    id: "creator_media",
    label: "Creator Brand, Media & Publishing",
    shortLabel: "Creator & Media",
    description: "Independent media outlets, podcasts, personal creator brands, production houses, and studios.",
    typicalSubIndustries: ["Podcast / Video Network", "Personal Creator Brand", "Editorial Publication", "Production House"],
    priorityKitIds: ["social-media-kit", "presentation-kit", "brand-foundation-kit", "digital-brand-kit"],
    recommendedServices: ["social_content_pack", "presentation", "motion_animation", "brand_identity"],
    typicalMoments: [
      { title: "New Season / Series Premiere", category: "product_launch", recurrence: "quarterly", rationale: "Packages show art, episode templates, and sponsor media kit." },
      { title: "Brand Partnership & Media Kit Update", category: "business_milestone", recurrence: "quarterly", rationale: "Keeps sponsor deliverables and format specs sharp for brand deals." },
    ],
    opportunityTemplates: [
      {
        key: "media-sponsor-kit",
        title: "Creator Media Kit & Sponsorship Rate Card",
        category: "Partnerships",
        serviceId: "document",
        serviceName: "Media Kit & Brand Deal Deck",
        requestType: "presentation",
        assignedStudio: "document",
        format: "Interactive Media Kit PDF + Sponsor One-Sheet",
        rationale: "Positions your audience, show formats, and integration packages professionally.",
        briefHint: "Include show focus, primary channels, audience profile, and past partnership types.",
        recommendedPlatforms: ["Email", "LinkedIn", "Website"],
      },
      {
        key: "media-episode-system",
        title: "Show Artwork, Thumbnail & Clip Frame System",
        category: "Channel Packaging",
        serviceId: "social_media",
        serviceName: "Series Visual & Thumbnail Pack",
        requestType: "social_content_pack",
        assignedStudio: "artwork",
        format: "YouTube Thumbnail Templates + Vertical Quote/Clip Frames",
        rationale: "Gives every episode instant recognition across feeds and feeds higher click-through.",
        briefHint: "Specify show title, host framing style, and accent color rules.",
        recommendedPlatforms: ["YouTube", "Instagram", "TikTok"],
      },
    ],
  },
  {
    id: "general_business",
    label: "General Business & Commercial",
    shortLabel: "Business",
    description: "Growing commercial businesses seeking cohesive identity, collateral, and creative operations.",
    typicalSubIndustries: ["Local Services", "B2B Trade", "Consumer Goods", "Multi-Service Brand"],
    priorityKitIds: ["brand-foundation-kit", "business-essentials-kit", "marketing-kit", "social-media-kit"],
    recommendedServices: ["brand_identity", "business_documents", "social_content_pack", "marketing_materials"],
    typicalMoments: [
      { title: "Quarterly Promotional Spotlight", category: "promotion", recurrence: "quarterly", rationale: "Organizes seasonal offer graphics and customer follow-up templates." },
      { title: "Company Anniversary / Milestone Update", category: "anniversary", recurrence: "annual", rationale: "Celebrates customer trust with refreshed brand storytelling." },
    ],
    opportunityTemplates: [
      {
        key: "business-company-profile",
        title: "Company Profile & Branded Stationery Pack",
        category: "Business Credibility",
        serviceId: "document",
        serviceName: "Company Profile & Document Suite",
        requestType: "business_documents",
        assignedStudio: "document",
        format: "Company Overview PDF + Proposal/Invoice/Letterhead System",
        rationale: "Ensures every quote, proposal, and introduction looks unmistakably unified.",
        briefHint: "Share company bio, core services, registered details, and contact block.",
        recommendedPlatforms: ["Direct Sales", "Email", "Website"],
      },
      {
        key: "business-social-starter",
        title: "Brand Introduction & Offer Spotlight Social Pack",
        category: "Customer Visibility",
        serviceId: "social_media",
        serviceName: "Brand Visibility Social Kit",
        requestType: "social_content_pack",
        assignedStudio: "content",
        format: "6× Branded Feed Posts + Profile Banners + Highlight Covers",
        rationale: "Establishes a trustworthy, consistent storefront across social and messaging channels.",
        briefHint: "Specify flagship offer, target market city, and customer call-to-action.",
        recommendedPlatforms: ["Instagram", "LinkedIn", "Google Business"],
      },
    ],
  },
];

const INDUSTRY_ALIAS_MAP: Record<string, CanonicalBrandIndustry> = {
  restaurant_hospitality: "restaurant_hospitality",
  restaurant: "restaurant_hospitality",
  hospitality: "restaurant_hospitality",
  food: "restaurant_hospitality",
  beverage: "restaurant_hospitality",
  cafe: "restaurant_hospitality",
  hotel: "restaurant_hospitality",
  catering: "restaurant_hospitality",
  fashion_retail: "fashion_retail",
  fashion: "fashion_retail",
  apparel: "fashion_retail",
  streetwear: "fashion_retail",
  retail: "fashion_retail",
  clothing: "fashion_retail",
  beauty_wellness: "beauty_wellness",
  beauty: "beauty_wellness",
  wellness: "beauty_wellness",
  skincare: "beauty_wellness",
  cosmetics: "beauty_wellness",
  fitness: "beauty_wellness",
  spa: "beauty_wellness",
  real_estate: "real_estate",
  realestate: "real_estate",
  property: "real_estate",
  architecture: "real_estate",
  professional_services: "professional_services",
  consulting: "professional_services",
  agency: "professional_services",
  legal: "professional_services",
  finance: "professional_services",
  technology_saas: "technology_saas",
  technology: "technology_saas",
  tech: "technology_saas",
  saas: "technology_saas",
  software: "technology_saas",
  startup: "technology_saas",
  education_coaching: "education_coaching",
  education: "education_coaching",
  coaching: "education_coaching",
  academy: "education_coaching",
  training: "education_coaching",
  events_entertainment: "events_entertainment",
  events: "events_entertainment",
  entertainment: "events_entertainment",
  conference: "events_entertainment",
  festival: "events_entertainment",
  automotive: "automotive",
  automotive_business: "automotive",
  dealership: "automotive",
  mobility: "automotive",
  creator_media: "creator_media",
  creator: "creator_media",
  media: "creator_media",
  podcast: "creator_media",
  publishing: "creator_media",
  general_business: "general_business",
  business: "general_business",
  brand: "general_business",
  other: "general_business",
};

export function normalizeBrandIndustry(raw?: string): CanonicalBrandIndustry {
  if (!raw || typeof raw !== "string") return "general_business";
  const cleaned = raw.trim().toLowerCase();
  if (INDUSTRY_ALIAS_MAP[cleaned]) return INDUSTRY_ALIAS_MAP[cleaned];
  const token = cleaned.replace(/[^a-z0-9]+/g, "_");
  if (INDUSTRY_ALIAS_MAP[token]) return INDUSTRY_ALIAS_MAP[token];
  if (cleaned.includes("restaurant") || cleaned.includes("hospitality") || cleaned.includes("food") || cleaned.includes("cafe") || cleaned.includes("dining") || cleaned.includes("hotel") || cleaned.includes("bar")) return "restaurant_hospitality";
  if (cleaned.includes("fashion") || cleaned.includes("apparel") || cleaned.includes("clothing") || cleaned.includes("retail") || cleaned.includes("streetwear")) return "fashion_retail";
  if (cleaned.includes("beauty") || cleaned.includes("skincare") || cleaned.includes("wellness") || cleaned.includes("spa") || cleaned.includes("fitness") || cleaned.includes("cosmetic") || cleaned.includes("salon")) return "beauty_wellness";
  if (cleaned.includes("real estate") || cleaned.includes("real-estate") || cleaned.includes("property") || cleaned.includes("housing") || cleaned.includes("realt") || cleaned.includes("broker")) return "real_estate";
  if (cleaned.includes("consult") || cleaned.includes("legal") || cleaned.includes("advisory") || cleaned.includes("agency") || cleaned.includes("accounting") || cleaned.includes("service")) return "professional_services";
  if (cleaned.includes("saas") || cleaned.includes("software") || cleaned.includes("tech") || cleaned.includes("startup") || cleaned.includes("fintech") || cleaned.includes("app")) return "technology_saas";
  if (cleaned.includes("educat") || cleaned.includes("coach") || cleaned.includes("course") || cleaned.includes("school") || cleaned.includes("academy")) return "education_coaching";
  if (cleaned.includes("event") || cleaned.includes("festival") || cleaned.includes("conference") || cleaned.includes("entertain")) return "events_entertainment";
  if (cleaned.includes("auto") || cleaned.includes("car") || cleaned.includes("vehicle") || cleaned.includes("motor")) return "automotive";
  if (cleaned.includes("media") || cleaned.includes("creator") || cleaned.includes("podcast") || cleaned.includes("studio")) return "creator_media";
  return "general_business";
}

export function getIndustryDefinition(rawIndustry?: string): BrandIndustryDefinition {
  const id = normalizeBrandIndustry(rawIndustry);
  return BRAND_INDUSTRIES.find((item) => item.id === id) || BRAND_INDUSTRIES[BRAND_INDUSTRIES.length - 1];
}

export function validateBrandMomentDate(
  rawDate: unknown,
  options?: { required?: boolean }
): { ok: true; value?: string } | { ok: false; error: string } {
  const result = validateReleaseDateInput(rawDate, options);
  if (!result.ok) {
    const errorMsg = (result as { ok: false; error: string }).error
      .replace(/Release date/gi, "Target date")
      .replace(/Release year/gi, "Target year");
    return { ok: false, error: errorMsg };
  }
  return { ok: true, value: result.value };
}

export function isValidBrandMomentTransition(
  currentStatus: BrandMomentStatus | string,
  nextStatus: BrandMomentStatus | string,
  options?: { hasNewTargetDate?: boolean; targetDate?: string; postponedReason?: string }
): { ok: boolean; allowed: boolean; error?: string; reason?: string } {
  const cur = (currentStatus || "pending") as BrandMomentStatus;
  const next = nextStatus as BrandMomentStatus;
  if (!["pending", "in-progress", "achieved", "postponed", "cancelled"].includes(next)) {
    const msg = `Unsupported Business Moment status '${nextStatus}'`;
    return { ok: false, allowed: false, error: msg, reason: msg };
  }
  const hasDate = Boolean(options?.hasNewTargetDate || options?.targetDate);
  if (cur === "cancelled" && next !== "cancelled") {
    if ((next === "pending" || next === "in-progress") && hasDate) {
      return { ok: true, allowed: true };
    }
    const msg = "Cancelled Business Moments cannot be moved directly to active or postponed without an explicit reschedule.";
    return { ok: false, allowed: false, error: msg, reason: msg };
  }
  if (cur === "achieved" && next === "cancelled") {
    const msg = "Achieved Business Moments cannot be cancelled retroactively.";
    return { ok: false, allowed: false, error: msg, reason: msg };
  }
  if (cur === "achieved" && next === "postponed" && !hasDate) {
    const msg = "Achieved Business Moments cannot be postponed without a valid future target date.";
    return { ok: false, allowed: false, error: msg, reason: msg };
  }
  return { ok: true, allowed: true };
}

function splitCommaOrList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export interface BrandDesignTokenSnapshot {
  brandName: string;
  tagline: string;
  industry: CanonicalBrandIndustry;
  industryLabel: string;
  subIndustry?: string;
  geographicMarket?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  logoUrl: string;
  logoVariants?: string;
  voiceTraits: string[];
  preferredTerms: string[];
  thingsToAvoid: string[];
  visualDirection: string;
  audience: string;
  positioning: string;
}

export function extractBrandTokenSnapshot(
  brandCore?: BrandCoreRecord | null,
  brandDNA?: (BrandDNARecord & Record<string, any>) | null,
  workspace?: WorkspaceRecord | null
): BrandDesignTokenSnapshot {
  const dna = brandDNA || ({} as Record<string, any>);
  const prefs = (dna.preferences && typeof dna.preferences === "object" ? dna.preferences : {}) as Record<string, any>;
  const rawIndustry = dna.businessCategory || brandCore?.industry || workspace?.genreOrNiche || "general_business";
  const industry = normalizeBrandIndustry(rawIndustry);
  const industryDef = getIndustryDefinition(industry);

  const primaryColor = dna.primaryColor || prefs.primaryColor || brandCore?.colorPalette?.[0]?.hex || "#EF4444";
  const secondaryColor = dna.secondaryColor || prefs.secondaryColor || brandCore?.colorPalette?.[1]?.hex || "#18181B";
  const accentColor = dna.accentColor || prefs.accentColor || brandCore?.colorPalette?.[2]?.hex || "#F59E0B";

  const headingFont = dna.headingFont || prefs.headingFont || brandCore?.typographyPairing?.heading || "Space Grotesk";
  const bodyFont = dna.bodyFont || prefs.bodyFont || brandCore?.typographyPairing?.body || "Plus Jakarta Sans";
  const candidateLogo =
    dna.logoUrl ||
    prefs.logoUrl ||
    (brandCore as any)?.visualTokens?.logoUrl ||
    brandCore?.logoAssets?.primaryLogoUrl ||
    "";
  const logoUrl =
    typeof candidateLogo === "string" && !candidateLogo.includes("api.dicebear.com")
      ? candidateLogo
      : "";
  const logoVariants = dna.logoVariants || prefs.logoVariants || "";

  const voiceTraits = splitCommaOrList(dna.voice).length > 0
    ? splitCommaOrList(dna.voice)
    : (brandCore as any)?.brandVoice?.tone
    ? splitCommaOrList((brandCore as any).brandVoice.tone)
    : brandCore?.voiceAndTone?.traits || [];
  const preferredTerms = splitCommaOrList(dna.preferredTerms || prefs.preferredTerms || (brandCore as any)?.brandVoice?.preferredTerms).length > 0
    ? splitCommaOrList(dna.preferredTerms || prefs.preferredTerms || (brandCore as any)?.brandVoice?.preferredTerms)
    : brandCore?.voiceAndTone?.vocabulary || [];
  const thingsToAvoid = splitCommaOrList(dna.thingsToAvoid || (brandCore as any)?.brandVoice?.thingsToAvoid).length > 0
    ? splitCommaOrList(dna.thingsToAvoid || (brandCore as any)?.brandVoice?.thingsToAvoid)
    : brandCore?.voiceAndTone?.dontSay || [];

  return {
    brandName: dna.identity || brandCore?.brandName || workspace?.name || "Brand",
    tagline: dna.tagline || prefs.tagline || brandCore?.tagline || "",
    industry,
    industryLabel: industryDef.label,
    subIndustry: dna.subIndustry || prefs.subIndustry || undefined,
    geographicMarket: dna.geographicMarket || dna.location || prefs.geographicMarket || prefs.location || undefined,
    primaryColor,
    secondaryColor,
    accentColor,
    headingFont,
    bodyFont,
    logoUrl,
    logoVariants,
    voiceTraits,
    preferredTerms,
    thingsToAvoid,
    visualDirection: dna.visualIdentity || brandCore?.visualDirection?.imageryGuidelines || brandCore?.visualDirection?.moodSummary || "",
    audience: dna.audience || brandCore?.audience?.primaryICP || "",
    positioning: dna.positioning || brandCore?.positioning?.positioningStatement || "",
  };
}

export const RESERVED_BRAND_PUBLIC_SLUGS = new Set([
  "admin",
  "api",
  "login",
  "signup",
  "showcase",
  "profile",
  "workspace",
  "workspaces",
  "home",
  "brand",
  "brands",
  "brand-profile",
  "brand-os",
  "artist",
  "artists",
  "artist-os",
  "r",
  "studio",
  "removed",
  "sitemap",
  "robots",
  "public",
  "auth",
  "undefined",
  "null",
]);

export function normalizeBrandPublicSlug(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function normalizeBrandDnaRecord(
  dna: BrandDNARecord & Record<string, any>,
  brandCore?: BrandCoreRecord | null,
  workspace?: WorkspaceRecord | null
): BrandDNARecord & Record<string, any> {
  const prefs = (dna.preferences && typeof dna.preferences === "object" ? dna.preferences : {}) as Record<string, any>;
  const tokens = extractBrandTokenSnapshot(brandCore, dna, workspace);

  const normalizedIndustry = dna.businessCategory || brandCore?.industry || workspace?.genreOrNiche || "";
  const canonicalIndustry = normalizeBrandIndustry(normalizedIndustry);

  const valuesArr = Array.isArray(dna.values)
    ? dna.values
    : typeof dna.values === "string"
    ? splitCommaOrList(dna.values)
    : Array.isArray(prefs.values)
    ? prefs.values
    : [];

  const avoidArr = Array.isArray(dna.thingsToAvoid)
    ? dna.thingsToAvoid
    : splitCommaOrList(dna.thingsToAvoid);

  const growthGoals = Array.isArray(dna.growthGoals) && dna.growthGoals.length > 0
    ? dna.growthGoals
    : splitCommaOrList(dna.businessObjectives || prefs.businessObjectives);

  const marketingPriorities = Array.isArray(dna.marketingPriorities) && dna.marketingPriorities.length > 0
    ? dna.marketingPriorities
    : splitCommaOrList(dna.promotionalPriorities || prefs.promotionalPriorities);

  const recurringMoments = Array.isArray(dna.recurringMoments)
    ? dna.recurringMoments
    : Array.isArray(prefs.recurringMoments)
    ? prefs.recurringMoments
    : [];

  return {
    ...dna,
    identity: dna.identity || brandCore?.brandName || workspace?.name || "",
    businessCategory: normalizedIndustry || canonicalIndustry,
    canonicalIndustry,
    industryLabel: getIndustryDefinition(canonicalIndustry).label,
    subIndustry: dna.subIndustry || prefs.subIndustry || "",
    geographicMarket: dna.geographicMarket || dna.location || prefs.geographicMarket || prefs.location || "",
    location: dna.location || dna.geographicMarket || prefs.location || prefs.geographicMarket || "",
    tagline: dna.tagline || prefs.tagline || brandCore?.tagline || "",
    description: dna.description || prefs.description || workspace?.bio || "",
    mission: dna.mission || prefs.mission || dna.valueProposition || brandCore?.positioning?.valueProposition || "",
    vision: dna.vision || prefs.vision || "",
    values: valuesArr,
    founder: dna.founder || prefs.founder || "",
    website: dna.website || prefs.website || workspace?.website || "",
    email: dna.email || prefs.email || "",
    phone: dna.phone || prefs.phone || "",
    socials: dna.socials || prefs.socials || "",
    address: dna.address || prefs.address || "",
    rc: dna.rc || prefs.rc || "",
    tax: dna.tax || prefs.tax || "",
    bank: dna.bank || prefs.bank || "",
    primaryColor: tokens.primaryColor,
    secondaryColor: tokens.secondaryColor,
    accentColor: tokens.accentColor,
    headingFont: tokens.headingFont,
    bodyFont: tokens.bodyFont,
    logoUrl: tokens.logoUrl,
    logoVariants: tokens.logoVariants || "",
    preferredTerms: typeof dna.preferredTerms === "string"
      ? dna.preferredTerms
      : tokens.preferredTerms.join(", "),
    thingsToAvoid: avoidArr,
    businessModel: dna.businessModel || prefs.businessModel || "",
    growthGoals,
    businessObjectives: growthGoals,
    marketingPriorities,
    promotionalPriorities: marketingPriorities,
    recurringMoments,
    platforms: Array.isArray(dna.platforms) ? dna.platforms : [],
    publicEnabled: Boolean(dna.publicEnabled ?? prefs.publicEnabled),
    publishContactInfo: Boolean(dna.publishContactInfo ?? prefs.publishContactInfo),
    publicSlug: normalizeBrandPublicSlug(
      dna.publicSlug || prefs.publicSlug || workspace?.slug || dna.identity || ""
    ),
    preferences: {
      ...prefs,
      canonicalIndustry,
      subIndustry: dna.subIndustry || prefs.subIndustry || "",
      geographicMarket: dna.geographicMarket || dna.location || prefs.geographicMarket || prefs.location || "",
      opportunityStates: prefs.opportunityStates || {},
    },
  };
}

export function applyBrandDnaPatch(
  target: BrandDNARecord & Record<string, any>,
  patch: Record<string, any>
): BrandDNARecord & Record<string, any> {
  const safe = { ...patch };
  delete safe.id;
  delete safe.workspaceId;
  delete safe.identityType;
  delete safe.createdAt;

  const existingPrefs = (target.preferences && typeof target.preferences === "object" ? target.preferences : {}) as Record<string, any>;
  const nextPrefs: Record<string, any> = { ...existingPrefs };
  if (safe.preferences && typeof safe.preferences === "object") {
    Object.assign(nextPrefs, safe.preferences);
  }

  if (typeof safe.identity === "string") target.identity = safe.identity.trim();
  if (typeof safe.brandName === "string" && !safe.identity) target.identity = safe.brandName.trim();
  if (typeof safe.businessCategory === "string") target.businessCategory = safe.businessCategory.trim();
  if (typeof safe.industry === "string" && !safe.businessCategory) target.businessCategory = safe.industry.trim();
  if (typeof safe.positioning === "string") target.positioning = safe.positioning.trim();
  if (typeof safe.tagline === "string") {
    target.tagline = safe.tagline.trim();
    nextPrefs.tagline = safe.tagline.trim();
    if (!safe.positioning && !target.positioning) target.positioning = safe.tagline.trim();
  }
  if (typeof safe.valueProposition === "string") target.valueProposition = safe.valueProposition.trim();
  if (typeof safe.mission === "string") {
    target.mission = safe.mission.trim();
    nextPrefs.mission = safe.mission.trim();
    if (!safe.valueProposition && !target.valueProposition) target.valueProposition = safe.mission.trim();
  }
  if (typeof safe.vision === "string") {
    target.vision = safe.vision.trim();
    nextPrefs.vision = safe.vision.trim();
  }
  if (typeof safe.audience === "string") target.audience = safe.audience.trim();
  if (typeof safe.voice === "string") target.voice = safe.voice.trim();
  else if (typeof safe.tone === "string") target.voice = safe.tone.trim();
  if (typeof safe.visualIdentity === "string") target.visualIdentity = safe.visualIdentity.trim();
  if (typeof safe.competitivePositioning === "string") target.competitivePositioning = safe.competitivePositioning.trim();
  if (typeof safe.businessModel === "string") {
    target.businessModel = safe.businessModel.trim();
    nextPrefs.businessModel = safe.businessModel.trim();
  }
  if (safe.publicEnabled !== undefined) {
    target.publicEnabled = Boolean(safe.publicEnabled);
    nextPrefs.publicEnabled = Boolean(safe.publicEnabled);
  }
  if (safe.publishContactInfo !== undefined) {
    target.publishContactInfo = Boolean(safe.publishContactInfo);
    nextPrefs.publishContactInfo = Boolean(safe.publishContactInfo);
  }
  if (typeof safe.publicSlug === "string") {
    const slug = normalizeBrandPublicSlug(safe.publicSlug);
    if (slug) {
      target.publicSlug = slug;
      nextPrefs.publicSlug = slug;
    }
  }

  const extendedStringKeys = [
    "subIndustry",
    "geographicMarket",
    "location",
    "description",
    "founder",
    "website",
    "email",
    "phone",
    "socials",
    "address",
    "rc",
    "tax",
    "bank",
    "primaryColor",
    "secondaryColor",
    "accentColor",
    "headingFont",
    "bodyFont",
    "logoUrl",
    "logoVariants",
    "preferredTerms",
    "refs",
  ];
  for (const key of extendedStringKeys) {
    if (safe[key] !== undefined && safe[key] !== null) {
      const val = String(safe[key]).trim();
      (target as any)[key] = val;
      nextPrefs[key] = val;
    }
  }
  if (safe.location !== undefined && safe.geographicMarket === undefined) {
    target.geographicMarket = String(safe.location).trim();
    nextPrefs.geographicMarket = target.geographicMarket;
  } else if (safe.geographicMarket !== undefined && safe.location === undefined) {
    target.location = String(safe.geographicMarket).trim();
    nextPrefs.location = target.location;
  }

  if (safe.values !== undefined) {
    const vals = splitCommaOrList(safe.values);
    (target as any).values = vals;
    nextPrefs.values = vals;
  }
  if (safe.thingsToAvoid !== undefined) {
    target.thingsToAvoid = splitCommaOrList(safe.thingsToAvoid);
  }
  if (safe.contentPillars !== undefined) {
    target.contentPillars = splitCommaOrList(safe.contentPillars);
  }
  if (safe.growthGoals !== undefined || safe.businessObjectives !== undefined) {
    const goals = splitCommaOrList(safe.growthGoals ?? safe.businessObjectives);
    target.growthGoals = goals;
    (target as any).businessObjectives = goals;
    nextPrefs.businessObjectives = goals;
  }
  if (safe.marketingPriorities !== undefined || safe.promotionalPriorities !== undefined) {
    const priorities = splitCommaOrList(safe.marketingPriorities ?? safe.promotionalPriorities);
    target.marketingPriorities = priorities;
    (target as any).promotionalPriorities = priorities;
    nextPrefs.promotionalPriorities = priorities;
  }
  if (safe.recurringMoments !== undefined) {
    const moments = splitCommaOrList(safe.recurringMoments);
    (target as any).recurringMoments = moments;
    nextPrefs.recurringMoments = moments;
  }
  if (safe.platforms !== undefined) {
    target.platforms = splitCommaOrList(safe.platforms);
  }
  if (Array.isArray(safe.offers)) {
    target.offers = safe.offers;
  }

  target.preferences = nextPrefs;
  return target;
}

export function buildGroundedBrandRequestBrief(params: {
  rawBrief: string;
  tokens: BrandDesignTokenSnapshot;
  product?: ProductServiceRecord;
  moment?: MilestoneRecord;
}): {
  enrichedBrief: string;
  metadata: Record<string, any>;
} {
  const { rawBrief, tokens, product, moment } = params;
  const lines: string[] = [rawBrief.trim()];

  const brandBlock: string[] = [];
  brandBlock.push(`Brand: ${tokens.brandName} (${tokens.industryLabel}${tokens.subIndustry ? ` — ${tokens.subIndustry}` : ""})`);
  if (tokens.geographicMarket) brandBlock.push(`Market: ${tokens.geographicMarket}`);
  brandBlock.push(`Palette: Primary ${tokens.primaryColor}, Secondary ${tokens.secondaryColor}, Accent ${tokens.accentColor}`);
  brandBlock.push(`Typography: ${tokens.headingFont} / ${tokens.bodyFont}`);
  if (tokens.logoUrl) brandBlock.push(`Logo Ref: ${tokens.logoUrl}`);
  if (tokens.voiceTraits.length > 0) brandBlock.push(`Voice Traits: ${tokens.voiceTraits.join(", ")}`);
  if (tokens.preferredTerms.length > 0) brandBlock.push(`Preferred Terms: ${tokens.preferredTerms.join(", ")}`);
  if (tokens.thingsToAvoid.length > 0) brandBlock.push(`Avoid: ${tokens.thingsToAvoid.join(", ")}`);
  if (tokens.audience) brandBlock.push(`Audience: ${tokens.audience}`);
  if (product) {
    brandBlock.push(`Linked Offer: ${product.name} (${product.type}${product.tagline ? ` — ${product.tagline}` : ""})`);
  }
  if (moment) {
    brandBlock.push(`Business Moment: ${moment.title} (${moment.targetDate})`);
  }

  if (!rawBrief.includes("[Brand DNA Applied]")) {
    lines.push("");
    lines.push("[Brand DNA Applied]");
    lines.push(...brandBlock);
  }

  return {
    enrichedBrief: lines.join("\n"),
    metadata: {
      brandTokensSnapshot: tokens,
      productId: product?.id,
      productName: product?.name,
      momentId: moment?.id,
      momentTitle: moment?.title,
      momentTargetDate: moment?.targetDate,
    },
  };
}

export interface BrandCreativeOpportunityItem {
  id?: string;
  key: string;
  title: string;
  category: string;
  source: "industry_fit" | "product_spotlight" | "business_moment" | "brand_foundation";
  status: BrandOpportunityStatus;
  serviceId: string;
  serviceName: string;
  requestType: string;
  assignedStudio: string;
  format: string;
  rationale: string;
  briefHint: string;
  recommendedPlatforms: string[];
  proRecommended?: boolean;
  linkedProductId?: string;
  linkedProductName?: string;
  linkedMomentId?: string;
  linkedMomentTitle?: string;
  targetDate?: string;
  requestId?: string;
  jobId?: string;
  jobStatus?: string;
  clientReviewCount?: number;
  deliveredAssets: AssetRecord[];
  deferredUntil?: string;
  decisionNote?: string;
}

export interface BrandKitPlanItem {
  id: string;
  name: string;
  tagline: string;
  description: string;
  requestType: string;
  serviceId?: string;
  acquisitionMode: "request_required";
  tierAccess: "included" | "pro_recommended";
  deliverables: string[];
  recommendedRank: number;
  isIndustryPriority: boolean;
  status: "Ready to Request" | "Requested" | "In Review" | "Approved" | "Delivered";
  requestId?: string;
  jobId?: string;
  deliveredAssetsCount: number;
}

export interface BrandBusinessMomentView extends MilestoneRecord {
  momentCategory: BrandMomentCategory;
  recurrence: string;
  daysUntilTarget: number | null;
  linkedProductName?: string;
  linkedRequestsCount: number;
  linkedAssetsCount: number;
  creativeCoverageStatus: "covered" | "in_progress" | "needs_creative" | "cancelled" | "completed";
}

export interface BrandCreativePlan {
  workspaceId: string;
  industry?: CanonicalBrandIndustry;
  brandProfile: {
    brandName: string;
    tagline: string;
    industry: CanonicalBrandIndustry;
    industryLabel: string;
    subIndustry: string;
    geographicMarket: string;
    businessModel: string;
    audience: string;
    positioning: string;
    voiceTraits: string[];
    preferredTerms: string[];
    thingsToAvoid: string[];
    businessObjectives: string[];
    promotionalPriorities: string[];
    platforms: string[];
  };
  designTokens: BrandDesignTokenSnapshot;
  industryProfile: BrandIndustryDefinition;
  readiness: {
    score: number;
    completedCount: number;
    totalCount: number;
    missingItems: string[];
    readyForProduction: boolean;
  };
  creativeOpportunities: BrandCreativeOpportunityItem[];
  opportunities?: BrandCreativeOpportunityItem[];
  kits: BrandKitPlanItem[];
  moments: BrandBusinessMomentView[];
  products: Array<ProductServiceRecord & { linkedRequestsCount: number; linkedAssetsCount: number }>;
  activeJobs: SanitizedProductionJob[];
  brandAssets: AssetRecord[];
  stats: {
    suggested: number;
    planned: number;
    deferred: number;
    dismissed: number;
    requested: number;
    inProduction: number;
    awaitingReview: number;
    revisionRequested: number;
    approved: number;
    delivered: number;
    upcomingMoments: number;
  };
  entitlementContext: {
    planTier: string;
    isPro: boolean;
    revisionLimit: number;
    capabilities: string[];
  };
  warnings: string[];
}

const CANONICAL_BRAND_KITS: Array<{
  id: string;
  name: string;
  tagline: string;
  description: string;
  requestType: string;
  serviceId: string;
  deliverables: string[];
}> = [
  {
    id: "brand-foundation-kit",
    name: "Brand Foundation Kit",
    tagline: "Core brand marks, colors, typography & usage rules.",
    description: "Everything required to establish a recognizable visual foundation across physical and digital touchpoints.",
    requestType: "brand_foundation_kit",
    serviceId: "brand_identity",
    deliverables: ["Primary & Dark Logo Suite", "Documented Color & Type Rules", "Brand Guidelines PDF", "Profile Icons"],
  },
  {
    id: "business-essentials-kit",
    name: "Business Essentials Kit",
    tagline: "Professional proposals, invoices, letterheads & cards.",
    description: "Client-facing operating documents calibrated to your Brand DNA for sales, quotes, and billing.",
    requestType: "business_documents",
    serviceId: "document",
    deliverables: ["Proposal Template", "Quotation & Invoice Pack", "Company Letterhead", "Digital Business Card"],
  },
  {
    id: "social-media-kit",
    name: "Social Media Kit",
    tagline: "Cohesive templates for feed, stories & carousels.",
    description: "Platform-calibrated feed posts, vertical story frames, and highlight covers aligned with your brand voice.",
    requestType: "social_content_pack",
    serviceId: "social_media",
    deliverables: ["1:1 Feed Post Pack", "9:16 Vertical Story Templates", "4:5 Editorial Carousels", "Channel Profile Headers"],
  },
  {
    id: "marketing-kit",
    name: "Marketing & Promo Kit",
    tagline: "Promotional graphics, ad creatives & flyers.",
    description: "Campaign-ready promotional visuals built around your flagship products and upcoming business moments.",
    requestType: "marketing_materials",
    serviceId: "marketing_materials",
    deliverables: ["Digital Ad Banners", "Promotional Offer Cards", "Print / Digital Flyer", "Seasonal Banner Cuts"],
  },
  {
    id: "presentation-kit",
    name: "Presentation & Deck Kit",
    tagline: "Company overview, pitch & sales deck system.",
    description: "Executive slide master system crafted for investor pitches, B2B proposals, and partner onboarding.",
    requestType: "presentation",
    serviceId: "document",
    deliverables: ["16:9 Master Deck System", "Company Overview Slides", "Case Study Layout", "Executive One-Pager"],
  },
  {
    id: "digital-brand-kit",
    name: "Digital Presence Kit",
    tagline: "Web banners, messaging headers & digital storefront.",
    description: "Cohesive digital touchpoints for your website hero, Google Business, and direct customer messaging.",
    requestType: "digital_presence",
    serviceId: "web_ui_ux",
    deliverables: ["Website Hero Visuals", "Google Business Cover", "WhatsApp Catalogue Header", "Email Signature"],
  },
];

function mapJobStatusToOpportunityStatus(job: ProductionJobRecord): BrandOpportunityStatus {
  switch (job.status) {
    case "DELIVERED":
      return "delivered";
    case "APPROVED":
      return "approved";
    case "CLIENT_REVIEW":
      return "awaiting_review";
    case "REVISION_REQUESTED":
      return "revision_requested";
    case "TRIAGED":
    case "IN_PRODUCTION":
    case "INTERNAL_REVIEW":
      return "in_production";
    default:
      return "requested";
  }
}

function getRequestOpportunityKey(req: CreativeRequestRecord): string | undefined {
  return (
    (req as any).brandOpportunityKey ||
    (req as any).metadata?.brandOpportunityKey ||
    undefined
  );
}

function getRequestMomentId(req: CreativeRequestRecord): string | undefined {
  return (req as any).momentId || (req as any).metadata?.momentId || undefined;
}

function getRequestProductId(req: CreativeRequestRecord): string | undefined {
  return (req as any).productId || (req as any).metadata?.productId || undefined;
}

function computeDaysUntil(targetDate?: string): number | null {
  const valid = validateBrandMomentDate(targetDate);
  if (!valid.ok || !valid.value) return null;
  const [y, m, d] = valid.value.split("-").map(Number);
  const now = new Date();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetMs = Date.UTC(y, m - 1, d);
  return Math.round((targetMs - todayMs) / 86400000);
}

export function buildBrandCreativePlan(params: {
  workspace: WorkspaceRecord;
  brandCore?: BrandCoreRecord | null;
  brandDNA?: (BrandDNARecord & Record<string, any>) | null;
  products: ProductServiceRecord[];
  milestones: MilestoneRecord[];
  requests: CreativeRequestRecord[];
  jobs: ProductionJobRecord[];
  assets: AssetRecord[];
  creativeMemoryItems?: CreativeMemoryItemRecord[];
  planTier?: string;
  capabilities?: string[];
}): BrandCreativePlan {
  const {
    workspace,
    brandCore,
    brandDNA,
    products,
    milestones,
    requests,
    jobs,
    assets,
    planTier = "brand_free",
    capabilities = [],
  } = params;

  const isPro =
    planTier.endsWith("_pro") ||
    planTier === "agency" ||
    planTier === "label" ||
    planTier === "enterprise" ||
    planTier === "pro";
  const revisionLimit = isPro ? 5 : 2;

  const normalizedDna = brandDNA ? normalizeBrandDnaRecord(brandDNA, brandCore, workspace) : null;
  const designTokens = extractBrandTokenSnapshot(brandCore, normalizedDna, workspace);
  const industryProfile = getIndustryDefinition(designTokens.industry);

  const opportunityStates: Record<string, { status: "planned" | "deferred" | "dismissed"; deferredUntil?: string; note?: string }> =
    (normalizedDna?.preferences?.opportunityStates && typeof normalizedDna.preferences.opportunityStates === "object"
      ? normalizedDna.preferences.opportunityStates
      : {}) as any;

  // Profile readiness check (truthful — never fakes complete from auto-seeded signup placeholders)
  const rawIndustrySignal = normalizedDna?.businessCategory || brandCore?.industry || workspace.genreOrNiche || "";
  const hasRealIndustry = Boolean(
    rawIndustrySignal && rawIndustrySignal.trim() !== "" && rawIndustrySignal.trim() !== "Creative Business"
  );
  const audienceStr = (designTokens.audience || "").trim();
  const hasRealAudience = Boolean(
    audienceStr.length > 2 && !/^Target audience for .* in the .* sector\.?$/i.test(audienceStr)
  );
  const positioningStr = (designTokens.positioning || "").trim();
  const taglineStr = (designTokens.tagline || "").trim();
  const hasRealPositioning = Boolean(
    (positioningStr.length > 2 && !/^For demanding audiences, .* delivers focused creative excellence\.?$/i.test(positioningStr)) ||
    (taglineStr.length > 2 && taglineStr !== "The Official Brand Operating Center")
  );
  const checks = [
    { key: "Brand name", ok: Boolean(designTokens.brandName && designTokens.brandName !== "Brand") },
    { key: "Industry classification", ok: hasRealIndustry },
    { key: "Audience / ICP", ok: hasRealAudience },
    { key: "Positioning / Tagline", ok: hasRealPositioning },
    { key: "Brand colors", ok: Boolean(designTokens.primaryColor) },
    { key: "Typography pairing", ok: Boolean(designTokens.headingFont && designTokens.bodyFont) },
    { key: "Primary logo URL", ok: Boolean(designTokens.logoUrl && designTokens.logoUrl.trim().length > 0) },
    { key: "Brand voice traits", ok: designTokens.voiceTraits.length > 0 },
  ];
  const completedCount = checks.filter((c) => c.ok).length;
  const missingItems = checks.filter((c) => !c.ok).map((c) => c.key);
  const readinessScore = Math.round((completedCount / checks.length) * 100);

  const wsRequests = requests.filter((r) => r.workspaceId === workspace.id && r.status !== "cancelled");
  const wsJobs = jobs
    .filter((j) => j.workspaceId === workspace.id)
    .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));
  const wsAssets = assets.filter((a) => a.workspaceId === workspace.id);

  // Build Business Moments from canonical milestones (excluding release-scoped items)
  const wsMoments = milestones.filter((m) => m.workspaceId === workspace.id && !m.releaseId);
  const momentViews: BrandBusinessMomentView[] = wsMoments
    .map((m) => {
      const mAny = m as any;
      const linkedReqs = wsRequests.filter((r) => getRequestMomentId(r) === m.id);
      const linkedJobs = wsJobs.filter((j) => {
        if (j.status === "CANCELLED") return false;
        const jMomentId = (j as any).momentId || (j as any).metadata?.momentId;
        if (jMomentId === m.id) return true;
        const req = j.requestId ? linkedReqs.find((r) => r.id === j.requestId) : undefined;
        return Boolean(req);
      });
      const linkedAssets = wsAssets.filter((a) => a.metadata?.momentId === m.id);
      const linkedProduct = mAny.linkedProductId ? products.find((p) => p.id === mAny.linkedProductId) : undefined;
      const status = (m.status || "pending") as BrandMomentStatus;

      let creativeCoverageStatus: BrandBusinessMomentView["creativeCoverageStatus"] = "needs_creative";
      if (status === "cancelled") creativeCoverageStatus = "cancelled";
      else if (status === "achieved" || linkedAssets.length > 0 || linkedJobs.some((j) => j.status === "DELIVERED" || j.status === "APPROVED")) {
        creativeCoverageStatus = status === "achieved" ? "completed" : "covered";
      } else if (linkedReqs.length > 0 || linkedJobs.length > 0) {
        creativeCoverageStatus = "in_progress";
      }

      return {
        ...m,
        status,
        momentCategory: (mAny.momentCategory as BrandMomentCategory) || "business_milestone",
        recurrence: mAny.recurrence || "one_time",
        daysUntilTarget: computeDaysUntil(m.targetDate),
        linkedProductName: linkedProduct?.name,
        linkedRequestsCount: linkedReqs.length,
        linkedAssetsCount: linkedAssets.length,
        creativeCoverageStatus,
      };
    })
    .sort((a, b) => (a.targetDate || "9999").localeCompare(b.targetDate || "9999"));

  // Assemble Creative Opportunities:
  // 1) Industry templates
  // 2) Active products/services lacking dedicated showcase assets
  // 3) Upcoming Business Moments lacking creative coverage
  // 4) Brand Foundation gap if logo or core visual kit is missing
  const rawOpportunities: Array<Omit<BrandCreativeOpportunityItem, "status" | "requestId" | "jobId" | "jobStatus" | "clientReviewCount" | "deliveredAssets">> = [];

  if (!designTokens.logoUrl) {
    rawOpportunities.push({
      key: "brand-foundation-identity",
      title: "Brand Identity & Primary Logo System",
      category: "Brand Foundation",
      source: "brand_foundation",
      serviceId: "brand_identity",
      serviceName: "Brand Foundation Kit",
      requestType: "brand_foundation_kit",
      assignedStudio: "brand_asset",
      format: "Vector Logo Suite + Color & Typography Guide",
      rationale: "No primary logo is attached to Brand DNA yet. Establishing a mark locks consistency across all downstream collateral.",
      briefHint: "Describe the visual feel, industry cues, and where the logo appears most.",
      recommendedPlatforms: normalizedDna?.platforms?.length ? normalizedDna.platforms.slice(0, 4) : ["Website", "Instagram", "Documents"],
    });
  }

  for (const tpl of industryProfile.opportunityTemplates) {
    rawOpportunities.push({
      key: tpl.key,
      title: tpl.title,
      category: tpl.category,
      source: "industry_fit",
      serviceId: tpl.serviceId,
      serviceName: tpl.serviceName,
      requestType: tpl.requestType,
      assignedStudio: tpl.assignedStudio,
      format: tpl.format,
      rationale: tpl.rationale,
      briefHint: tpl.briefHint,
      recommendedPlatforms: tpl.recommendedPlatforms,
      proRecommended: tpl.proRecommended,
    });
  }

  for (const prod of products.filter((p) => p.status !== "archived").slice(0, 4)) {
    const oppKey = `product-spotlight-${prod.id}`;
    rawOpportunities.push({
      key: oppKey,
      title: `Promotional Creative for "${prod.name}"`,
      category: "Product / Offer Spotlight",
      source: "product_spotlight",
      serviceId: "marketing_materials",
      serviceName: `Product Spotlight: ${prod.name}`,
      requestType: "marketing_materials",
      assignedStudio: "content",
      format: "Product Hero Visuals + Offer Social Cards",
      rationale: prod.tagline
        ? `Turns "${prod.name}" (${prod.tagline}) into customer-ready promotional collateral.`
        : `Showcases "${prod.name}" for ${prod.targetAudience || designTokens.audience || "target buyers"}.`,
      briefHint: "Highlight key differentiators, price/tier positioning, and buyer CTA.",
      recommendedPlatforms: normalizedDna?.platforms?.length ? normalizedDna.platforms.slice(0, 4) : ["Instagram", "LinkedIn", "Website"],
      linkedProductId: prod.id,
      linkedProductName: prod.name,
    });
  }

  for (const moment of momentViews.filter((m) => m.status !== "cancelled" && m.status !== "achieved").slice(0, 4)) {
    const oppKey = `moment-promo-${moment.id}`;
    rawOpportunities.push({
      key: oppKey,
      title: `Creative Package for "${moment.title}"`,
      category: "Business Moment",
      source: "business_moment",
      serviceId: "social_media",
      serviceName: `Business Moment Promo: ${moment.title}`,
      requestType: "marketing_materials",
      assignedStudio: "content",
      format: "Moment Announcement Cards + Story Reminders + Banner",
      rationale: `Prepares cohesive promotional assets ahead of ${moment.targetDate || "your scheduled moment"}.`,
      briefHint: "Include offer mechanics, dates, and primary customer CTA.",
      recommendedPlatforms: normalizedDna?.platforms?.length ? normalizedDna.platforms.slice(0, 4) : ["Instagram", "Website", "Email"],
      linkedMomentId: moment.id,
      linkedMomentTitle: moment.title,
      targetDate: moment.targetDate,
      linkedProductId: (moment as any).linkedProductId,
      linkedProductName: moment.linkedProductName,
    });
  }

  // Deduplicate by key and enrich with persisted decision + live request/job/asset state
  const seenKeys = new Set<string>();
  const creativeOpportunities: BrandCreativeOpportunityItem[] = [];
  for (const item of rawOpportunities) {
    if (seenKeys.has(item.key)) continue;
    seenKeys.add(item.key);

    const matchingReq = wsRequests
      .filter((r) => {
        const rOppKey = getRequestOpportunityKey(r);
        if (rOppKey === item.key) return true;
        if (item.linkedMomentId && getRequestMomentId(r) === item.linkedMomentId) return true;
        if (item.linkedProductId && getRequestProductId(r) === item.linkedProductId && !rOppKey) return true;
        return false;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""))[0];

    const matchingJob = wsJobs.find((j) => {
      if (j.status === "CANCELLED") return false;
      const jAny = j as any;
      if (matchingReq && j.requestId === matchingReq.id) return true;
      if (jAny.brandOpportunityKey === item.key) return true;
      if (item.linkedMomentId && jAny.momentId === item.linkedMomentId) return true;
      return false;
    });

    const deliveredAssets = wsAssets.filter((a) => {
      if (a.metadata?.brandOpportunityKey === item.key) return true;
      if (matchingJob && a.metadata?.deliveryFromJobId === matchingJob.id) return true;
      if (item.linkedMomentId && a.metadata?.momentId === item.linkedMomentId) return true;
      return false;
    });

    const persistedDecision = opportunityStates[item.key];
    let status: BrandOpportunityStatus = "suggested_opportunity";
    if (matchingJob) {
      status = mapJobStatusToOpportunityStatus(matchingJob);
    } else if (matchingReq) {
      status = "requested";
    } else if (deliveredAssets.length > 0) {
      status = "delivered";
    } else if (persistedDecision?.status) {
      status = persistedDecision.status;
    }

    const clientReviewCount = matchingJob
      ? (matchingJob.deliverables || []).reduce(
          (sum, d) => sum + (d.versions || []).filter((v) => v.status !== "internal" && v.status !== "internal_review").length,
          0
        )
      : 0;

    creativeOpportunities.push({
      ...item,
      status,
      requestId: matchingReq?.id,
      jobId: matchingJob?.id,
      jobStatus: matchingJob?.status,
      clientReviewCount,
      deliveredAssets,
      deferredUntil: persistedDecision?.deferredUntil,
      decisionNote: persistedDecision?.note,
    });
  }

  // Order Brand Kits by industry relevance + compute server-truth statuses
  const kitAliases: Record<string, string[]> = {
    "brand-foundation-kit": ["brand-foundation-kit", "brand-identity-kit", "brand_foundation_kit", "brand_identity"],
    "business-essentials-kit": ["business-essentials-kit", "business-document-kit", "business_documents"],
    "social-media-kit": ["social-media-kit", "social_content_pack"],
    "marketing-kit": ["marketing-kit", "marketing_materials"],
    "presentation-kit": ["presentation-kit", "presentation"],
    "digital-brand-kit": ["digital-brand-kit", "digital_presence", "digital_brand"],
  };

  const kits: BrandKitPlanItem[] = CANONICAL_BRAND_KITS.map((kit, idx) => {
    const priorityIdx = industryProfile.priorityKitIds.indexOf(kit.id);
    const aliases = new Set(kitAliases[kit.id] || [kit.id, kit.requestType]);
    const matchingReq = wsRequests
      .filter((r) => {
        const oppKey = getRequestOpportunityKey(r);
        const rKitId = (r as any).metadata?.kitId;
        return (
          aliases.has(r.requestType || "") ||
          r.serviceName === kit.name ||
          aliases.has(r.serviceName || "") ||
          (oppKey ? aliases.has(oppKey) : false) ||
          (rKitId ? aliases.has(rKitId) : false)
        );
      })
      .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""))[0];

    const matchingJob = matchingReq
      ? wsJobs.find((j) => j.requestId === matchingReq.id && j.status !== "CANCELLED")
      : wsJobs.find((j) => {
          if (j.status === "CANCELLED") return false;
          const jAny = j as any;
          return (
            j.serviceName === kit.name ||
            aliases.has(jAny.brandOpportunityKey || "") ||
            aliases.has(jAny.metadata?.kitId || "")
          );
        });

    const kitAssets = wsAssets.filter(
      (a) =>
        aliases.has(a.metadata?.brandOpportunityKey || "") ||
        aliases.has(a.metadata?.kitId || "") ||
        (matchingJob && a.metadata?.deliveryFromJobId === matchingJob.id)
    );

    let kitStatus: BrandKitPlanItem["status"] = "Ready to Request";
    if (matchingJob?.status === "DELIVERED" || kitAssets.length > 0) kitStatus = "Delivered";
    else if (matchingJob?.status === "APPROVED") kitStatus = "Approved";
    else if (matchingJob?.status === "CLIENT_REVIEW" || matchingJob?.status === "REVISION_REQUESTED") kitStatus = "In Review";
    else if (matchingJob || matchingReq) kitStatus = "Requested";

    return {
      ...kit,
      recommendedRank: priorityIdx >= 0 ? priorityIdx : 10 + idx,
      isIndustryPriority: priorityIdx >= 0 && priorityIdx < 2,
      status: kitStatus,
      requestId: matchingReq?.id,
      jobId: matchingJob?.id,
      deliveredAssetsCount: kitAssets.length,
    };
  }).sort((a, b) => a.recommendedRank - b.recommendedRank);

  const productSummaries = products.map((p) => ({
    ...p,
    linkedRequestsCount: wsRequests.filter((r) => getRequestProductId(r) === p.id).length,
    linkedAssetsCount: wsAssets.filter((a) => a.metadata?.productId === p.id || (p.assetIds || []).includes(a.id)).length,
  }));

  const stats = {
    suggested: creativeOpportunities.filter((o) => o.status === "suggested_opportunity").length,
    planned: creativeOpportunities.filter((o) => o.status === "planned").length,
    deferred: creativeOpportunities.filter((o) => o.status === "deferred").length,
    dismissed: creativeOpportunities.filter((o) => o.status === "dismissed").length,
    requested: creativeOpportunities.filter((o) => o.status === "requested").length,
    inProduction: creativeOpportunities.filter((o) => o.status === "in_production").length,
    awaitingReview: creativeOpportunities.filter((o) => o.status === "awaiting_review").length,
    revisionRequested: creativeOpportunities.filter((o) => o.status === "revision_requested").length,
    approved: creativeOpportunities.filter((o) => o.status === "approved").length,
    delivered: creativeOpportunities.filter((o) => o.status === "delivered").length,
    upcomingMoments: momentViews.filter((m) => m.status !== "cancelled" && m.status !== "achieved").length,
  };

  const warnings: string[] = [];
  if (missingItems.length >= 4) {
    warnings.push(`Complete ${missingItems.slice(0, 3).join(", ")} in Brand Profile so KeedoHub Studio has full context.`);
  }
  const urgentUncoveredMoments = momentViews.filter(
    (m) => m.status !== "cancelled" && m.status !== "achieved" && m.daysUntilTarget !== null && m.daysUntilTarget >= 0 && m.daysUntilTarget <= 14 && m.creativeCoverageStatus === "needs_creative"
  );
  if (urgentUncoveredMoments.length > 0) {
    warnings.push(
      `${urgentUncoveredMoments.length} upcoming Business Moment${urgentUncoveredMoments.length > 1 ? "s" : ""} within 14 days lack creative production coverage (${urgentUncoveredMoments[0].title}).`
    );
  }

  return {
    workspaceId: workspace.id,
    brandProfile: {
      brandName: designTokens.brandName,
      tagline: designTokens.tagline,
      industry: designTokens.industry,
      industryLabel: designTokens.industryLabel,
      subIndustry: designTokens.subIndustry || "",
      geographicMarket: designTokens.geographicMarket || "",
      businessModel: normalizedDna?.businessModel || "",
      audience: designTokens.audience,
      positioning: designTokens.positioning,
      voiceTraits: designTokens.voiceTraits,
      preferredTerms: designTokens.preferredTerms,
      thingsToAvoid: designTokens.thingsToAvoid,
      businessObjectives: normalizedDna?.businessObjectives || normalizedDna?.growthGoals || [],
      promotionalPriorities: normalizedDna?.promotionalPriorities || normalizedDna?.marketingPriorities || [],
      platforms: normalizedDna?.platforms?.length ? normalizedDna.platforms : ["Instagram", "LinkedIn", "Website"],
    },
    designTokens,
    industryProfile,
    readiness: {
      score: readinessScore,
      completedCount,
      totalCount: checks.length,
      missingItems,
      readyForProduction: completedCount >= 4,
    },
    industry: designTokens.industry,
    creativeOpportunities,
    opportunities: creativeOpportunities as any,
    kits,
    moments: momentViews,
    products: productSummaries,
    activeJobs: wsJobs.map(sanitizeJobForClient),
    brandAssets: wsAssets,
    stats,
    entitlementContext: {
      planTier,
      isPro,
      revisionLimit,
      capabilities,
    },
    warnings,
  };
}

export function buildGroundedBrandStrategyFallback(plan: BrandCreativePlan, focus?: string) {
  const activeOpps = plan.creativeOpportunities.filter(
    (o) => o.status === "suggested_opportunity" || o.status === "planned"
  );
  const topOpp = activeOpps[0] || plan.creativeOpportunities[0];
  const nextMoment = plan.moments.find((m) => m.status !== "cancelled" && m.status !== "achieved");
  const topProduct = plan.products.find((p) => p.status !== "archived");

  return {
    source: "grounded-brand-creative-os",
    focus: focus || `${plan.brandProfile.industryLabel} Creative Operations`,
    brandSummary: {
      brandName: plan.brandProfile.brandName,
      industry: plan.brandProfile.industryLabel,
      readinessScore: plan.readiness.score,
      missingFoundation: plan.readiness.missingItems,
    },
    tagline: plan.brandProfile.tagline || `${plan.brandProfile.brandName} — Crafted for ${plan.brandProfile.industryLabel}`,
    positioningStatement:
      plan.brandProfile.positioning ||
      `${plan.brandProfile.brandName} serves ${plan.brandProfile.audience || "its target customers"} in ${plan.brandProfile.industryLabel} with cohesive creative execution.`,
    suggestedTraits: plan.brandProfile.voiceTraits.length > 0
      ? plan.brandProfile.voiceTraits
      : ["Clear", "Consistent", "Craft-Focused", "Trustworthy"],
    recommendations: [
      plan.readiness.missingItems.length > 0
        ? {
            priority: "high",
            title: `Complete Brand DNA (${plan.readiness.missingItems.slice(0, 2).join(" & ")})`,
            rationale: "Studio briefs automatically inherit your Brand DNA colors, fonts, logo, and voice rules.",
            actionType: "update_brand_dna",
          }
        : {
            priority: "medium",
            title: "Brand DNA Foundation Ready",
            rationale: "Your visual and voice tokens are active for Studio commissions.",
            actionType: "review_brand_dna",
          },
      topOpp
        ? {
            priority: "high",
            title: topOpp.title,
            rationale: topOpp.rationale,
            opportunityKey: topOpp.key,
            actionType: "commission_opportunity",
          }
        : null,
      nextMoment
        ? {
            priority: "medium",
            title: `Prepare creative for "${nextMoment.title}" (${nextMoment.targetDate})`,
            rationale: `Coverage status: ${nextMoment.creativeCoverageStatus}.`,
            momentId: nextMoment.id,
            actionType: "cover_business_moment",
          }
        : {
            priority: "medium",
            title: "Add your next Business Moment",
            rationale: `Schedule a ${plan.industryProfile.typicalMoments[0]?.title || "seasonal promotion"} to align Studio deliverables ahead of time.`,
            actionType: "create_moment",
          },
      topProduct
        ? {
            priority: "medium",
            title: `Spotlight "${topProduct.name}"`,
            rationale: `Attach promotional visuals for ${topProduct.name} to keep offers ready for customer enquiries.`,
            productId: topProduct.id,
            actionType: "commission_product_spotlight",
          }
        : null,
    ].filter(Boolean),
    actionableSteps: [
      plan.readiness.missingItems.length > 0
        ? `Add ${plan.readiness.missingItems[0]} in Brand Profile`
        : "Keep Brand DNA colors, typography, and avoid rules up to date",
      topOpp ? `Pursue "${topOpp.title}" in KeedoHub Studio` : "Select a Brand Kit aligned with your industry",
      nextMoment
        ? `Confirm assets for "${nextMoment.title}" ahead of ${nextMoment.targetDate}`
        : `Schedule your next ${plan.industryProfile.shortLabel} business moment in the calendar`,
    ],
    groundedFactsUsed: {
      industry: plan.brandProfile.industry,
      productsCount: plan.products.length,
      momentsCount: plan.moments.length,
      opportunitiesCount: plan.creativeOpportunities.length,
      assetsCount: plan.brandAssets.length,
    },
  };
}

export function generateDeterministicOpportunityKey(title: string): string {
  return (
    "opp_" +
    crypto
      .createHash("sha1")
      .update(title.trim().toLowerCase())
      .digest("hex")
      .slice(0, 8)
  );
}
