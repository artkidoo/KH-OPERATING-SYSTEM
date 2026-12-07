import { db } from "../db";
import { getAudioStorageReadiness } from "../audio/audioStorage";
import { getGeminiProviderSummary } from "../ai/geminiClient";
import { getPaymentProviderStatuses } from "../billing/paymentProviders";
import { notificationService } from "../notifications/notificationService";
import { INTEGRATION_PROVIDERS } from "../../src/integrations/providerRegistry";
import type { SystemConnectionItem, SystemInventoryReport } from "../../src/types";

export async function getSystemInventory(): Promise<SystemInventoryReport> {
  const persistence = await db.getPersistenceHealth();
  const audio = getAudioStorageReadiness();
  const ai = getGeminiProviderSummary();
  const payments = getPaymentProviderStatuses();
  const email = notificationService.getAdminHealth();
  const seoConfig = db.getSeoConfig();
  const templateOverrides = db.getBusinessDocumentTemplatesOverride();
  const portfolioItems = db.getPortfolioCaseStudies(false);
  const brandRoomAssets = db.getBrandRoomAssets();
  const brandRoomIdeas = db.getBrandRoomIdeas();

  const paystack = payments.find((p) => p.provider === "paystack");
  const flutterwave = payments.find((p) => p.provider === "flutterwave");

  const coreItems: SystemConnectionItem[] = [
    {
      id: "db_persistence",
      name: persistence.engine === "postgres" ? "PostgreSQL Database" : "Persistence Engine (JSON Fallback)",
      category: "Infrastructure",
      purpose: "Stores all users, workspaces, Artist/Brand DNA, production jobs, billing, outbox, Brand Room & Portfolio records.",
      configSource: persistence.engine === "postgres" ? "DATABASE_URL / DB_ENGINE=postgres" : "DB_ENGINE=json (data/keedohub_db.json)",
      backendModule: "server/db/persistence.ts & server/db/migrations.ts (v11)",
      apiRoutes: ["/api/ready", "/api/health"],
      frontendSurface: "All authenticated & public views",
      persistence: persistence.engine === "postgres" ? "PostgreSQL kh_* JSONB tables" : "Local atomic JSON snapshot",
      status: persistence.ok ? (persistence.engine === "postgres" ? "Active" : "Fallback Active") : "Error",
      canTestSafe: true,
      honestNote:
        persistence.engine === "postgres"
          ? `Connected (${persistence.latencyMs}ms).`
          : `Running JSON fallback (${persistence.latencyMs}ms). Set DATABASE_URL for production PostgreSQL.`,
    },
    {
      id: "audio_storage",
      name: "Private Master Audio Vault",
      category: "Infrastructure",
      purpose: "Stores private WAV/MP3/FLAC release masters outside public static directories with signed range streaming.",
      configSource: audio.configuredSecret ? "AUDIO_SIGNING_SECRET" : "In-memory ephemeral signing secret fallback",
      backendModule: "server/audio/audioStorage.ts",
      apiRoutes: [
        "/api/workspaces/:workspaceId/releases/:releaseId/audio",
        "/api/audio/stream",
      ],
      frontendSurface: "Artist OS Release Detail & Audio QA",
      persistence: "Confined private filesystem directory",
      status: audio.ok && audio.writable ? (audio.configuredSecret ? "Active" : "Ready") : "Error",
      canTestSafe: true,
      honestNote: audio.configuredSecret
        ? "Private audio storage writable with durable signing secret."
        : "Storage writable; ephemeral dev signing key active until AUDIO_SIGNING_SECRET is set.",
    },
    {
      id: "billing_paystack",
      name: "Paystack Checkout & Webhooks",
      category: "Payments",
      purpose: "Handles NGN/USD workspace membership upgrades, verification, and HMAC webhook reconciliation.",
      configSource: "PAYSTACK_SECRET_KEY / PAYSTACK_WEBHOOK_SECRET",
      backendModule: "server/billing/paymentProviders.ts & server/billing/billingRoutes.ts",
      apiRoutes: ["/api/billing/checkout", "/api/billing/webhooks/paystack"],
      frontendSurface: "Membership & Billing + Admin Subscriptions",
      persistence: "subscriptions, payment_transactions, billing_webhook_events",
      status: paystack?.configured ? "Configured" : "Missing Key",
      canTestSafe: true,
      honestNote: paystack?.configured
        ? `Paystack key configured (${paystack.mode}).`
        : "PAYSTACK_SECRET_KEY not set; live Paystack checkout is disabled until configured.",
    },
    {
      id: "billing_flutterwave",
      name: "Flutterwave Checkout & Webhooks",
      category: "Payments",
      purpose: "Handles card/mobile checkout and verified webhook reconciliation across African & global currencies.",
      configSource: "FLUTTERWAVE_SECRET_KEY / FLUTTERWAVE_WEBHOOK_HASH",
      backendModule: "server/billing/paymentProviders.ts & server/billing/billingRoutes.ts",
      apiRoutes: ["/api/billing/checkout", "/api/billing/webhooks/flutterwave"],
      frontendSurface: "Membership & Billing + Admin Subscriptions",
      persistence: "subscriptions, payment_transactions, billing_webhook_events",
      status: flutterwave?.configured ? "Configured" : "Missing Key",
      canTestSafe: true,
      honestNote: flutterwave?.configured
        ? `Flutterwave key configured (${flutterwave.mode}).`
        : "FLUTTERWAVE_SECRET_KEY not set; live Flutterwave checkout is disabled until configured.",
    },
    {
      id: "ai_gemini",
      name: "Google Gemini Creative Intelligence (@google/genai)",
      category: "AI",
      purpose: "Powers Creative Brain chat, Brand Room copy assistance, and art-direction synthesis when API key is present.",
      configSource: "GEMINI_API_KEY / GEMINI_TEXT_MODEL",
      backendModule: "server/ai/geminiClient.ts & server/ai/creativeBrainService.ts",
      apiRoutes: ["/api/workspaces/:workspaceId/ai/chat", "/api/admin/brand-room/ai-compose"],
      frontendSurface: "Creative Brain + Admin Brand Room Studio",
      persistence: "Explicit fallback to deterministic editorial engine when key missing",
      status: ai.configured ? "Configured" : "Fallback Active",
      canTestSafe: true,
      honestNote: ai.configured
        ? `Gemini active (${ai.activeTextModel}).`
        : "GEMINI_API_KEY not configured; Creative Brain & Brand Room disclose deterministic Editorial Engine fallback.",
    },
    {
      id: "email_outbox",
      name: "Notification & Email Outbox Worker",
      category: "Messaging",
      purpose: "Queues transactional email notifications with retry/backoff and optional Resend/SendGrid/SMTP delivery.",
      configSource: "EMAIL_PROVIDER / RESEND_API_KEY / SENDGRID_API_KEY / SMTP_*",
      backendModule: "server/notifications/notificationService.ts & emailDeliveryService.ts",
      apiRoutes: ["/api/notifications", "/api/admin/notifications/outbox"],
      frontendSurface: "Header Notification Popover + Admin Operations Outbox",
      persistence: "notifications & notification_outbox",
      status: email.providerReadiness === "configured" ? "Configured" : "Fallback Active",
      canTestSafe: true,
      honestNote: `Active provider: ${email.activeProvider}. Worker active: ${email.workerActive ? "yes" : "no"}. ${email.stats.pending} pending outbox records.`,
    },
    {
      id: "brand_room_studio",
      name: "KeedoHub Brand Room Vector & Content Studio",
      category: "Creative Studio",
      purpose: "Generates multi-format SVG/PNG/JPEG/PDF creative assets, combinatorial evergreen ideas, and similarity checks.",
      configSource: "Built-in BrandRoomRenderer + server/domain/brandRoom.ts",
      backendModule: "server/domain/brandRoom.ts",
      apiRoutes: [
        "/api/admin/brand-room/ideas",
        "/api/admin/brand-room/ideas/saved",
        "/api/admin/brand-room/assets",
      ],
      frontendSurface: "Admin HQ -> Growth -> KeedoHub Brand Room",
      persistence: `${brandRoomAssets.length} assets · ${brandRoomIdeas.length} saved ideas`,
      status: "Active",
      canTestSafe: true,
      honestNote: "Deterministic Editorial Vector Renderer & Combinatorial Engine active; Gemini enhances copy when configured.",
    },
    {
      id: "social_distribution",
      name: "Social Sharing & Manual Publishing Log",
      category: "Creative Studio",
      purpose: "Exports assets, prepares captions/hashtags, opens WhatsApp/Facebook/X/LinkedIn share intents, and logs manual posts.",
      configSource: "Client BrandRoomShareModal + Web Share API",
      backendModule: "server/routes.ts (/admin/brand-room/assets/:assetId/publish)",
      apiRoutes: ["/api/admin/brand-room/assets/:assetId/publish"],
      frontendSurface: "Admin Brand Room Share Modal & Calendar",
      persistence: "brand_room_assets[].publicationLog",
      status: "Manual Mode",
      canTestSafe: false,
      honestNote: "Honest manual & Web Share workflow. No fabricated automatic Instagram/Meta OAuth auto-posting.",
    },
    {
      id: "portfolio_cms",
      name: "Public Portfolio Case Studies CMS",
      category: "Discoverability",
      purpose: "Manages Artist & Business work samples with strict confidentiality and client approval publishing gates.",
      configSource: "DB portfolio_case_studies collection",
      backendModule: "server/db.ts & server/routes.ts",
      apiRoutes: ["/api/public/portfolio", "/api/admin/cms/portfolio"],
      frontendSurface: "Homepage Selected Work, /portfolio, Admin Creative/Growth CMS",
      persistence: `${portfolioItems.length} total items (${db.getPortfolioCaseStudies(true).length} public)`,
      status: "Active",
      canTestSafe: true,
      honestNote: "Enforces clientApproval === true and visibility !== 'confidential' before any item appears publicly.",
    },
    {
      id: "seo_discoverability",
      name: "SEO, Sitemap, Robots & Schema.org Engine",
      category: "Discoverability",
      purpose: "Serves dynamic /robots.txt & /sitemap.xml, manages SeoHead JSON-LD metadata, and stores verification keys.",
      configSource: "platform_settings.seoConfig",
      backendModule: "server/seo/seoService.ts",
      apiRoutes: ["/robots.txt", "/sitemap.xml", "/api/public/seo", "/api/admin/seo/audit"],
      frontendSurface: "SeoHead.tsx + Admin HQ -> Growth -> SEO & Discoverability",
      persistence: "platform_settings.seoConfig",
      status: seoConfig.googleSiteVerification || seoConfig.ga4MeasurementId ? "Configured" : "Ready",
      canTestSafe: true,
      honestNote:
        seoConfig.googleSiteVerification || seoConfig.ga4MeasurementId
          ? "Sitemap, robots, Schema.org, and verification tokens active."
          : "Sitemap, robots.txt & Schema.org active; Google Search Console & GA4 verification tokens not configured.",
    },
    {
      id: "business_doc_templates",
      name: "Business Document Templates Persistence",
      category: "Creative Studio",
      purpose: "Persists admin-customized and enabled Business Documents Studio templates in the database with local cache fallback.",
      configSource: "platform_settings.businessDocumentTemplates",
      backendModule: "server/db.ts & server/routes.ts",
      apiRoutes: ["/api/public/document-templates", "/api/admin/document-templates"],
      frontendSurface: "BusinessDocumentsStudio.tsx & Admin Document Templates",
      persistence: templateOverrides ? "Database platform_settings (custom override)" : "Default seeded templates (DB sync ready)",
      status: "Active",
      canTestSafe: true,
      honestNote: "Synced across Admin HQ and Brand Workspace Documents Studio via database persistence.",
    },
  ];

  // Add all 25 metadata-only provider catalog definitions honestly
  const externalConnectors: SystemConnectionItem[] = INTEGRATION_PROVIDERS.map((p) => ({
    id: `ext_${p.id}`,
    name: p.name,
    category: "External Workspace Connectors",
    purpose: p.description,
    configSource: `${p.badge} (${p.authType}) — No live OAuth secrets configured`,
    backendModule: "src/integrations/providerRegistry.ts + server/integrations/serverIntegrationService.ts",
    apiRoutes: ["/api/workspaces/:workspaceId/integrations"],
    frontendSurface: "Removed / Planned Integrations Registry",
    persistence: "Workspace metadata descriptor only (no third-party tokens stored)",
    status: "Metadata Only",
    canTestSafe: false,
    honestNote: `Catalog metadata connector (${p.category}). Live ${p.authType} synchronization is not connected in this environment.`,
  }));

  const items = [...coreItems, ...externalConnectors];
  const operational = items.filter((i) =>
    ["Active", "Configured", "Ready", "Fallback Active", "Manual Mode"].includes(i.status)
  ).length;
  const notConfigured = items.filter((i) => ["Missing Key", "Disabled", "Error"].includes(i.status)).length;
  const metadataOnly = items.filter((i) => i.status === "Metadata Only").length;

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      total: items.length,
      operational,
      notConfigured,
      metadataOnly,
    },
    items,
  };
}

export async function testSystemConnectionSafe(serviceId: string): Promise<{
  ok: boolean;
  serviceId: string;
  checkedAt: string;
  status: string;
  detail: string;
}> {
  const checkedAt = new Date().toISOString();
  switch (serviceId) {
    case "db_persistence": {
      const health = await db.getPersistenceHealth();
      return {
        ok: health.ok,
        serviceId,
        checkedAt,
        status: health.ok ? (health.engine === "postgres" ? "Active" : "Fallback Active") : "Error",
        detail: `${health.engine.toUpperCase()} persistence responded in ${health.latencyMs}ms.`,
      };
    }
    case "audio_storage": {
      const audio = getAudioStorageReadiness();
      return {
        ok: Boolean(audio.ok && audio.writable),
        serviceId,
        checkedAt,
        status: audio.ok && audio.writable ? "Active" : "Error",
        detail: audio.ok && audio.writable
          ? `Audio directory writable (durableSecret=${audio.configuredSecret}).`
          : "Audio directory failed write readiness check.",
      };
    }
    case "ai_gemini": {
      const ai = getGeminiProviderSummary();
      return {
        ok: true,
        serviceId,
        checkedAt,
        status: ai.configured ? "Active" : "Fallback Active",
        detail: ai.configured
          ? `Gemini key present (${ai.activeTextModel}).`
          : "GEMINI_API_KEY not configured; deterministic Editorial Engine fallback active.",
      };
    }
    case "billing_paystack":
    case "billing_flutterwave": {
      const target = serviceId.replace("billing_", "");
      const status = getPaymentProviderStatuses().find((p) => p.provider === target);
      return {
        ok: Boolean(status?.configured),
        serviceId,
        checkedAt,
        status: status?.configured ? "Active" : "Not Configured",
        detail: status?.configured
          ? `${status.provider} secret configured (${status.mode}).`
          : `${target} secret key missing in environment.`,
      };
    }
    case "email_outbox": {
      const health = notificationService.getAdminHealth();
      return {
        ok: true,
        serviceId,
        checkedAt,
        status: health.providerReadiness === "configured" ? "Active" : "Fallback Active",
        detail: `Provider=${health.activeProvider}, Readiness=${health.providerReadiness}, Worker=${health.workerActive ? "active" : "stopped"}, Pending=${health.stats.pending}.`,
      };
    }
    case "seo_discoverability": {
      const cfg = db.getSeoConfig();
      return {
        ok: Boolean(cfg.siteUrl),
        serviceId,
        checkedAt,
        status: cfg.siteUrl ? "Active" : "Not Configured",
        detail: `Sitemap & robots active for ${cfg.siteUrl}; ${db.getCmsBlogPosts(true).length} blog posts + ${db.getPortfolioCaseStudies(true).length} public portfolio items.`,
      };
    }
    default: {
      const found = (await getSystemInventory()).items.find((i) => i.id === serviceId);
      if (!found) {
        return { ok: false, serviceId, checkedAt, status: "Error", detail: "Unknown service identifier." };
      }
      return {
        ok: !["Error", "Missing Key"].includes(found.status),
        serviceId,
        checkedAt,
        status: found.status,
        detail: found.honestNote,
      };
    }
  }
}

export const getSystemConnectionsInventory = getSystemInventory;
export const testConnectionService = testSystemConnectionSafe;
