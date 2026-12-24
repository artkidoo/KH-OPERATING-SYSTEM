import crypto from "crypto";
import { isFullSystemAdmin } from "../security/guards";

export type PaymentProviderId = "paystack" | "flutterwave";
export type BillingCurrency = "NGN" | "USD";
export type PaymentEnvironmentMode = "live" | "test";

export interface PaymentProviderStatus {
  provider: PaymentProviderId;
  label: string;
  configured: boolean;
  webhookConfigured: boolean;
  mode: PaymentEnvironmentMode | "unconfigured";
  missingEnvVars: string[];
  supportedCurrencies: BillingCurrency[];
  supportsDirectCheckout: boolean;
  summary: string;
  configError?: string;
  configCode?: string;
  testModeExplicit?: boolean;
  publicKey?: string;
  designatedTestOnly?: boolean;
}

export interface ResolvedPaystackConfig {
  mode: PaymentEnvironmentMode | "unconfigured";
  isTestMode: boolean;
  explicitTestMode: boolean;
  explicitLiveMode: boolean;
  runtimeConfigured: boolean;
  webhookConfigured: boolean;
  secretKey: string;
  publicKey: string;
  webhookSecret: string;
  missingEnvVars: string[];
  configError?: string;
  configCode?: string;
  hasLegacyTestKeyInProdWithoutFlag: boolean;
  allowedTestEmails: string[];
}

export interface InitializeCheckoutParams {
  provider: PaymentProviderId;
  reference: string;
  email: string;
  amount: number;
  currency: BillingCurrency;
  callbackUrl: string;
  metadata: {
    workspaceId: string;
    userId: string;
    planCode: string;
    billingInterval: "monthly" | "annual";
    subscriptionId?: string;
    customerName?: string;
    purchaseType?: "membership" | "release_activation";
    releaseId?: string;
  };
}

export interface InitializeCheckoutResult {
  provider: PaymentProviderId;
  reference: string;
  authorizationUrl: string;
  accessCode?: string;
  providerTransactionId?: string;
  paymentMode?: PaymentEnvironmentMode;
  isTestTransaction?: boolean;
}

export interface VerifyProviderTransactionParams {
  provider: PaymentProviderId;
  reference: string;
  providerTransactionId?: string;
  expectedAmount: number;
  expectedCurrency: BillingCurrency;
  expectedWorkspaceId?: string;
  expectedMode?: PaymentEnvironmentMode;
  expectedReleaseId?: string;
  expectedPurchaseType?: "membership" | "release_activation";
}

export interface VerifyProviderTransactionResult {
  outcome: "succeeded" | "failed" | "pending";
  provider: PaymentProviderId;
  reference: string;
  providerReference?: string;
  amount: number;
  currency: BillingCurrency;
  paidAt?: string;
  failureReason?: string;
  customerId?: string;
  subscriptionCode?: string;
  rawStatus?: string;
  domain?: string;
  paymentMode?: PaymentEnvironmentMode;
  isTestTransaction?: boolean;
  metadata?: Record<string, unknown>;
}

export type BillingHttpTransport = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
  }
) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

const defaultHttpTransport: BillingHttpTransport = async (url, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, {
      method: init.method,
      headers: init.headers,
      body: init.body,
      signal: controller.signal,
    });
    return {
      ok: res.ok,
      status: res.status,
      json: () => res.json(),
    };
  } finally {
    clearTimeout(timer);
  }
};

let activeTransport: BillingHttpTransport = defaultHttpTransport;

export function setBillingHttpTransport(transport?: BillingHttpTransport | null): void {
  activeTransport = transport || defaultHttpTransport;
}

export class PaymentProviderError extends Error {
  code: string;
  httpStatus: number;
  provider: PaymentProviderId;

  constructor(provider: PaymentProviderId, code: string, message: string, httpStatus = 502) {
    super(message);
    this.name = "PaymentProviderError";
    this.provider = provider;
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function parsePaystackTestAllowlist(raw?: string): string[] {
  if (!raw || typeof raw !== "string") return [];
  const unique = new Set<string>();
  for (const token of raw.split(",")) {
    const clean = token.trim().toLowerCase();
    if (clean && clean.includes("@")) {
      unique.add(clean);
    }
  }
  return Array.from(unique);
}

export function isDesignatedPaystackTestAccount(
  user: { systemRole?: string; email?: string } | undefined | null,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (!user) return false;
  const email = (user.email || "").trim().toLowerCase();
  if (email.endsWith("@keedohub.demo")) return false;
  if (isFullSystemAdmin(user.systemRole)) return true;
  if (!email) return false;
  const allowlist = parsePaystackTestAllowlist(env.PAYSTACK_TEST_ALLOWED_EMAILS);
  return allowlist.includes(email);
}

export function resolvePaystackConfig(env: NodeJS.ProcessEnv = process.env): ResolvedPaystackConfig {
  const runtimeMode = (env.NODE_ENV || "").trim().toLowerCase();
  const isProd = runtimeMode === "production";

  const rawMode = (env.PAYSTACK_MODE || "").trim().toLowerCase();
  const rawTestFlag = (env.PAYSTACK_TEST_MODE || "").trim().toLowerCase();

  const liveSecret = (env.PAYSTACK_SECRET_KEY || "").trim();
  const livePublic = (env.PAYSTACK_PUBLIC_KEY || "").trim();
  const liveWebhookSecret = (env.PAYSTACK_WEBHOOK_SECRET || "").trim();

  const testSecret = (env.PAYSTACK_TEST_SECRET_KEY || "").trim();
  const testPublic = (env.PAYSTACK_TEST_PUBLIC_KEY || "").trim();
  const testWebhookSecret = (env.PAYSTACK_TEST_WEBHOOK_SECRET || "").trim();
  const allowedTestEmails = parsePaystackTestAllowlist(env.PAYSTACK_TEST_ALLOWED_EMAILS);

  // Validate explicit flag values
  if (rawMode && rawMode !== "live" && rawMode !== "test") {
    return {
      mode: "unconfigured",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: false,
      runtimeConfigured: false,
      webhookConfigured: false,
      secretKey: "",
      publicKey: "",
      webhookSecret: "",
      missingEnvVars: ["PAYSTACK_MODE"],
      configError: `Invalid PAYSTACK_MODE='${rawMode}'. Allowed values are 'live' or 'test'.`,
      configCode: "CONFIGURATION_INCONSISTENT",
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }
  if (rawTestFlag && rawTestFlag !== "true" && rawTestFlag !== "false") {
    return {
      mode: "unconfigured",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: false,
      runtimeConfigured: false,
      webhookConfigured: false,
      secretKey: "",
      publicKey: "",
      webhookSecret: "",
      missingEnvVars: ["PAYSTACK_TEST_MODE"],
      configError: `Invalid PAYSTACK_TEST_MODE='${rawTestFlag}'. Allowed values are 'true' or 'false'.`,
      configCode: "CONFIGURATION_INCONSISTENT",
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }
  if (rawMode === "live" && rawTestFlag === "true") {
    return {
      mode: "unconfigured",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: true,
      runtimeConfigured: false,
      webhookConfigured: false,
      secretKey: "",
      publicKey: "",
      webhookSecret: "",
      missingEnvVars: ["PAYSTACK_MODE", "PAYSTACK_TEST_MODE"],
      configError: "Conflicting Paystack configuration: PAYSTACK_MODE=live cannot be combined with PAYSTACK_TEST_MODE=true.",
      configCode: "CONFIGURATION_INCONSISTENT",
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  const explicitLiveMode = rawMode === "live";
  const explicitTestMode = rawMode === "test" || rawTestFlag === "true";

  // 1. Explicit Test Mode
  if (explicitTestMode) {
    // Reject live secret/public keys when explicitly running Test Mode
    if (testSecret && testSecret.startsWith("sk_live_")) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_SECRET_KEY"],
        configError: "PAYSTACK_TEST_SECRET_KEY must be a Paystack test secret key (sk_test_*), never a live key.",
        configCode: "TEST_MODE_LIVE_KEY_FORBIDDEN",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (testSecret && !testSecret.startsWith("sk_test_")) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_SECRET_KEY"],
        configError: "PAYSTACK_TEST_SECRET_KEY must start with 'sk_test_'.",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }

    let resolvedTestSecret = testSecret;
    if (!resolvedTestSecret && liveSecret) {
      if (liveSecret.startsWith("sk_live_")) {
        return {
          mode: "test",
          isTestMode: true,
          explicitTestMode: true,
          explicitLiveMode: false,
          runtimeConfigured: false,
          webhookConfigured: false,
          secretKey: "",
          publicKey: "",
          webhookSecret: "",
          missingEnvVars: ["PAYSTACK_TEST_SECRET_KEY"],
          configError:
            "Paystack Test Mode cannot use a live secret key (sk_live_*). Set PAYSTACK_TEST_SECRET_KEY (sk_test_*).",
          configCode: "TEST_MODE_LIVE_KEY_FORBIDDEN",
          hasLegacyTestKeyInProdWithoutFlag: false,
          allowedTestEmails,
        };
      }
      if (liveSecret.startsWith("sk_test_")) {
        resolvedTestSecret = liveSecret;
      } else {
        return {
          mode: "test",
          isTestMode: true,
          explicitTestMode: true,
          explicitLiveMode: false,
          runtimeConfigured: false,
          webhookConfigured: false,
          secretKey: "",
          publicKey: "",
          webhookSecret: "",
          missingEnvVars: ["PAYSTACK_TEST_SECRET_KEY"],
          configError: "Paystack Test Mode requires an sk_test_* key in PAYSTACK_TEST_SECRET_KEY.",
          configCode: "CONFIGURATION_INCONSISTENT",
          hasLegacyTestKeyInProdWithoutFlag: false,
          allowedTestEmails,
        };
      }
    }

    if (testPublic && testPublic.startsWith("pk_live_")) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_PUBLIC_KEY"],
        configError: "PAYSTACK_TEST_PUBLIC_KEY must be a Paystack test public key (pk_test_*), never pk_live_*.",
        configCode: "TEST_MODE_LIVE_KEY_FORBIDDEN",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (testPublic && !testPublic.startsWith("pk_test_")) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_PUBLIC_KEY"],
        configError: "PAYSTACK_TEST_PUBLIC_KEY must start with 'pk_test_'.",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (!testPublic && livePublic.startsWith("pk_live_") && !testSecret) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_PUBLIC_KEY"],
        configError: "Paystack Test Mode cannot pair with a live public key (pk_live_*).",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }

    const resolvedTestPublic = testPublic || (livePublic.startsWith("pk_test_") ? livePublic : "");
    if (resolvedTestPublic && !resolvedTestSecret) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: resolvedTestPublic,
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_SECRET_KEY"],
        configError: "Paystack test public key is set without PAYSTACK_TEST_SECRET_KEY.",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }

    if (!resolvedTestSecret) {
      return {
        mode: "test",
        isTestMode: true,
        explicitTestMode: true,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_SECRET_KEY"],
        configError: "Paystack Test Mode is enabled, but PAYSTACK_TEST_SECRET_KEY (sk_test_*) is missing.",
        configCode: "PROVIDER_NOT_CONFIGURED",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }

    const resolvedWebhookSecret = testWebhookSecret || resolvedTestSecret;
    return {
      mode: "test",
      isTestMode: true,
      explicitTestMode: true,
      explicitLiveMode: false,
      runtimeConfigured: true,
      webhookConfigured: Boolean(resolvedWebhookSecret),
      secretKey: resolvedTestSecret,
      publicKey: resolvedTestPublic,
      webhookSecret: resolvedWebhookSecret,
      missingEnvVars: [],
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  // 2. Explicit Live Mode
  if (explicitLiveMode) {
    if (liveSecret.startsWith("sk_test_")) {
      return {
        mode: "live",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: true,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_SECRET_KEY"],
        configError: "Live Paystack mode refuses test secret credentials (sk_test_*). Configure sk_live_* in PAYSTACK_SECRET_KEY.",
        configCode: "LIVE_MODE_TEST_KEY_FORBIDDEN",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (liveSecret && !liveSecret.startsWith("sk_live_")) {
      return {
        mode: "live",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: true,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_SECRET_KEY"],
        configError: "PAYSTACK_MODE=live requires PAYSTACK_SECRET_KEY to start with 'sk_live_'.",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (livePublic && livePublic.startsWith("pk_test_")) {
      return {
        mode: "live",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: true,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_PUBLIC_KEY"],
        configError: "Live Paystack mode cannot use a test public key (pk_test_*).",
        configCode: "LIVE_MODE_TEST_KEY_FORBIDDEN",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (livePublic && !liveSecret) {
      return {
        mode: "live",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: true,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: livePublic,
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_SECRET_KEY"],
        configError: "PAYSTACK_PUBLIC_KEY is set without PAYSTACK_SECRET_KEY.",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (!liveSecret) {
      return {
        mode: "unconfigured",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: true,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_SECRET_KEY"],
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }

    const resolvedLiveWebhook = liveWebhookSecret || liveSecret;
    return {
      mode: "live",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: true,
      runtimeConfigured: true,
      webhookConfigured: Boolean(resolvedLiveWebhook),
      secretKey: liveSecret,
      publicKey: livePublic,
      webhookSecret: resolvedLiveWebhook,
      missingEnvVars: [],
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  // 3. No explicit PAYSTACK_MODE / PAYSTACK_TEST_MODE flag set
  if (livePublic && !liveSecret) {
    return {
      mode: "unconfigured",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: false,
      runtimeConfigured: false,
      webhookConfigured: false,
      secretKey: "",
      publicKey: livePublic,
      webhookSecret: "",
      missingEnvVars: ["PAYSTACK_SECRET_KEY"],
      configError: "PAYSTACK_PUBLIC_KEY is configured without PAYSTACK_SECRET_KEY.",
      configCode: "CONFIGURATION_INCONSISTENT",
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  if (liveSecret.startsWith("sk_live_")) {
    if (livePublic && livePublic.startsWith("pk_test_")) {
      return {
        mode: "unconfigured",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_PUBLIC_KEY"],
        configError: "Paystack live secret key (sk_live_*) cannot be paired with test public key (pk_test_*).",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    const resolvedWebhook = liveWebhookSecret || liveSecret;
    return {
      mode: "live",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: false,
      runtimeConfigured: true,
      webhookConfigured: Boolean(resolvedWebhook),
      secretKey: liveSecret,
      publicKey: livePublic,
      webhookSecret: resolvedWebhook,
      missingEnvVars: [],
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  if (liveSecret.startsWith("sk_test_")) {
    if (livePublic && livePublic.startsWith("pk_live_")) {
      return {
        mode: "unconfigured",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_PUBLIC_KEY"],
        configError: "Paystack test secret key (sk_test_*) cannot be paired with live public key (pk_live_*).",
        configCode: "CONFIGURATION_INCONSISTENT",
        hasLegacyTestKeyInProdWithoutFlag: false,
        allowedTestEmails,
      };
    }
    if (isProd) {
      // Fail closed in production unless PAYSTACK_TEST_MODE=true or PAYSTACK_MODE=test is explicitly enabled
      return {
        mode: "unconfigured",
        isTestMode: false,
        explicitTestMode: false,
        explicitLiveMode: false,
        runtimeConfigured: false,
        webhookConfigured: false,
        secretKey: "",
        publicKey: "",
        webhookSecret: "",
        missingEnvVars: ["PAYSTACK_TEST_MODE"],
        configError:
          "Paystack test secret key (sk_test_*) requires explicit PAYSTACK_TEST_MODE=true (or PAYSTACK_MODE=test) in production.",
        configCode: "TEST_MODE_NOT_EXPLICITLY_ENABLED",
        hasLegacyTestKeyInProdWithoutFlag: true,
        allowedTestEmails,
      };
    }
    const resolvedWebhook = testWebhookSecret || liveWebhookSecret || liveSecret;
    return {
      mode: "test",
      isTestMode: true,
      explicitTestMode: false,
      explicitLiveMode: false,
      runtimeConfigured: true,
      webhookConfigured: Boolean(resolvedWebhook),
      secretKey: liveSecret,
      publicKey: livePublic,
      webhookSecret: resolvedWebhook,
      missingEnvVars: [],
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  if (liveSecret) {
    // Non-empty key with unrecognized prefix
    return {
      mode: "unconfigured",
      isTestMode: false,
      explicitTestMode: false,
      explicitLiveMode: false,
      runtimeConfigured: false,
      webhookConfigured: false,
      secretKey: "",
      publicKey: "",
      webhookSecret: "",
      missingEnvVars: ["PAYSTACK_SECRET_KEY"],
      configError: "PAYSTACK_SECRET_KEY has an unrecognized prefix; expected 'sk_live_*' or 'sk_test_*'.",
      configCode: "CONFIGURATION_INCONSISTENT",
      hasLegacyTestKeyInProdWithoutFlag: false,
      allowedTestEmails,
    };
  }

  return {
    mode: "unconfigured",
    isTestMode: false,
    explicitTestMode: false,
    explicitLiveMode: false,
    runtimeConfigured: false,
    webhookConfigured: false,
    secretKey: "",
    publicKey: "",
    webhookSecret: "",
    missingEnvVars: ["PAYSTACK_SECRET_KEY"],
    hasLegacyTestKeyInProdWithoutFlag: false,
    allowedTestEmails,
  };
}

export function shouldEnforcePaystackTestAccountRestriction(
  config: ResolvedPaystackConfig = resolvePaystackConfig(),
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (!config.isTestMode) return false;
  const isProd = (env.NODE_ENV || "").trim().toLowerCase() === "production";
  return config.explicitTestMode || isProd;
}

export function isPaystackTestModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const cfg = resolvePaystackConfig(env);
  return cfg.runtimeConfigured && cfg.isTestMode;
}

export function getPaymentProviderStatuses(
  env: NodeJS.ProcessEnv = process.env,
  options?: { forDesignatedTestUser?: boolean }
): PaymentProviderStatus[] {
  const paystackCfg = resolvePaystackConfig(env);
  const restrictedTestOnly = shouldEnforcePaystackTestAccountRestriction(paystackCfg, env);

  let paystackSummary: string;
  if (paystackCfg.configError && !paystackCfg.runtimeConfigured) {
    paystackSummary = paystackCfg.configError;
  } else if (paystackCfg.runtimeConfigured) {
    if (paystackCfg.isTestMode) {
      paystackSummary = restrictedTestOnly
        ? "Paystack Test Mode active for designated administrator and allowlisted test accounts only (live artist entitlements isolated)."
        : "Paystack (test) ready for server-verified checkout and HMAC SHA-512 webhooks.";
    } else {
      paystackSummary = "Paystack (live) ready for server-verified checkout and HMAC SHA-512 webhooks.";
    }
  } else {
    paystackSummary = "Paystack server checkout requires PAYSTACK_SECRET_KEY in the runtime environment.";
  }

  const hideTestDetailsFromOrdinaryArtist =
    restrictedTestOnly && options?.forDesignatedTestUser === false;

  const paystackStatus: PaymentProviderStatus = {
    provider: "paystack",
    label: "Paystack",
    configured: hideTestDetailsFromOrdinaryArtist ? false : paystackCfg.runtimeConfigured,
    webhookConfigured: paystackCfg.webhookConfigured,
    mode: hideTestDetailsFromOrdinaryArtist ? "unconfigured" : paystackCfg.mode,
    missingEnvVars: paystackCfg.missingEnvVars,
    supportedCurrencies: ["NGN", "USD"],
    supportsDirectCheckout: hideTestDetailsFromOrdinaryArtist ? false : paystackCfg.runtimeConfigured,
    summary: hideTestDetailsFromOrdinaryArtist
      ? "Paystack is currently running internal verification tests and is unavailable for standard workspace checkouts."
      : paystackSummary,
    ...(paystackCfg.configError && options?.forDesignatedTestUser !== false
      ? { configError: paystackCfg.configError, configCode: paystackCfg.configCode }
      : {}),
    ...(paystackCfg.explicitTestMode ? { testModeExplicit: true } : {}),
    ...(restrictedTestOnly ? { designatedTestOnly: true } : {}),
    ...(paystackCfg.publicKey && !hideTestDetailsFromOrdinaryArtist
      ? { publicKey: paystackCfg.publicKey }
      : {}),
  };

  const flwSecret = (env.FLW_SECRET_KEY || "").trim();
  const flwHash = (env.FLW_SECRET_HASH || "").trim();
  const flwMissing: string[] = [];
  if (!flwSecret) flwMissing.push("FLW_SECRET_KEY");
  if (!flwHash) flwMissing.push("FLW_SECRET_HASH");

  const flwMode: PaymentProviderStatus["mode"] = !flwSecret
    ? "unconfigured"
    : flwSecret.includes("LIVE")
    ? "live"
    : "test";

  return [
    paystackStatus,
    {
      provider: "flutterwave",
      label: "Flutterwave",
      configured: Boolean(flwSecret),
      webhookConfigured: Boolean(flwHash),
      mode: flwMode,
      missingEnvVars: flwMissing,
      supportedCurrencies: ["USD", "NGN"],
      supportsDirectCheckout: Boolean(flwSecret),
      summary: flwSecret
        ? flwHash
          ? `Flutterwave (${flwMode}) ready for server-verified checkout and webhook verification.`
          : `Flutterwave (${flwMode}) checkout active; set FLW_SECRET_HASH to verify webhooks.`
        : "Flutterwave server checkout requires FLW_SECRET_KEY and FLW_SECRET_HASH in the runtime environment.",
    },
  ];
}

export function generatePaymentReference(prefix = "ref_kdh"): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
}

export function timingSafeSecretEquals(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined,
  secretKeyOrEnv?: string | NodeJS.ProcessEnv
): {
  configured: boolean;
  valid: boolean;
  mode: PaymentEnvironmentMode | "unconfigured";
  configError?: string;
  configCode?: string;
} {
  let key = "";
  let mode: PaymentEnvironmentMode | "unconfigured" = "unconfigured";
  let configError: string | undefined;
  let configCode: string | undefined;

  if (typeof secretKeyOrEnv === "string") {
    key = secretKeyOrEnv.trim();
    mode = key.startsWith("sk_live_") ? "live" : key ? "test" : "unconfigured";
  } else {
    const cfg = resolvePaystackConfig(secretKeyOrEnv || process.env);
    mode = cfg.mode;
    configError = cfg.configError;
    configCode = cfg.configCode;
    if (cfg.runtimeConfigured && cfg.webhookConfigured) {
      key = cfg.webhookSecret;
    }
  }

  if (!key) {
    return { configured: false, valid: false, mode, configError, configCode };
  }
  const sig = typeof signatureHeader === "string" ? signatureHeader.trim().toLowerCase() : "";
  if (!sig || !rawBody) {
    return { configured: true, valid: false, mode };
  }
  const payloadBuf = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody;
  const expected = crypto.createHmac("sha512", key).update(payloadBuf).digest("hex").toLowerCase();
  return {
    configured: true,
    valid: timingSafeSecretEquals(expected, sig),
    mode,
  };
}

export function verifyFlutterwaveWebhookSignature(
  verifHashHeader: string | undefined,
  secretHash: string | undefined = process.env.FLW_SECRET_HASH
): { configured: boolean; valid: boolean } {
  const hash = (secretHash || "").trim();
  if (!hash) {
    return { configured: false, valid: false };
  }
  const incoming = typeof verifHashHeader === "string" ? verifHashHeader.trim() : "";
  if (!incoming) {
    return { configured: true, valid: false };
  }
  return {
    configured: true,
    valid: timingSafeSecretEquals(hash, incoming),
  };
}

export function buildVerifiedCallbackUrl(options: {
  requestHost?: string;
  requestProtocol?: string;
  workspaceId: string;
  provider: PaymentProviderId;
  reference: string;
  env?: NodeJS.ProcessEnv;
}): string {
  const env = options.env || process.env;
  const configuredBase = (env.APP_BASE_URL || "").trim().replace(/\/+$/, "");
  let origin = "";
  if (configuredBase) {
    try {
      const parsed = new URL(configuredBase);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        origin = parsed.origin;
      }
    } catch {
      origin = "";
    }
  }
  if (!origin && options.requestHost) {
    const cleanHost = options.requestHost.replace(/[^a-zA-Z0-9.\-:]/g, "");
    const proto = options.requestProtocol === "https" ? "https" : "http";
    if (cleanHost) {
      origin = `${proto}://${cleanHost}`;
    }
  }
  if (!origin) {
    origin = "http://localhost:3000";
  }
  const params = new URLSearchParams({
    view: "membership",
    billingCallback: "1",
    provider: options.provider,
    reference: options.reference,
    workspaceId: options.workspaceId,
  });
  return `${origin}/?${params.toString()}`;
}

export async function initializeProviderCheckout(
  params: InitializeCheckoutParams,
  env: NodeJS.ProcessEnv = process.env
): Promise<InitializeCheckoutResult> {
  if (params.provider === "paystack") {
    const cfg = resolvePaystackConfig(env);
    if (!cfg.runtimeConfigured || !cfg.secretKey || cfg.mode === "unconfigured") {
      throw new PaymentProviderError(
        "paystack",
        cfg.configCode || "PROVIDER_NOT_CONFIGURED",
        cfg.configError ||
          "Paystack checkout is not configured on this server (missing PAYSTACK_SECRET_KEY).",
        503
      );
    }

    const amountMinor = Math.round(params.amount * 100);
    const res = await activeTransport("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: params.email,
        amount: amountMinor,
        currency: params.currency,
        reference: params.reference,
        callback_url: params.callbackUrl,
        metadata: {
          ...params.metadata,
          paymentMode: cfg.mode,
          expectedAmount: params.amount,
          expectedCurrency: params.currency,
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.status !== true || !data?.data?.authorization_url) {
      throw new PaymentProviderError(
        "paystack",
        "CHECKOUT_INIT_FAILED",
        data?.message || "Paystack declined checkout initialization.",
        res.status >= 400 && res.status < 500 ? 400 : 502
      );
    }

    return {
      provider: "paystack",
      reference: data.data.reference || params.reference,
      authorizationUrl: String(data.data.authorization_url),
      accessCode: data.data.access_code ? String(data.data.access_code) : undefined,
      paymentMode: cfg.mode,
      isTestTransaction: cfg.isTestMode,
    };
  }

  // Flutterwave v3 hosted standard checkout
  const flwSecret = (env.FLW_SECRET_KEY || "").trim();
  if (!flwSecret) {
    throw new PaymentProviderError(
      "flutterwave",
      "PROVIDER_NOT_CONFIGURED",
      "Flutterwave checkout is not configured on this server (missing FLW_SECRET_KEY).",
      503
    );
  }

  const res = await activeTransport("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${flwSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: params.reference,
      amount: params.amount,
      currency: params.currency,
      redirect_url: params.callbackUrl,
      customer: {
        email: params.email,
        name: params.metadata.customerName || params.email,
      },
      meta: {
        ...params.metadata,
        expectedAmount: params.amount,
        expectedCurrency: params.currency,
      },
      customizations: {
        title: "KeedoHub Membership",
        description: `KeedoHub ${params.metadata.planCode} (${params.metadata.billingInterval})`,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.status !== "success" || !data?.data?.link) {
    throw new PaymentProviderError(
      "flutterwave",
      "CHECKOUT_INIT_FAILED",
      data?.message || "Flutterwave declined checkout initialization.",
      res.status >= 400 && res.status < 500 ? 400 : 502
    );
  }

  return {
    provider: "flutterwave",
    reference: params.reference,
    authorizationUrl: String(data.data.link),
  };
}

export async function verifyProviderTransaction(
  params: VerifyProviderTransactionParams,
  env: NodeJS.ProcessEnv = process.env
): Promise<VerifyProviderTransactionResult> {
  if (params.provider === "paystack") {
    const cfg = resolvePaystackConfig(env);
    if (!cfg.runtimeConfigured || !cfg.secretKey || cfg.mode === "unconfigured") {
      throw new PaymentProviderError(
        "paystack",
        cfg.configCode || "PROVIDER_NOT_CONFIGURED",
        cfg.configError || "Paystack verification unavailable (missing PAYSTACK_SECRET_KEY).",
        503
      );
    }
    if (params.expectedMode && params.expectedMode !== cfg.mode) {
      throw new PaymentProviderError(
        "paystack",
        "PAYMENT_MODE_MISMATCH",
        `Transaction belongs to Paystack '${params.expectedMode}' mode, which cannot be verified while server is running '${cfg.mode}' mode.`,
        409
      );
    }

    const encodedRef = encodeURIComponent(params.reference);
    const res = await activeTransport(`https://api.paystack.co/transaction/verify/${encodedRef}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${cfg.secretKey}`,
        "Content-Type": "application/json",
      },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.status !== true || !body?.data) {
      if (res.status === 404) {
        return {
          outcome: "pending",
          provider: "paystack",
          reference: params.reference,
          amount: 0,
          currency: params.expectedCurrency,
          rawStatus: "not_found",
          paymentMode: cfg.mode,
          isTestTransaction: cfg.isTestMode,
          failureReason: "Transaction not yet settled at Paystack.",
        };
      }
      throw new PaymentProviderError(
        "paystack",
        "VERIFY_FAILED",
        body?.message || "Failed to verify Paystack transaction.",
        502
      );
    }

    const tx = body.data;
    const txStatus = String(tx.status || "").toLowerCase();
    const txCurrency = String(tx.currency || "").toUpperCase() as BillingCurrency;
    const paidMajor = Number(tx.amount || 0) / 100;
    const txMeta = (tx.metadata && typeof tx.metadata === "object" ? tx.metadata : {}) as Record<string, unknown>;
    const txDomain = typeof tx.domain === "string" ? tx.domain.trim().toLowerCase() : undefined;

    if (tx.reference && String(tx.reference).trim() !== params.reference) {
      return {
        outcome: "failed",
        provider: "paystack",
        reference: params.reference,
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidMajor,
        currency: txCurrency || params.expectedCurrency,
        rawStatus: txStatus,
        domain: txDomain,
        paymentMode: cfg.mode,
        isTestTransaction: cfg.isTestMode,
        failureReason: "Paystack transaction reference mismatch.",
        metadata: txMeta,
      };
    }

    if (txDomain && txDomain !== cfg.mode) {
      return {
        outcome: "failed",
        provider: "paystack",
        reference: params.reference,
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidMajor,
        currency: txCurrency || params.expectedCurrency,
        rawStatus: txStatus,
        domain: txDomain,
        paymentMode: cfg.mode,
        isTestTransaction: cfg.isTestMode,
        failureReason: `Paystack transaction domain (${txDomain}) does not match active server mode (${cfg.mode}).`,
        metadata: txMeta,
      };
    }

    if (txStatus === "success") {
      if (txCurrency !== params.expectedCurrency) {
        return {
          outcome: "failed",
          provider: "paystack",
          reference: params.reference,
          providerReference: tx.id ? String(tx.id) : undefined,
          amount: paidMajor,
          currency: txCurrency,
          rawStatus: txStatus,
          domain: txDomain,
          paymentMode: cfg.mode,
          isTestTransaction: cfg.isTestMode,
          failureReason: `Currency mismatch: expected ${params.expectedCurrency}, received ${txCurrency}.`,
        };
      }
      if (!Number.isFinite(paidMajor) || paidMajor + 0.001 < params.expectedAmount) {
        return {
          outcome: "failed",
          provider: "paystack",
          reference: params.reference,
          providerReference: tx.id ? String(tx.id) : undefined,
          amount: paidMajor,
          currency: txCurrency,
          rawStatus: txStatus,
          domain: txDomain,
          paymentMode: cfg.mode,
          isTestTransaction: cfg.isTestMode,
          failureReason: `Paid amount (${paidMajor}) is below required plan amount (${params.expectedAmount}).`,
        };
      }
      if (
        params.expectedWorkspaceId &&
        typeof txMeta.workspaceId === "string" &&
        txMeta.workspaceId !== params.expectedWorkspaceId
      ) {
        return {
          outcome: "failed",
          provider: "paystack",
          reference: params.reference,
          providerReference: tx.id ? String(tx.id) : undefined,
          amount: paidMajor,
          currency: txCurrency,
          rawStatus: txStatus,
          domain: txDomain,
          paymentMode: cfg.mode,
          isTestTransaction: cfg.isTestMode,
          failureReason: "Transaction workspace binding mismatch.",
        };
      }
      if (
        params.expectedReleaseId &&
        typeof txMeta.releaseId === "string" &&
        txMeta.releaseId !== params.expectedReleaseId
      ) {
        return {
          outcome: "failed",
          provider: "paystack",
          reference: params.reference,
          providerReference: tx.id ? String(tx.id) : undefined,
          amount: paidMajor,
          currency: txCurrency,
          rawStatus: txStatus,
          domain: txDomain,
          paymentMode: cfg.mode,
          isTestTransaction: cfg.isTestMode,
          failureReason: "Transaction release binding mismatch.",
        };
      }
      if (
        params.expectedPurchaseType &&
        typeof txMeta.purchaseType === "string" &&
        txMeta.purchaseType !== params.expectedPurchaseType
      ) {
        return {
          outcome: "failed",
          provider: "paystack",
          reference: params.reference,
          providerReference: tx.id ? String(tx.id) : undefined,
          amount: paidMajor,
          currency: txCurrency,
          rawStatus: txStatus,
          domain: txDomain,
          paymentMode: cfg.mode,
          isTestTransaction: cfg.isTestMode,
          failureReason: `Transaction purchaseType mismatch: expected ${params.expectedPurchaseType}, got ${txMeta.purchaseType}.`,
        };
      }
      return {
        outcome: "succeeded",
        provider: "paystack",
        reference: String(tx.reference || params.reference),
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidMajor,
        currency: txCurrency,
        paidAt: tx.paid_at ? String(tx.paid_at) : new Date().toISOString(),
        customerId: tx.customer?.customer_code ? String(tx.customer.customer_code) : undefined,
        subscriptionCode: tx.subscription_code
          ? String(tx.subscription_code)
          : tx.plan_object?.plan_code
          ? String(tx.plan_object.plan_code)
          : undefined,
        rawStatus: txStatus,
        domain: txDomain,
        paymentMode: cfg.mode,
        isTestTransaction: cfg.isTestMode,
        metadata: txMeta,
      };
    }

    if (txStatus === "failed" || txStatus === "abandoned" || txStatus === "reversed") {
      return {
        outcome: "failed",
        provider: "paystack",
        reference: String(tx.reference || params.reference),
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidMajor,
        currency: txCurrency || params.expectedCurrency,
        rawStatus: txStatus,
        domain: txDomain,
        paymentMode: cfg.mode,
        isTestTransaction: cfg.isTestMode,
        failureReason: String(tx.gateway_response || `Payment ${txStatus}`),
        metadata: txMeta,
      };
    }

    return {
      outcome: "pending",
      provider: "paystack",
      reference: String(tx.reference || params.reference),
      providerReference: tx.id ? String(tx.id) : undefined,
      amount: paidMajor,
      currency: txCurrency || params.expectedCurrency,
      rawStatus: txStatus || "pending",
      domain: txDomain,
      paymentMode: cfg.mode,
      isTestTransaction: cfg.isTestMode,
      metadata: txMeta,
    };
  }

  // Flutterwave verification
  const flwSecret = (env.FLW_SECRET_KEY || "").trim();
  if (!flwSecret) {
    throw new PaymentProviderError(
      "flutterwave",
      "PROVIDER_NOT_CONFIGURED",
      "Flutterwave verification unavailable (missing FLW_SECRET_KEY).",
      503
    );
  }

  const verifyUrl = params.providerTransactionId
    ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(params.providerTransactionId)}/verify`
    : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(params.reference)}`;

  const res = await activeTransport(verifyUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${flwSecret}`,
      "Content-Type": "application/json",
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.status !== "success" || !body?.data) {
    if (res.status === 404) {
      return {
        outcome: "pending",
        provider: "flutterwave",
        reference: params.reference,
        amount: 0,
        currency: params.expectedCurrency,
        rawStatus: "not_found",
        failureReason: "Transaction not yet settled at Flutterwave.",
      };
    }
    throw new PaymentProviderError(
      "flutterwave",
      "VERIFY_FAILED",
      body?.message || "Failed to verify Flutterwave transaction.",
      502
    );
  }

  const tx = body.data;
  const txStatus = String(tx.status || "").toLowerCase();
  const txCurrency = String(tx.currency || "").toUpperCase() as BillingCurrency;
  const paidAmount = Number(tx.amount || 0);
  const txMeta = (tx.meta && typeof tx.meta === "object" ? tx.meta : {}) as Record<string, unknown>;

  if (tx.tx_ref && String(tx.tx_ref) !== params.reference) {
    return {
      outcome: "failed",
      provider: "flutterwave",
      reference: params.reference,
      providerReference: tx.id ? String(tx.id) : undefined,
      amount: paidAmount,
      currency: txCurrency || params.expectedCurrency,
      rawStatus: txStatus,
      failureReason: "Transaction reference mismatch.",
    };
  }

  if (txStatus === "successful") {
    if (txCurrency !== params.expectedCurrency) {
      return {
        outcome: "failed",
        provider: "flutterwave",
        reference: params.reference,
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidAmount,
        currency: txCurrency,
        rawStatus: txStatus,
        failureReason: `Currency mismatch: expected ${params.expectedCurrency}, received ${txCurrency}.`,
      };
    }
    if (paidAmount + 0.001 < params.expectedAmount) {
      return {
        outcome: "failed",
        provider: "flutterwave",
        reference: params.reference,
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidAmount,
        currency: txCurrency,
        rawStatus: txStatus,
        failureReason: `Paid amount (${paidAmount}) is below required plan amount (${params.expectedAmount}).`,
      };
    }
    if (
      params.expectedWorkspaceId &&
      typeof txMeta.workspaceId === "string" &&
      txMeta.workspaceId !== params.expectedWorkspaceId
    ) {
      return {
        outcome: "failed",
        provider: "flutterwave",
        reference: params.reference,
        providerReference: tx.id ? String(tx.id) : undefined,
        amount: paidAmount,
        currency: txCurrency,
        rawStatus: txStatus,
        failureReason: "Transaction workspace binding mismatch.",
      };
    }
    return {
      outcome: "succeeded",
      provider: "flutterwave",
      reference: String(tx.tx_ref || params.reference),
      providerReference: tx.id ? String(tx.id) : undefined,
      amount: paidAmount,
      currency: txCurrency,
      paidAt: tx.created_at ? String(tx.created_at) : new Date().toISOString(),
      customerId: tx.customer?.id ? String(tx.customer.id) : undefined,
      rawStatus: txStatus,
      metadata: txMeta,
    };
  }

  if (txStatus === "failed" || txStatus === "cancelled") {
    return {
      outcome: "failed",
      provider: "flutterwave",
      reference: params.reference,
      providerReference: tx.id ? String(tx.id) : undefined,
      amount: paidAmount,
      currency: txCurrency || params.expectedCurrency,
      rawStatus: txStatus,
      failureReason: String(tx.processor_response || `Payment ${txStatus}`),
      metadata: txMeta,
    };
  }

  return {
    outcome: "pending",
    provider: "flutterwave",
    reference: params.reference,
    providerReference: tx.id ? String(tx.id) : undefined,
    amount: paidAmount,
    currency: txCurrency || params.expectedCurrency,
    rawStatus: txStatus || "pending",
    metadata: txMeta,
  };
}
