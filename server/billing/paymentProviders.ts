import crypto from "crypto";

export type PaymentProviderId = "paystack" | "flutterwave";
export type BillingCurrency = "NGN" | "USD";

export interface PaymentProviderStatus {
  provider: PaymentProviderId;
  label: string;
  configured: boolean;
  webhookConfigured: boolean;
  mode: "live" | "test" | "unconfigured";
  missingEnvVars: string[];
  supportedCurrencies: BillingCurrency[];
  supportsDirectCheckout: boolean;
  summary: string;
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
  };
}

export interface InitializeCheckoutResult {
  provider: PaymentProviderId;
  reference: string;
  authorizationUrl: string;
  accessCode?: string;
  providerTransactionId?: string;
}

export interface VerifyProviderTransactionParams {
  provider: PaymentProviderId;
  reference: string;
  providerTransactionId?: string;
  expectedAmount: number;
  expectedCurrency: BillingCurrency;
  expectedWorkspaceId?: string;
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

export function getPaymentProviderStatuses(env: NodeJS.ProcessEnv = process.env): PaymentProviderStatus[] {
  const paystackSecret = (env.PAYSTACK_SECRET_KEY || "").trim();
  const paystackMissing: string[] = [];
  if (!paystackSecret) paystackMissing.push("PAYSTACK_SECRET_KEY");

  const paystackMode: PaymentProviderStatus["mode"] = !paystackSecret
    ? "unconfigured"
    : paystackSecret.startsWith("sk_live_")
    ? "live"
    : "test";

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
    {
      provider: "paystack",
      label: "Paystack",
      configured: Boolean(paystackSecret),
      webhookConfigured: Boolean(paystackSecret),
      mode: paystackMode,
      missingEnvVars: paystackMissing,
      supportedCurrencies: ["NGN", "USD"],
      supportsDirectCheckout: Boolean(paystackSecret),
      summary: paystackSecret
        ? `Paystack (${paystackMode}) ready for server-verified checkout and HMAC SHA-512 webhooks.`
        : "Paystack server checkout requires PAYSTACK_SECRET_KEY in the runtime environment.",
    },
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
  secretKey: string | undefined = process.env.PAYSTACK_SECRET_KEY
): { configured: boolean; valid: boolean } {
  const key = (secretKey || "").trim();
  if (!key) {
    return { configured: false, valid: false };
  }
  const sig = typeof signatureHeader === "string" ? signatureHeader.trim().toLowerCase() : "";
  if (!sig || !rawBody) {
    return { configured: true, valid: false };
  }
  const payloadBuf = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody;
  const expected = crypto.createHmac("sha512", key).update(payloadBuf).digest("hex").toLowerCase();
  return {
    configured: true,
    valid: timingSafeSecretEquals(expected, sig),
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
    const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
    if (!secretKey) {
      throw new PaymentProviderError(
        "paystack",
        "PROVIDER_NOT_CONFIGURED",
        "Paystack checkout is not configured on this server (missing PAYSTACK_SECRET_KEY).",
        503
      );
    }

    const amountMinor = Math.round(params.amount * 100);
    const res = await activeTransport("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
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
    const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
    if (!secretKey) {
      throw new PaymentProviderError(
        "paystack",
        "PROVIDER_NOT_CONFIGURED",
        "Paystack verification unavailable (missing PAYSTACK_SECRET_KEY).",
        503
      );
    }

    const encodedRef = encodeURIComponent(params.reference);
    const res = await activeTransport(`https://api.paystack.co/transaction/verify/${encodedRef}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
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
          failureReason: `Currency mismatch: expected ${params.expectedCurrency}, received ${txCurrency}.`,
        };
      }
      if (paidMajor + 0.001 < params.expectedAmount) {
        return {
          outcome: "failed",
          provider: "paystack",
          reference: params.reference,
          providerReference: tx.id ? String(tx.id) : undefined,
          amount: paidMajor,
          currency: txCurrency,
          rawStatus: txStatus,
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
          failureReason: "Transaction workspace binding mismatch.",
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
