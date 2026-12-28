import { resolvePersistenceConfig } from "../db/persistence";
import { resolvePaystackConfig } from "../billing/paymentProviders";
import { emailDeliveryService } from "../notifications/emailDeliveryService";

const WEAK_SECRET_PATTERNS = new Set([
  "secret",
  "changeme",
  "change-me",
  "replace-me",
  "replace_me",
  "default",
  "dev",
  "test",
  "password",
  "admin",
  "123456",
  "12345678",
  "your_secret_here",
  "keedohub_secret",
]);

export function getRuntimeMode(env: NodeJS.ProcessEnv = process.env): "production" | "development" | "test" {
  const raw = (env.NODE_ENV || "").toLowerCase().trim();
  if (raw === "production") return "production";
  if (raw === "test" || Boolean(env.NODE_TEST_CONTEXT)) return "test";
  return "development";
}

export function isStrongSecret(value: string | undefined | null, minLength = 32): boolean {
  const trimmed = (value || "").trim();
  if (trimmed.length < minLength) return false;
  const lower = trimmed.toLowerCase();
  if (WEAK_SECRET_PATTERNS.has(lower)) return false;
  if (/^(.)\1+$/.test(trimmed)) return false;
  return true;
}

export function isStrongAdminPassword(value: string | undefined | null): boolean {
  const trimmed = (value || "").trim();
  if (trimmed.length < 12) return false;
  const lower = trimmed.toLowerCase();
  if (WEAK_SECRET_PATTERNS.has(lower)) return false;
  if (lower.includes("changeme") || lower === "password123!" || lower === "supersecret") return false;
  return true;
}

export function resolveTrustProxySetting(env: NodeJS.ProcessEnv = process.env): boolean | number | string {
  const raw = (env.TRUST_PROXY || "").trim();
  if (!raw) {
    return 1;
  }
  const lower = raw.toLowerCase();
  if (lower === "false" || lower === "0" || lower === "off") return false;
  if (lower === "true") return true;
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    if (Number.isInteger(num) && num >= 0 && num <= 10) return num;
  }
  return raw;
}

export interface ProductionConfigValidationReport {
  mode: "production" | "development" | "test";
  strictValidationEnabled: boolean;
  strictProductionReady: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    persistenceEngine: "postgres" | "json";
    databaseConfigured: boolean;
    durableSigningSecretConfigured: boolean;
    campaignMediaSigningSecretConfigured: boolean;
    objectStorageConfigured: boolean;
    appBaseUrlValid: boolean;
    demoModeEnabled: boolean;
    geminiConfigured: boolean;
    emailConfigured: boolean;
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
    adminBootstrapConfigured: boolean;
    privateAudioDirConfigured: boolean;
  };
}

export function validateProductionConfig(env: NodeJS.ProcessEnv = process.env): ProductionConfigValidationReport {
  const mode = getRuntimeMode(env);
  const isProd = mode === "production";
  const strictValidationEnabled = (env.STRICT_PRODUCTION_VALIDATION || "").toLowerCase().trim() === "true";

  const errors: string[] = [];
  const warnings: string[] = [];

  let persistenceEngine: "postgres" | "json" = "json";
  try {
    persistenceEngine = resolvePersistenceConfig(env).engine;
  } catch (err: any) {
    errors.push(err?.message || "Invalid DB_ENGINE / DATABASE_URL configuration.");
  }

  const databaseUrl = (env.DATABASE_URL || "").trim();
  if (isProd && persistenceEngine !== "postgres") {
    errors.push("DATABASE_URL is not configured; production requires durable PostgreSQL (DB_ENGINE=postgres).");
  }

  const audioSecret = (env.KEEDOHUB_AUDIO_SIGNING_SECRET || "").trim();
  const sessionSecret = (env.SESSION_SECRET || "").trim();
  const campaignMediaSecret = (env.CAMPAIGN_MEDIA_SIGNING_SECRET || "").trim();
  const effectiveSigningSecret = audioSecret || sessionSecret;
  const durableSigningSecretConfigured = isStrongSecret(effectiveSigningSecret, 32);
  const campaignMediaSigningSecretConfigured = isStrongSecret(campaignMediaSecret, 32);

  if (isProd && !durableSigningSecretConfigured) {
    errors.push(
      "A strong signing secret (>= 32 characters) is required in production via KEEDOHUB_AUDIO_SIGNING_SECRET or SESSION_SECRET."
    );
  } else {
    if (isProd && sessionSecret && !isStrongSecret(sessionSecret, 32)) {
      errors.push("SESSION_SECRET is too weak for production (requires >= 32 non-default characters).");
    }
    if (isProd && audioSecret && !isStrongSecret(audioSecret, 32)) {
      errors.push("KEEDOHUB_AUDIO_SIGNING_SECRET is too weak for production (requires >= 32 non-default characters).");
    }
    if (isProd && !audioSecret && durableSigningSecretConfigured) {
      warnings.push("KEEDOHUB_AUDIO_SIGNING_SECRET is unset; falling back to SESSION_SECRET for signed audio tokens.");
    }
  }

  if (isProd && !campaignMediaSigningSecretConfigured) {
    errors.push(
      "CAMPAIGN_MEDIA_SIGNING_SECRET is required in production (>= 32 non-default characters); ephemeral or fallback signing keys are disabled in production."
    );
  }

  const devBypassEnabled =
    (env.ALLOW_DEV_LOGIN || "").toLowerCase().trim() === "true" ||
    (env.DISABLE_AUTH || "").toLowerCase().trim() === "true";
  if (isProd && devBypassEnabled) {
    errors.push("Development auth bypass flags (ALLOW_DEV_LOGIN / DISABLE_AUTH) are forbidden in production.");
  }

  const appBaseUrl = (env.APP_BASE_URL || "").trim();
  let appBaseUrlValid = false;
  if (appBaseUrl) {
    try {
      const parsed = new URL(appBaseUrl);
      if (parsed.protocol === "https:" || (!isProd && parsed.protocol === "http:")) {
        appBaseUrlValid = true;
      } else if (isProd) {
        errors.push("APP_BASE_URL must use https:// in production.");
      }
    } catch {
      errors.push("APP_BASE_URL is not a valid URL.");
    }
  } else if (isProd) {
    errors.push("APP_BASE_URL is not configured; required in production for verified payment callback URLs and canonical origin handling.");
  }

  const demoEnabled = isProd
    ? (env.ALLOW_DEMO_MODE || "").toLowerCase().trim() === "true"
    : (env.ALLOW_DEMO_MODE || "true").toLowerCase().trim() !== "false";

  if (isProd && demoEnabled) {
    warnings.push("ALLOW_DEMO_MODE=true is enabled in production; ensure this is strictly a staging/preview environment.");
  }

  const adminEmail = (env.ADMIN_BOOTSTRAP_EMAIL || "").trim();
  const adminPassword = env.ADMIN_BOOTSTRAP_PASSWORD || "";
  const adminBootstrapConfigured = Boolean(adminEmail && adminPassword);
  if ((adminEmail && !adminPassword) || (!adminEmail && adminPassword)) {
    warnings.push("Partial admin bootstrap configuration detected: set both ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD, or unset both.");
  }
  if (isProd && adminBootstrapConfigured && !isStrongAdminPassword(adminPassword)) {
    errors.push("ADMIN_BOOTSTRAP_PASSWORD is too weak for production (requires >= 12 non-default characters).");
  }

  const paystackCfg = resolvePaystackConfig(env);
  if (paystackCfg.configError) {
    if (paystackCfg.hasLegacyTestKeyInProdWithoutFlag) {
      warnings.push(paystackCfg.configError);
    } else if (isProd || paystackCfg.explicitLiveMode || paystackCfg.explicitTestMode) {
      errors.push(paystackCfg.configError);
    } else {
      warnings.push(paystackCfg.configError);
    }
  } else if (isProd && paystackCfg.isTestMode && paystackCfg.runtimeConfigured) {
    warnings.push(
      "Paystack Test Mode is explicitly enabled in production; checkout is restricted to designated administrator and allowlisted test accounts only."
    );
  }

  const flwSecret = (env.FLW_SECRET_KEY || "").trim();
  const flwHash = (env.FLW_SECRET_HASH || "").trim();
  if (isProd && flwSecret && !flwHash) {
    errors.push("FLW_SECRET_KEY is configured without FLW_SECRET_HASH; Flutterwave webhook verification would fail.");
  }

  const storageDriverRaw = (env.KEEDOHUB_OBJECT_STORAGE_DRIVER || "").trim().toLowerCase();
  const isRemoteStorageDriver =
    storageDriverRaw === "s3_compatible" ||
    storageDriverRaw === "r2" ||
    storageDriverRaw === "cloudflare_r2";
  const s3Endpoint = (env.OBJECT_STORAGE_ENDPOINT || "").trim();
  const s3Bucket = (env.OBJECT_STORAGE_BUCKET || "").trim();
  const s3Key = (env.OBJECT_STORAGE_ACCESS_KEY_ID || "").trim();
  const s3Secret = (env.OBJECT_STORAGE_SECRET_ACCESS_KEY || "").trim();
  const objectStorageConfigured =
    isRemoteStorageDriver && Boolean(s3Endpoint && s3Bucket && s3Key && s3Secret);
  if (isProd && isRemoteStorageDriver && !objectStorageConfigured) {
    errors.push(
      "KEEDOHUB_OBJECT_STORAGE_DRIVER=s3_compatible (or r2) requires OBJECT_STORAGE_ENDPOINT, OBJECT_STORAGE_BUCKET, OBJECT_STORAGE_ACCESS_KEY_ID, and OBJECT_STORAGE_SECRET_ACCESS_KEY."
    );
  } else if (isProd && !isRemoteStorageDriver) {
    warnings.push(
      "KEEDOHUB_OBJECT_STORAGE_DRIVER is not set to s3_compatible; local disk media storage is unsuitable for ephemeral or multi-instance production deployments."
    );
  }

  const geminiConfigured = Boolean((env.GEMINI_API_KEY || "").trim());
  const emailReadiness = emailDeliveryService.getReadiness(env);
  const emailConfigured = Boolean((env.RESEND_API_KEY || "").trim());
  const emailFrom = (env.EMAIL_FROM || "").trim();
  const privateAudioDirConfigured = Boolean((env.KEEDOHUB_PRIVATE_AUDIO_DIR || "").trim());

  if (isProd && !geminiConfigured) {
    warnings.push("GEMINI_API_KEY is not configured; Creative Brain and AI features will run in deterministic algorithmic fallback mode.");
  }
  if (isProd && !emailConfigured) {
    warnings.push("RESEND_API_KEY is unset; outbound transactional emails are disabled.");
  } else if (isProd) {
    for (const issue of emailReadiness.issues) {
      warnings.push(issue);
    }
    for (const warn of emailReadiness.warnings) {
      warnings.push(warn);
    }
  }
  if (isProd && !paystackCfg.runtimeConfigured && !paystackCfg.hasLegacyTestKeyInProdWithoutFlag && !flwSecret) {
    warnings.push("No payment gateway secret keys (PAYSTACK_SECRET_KEY / FLW_SECRET_KEY) configured; self-serve billing checkout will return 503.");
  }
  if (isProd && !privateAudioDirConfigured && !objectStorageConfigured) {
    warnings.push("KEEDOHUB_PRIVATE_AUDIO_DIR is unset; defaulting to ./storage/private_audio (mount persistent disk or configure Cloudflare R2 / S3 object storage in production).");
  }

  const hasMusicCreds = Boolean(
    (env.SPOTIFY_CLIENT_ID || "").trim() ||
      (env.APPLE_MUSIC_KEY_ID || "").trim() ||
      (env.YOUTUBE_CLIENT_ID || env.GOOGLE_CLIENT_ID || "").trim()
  );
  if (isProd && hasMusicCreds && !isStrongSecret(env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY, 32)) {
    warnings.push(
      "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY is not configured (>= 32 chars); Connected Music token vault will reject or fall back to SESSION_SECRET."
    );
  }

  return {
    mode,
    strictValidationEnabled,
    strictProductionReady: errors.length === 0,
    errors,
    warnings,
    summary: {
      persistenceEngine,
      databaseConfigured: Boolean(databaseUrl),
      durableSigningSecretConfigured,
      campaignMediaSigningSecretConfigured,
      objectStorageConfigured,
      appBaseUrlValid,
      demoModeEnabled: demoEnabled,
      geminiConfigured,
      emailConfigured,
      paystackConfigured: Boolean(paystackCfg.runtimeConfigured || paystackCfg.hasLegacyTestKeyInProdWithoutFlag),
      flutterwaveConfigured: Boolean(flwSecret && flwHash),
      adminBootstrapConfigured,
      privateAudioDirConfigured,
    },
  };
}
