/**
 * KeedoHub Email Delivery Service
 *
 * Centralized transactional email delivery powered by the official Resend SDK.
 */

import { Resend } from "resend";
import { applyTestModeBanner, buildTransactionalEmail, sanitizeEmailUrl } from "./emailTemplates";

export type EmailProviderType = "resend" | "sandbox" | "none";

export interface EmailDeliveryConfig {
  mode: "live" | "test_mode" | "sandbox" | "disabled" | "misconfigured";
  activeProvider: EmailProviderType;
  fromAddress: string;
  fromAddressValid: boolean;
  fromAddressConfigured: boolean;
  isOnboardingSender: boolean;
  isTestMode: boolean;
  testRecipient?: string;
  testRecipientConfigured: boolean;
  appBaseUrl: string;
  appBaseUrlValid: boolean;
  issues: string[];
  warnings: string[];
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  idempotencyKey?: string;
  metadata?: Record<string, any>;
}

export interface EmailDeliveryResult {
  success: boolean;
  provider: EmailProviderType;
  messageId?: string;
  status: "delivered" | "test_sent" | "failed" | "disabled" | "skipped" | "simulated";
  isTestMode?: boolean;
  originalRecipient?: string;
  deliveredTo?: string;
  error?: string;
  isRetryable?: boolean;
  statusCode?: number;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const DISPLAY_EMAIL_REGEX = /^[^<>]+\s*<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>$/;

export function isValidEmailAddress(value: string | undefined | null): boolean {
  if (!value || typeof value !== "string") return false;
  return SIMPLE_EMAIL_REGEX.test(value.trim());
}

export function parseSenderAddress(rawFrom: string | undefined | null): {
  configured: boolean;
  valid: boolean;
  formatted: string;
  email: string;
  isOnboardingResend: boolean;
} {
  const trimmed = (rawFrom || "").trim();
  if (!trimmed) {
    return { configured: false, valid: false, formatted: "", email: "", isOnboardingResend: false };
  }
  if (/[\r\n]/.test(trimmed)) {
    return { configured: true, valid: false, formatted: "", email: "", isOnboardingResend: false };
  }
  if (SIMPLE_EMAIL_REGEX.test(trimmed)) {
    const email = trimmed.toLowerCase();
    return {
      configured: true,
      valid: true,
      formatted: trimmed,
      email,
      isOnboardingResend: email === "onboarding@resend.dev",
    };
  }
  const match = trimmed.match(DISPLAY_EMAIL_REGEX);
  if (match && match[1]) {
    const email = match[1].trim().toLowerCase();
    return {
      configured: true,
      valid: true,
      formatted: trimmed,
      email,
      isOnboardingResend: email === "onboarding@resend.dev",
    };
  }
  return { configured: true, valid: false, formatted: trimmed, email: "", isOnboardingResend: false };
}

export function resolveCanonicalAppBaseUrl(env: NodeJS.ProcessEnv = process.env): {
  url: string;
  valid: boolean;
  source: "APP_BASE_URL" | "APP_URL" | "localhost_fallback" | "unset";
  issue?: string;
} {
  const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  const rawBase = (env.APP_BASE_URL || "").trim().replace(/\/+$/, "");

  if (rawBase) {
    try {
      const parsed = new URL(rawBase);
      if (parsed.protocol === "https:" || (!isProd && parsed.protocol === "http:")) {
        return { url: parsed.origin, valid: true, source: "APP_BASE_URL" };
      }
      return {
        url: "",
        valid: false,
        source: "APP_BASE_URL",
        issue: "APP_BASE_URL must use https:// in production.",
      };
    } catch {
      return {
        url: "",
        valid: false,
        source: "APP_BASE_URL",
        issue: "APP_BASE_URL is not a valid URL.",
      };
    }
  }

  const rawAppUrl = (env.APP_URL || "").trim().replace(/\/+$/, "");
  if (rawAppUrl) {
    try {
      const parsed = new URL(rawAppUrl);
      if (parsed.protocol === "https:" || (!isProd && parsed.protocol === "http:")) {
        return { url: parsed.origin, valid: true, source: "APP_URL" };
      }
    } catch {
      // ignore invalid APP_URL fallback
    }
  }

  if (!isProd) {
    return { url: "http://localhost:3000", valid: true, source: "localhost_fallback" };
  }

  return {
    url: "",
    valid: false,
    source: "unset",
    issue: "APP_BASE_URL is not configured. Set APP_BASE_URL to your HTTPS application origin.",
  };
}

export function buildAppEmailUrl(pathAndQuery: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const base = resolveCanonicalAppBaseUrl(env);
  if (!base.valid || !base.url) return null;
  const rel = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  return sanitizeEmailUrl(`${base.url}${rel}`);
}

function classifyResendError(statusCode?: number | null, errorName?: string): boolean {
  if (statusCode === 429) return true;
  if (typeof statusCode === "number" && statusCode >= 500) return true;
  const lowerName = String(errorName || "").toLowerCase();
  if (
    lowerName === "rate_limit_exceeded" ||
    lowerName === "application_error" ||
    lowerName === "internal_server_error"
  ) {
    return true;
  }
  return false;
}

function maskEmailForSubject(email: string): string {
  const clean = email.trim();
  const at = clean.indexOf("@");
  if (at <= 0) return "recipient";
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

let testMockHandler: ((payload: SendEmailPayload) => Promise<EmailDeliveryResult> | EmailDeliveryResult) | null = null;

export type TestEmailRecipientResolution =
  | { ok: true; recipient: string }
  | {
      ok: false;
      status: 400 | 403;
      code: "TEST_RECIPIENT_NOT_CONFIGURED" | "TEST_RECIPIENT_FORBIDDEN" | "TEST_RECIPIENT_INVALID";
      error: string;
    };

/**
 * Single server-side authorization guard for all outbound diagnostic/test email routes.
 * Fails closed whenever EMAIL_TEST_RECIPIENT is unset or invalid, and rejects any
 * caller-supplied override that does not strictly match EMAIL_TEST_RECIPIENT.
 */
export function resolveAuthorizedTestEmailRecipient(
  rawRequestedTo: unknown,
  env: NodeJS.ProcessEnv = process.env
): TestEmailRecipientResolution {
  const emailConfig = emailDeliveryService.getConfig(env);
  const configuredRecipient = (emailConfig.testRecipient || "").trim().toLowerCase();
  if (!configuredRecipient || !isValidEmailAddress(configuredRecipient)) {
    return {
      ok: false,
      status: 400,
      code: "TEST_RECIPIENT_NOT_CONFIGURED",
      error:
        "Test sending is locked until EMAIL_TEST_RECIPIENT is configured on the server. Arbitrary recipient addresses are not permitted.",
    };
  }

  if (rawRequestedTo === undefined || rawRequestedTo === null || rawRequestedTo === "") {
    return { ok: true, recipient: configuredRecipient };
  }

  if (typeof rawRequestedTo !== "string") {
    return {
      ok: false,
      status: 400,
      code: "TEST_RECIPIENT_INVALID",
      error: "Invalid test recipient value.",
    };
  }

  const normalizedRequested = rawRequestedTo.trim().toLowerCase();
  if (!normalizedRequested) {
    return { ok: true, recipient: configuredRecipient };
  }

  if (normalizedRequested !== configuredRecipient) {
    return {
      ok: false,
      status: 403,
      code: "TEST_RECIPIENT_FORBIDDEN",
      error: `Test emails can only be sent to the authorized server test inbox (${configuredRecipient}).`,
    };
  }

  return { ok: true, recipient: configuredRecipient };
}

export const emailDeliveryService = {
  getConfig(env: NodeJS.ProcessEnv = process.env): EmailDeliveryConfig {
    const rawMode = (env.EMAIL_DELIVERY_MODE || "").toLowerCase().trim();
    const resendKey = (env.RESEND_API_KEY || "").trim();
    const parsedFrom = parseSenderAddress(env.EMAIL_FROM);
    const explicitTestMode = (env.EMAIL_TEST_MODE || "").toLowerCase().trim() === "true";
    const rawTestRecipient = (env.EMAIL_TEST_RECIPIENT || "").trim().toLowerCase();
    const testRecipientValid = isValidEmailAddress(rawTestRecipient);
    const appBase = resolveCanonicalAppBaseUrl(env);
    const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";

    const issues: string[] = [];
    const warnings: string[] = [];

    if (!appBase.valid && appBase.issue) {
      warnings.push(appBase.issue);
    }

    if (rawMode === "disabled") {
      return {
        mode: "disabled",
        activeProvider: "none",
        fromAddress: parsedFrom.formatted,
        fromAddressValid: parsedFrom.valid,
        fromAddressConfigured: parsedFrom.configured,
        isOnboardingSender: parsedFrom.isOnboardingResend,
        isTestMode: false,
        testRecipient: testRecipientValid ? rawTestRecipient : undefined,
        testRecipientConfigured: testRecipientValid,
        appBaseUrl: appBase.url,
        appBaseUrlValid: appBase.valid,
        issues,
        warnings,
      };
    }

    if (rawMode === "sandbox" || (env.NODE_ENV === "test" && !resendKey && rawMode !== "live")) {
      return {
        mode: "sandbox",
        activeProvider: "sandbox",
        fromAddress: parsedFrom.formatted || "KeedoHub Sandbox <sandbox@localhost>",
        fromAddressValid: true,
        fromAddressConfigured: parsedFrom.configured,
        isOnboardingSender: parsedFrom.isOnboardingResend,
        isTestMode: false,
        testRecipient: testRecipientValid ? rawTestRecipient : undefined,
        testRecipientConfigured: testRecipientValid,
        appBaseUrl: appBase.url,
        appBaseUrlValid: appBase.valid,
        issues,
        warnings,
      };
    }

    if (!resendKey) {
      return {
        mode: "disabled",
        activeProvider: "none",
        fromAddress: parsedFrom.formatted,
        fromAddressValid: parsedFrom.valid,
        fromAddressConfigured: parsedFrom.configured,
        isOnboardingSender: parsedFrom.isOnboardingResend,
        isTestMode: false,
        testRecipient: testRecipientValid ? rawTestRecipient : undefined,
        testRecipientConfigured: testRecipientValid,
        appBaseUrl: appBase.url,
        appBaseUrlValid: appBase.valid,
        issues: ["RESEND_API_KEY is not configured."],
        warnings,
      };
    }

    if (!parsedFrom.configured) {
      issues.push(
        "EMAIL_FROM is not configured. Set EMAIL_FROM to a verified Resend sender address (or use onboarding@resend.dev with EMAIL_TEST_MODE=true and EMAIL_TEST_RECIPIENT)."
      );
    } else if (!parsedFrom.valid) {
      issues.push("EMAIL_FROM is invalid. Use 'user@domain.com' or 'KeedoHub <user@domain.com>'.");
    }

    if (parsedFrom.isOnboardingResend) {
      if (!explicitTestMode) {
        issues.push(
          "EMAIL_FROM uses Resend's testing sender (onboarding@resend.dev), which can only send to your Resend account email. Set EMAIL_TEST_MODE=true and EMAIL_TEST_RECIPIENT explicitly."
        );
      }
      if (!testRecipientValid) {
        issues.push(
          "EMAIL_TEST_RECIPIENT must be a valid email address matching your Resend account email when using onboarding@resend.dev."
        );
      }
      if (isProd) {
        warnings.push(
          "Temporary Resend test mode is active in production (onboarding@resend.dev). Emails redirect to EMAIL_TEST_RECIPIENT until a custom domain is verified."
        );
      }
    } else if (explicitTestMode) {
      if (!testRecipientValid) {
        issues.push("EMAIL_TEST_MODE=true requires a valid EMAIL_TEST_RECIPIENT email address.");
      } else {
        warnings.push(
          "EMAIL_TEST_MODE=true is active; outbound emails are redirected to EMAIL_TEST_RECIPIENT."
        );
      }
    }

    if (issues.length > 0) {
      return {
        mode: "misconfigured",
        activeProvider: "resend",
        fromAddress: parsedFrom.formatted,
        fromAddressValid: parsedFrom.valid,
        fromAddressConfigured: parsedFrom.configured,
        isOnboardingSender: parsedFrom.isOnboardingResend,
        isTestMode: explicitTestMode || parsedFrom.isOnboardingResend,
        testRecipient: testRecipientValid ? rawTestRecipient : undefined,
        testRecipientConfigured: testRecipientValid,
        appBaseUrl: appBase.url,
        appBaseUrlValid: appBase.valid,
        issues,
        warnings,
      };
    }

    const isTestMode = explicitTestMode || parsedFrom.isOnboardingResend;
    return {
      mode: isTestMode ? "test_mode" : "live",
      activeProvider: "resend",
      fromAddress: parsedFrom.formatted,
      fromAddressValid: parsedFrom.valid,
      fromAddressConfigured: parsedFrom.configured,
      isOnboardingSender: parsedFrom.isOnboardingResend,
      isTestMode,
      testRecipient: testRecipientValid ? rawTestRecipient : undefined,
      testRecipientConfigured: testRecipientValid,
      appBaseUrl: appBase.url,
      appBaseUrlValid: appBase.valid,
      issues,
      warnings,
    };
  },

  getReadiness(env: NodeJS.ProcessEnv = process.env) {
    const config = this.getConfig(env);
    const status =
      config.mode === "live"
        ? "ready"
        : config.mode === "test_mode"
        ? "test_mode"
        : config.mode === "sandbox"
        ? "sandbox"
        : config.mode === "misconfigured"
        ? "misconfigured"
        : "unconfigured";

    return {
      status,
      activeProvider: config.activeProvider,
      mode: config.mode,
      fromAddress: config.fromAddress || "(unset)",
      fromAddressConfigured: config.fromAddressConfigured,
      fromAddressValid: config.fromAddressValid,
      isOnboardingSender: config.isOnboardingSender,
      isTestMode: config.isTestMode,
      testRecipientConfigured: config.testRecipientConfigured,
      appBaseUrlConfigured: config.appBaseUrlValid,
      appBaseUrl: config.appBaseUrl || "(unset)",
      configured: config.mode === "live" || config.mode === "test_mode" || config.mode === "sandbox",
      productionUnrestricted: config.mode === "live" && config.appBaseUrlValid,
      issues: config.issues,
      warnings: config.warnings,
    };
  },

  setTestMock(handler: typeof testMockHandler) {
    testMockHandler = handler;
  },

  async sendEmail(payload: SendEmailPayload): Promise<EmailDeliveryResult> {
    const intendedRecipient = (payload.to || "").trim();
    if (!isValidEmailAddress(intendedRecipient)) {
      return {
        success: false,
        provider: "none",
        status: "failed",
        error: "Invalid recipient email address.",
        isRetryable: false,
      };
    }

    if (testMockHandler) {
      return await testMockHandler({ ...payload, to: intendedRecipient });
    }

    const config = this.getConfig();

    if (config.mode === "disabled" || config.activeProvider === "none") {
      return {
        success: false,
        provider: "none",
        status: "disabled",
        error: "Email delivery is disabled or RESEND_API_KEY is not configured on this server.",
        isRetryable: false,
      };
    }

    if (config.mode === "misconfigured") {
      return {
        success: false,
        provider: config.activeProvider,
        status: "failed",
        originalRecipient: intendedRecipient,
        error: config.issues[0] || "Email delivery configuration is incomplete or invalid.",
        isRetryable: false,
      };
    }

    if (config.mode === "sandbox" || config.activeProvider === "sandbox") {
      const msgId = `sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      return {
        success: true,
        provider: "sandbox",
        status: "simulated",
        isTestMode: true,
        originalRecipient: intendedRecipient,
        deliveredTo: intendedRecipient,
        messageId: msgId,
      };
    }

    let rendered = payload.html
      ? {
          subject: payload.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 180),
          text: payload.text,
          html: payload.html,
        }
      : buildTransactionalEmail({
          eventType: typeof payload.metadata?.eventType === "string" ? payload.metadata.eventType : undefined,
          title: payload.subject,
          message: payload.text,
        });

    let targetRecipient = intendedRecipient;
    if (config.isTestMode) {
      if (!config.testRecipient || !isValidEmailAddress(config.testRecipient)) {
        return {
          success: false,
          provider: "resend",
          status: "failed",
          originalRecipient: intendedRecipient,
          error: "EMAIL_TEST_MODE requires a valid EMAIL_TEST_RECIPIENT matching your Resend account email.",
          isRetryable: false,
        };
      }
      targetRecipient = config.testRecipient;
      rendered = applyTestModeBanner(rendered, {
        originalRecipient: intendedRecipient,
        deliveredTo: targetRecipient,
      });
      if (!rendered.subject.includes("→")) {
        rendered.subject = `[TEST MODE → ${maskEmailForSubject(intendedRecipient)}] ${rendered.subject.replace(/^\[TEST MODE\]\s*/i, "")}`.slice(
          0,
          180
        );
      }
    }

    const rawTimeout = parseInt(process.env.EMAIL_FETCH_TIMEOUT_MS || "10000", 10);
    const timeoutMs = Number.isFinite(rawTimeout) ? Math.min(60_000, Math.max(500, rawTimeout)) : 10_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const apiKey = process.env.RESEND_API_KEY!.trim();
      const resend = new Resend(apiKey);
      const replyTo = isValidEmailAddress(payload.replyTo) ? payload.replyTo!.trim() : undefined;

      const sendResponse = await resend.emails.send(
        {
          from: config.fromAddress,
          to: [targetRecipient],
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          ...(replyTo ? { replyTo } : {}),
        },
        {
          ...(payload.idempotencyKey ? { idempotencyKey: payload.idempotencyKey.slice(0, 256) } : {}),
          signal: controller.signal,
        } as Parameters<typeof resend.emails.send>[1] & { signal?: AbortSignal }
      );

      if (sendResponse.error) {
        if (controller.signal.aborted) {
          return {
            success: false,
            provider: "resend",
            status: "failed",
            isTestMode: config.isTestMode,
            originalRecipient: intendedRecipient,
            deliveredTo: targetRecipient,
            error: `Email provider request timed out after ${timeoutMs}ms`,
            isRetryable: true,
          };
        }
        const statusCode = (sendResponse.error as { statusCode?: number | null }).statusCode ?? undefined;
        const errName = (sendResponse.error as { name?: string }).name;
        const errMsg = sendResponse.error.message || `Resend error${statusCode ? ` (${statusCode})` : ""}`;
        const isRetryable = classifyResendError(statusCode, errName);
        return {
          success: false,
          provider: "resend",
          status: "failed",
          isTestMode: config.isTestMode,
          originalRecipient: intendedRecipient,
          deliveredTo: targetRecipient,
          statusCode,
          error: errMsg,
          isRetryable,
        };
      }

      const messageId = sendResponse.data?.id;
      if (!messageId) {
        return {
          success: false,
          provider: "resend",
          status: "failed",
          isTestMode: config.isTestMode,
          originalRecipient: intendedRecipient,
          deliveredTo: targetRecipient,
          error: "Resend did not return a message delivery ID.",
          isRetryable: false,
        };
      }

      return {
        success: true,
        provider: "resend",
        status: config.isTestMode ? "test_sent" : "delivered",
        isTestMode: config.isTestMode,
        originalRecipient: intendedRecipient,
        deliveredTo: targetRecipient,
        messageId,
      };
    } catch (networkErr: any) {
      const isAbort = controller.signal.aborted || networkErr?.name === "AbortError";
      return {
        success: false,
        provider: "resend",
        status: "failed",
        isTestMode: config.isTestMode,
        originalRecipient: intendedRecipient,
        deliveredTo: targetRecipient,
        error: isAbort
          ? `Email provider request timed out after ${timeoutMs}ms`
          : networkErr?.message || "Network error dispatching email to Resend",
        isRetryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  },
};
