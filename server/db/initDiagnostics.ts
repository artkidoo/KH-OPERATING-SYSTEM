/**
 * Safe, secret-free diagnostic helpers for serverless and database initialization.
 * Never logs or returns connection strings, credentials, tokens, stack traces, or PII.
 */

export type InitStage =
  | "config_validation"
  | "persistence_config"
  | "db_schema_check"
  | "db_schema_ddl"
  | "db_load"
  | "admin_bootstrap"
  | "domain_migrations"
  | "session_prune"
  | "db_flush"
  | "express_app_init"
  | "store_init"
  | "unknown";

export type InitErrorCategory =
  | "config_error"
  | "missing_database_url"
  | "pg_auth_failed"
  | "pg_ssl_error"
  | "pg_connection_refused"
  | "pg_connection_timeout"
  | "pg_pool_exhausted"
  | "pg_startup_parameter_rejected"
  | "pg_server_starting"
  | "pg_lock_timeout"
  | "pg_statement_timeout"
  | "pg_schema_error"
  | "pg_query_error"
  | "persistence_write_failed"
  | "unknown_init_error";

export interface InitDiagnostic {
  stage: InitStage;
  category: InitErrorCategory;
  errorName: string;
  pgCode?: string;
  missingRelation?: string;
  sanitizedMessage: string;
  durationMs: number;
  engine?: "postgres" | "json";
  dbConnected: boolean;
  retryable: boolean;
  runtime: {
    nodeEnv: string;
    serverless: boolean;
    vercelEnv?: string;
    region?: string;
  };
  timestamp: string;
}

const PG_CODE_RE = /^[0-9A-Z]{5}$/;

export function sanitizeDiagnosticMessage(raw: unknown, maxLength = 240): string {
  let msg = typeof raw === "string" ? raw : raw instanceof Error ? raw.message : String(raw ?? "");
  if (!msg) return "Initialization error";

  // Redact explicit DATABASE_URL / secret env values if they somehow appear in an error string.
  const sensitiveEnvKeys = [
    "DATABASE_URL",
    "DIRECT_URL",
    "POSTGRES_URL",
    "SESSION_SECRET",
    "KEEDOHUB_AUDIO_SIGNING_SECRET",
    "CAMPAIGN_MEDIA_SIGNING_SECRET",
    "ADMIN_BOOTSTRAP_PASSWORD",
    "PAYSTACK_SECRET_KEY",
    "PAYSTACK_WEBHOOK_SECRET",
    "RESEND_API_KEY",
    "RESEND_WEBHOOK_SECRET",
    "GEMINI_API_KEY",
    "OBJECT_STORAGE_SECRET_ACCESS_KEY",
    "OBJECT_STORAGE_ACCESS_KEY_ID",
    "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY",
    "CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS",
    "SPOTIFY_CLIENT_SECRET",
    "APPLE_MUSIC_PRIVATE_KEY",
    "YOUTUBE_CLIENT_SECRET",
    "GOOGLE_CLIENT_SECRET",
    "PGPASSWORD",
    "VERCEL_OIDC_TOKEN",
  ];
  for (const key of sensitiveEnvKeys) {
    const val = (process.env[key] || "").trim();
    if (val && val.length >= 6 && msg.includes(val)) {
      msg = msg.split(val).join(`[redacted:${key}]`);
    }
  }

  // Redact connection URLs and credentials-in-URLs
  msg = msg.replace(/\b(?:postgres(?:ql)?|mysql|rediss?|mongodb(?:\+srv)?):\/\/[^\s'"`,;)]+/gi, "[redacted-url]");
  msg = msg.replace(/\bhttps?:\/\/[^\s@/'"]+:[^\s@/'"]+@[^\s'"`,;)]+/gi, "[redacted-url]");
  // Redact bearer/auth headers and common key=value secrets
  msg = msg.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]");
  msg = msg.replace(
    /\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|authorization)\s*[:=]\s*(['"]?)[^\s'",;)}\]]+\2/gi,
    "$1=[redacted]"
  );
  // Redact common provider key prefixes
  msg = msg.replace(/\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9_-]+/g, "[redacted-key]");
  msg = msg.replace(/\bre_[A-Za-z0-9_-]{8,}/g, "[redacted-key]");

  // Collapse whitespace and bound length
  msg = msg.replace(/\s+/g, " ").trim();
  if (msg.length > maxLength) {
    msg = `${msg.slice(0, maxLength - 3)}...`;
  }
  return msg;
}

const SAFE_KH_RELATION_RE = /^kh_[a-z0-9_]{1,60}$/;

export function extractSafeMissingRelation(err: unknown): string | undefined {
  const attached = (err as any)?.__khMissingRelation;
  if (typeof attached === "string" && SAFE_KH_RELATION_RE.test(attached)) {
    return attached;
  }
  const pgTable = (err as any)?.table;
  if (typeof pgTable === "string" && SAFE_KH_RELATION_RE.test(pgTable)) {
    return pgTable;
  }
  const msg = String((err as any)?.message || (err as any)?.cause?.message || "");
  const m = /relation\s+"?(?:[a-z0-9_]+\.)?(kh_[a-z0-9_]{1,60})"?\s+does not exist/i.exec(msg);
  if (m && SAFE_KH_RELATION_RE.test(m[1])) {
    return m[1].toLowerCase();
  }
  return undefined;
}

export function extractPgErrorCode(err: unknown): string | undefined {
  const candidates = [
    (err as any)?.code,
    (err as any)?.cause?.code,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && (PG_CODE_RE.test(c) || /^E[A-Z0-9_]{3,24}$/.test(c))) {
      return c;
    }
  }
  return undefined;
}

export function isTransientPgConnectError(err: unknown): boolean {
  if (!err) return false;
  const code = extractPgErrorCode(err) || "";
  const msg = String((err as any)?.message || (err as any)?.cause?.message || "").toLowerCase();

  // Never retry authentication, SSL certificate, startup-parameter, config, or SQL syntax failures.
  if (
    code === "28P01" ||
    code === "28000" ||
    code === "42601" ||
    code === "42P01" ||
    code === "42703" ||
    msg.includes("unsupported startup parameter") ||
    msg.includes("password authentication failed") ||
    msg.includes("certificate") ||
    msg.includes("database_url") ||
    msg.includes("exceeded the compute time quota") ||
    msg.includes("compute time quota")
  ) {
    return false;
  }

  // Retryable PostgreSQL & Node network / Neon scale-to-zero resume errors.
  if (
    code === "57P03" || // cannot_connect_now (DB starting up / resuming)
    code === "08001" || // sqlclient_unable_to_establish_sqlconnection
    code === "08003" || // connection_does_not_exist
    code === "08006" || // connection_failure
    code === "53300" || // too_many_connections
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "EPIPE" ||
    code === "ECONNREFUSED"
  ) {
    return true;
  }

  if (
    msg.includes("connection terminated unexpectedly") ||
    msg.includes("connection terminated due to connection timeout") ||
    msg.includes("timeout exceeded when trying to connect") ||
    msg.includes("server closed the connection unexpectedly") ||
    msg.includes("the database system is starting up") ||
    msg.includes("endpoint is in transition") ||
    msg.includes("compute time") === false && msg.includes("temporarily unavailable")
  ) {
    return true;
  }

  return false;
}

export function classifyInitError(
  err: unknown,
  stage: InitStage
): { category: InitErrorCategory; retryable: boolean } {
  const code = extractPgErrorCode(err) || "";
  const msg = String((err as any)?.message || (err as any)?.cause?.message || "").toLowerCase();

  if (stage === "config_validation" || stage === "persistence_config") {
    if (msg.includes("database_url") && (msg.includes("required") || msg.includes("not configured"))) {
      return { category: "missing_database_url", retryable: false };
    }
    return { category: "config_error", retryable: false };
  }

  if (stage === "db_flush" || (err as any)?.code === "PERSISTENCE_WRITE_FAILED") {
    return { category: "persistence_write_failed", retryable: true };
  }

  if (msg.includes("unsupported startup parameter")) {
    return { category: "pg_startup_parameter_rejected", retryable: false };
  }
  if (code === "28P01" || code === "28000" || msg.includes("password authentication failed")) {
    return { category: "pg_auth_failed", retryable: false };
  }
  if (
    msg.includes("ssl") ||
    msg.includes("tls") ||
    msg.includes("certificate") ||
    code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code.startsWith("ERR_TLS_")
  ) {
    return { category: "pg_ssl_error", retryable: false };
  }
  if (code === "53300" || msg.includes("too many clients") || msg.includes("remaining connection slots")) {
    return { category: "pg_pool_exhausted", retryable: true };
  }
  if (code === "57P03" || msg.includes("starting up") || msg.includes("endpoint is in transition")) {
    return { category: "pg_server_starting", retryable: true };
  }
  if (code === "55P03" || msg.includes("lock timeout")) {
    return { category: "pg_lock_timeout", retryable: true };
  }
  if (code === "57014" || msg.includes("statement timeout") || msg.includes("query read timeout")) {
    return { category: "pg_statement_timeout", retryable: true };
  }
  if (code === "ETIMEDOUT" || msg.includes("timeout exceeded when trying to connect") || msg.includes("connection timeout")) {
    return { category: "pg_connection_timeout", retryable: true };
  }
  if (
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "ENOTFOUND" ||
    code === "EPIPE" ||
    code === "08001" ||
    code === "08003" ||
    code === "08006" ||
    msg.includes("connection terminated") ||
    msg.includes("server closed the connection")
  ) {
    return { category: "pg_connection_refused", retryable: true };
  }
  if (stage === "db_schema_ddl" || stage === "db_schema_check" || code === "42P01" || code.startsWith("42")) {
    return { category: "pg_schema_error", retryable: false };
  }
  if (stage === "db_load") {
    return { category: "pg_query_error", retryable: true };
  }

  return { category: "unknown_init_error", retryable: true };
}

export function buildInitDiagnostic(
  stage: InitStage,
  err: unknown,
  extras: {
    durationMs: number;
    engine?: "postgres" | "json";
    dbConnected: boolean;
    env?: NodeJS.ProcessEnv;
  }
): InitDiagnostic {
  const env = extras.env || process.env;
  const { category, retryable } = classifyInitError(err, stage);
  const pgCode = extractPgErrorCode(err);
  const missingRelation = pgCode === "42P01" ? extractSafeMissingRelation(err) : undefined;
  const errorName =
    err instanceof Error && err.name
      ? err.name
      : typeof (err as any)?.name === "string"
      ? (err as any).name
      : "InitError";
  const serverless = Boolean(
    env.VERCEL ||
      env.VERCEL_ENV ||
      env.VERCEL_URL ||
      env.AWS_LAMBDA_FUNCTION_NAME ||
      env.LAMBDA_TASK_ROOT ||
      (env.SERVERLESS || "").toLowerCase() === "true" ||
      (env.SERVERLESS || "").trim() === "1"
  );

  return {
    stage,
    category,
    errorName,
    ...(pgCode ? { pgCode } : {}),
    ...(missingRelation ? { missingRelation } : {}),
    sanitizedMessage: sanitizeDiagnosticMessage(err),
    durationMs: Math.max(0, Math.round(extras.durationMs)),
    ...(extras.engine ? { engine: extras.engine } : {}),
    dbConnected: extras.dbConnected,
    retryable,
    runtime: {
      nodeEnv: (env.NODE_ENV || "development").toLowerCase().trim(),
      serverless,
      ...(env.VERCEL_ENV ? { vercelEnv: env.VERCEL_ENV } : {}),
      ...(env.VERCEL_REGION ? { region: env.VERCEL_REGION } : {}),
    },
    timestamp: new Date().toISOString(),
  };
}

export function attachInitStage<T>(err: T, stage: InitStage, dbConnected: boolean): T {
  if (err && typeof err === "object") {
    if (!(err as any).__khInitStage) {
      (err as any).__khInitStage = stage;
    }
    if ((err as any).__khDbConnected === undefined) {
      (err as any).__khDbConnected = dbConnected;
    }
  }
  return err;
}

export function attachInitDiagnostic<T>(err: T, diagnostic: InitDiagnostic): T {
  if (err && typeof err === "object") {
    (err as any).__khInitDiagnostic = diagnostic;
    (err as any).__khInitStage = diagnostic.stage;
    (err as any).__khDbConnected = diagnostic.dbConnected;
  }
  return err;
}

export function readAttachedInitDiagnostic(err: unknown): InitDiagnostic | null {
  if (err && typeof err === "object" && (err as any).__khInitDiagnostic) {
    return (err as any).__khInitDiagnostic as InitDiagnostic;
  }
  return null;
}

export function readAttachedInitStage(err: unknown): { stage?: InitStage; dbConnected?: boolean } {
  if (!err || typeof err !== "object") return {};
  return {
    stage: (err as any).__khInitStage as InitStage | undefined,
    dbConnected:
      typeof (err as any).__khDbConnected === "boolean"
        ? (err as any).__khDbConnected
        : undefined,
  };
}
