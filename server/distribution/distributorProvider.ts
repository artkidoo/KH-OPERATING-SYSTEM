import crypto from "crypto";

export type DistributorDeliveryStatus =
  | "submitted"
  | "processing"
  | "accepted"
  | "scheduled"
  | "live"
  | "rejected"
  | "failed";

export interface DistributorCapabilities {
  submitRelease: boolean;
  fetchStatus: boolean;
  webhooks: boolean;
  retries: boolean;
  analytics: boolean;
}

export interface DistributorConfigRequirement {
  envVar: string;
  label: string;
  required: boolean;
  description: string;
}

export interface CanonicalDistributionPayload {
  schemaVersion: "1.0";
  releaseId: string;
  workspaceId: string;
  title: string;
  artistName: string;
  featuredArtists: string[];
  releaseType: string;
  releaseDate: string;
  primaryGenre: string;
  secondaryGenres: string[];
  explicitContent: "clean" | "explicit" | "unknown";
  primaryLanguage: string;
  upc?: string;
  tracks: Array<{
    trackNumber: number;
    title: string;
    isrc?: string;
    durationSeconds?: number;
    explicit?: boolean;
  }>;
  artworkMeta: {
    present: boolean;
    format?: string;
    width?: number;
    height?: number;
    colorSpace?: string;
  };
  audioMeta: {
    trackCount: number;
    allLossless: boolean;
  };
  destinationTargets: string[];
  rightsSummary: {
    masterBalanced100: boolean;
    publishingBalanced100: boolean;
    executed: boolean;
  };
  preparedAt: string;
}

export interface DistributorSubmitResult {
  ok: boolean;
  providerSubmissionId?: string;
  status?: DistributorDeliveryStatus;
  scheduledFor?: string;
  errorCode?: string;
  errorMessage?: string;
  retryable: boolean;
}

export interface DistributorStatusResult {
  ok: boolean;
  status?: DistributorDeliveryStatus;
  scheduledFor?: string;
  dspLinks?: Record<string, string>;
  errorCode?: string;
  errorMessage?: string;
  retryable: boolean;
}

export interface DistributorWebhookEvent {
  externalEventId: string;
  providerSubmissionId?: string;
  releaseId?: string;
  status: DistributorDeliveryStatus;
  scheduledFor?: string;
  dspLinks?: Record<string, string>;
  message?: string;
  errorCode?: string;
  errorMessage?: string;
  occurredAt: string;
}

export interface DistributorWebhookVerifyResult {
  ok: boolean;
  code?: "WEBHOOK_SECRET_NOT_CONFIGURED" | "INVALID_WEBHOOK_SIGNATURE";
  error?: string;
}

export interface DistributorProviderAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly supportsLiveSubmission: boolean;
  readonly capabilities: DistributorCapabilities;
  isConfigured(): boolean;
  getRequiredEnvVars(): string[];
  getMissingEnvVars(): string[];
  getNotes(): string[];
  validatePayload(payload: CanonicalDistributionPayload): { ok: boolean; errors: string[] };
  prepareSubmission(payload: CanonicalDistributionPayload): {
    ok: boolean;
    normalizedPayload: CanonicalDistributionPayload;
    errors: string[];
  };
  submitRelease(
    payload: CanonicalDistributionPayload,
    context: { idempotencyKey: string }
  ): Promise<DistributorSubmitResult>;
  fetchDeliveryStatus(providerSubmissionId: string): Promise<DistributorStatusResult>;
  verifyWebhookSignature(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>
  ): DistributorWebhookVerifyResult;
  parseWebhookEvent(parsedBody: unknown): DistributorWebhookEvent | null;
}

export interface SanitizedDistributorProviderStatus {
  id: string;
  displayName: string;
  configured: boolean;
  supportsLiveSubmission: boolean;
  connectionStatus: "connected" | "connection_unavailable" | "misconfigured";
  capabilities: DistributorCapabilities;
  requiredEnvVars: string[];
  missingEnvVars: string[];
  webhookPath: string;
  documentationPath: string;
  notes: string[];
}

export const DISTRIBUTOR_CONFIG_REQUIREMENTS: DistributorConfigRequirement[] = [
  {
    envVar: "DISTRIBUTOR_PROVIDER",
    label: "Distributor Adapter ID",
    required: true,
    description: "Identifier of the accredited DDEX/API distributor adapter registered server-side.",
  },
  {
    envVar: "DISTRIBUTOR_API_BASE_URL",
    label: "Partner API Base URL",
    required: true,
    description: "HTTPS base URL provided by the accredited distributor partner.",
  },
  {
    envVar: "DISTRIBUTOR_API_KEY",
    label: "Partner API Credential",
    required: true,
    description: "Server-side API key or bearer token (never exposed to browser clients).",
  },
  {
    envVar: "DISTRIBUTOR_WEBHOOK_SECRET",
    label: "Webhook Signing Secret",
    required: true,
    description: "HMAC-SHA256 signing secret used to verify incoming delivery status webhooks.",
  },
];

export function verifyHmacSha256Signature(params: {
  rawBody: Buffer | string;
  secret: string;
  signatureHeader: string | undefined;
}): DistributorWebhookVerifyResult {
  const secret = String(params.secret || "").trim();
  if (!secret) {
    return {
      ok: false,
      code: "WEBHOOK_SECRET_NOT_CONFIGURED",
      error: "Webhook signing secret is not configured on the server.",
    };
  }
  const rawSig = String(params.signatureHeader || "").trim();
  if (!rawSig) {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_SIGNATURE",
      error: "Missing webhook signature header.",
    };
  }
  const normalizedSig = rawSig.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedSig)) {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_SIGNATURE",
      error: "Malformed webhook signature format.",
    };
  }
  const bodyBuf = Buffer.isBuffer(params.rawBody)
    ? params.rawBody
    : Buffer.from(String(params.rawBody || ""), "utf8");
  const expectedHex = crypto.createHmac("sha256", secret).update(bodyBuf).digest("hex");
  const actualBuf = Buffer.from(normalizedSig, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return {
      ok: false,
      code: "INVALID_WEBHOOK_SIGNATURE",
      error: "Webhook signature verification failed.",
    };
  }
  return { ok: true };
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

/**
 * Honest default adapter used when no accredited external distributor is
 * configured. Never simulates delivery, invents IDs, or claims success.
 */
class UnconfiguredDistributorProvider implements DistributorProviderAdapter {
  readonly id = "unconfigured";
  readonly displayName = "No Accredited Distributor Configured";
  readonly supportsLiveSubmission = false;
  readonly capabilities: DistributorCapabilities = {
    submitRelease: false,
    fetchStatus: false,
    webhooks: false,
    retries: false,
    analytics: false,
  };

  isConfigured(): boolean {
    return false;
  }

  getRequiredEnvVars(): string[] {
    return DISTRIBUTOR_CONFIG_REQUIREMENTS.filter((r) => r.required).map((r) => r.envVar);
  }

  getMissingEnvVars(): string[] {
    return this.getRequiredEnvVars().filter((key) => !String(process.env[key] || "").trim());
  }

  getNotes(): string[] {
    return [
      "KeedoHub does not fabricate distributor API delivery or simulated DSP approvals.",
      "Prepare and validate release packages internally now; live submission activates once an accredited DDEX/API partner is contracted and server credentials are configured.",
      "Webhook endpoint requires DISTRIBUTOR_WEBHOOK_SECRET and HMAC-SHA256 verification.",
    ];
  }

  validatePayload(payload: CanonicalDistributionPayload): { ok: boolean; errors: string[] } {
    const errors: string[] = [];
    if (!String(payload.title || "").trim()) errors.push("Release title is required.");
    if (!String(payload.artistName || "").trim()) errors.push("Primary artist name is required.");
    if (!String(payload.releaseDate || "").trim()) errors.push("Release date is required.");
    if (!payload.artworkMeta.present) errors.push("Cover artwork is required.");
    if (!payload.tracks || payload.tracks.length === 0) errors.push("At least one master track is required.");
    return { ok: errors.length === 0, errors };
  }

  prepareSubmission(payload: CanonicalDistributionPayload) {
    const validation = this.validatePayload(payload);
    return {
      ok: validation.ok,
      normalizedPayload: payload,
      errors: validation.errors,
    };
  }

  async submitRelease(): Promise<DistributorSubmitResult> {
    return {
      ok: false,
      errorCode: "PROVIDER_NOT_CONFIGURED",
      errorMessage:
        "No accredited music distributor is configured on this server. Your prepared package has been saved for future delivery.",
      retryable: true,
    };
  }

  async fetchDeliveryStatus(): Promise<DistributorStatusResult> {
    return {
      ok: false,
      errorCode: "PROVIDER_NOT_CONFIGURED",
      errorMessage: "Live delivery status polling requires a configured distributor partner.",
      retryable: true,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>
  ): DistributorWebhookVerifyResult {
    const sigHeaderName = (process.env.DISTRIBUTOR_WEBHOOK_HEADER || "x-keedohub-distributor-signature").trim();
    return verifyHmacSha256Signature({
      rawBody,
      secret: process.env.DISTRIBUTOR_WEBHOOK_SECRET || "",
      signatureHeader: getHeaderValue(headers, sigHeaderName),
    });
  }

  parseWebhookEvent(): DistributorWebhookEvent | null {
    return null;
  }
}

const unconfiguredFallback = new UnconfiguredDistributorProvider();
const customAdapters = new Map<string, DistributorProviderAdapter>();

export function registerDistributorProvider(adapter: DistributorProviderAdapter): void {
  const id = String(adapter.id || "").trim().toLowerCase();
  if (!id || id === "unconfigured") {
    throw new Error("Cannot register distributor adapter without a valid unique id.");
  }
  customAdapters.set(id, adapter);
}

export function unregisterDistributorProvider(providerId: string): void {
  customAdapters.delete(String(providerId || "").trim().toLowerCase());
}

export function getActiveDistributorProviderId(): string {
  return String(process.env.DISTRIBUTOR_PROVIDER || "").trim().toLowerCase() || "unconfigured";
}

export function resolveDistributorProvider(providerId?: string): DistributorProviderAdapter {
  const target = String(providerId || getActiveDistributorProviderId()).trim().toLowerCase();
  if (target && customAdapters.has(target)) {
    return customAdapters.get(target)!;
  }
  return unconfiguredFallback;
}

export function toSanitizedProviderStatus(
  adapter: DistributorProviderAdapter
): SanitizedDistributorProviderStatus {
  const missingEnvVars = adapter.getMissingEnvVars();
  const configured = adapter.isConfigured();
  const configuredEnvId = getActiveDistributorProviderId();
  const connectionStatus: SanitizedDistributorProviderStatus["connectionStatus"] = configured
    ? "connected"
    : configuredEnvId !== "unconfigured" && adapter.id === "unconfigured"
    ? "misconfigured"
    : "connection_unavailable";

  const notes = [...adapter.getNotes()];
  if (connectionStatus === "misconfigured") {
    notes.unshift(
      `DISTRIBUTOR_PROVIDER is set to '${configuredEnvId}', but no matching accredited server adapter is registered.`
    );
  }

  return {
    id: adapter.id,
    displayName: adapter.displayName,
    configured,
    supportsLiveSubmission: adapter.supportsLiveSubmission,
    connectionStatus,
    capabilities: { ...adapter.capabilities },
    requiredEnvVars: adapter.getRequiredEnvVars(),
    missingEnvVars,
    webhookPath: `/api/webhooks/distribution/${encodeURIComponent(adapter.id)}`,
    documentationPath: "docs/KH_DISTRIBUTION_READINESS.md",
    notes,
  };
}

export function listDistributorProviderStatuses(): SanitizedDistributorProviderStatus[] {
  const items: SanitizedDistributorProviderStatus[] = [];
  for (const adapter of customAdapters.values()) {
    items.push(toSanitizedProviderStatus(adapter));
  }
  if (items.length === 0) {
    items.push(toSanitizedProviderStatus(unconfiguredFallback));
  }
  return items;
}
