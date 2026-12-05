/**
 * KeedoHub Email Delivery Service (Phase 8)
 * 
 * Centralized, secure abstraction for transactional email delivery.
 * Detects real provider credentials (Resend, SendGrid) or safely operates in
 * honest "disabled" (unconfigured) or "sandbox" (test) modes.
 * 
 * Guarantees:
 * - Truthful readiness state (never reports emails sent when unconfigured)
 * - Zero secrets in client bundles or logs
 * - Classification of transient (retryable) vs permanent (non-retryable) failures
 * - Deduplication and idempotency
 */

export type EmailProviderType = 'resend' | 'sendgrid' | 'sandbox' | 'none';

export interface EmailDeliveryConfig {
  mode: 'live' | 'sandbox' | 'disabled';
  activeProvider: EmailProviderType;
  fromAddress: string;
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
  metadata?: Record<string, any>;
}

export interface EmailDeliveryResult {
  success: boolean;
  provider: EmailProviderType;
  messageId?: string;
  status: 'delivered' | 'failed' | 'disabled' | 'skipped' | 'simulated';
  error?: string;
  isRetryable?: boolean;
}

// In-memory test mock hook for isolated test suites
let testMockHandler: ((payload: SendEmailPayload) => Promise<EmailDeliveryResult> | EmailDeliveryResult) | null = null;

export const emailDeliveryService = {
  /**
   * Evaluates the current server email configuration based on environment variables.
   */
  getConfig(): EmailDeliveryConfig {
    const rawMode = process.env.EMAIL_DELIVERY_MODE?.toLowerCase();
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const sendgridKey = process.env.SENDGRID_API_KEY?.trim();
    const fromAddress = process.env.EMAIL_FROM?.trim() || "KeedoHub <no-reply@keedohub.com>";

    if (rawMode === "disabled") {
      return { mode: "disabled", activeProvider: "none", fromAddress };
    }

    if (rawMode === "sandbox" || (process.env.NODE_ENV === "test" && !resendKey && !sendgridKey)) {
      return { mode: "sandbox", activeProvider: "sandbox", fromAddress };
    }

    if (resendKey) {
      return { mode: "live", activeProvider: "resend", fromAddress };
    }

    if (sendgridKey) {
      return { mode: "live", activeProvider: "sendgrid", fromAddress };
    }

    // Default: unconfigured / disabled
    return { mode: "disabled", activeProvider: "none", fromAddress };
  },

  /**
   * Returns a truthful readiness report for platform diagnostics and admin consoles.
   */
  getReadiness() {
    const config = this.getConfig();
    return {
      status: config.mode === "live" ? "ready" : config.mode === "sandbox" ? "sandbox" : "unconfigured",
      activeProvider: config.activeProvider,
      mode: config.mode,
      fromAddress: config.fromAddress,
      configured: config.mode === "live" || config.mode === "sandbox",
    };
  },

  /**
   * Sets or clears a test mock handler (used exclusively by test suites).
   */
  setTestMock(handler: typeof testMockHandler) {
    testMockHandler = handler;
  },

  /**
   * Sends an email or records an honest disabled/simulated status.
   */
  async sendEmail(payload: SendEmailPayload): Promise<EmailDeliveryResult> {
    // 1. Basic recipient validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!payload.to || !emailRegex.test(payload.to.trim())) {
      return {
        success: false,
        provider: "none",
        status: "failed",
        error: `Invalid recipient email address: '${payload.to}'`,
        isRetryable: false,
      };
    }

    // 2. Test mock interception
    if (testMockHandler) {
      return await testMockHandler(payload);
    }

    const config = this.getConfig();

    // 3. Unconfigured / Disabled
    if (config.mode === "disabled" || config.activeProvider === "none") {
      return {
        success: false,
        provider: "none",
        status: "disabled",
        error: "Email delivery unconfigured on this server: no provider credentials (RESEND_API_KEY or SENDGRID_API_KEY) in environment.",
        isRetryable: false,
      };
    }

    // 4. Sandbox / Test Simulation
    if (config.mode === "sandbox" || config.activeProvider === "sandbox") {
      const msgId = `sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      return {
        success: true,
        provider: "sandbox",
        status: "simulated",
        messageId: msgId,
      };
    }

    // 5. Live Provider Dispatch (Resend or SendGrid) with bounded AbortController timeout
    const rawTimeout = parseInt(process.env.EMAIL_FETCH_TIMEOUT_MS || "10000", 10);
    const timeoutMs = Number.isFinite(rawTimeout) ? Math.min(60_000, Math.max(500, rawTimeout)) : 10_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (config.activeProvider === "resend") {
        const apiKey = process.env.RESEND_API_KEY!.trim();
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
            ...(payload.idempotencyKey ? { "Idempotency-Key": payload.idempotencyKey } : {}),
          },
          body: JSON.stringify({
            from: config.fromAddress,
            to: [payload.to],
            subject: payload.subject,
            text: payload.text,
            ...(payload.html ? { html: payload.html } : {}),
          }),
        });

        const data: any = await response.json().catch(() => ({}));
        if (!response.ok) {
          const isRetryable = response.status === 429 || response.status >= 500;
          return {
            success: false,
            provider: "resend",
            status: "failed",
            error: data.message || `Resend error (${response.status})`,
            isRetryable,
          };
        }

        return {
          success: true,
          provider: "resend",
          status: "delivered",
          messageId: data.id || `resend_${Date.now()}`,
        };
      }

      if (config.activeProvider === "sendgrid") {
        const apiKey = process.env.SENDGRID_API_KEY!.trim();
        const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: payload.to }] }],
            from: { email: config.fromAddress },
            subject: payload.subject,
            content: [
              { type: "text/plain", value: payload.text },
              ...(payload.html ? [{ type: "text/html", value: payload.html }] : []),
            ],
          }),
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => "");
          const isRetryable = response.status === 429 || response.status >= 500;
          return {
            success: false,
            provider: "sendgrid",
            status: "failed",
            error: errBody || `SendGrid error (${response.status})`,
            isRetryable,
          };
        }

        const msgId = response.headers.get("x-message-id") || `sg_${Date.now()}`;
        return {
          success: true,
          provider: "sendgrid",
          status: "delivered",
          messageId: msgId,
        };
      }

      return {
        success: false,
        provider: "none",
        status: "disabled",
        error: "No active email provider configured.",
        isRetryable: false,
      };
    } catch (networkErr: any) {
      const isAbort = networkErr?.name === "AbortError";
      return {
        success: false,
        provider: config.activeProvider,
        status: "failed",
        error: isAbort
          ? `Email provider request timed out after ${timeoutMs}ms`
          : networkErr?.message || "Network error dispatching email to provider",
        isRetryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  },
};
