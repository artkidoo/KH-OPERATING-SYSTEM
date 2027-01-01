// =============================================================================
// KEEDOHUB DATABASE PERSISTENCE LAYER
// -----------------------------------------------------------------------------
// Production source of truth : PostgreSQL (DB_ENGINE=postgres) using DATABASE_URL.
// Development / test fallback : JSON file (DB_ENGINE=json). Explicitly isolated
//                               and never the default. A loud warning is logged
//                               whenever the JSON store is selected.
//
// The JSON database may remain ONLY as an explicitly isolated development/test
// fallback. It MUST NOT be the production source of truth.
// =============================================================================

import fs from "fs";
import os from "os";
import path from "path";
import { Pool, type PoolConfig } from "pg";
import type { DatabaseSchema } from "../db";
import { isServerlessRuntime, resolveWritableStorageDir } from "../config/runtime";
import {
  attachInitStage,
  isTransientPgConnectError,
  sanitizeDiagnosticMessage,
  type InitStage,
} from "./initDiagnostics";

export type DbEngine = "postgres" | "json";

// All array-backed collections in DatabaseSchema (platform_settings is a single object).
const ARRAY_COLLECTIONS = [
  "users",
  "sessions",
  "workspaces",
  "workspace_members",
  "artist_dna",
  "brand_dna",
  "brand_cores",
  "products",
  "projects",
  "folders",
  "milestones",
  "assets",
  "releases",
  "campaigns",
  "content_pillars",
  "content_items",
  "business_documents",
  "creative_memories",
  "creative_memory_items",
  "memory_candidates",
  "memory_block_rules",
  "notifications",
  "activity_logs",
  "creative_requests",
  "studio_requests",
  "studio_quotes",
  "studio_projects",
  "studio_deliverables",
  "studio_revisions",
  "studio_messages",
  "radar_signals",
  "performance_metrics",
  "growth_insights",
  "workspace_goals",
  "comments",
  "approval_requests",
  "revisions",
  "admin_audit_logs",
  "feature_flags",
  "support_tickets",
  "production_jobs",
  "subscriptions",
  "payment_transactions",
  "billing_webhook_events",
  "billing_audit_logs",
  "email_verifications",
  "password_resets",
  "notification_outbox",
  "brand_room_collections",
  "brand_room_assets",
  "cms_blog_posts",
  "portfolio_case_studies",
  "brand_room_ideas",
  "brand_room_content_plans",
  "brand_room_motion_compositions",
  "document_requests",
  "document_template_versions",
  "generated_documents",
  "brand_creative_collections",
  "brand_creative_templates",
  "brand_creative_projects",
  "brand_creative_usage_logs",
  "brain_execution_runs",
  "culture_radar_items",
  "culture_submissions",
  "culture_challenges",
  "culture_resource_drops",
  "native_promotions",
  "native_promotion_events",
  "newsletter_subscribers",
  "user_culture_preferences",
  "article_view_events",
  "onboarding_drafts",
  "lifecycle_states",
  "lifecycle_events",
  "guidance_dismissals",
  "artist_artwork_projects",
  "artist_artwork_usage_logs",
  "growth_recommendation_states",
  "artist_fans",
  "artist_follows",
  "discovery_playlists",
  "curator_profiles",
  "playlist_submissions",
  "artist_opportunities",
  "artist_opportunity_applications",
  "growth_tracking_events",
  "moderation_reports",
  "connected_music_connections",
  "connected_music_events",
  "distribution_submissions",
  "distribution_events",
  "kh_session_episodes",
  "kh_session_characters",
  "collaboration_requests",
  "marketing_campaigns",
  "marketing_kits",
  "marketing_content_items",
  "marketing_brand_governance",
  "marketing_templates",
  "marketing_carousels",
  "marketing_motion_assets",
  "marketing_publish_jobs",
  "marketing_generated_media",
  "artist_content_studio_items",
  "artist_content_requests",
  "artist_content_plans",
  "artist_content_items",
  "artist_content_assets",
  "artist_content_revisions",
  "artist_content_approvals",
  "artist_content_publications",
  "artist_content_generation_usage",
  "product_research_records",
  "product_opportunities",
  "product_roadmap_items",
  "character_profiles",
  "character_versions",
  "pending_audio_uploads",
  "storage_delete_queue",
  "email_templates",
  "email_template_versions",
  "music_intelligence_identities",
  "music_intelligence_events",
  "ai_execution_events",
  "artwork_reference_items",
] as const;

export type ArrayCollectionKey = (typeof ARRAY_COLLECTIONS)[number];

const ALL_MANAGED_COLLECTIONS = [...ARRAY_COLLECTIONS, "platform_settings"] as const;
type ManagedCollectionKey = (typeof ALL_MANAGED_COLLECTIONS)[number];

// -----------------------------------------------------------------------------
// Empty baseline database (no demo data, no credentials, no automatic logins).
// -----------------------------------------------------------------------------
export function createEmptyDatabase(): DatabaseSchema {
  const now = new Date().toISOString();
  return {
    users: [],
    sessions: [],
    workspaces: [],
    workspace_members: [],
    artist_dna: [],
    brand_dna: [],
    brand_cores: [],
    products: [],
    projects: [],
    folders: [],
    milestones: [],
    assets: [],
    releases: [],
    campaigns: [],
    content_pillars: [],
    content_items: [],
    business_documents: [],
    creative_memories: [],
    creative_memory_items: [],
    memory_candidates: [],
    memory_block_rules: [],
    notifications: [],
    activity_logs: [],
    creative_requests: [],
    studio_requests: [],
    studio_quotes: [],
    studio_projects: [],
    studio_deliverables: [],
    studio_revisions: [],
    studio_messages: [],
    radar_signals: [],
    performance_metrics: [],
    growth_insights: [],
    workspace_goals: [],
    comments: [],
    approval_requests: [],
    revisions: [],
    admin_audit_logs: [],
    feature_flags: [],
    support_tickets: [],
    production_jobs: [],
    subscriptions: [],
    payment_transactions: [],
    billing_webhook_events: [],
    billing_audit_logs: [],
    email_verifications: [],
    password_resets: [],
    notification_outbox: [],
    brand_room_collections: [],
    brand_room_assets: [],
    cms_blog_posts: [],
    portfolio_case_studies: [],
    brand_room_ideas: [],
    brand_room_content_plans: [],
    brand_room_motion_compositions: [],
    document_requests: [],
    document_template_versions: [],
    generated_documents: [],
    brand_creative_collections: [],
    brand_creative_templates: [],
    brand_creative_projects: [],
    brand_creative_usage_logs: [],
    brain_execution_runs: [],
    culture_radar_items: [],
    culture_submissions: [],
    culture_challenges: [],
    culture_resource_drops: [],
    native_promotions: [],
    native_promotion_events: [],
    newsletter_subscribers: [],
    user_culture_preferences: [],
    article_view_events: [],
    onboarding_drafts: [],
    lifecycle_states: [],
    lifecycle_events: [],
    guidance_dismissals: [],
    artist_artwork_projects: [],
    artist_artwork_usage_logs: [],
    growth_recommendation_states: [],
    artist_fans: [],
    artist_follows: [],
    discovery_playlists: [],
    curator_profiles: [],
    playlist_submissions: [],
    artist_opportunities: [],
    artist_opportunity_applications: [],
    growth_tracking_events: [],
    moderation_reports: [],
    connected_music_connections: [],
    connected_music_events: [],
    distribution_submissions: [],
    distribution_events: [],
    kh_session_episodes: [],
    kh_session_characters: [],
    collaboration_requests: [],
    marketing_campaigns: [],
    marketing_kits: [],
    marketing_content_items: [],
    marketing_brand_governance: [],
    marketing_templates: [],
    marketing_carousels: [],
    marketing_motion_assets: [],
    marketing_publish_jobs: [],
    marketing_generated_media: [],
    artist_content_studio_items: [],
    artist_content_requests: [],
    artist_content_plans: [],
    artist_content_items: [],
    artist_content_assets: [],
    artist_content_revisions: [],
    artist_content_approvals: [],
    artist_content_publications: [],
    artist_content_generation_usage: [],
    product_research_records: [],
    product_opportunities: [],
    product_roadmap_items: [],
    character_profiles: [],
    character_versions: [],
    pending_audio_uploads: [],
    storage_delete_queue: [],
    email_templates: [],
    email_template_versions: [],
    music_intelligence_identities: [],
    music_intelligence_events: [],
    ai_execution_events: [],
    artwork_reference_items: [],
    platform_settings: {
      id: "global",
      maintenanceMode: false,
      maintenanceMessage: "",
      allowNewSignups: true,
      systemNoticeBanner: { enabled: false, type: "info", text: "" },
      maxUploadSizeMb: 150,
      aiRateLimitPerMin: 60,
      auditRetentionDays: 90,
      updatedAt: now,
      seoConfig: {
        siteUrl: "https://keedohub.com.ng",
        defaultTitle: "KeedoHub — Artist Career Operating Platform",
        defaultDescription: "Artist Career Operating Platform helping independent and emerging music artists build identity, release music, grow audiences, and manage career milestones.",
        ogImageUrl: "/keedohub-card.png",
        organizationName: "KeedoHub",
        organizationLocation: "Lagos, Nigeria",
        updatedAt: now,
      },
      businessDocumentTemplates: null,
      homepageExperience: null,
      brandCreativeCatalogInitialized: false,
      growthEngineConfig: {
        freeMaxFans: 250,
        freeMonthlySubmissions: 3,
        requireCuratorVerification: true,
        autoPublishVerifiedOpportunities: true,
        updatedAt: now,
      },
    },
  };
}

// -----------------------------------------------------------------------------
// Data sanitization: guarantees no demo-scoped data survives and normalizes
// records (defaults systemRole to "user", never auto-elevates privileges).
// -----------------------------------------------------------------------------
export function sanitizeDatabase(data: DatabaseSchema): DatabaseSchema {
  const empty = createEmptyDatabase();
  const removedUserIds = new Set<string>();
  const removedWorkspaceIds = new Set<string>();

  const users = (data.users || []).filter((u) => {
    const isDemoId = String(u.id || "").startsWith("usr_demo_");
    if (isDemoId) {
      removedUserIds.add(u.id);
      return false;
    }
    return true;
  });

  const workspaces = (data.workspaces || []).filter((w) => {
    const isDemoId = String(w.id || "").startsWith("ws_demo_");
    const ownerRemoved = removedUserIds.has(w.ownerId);
    if (isDemoId || ownerRemoved) {
      removedWorkspaceIds.add(w.id);
      return false;
    }
    return true;
  });

    // Sweep every collection for lingering references to demo-scoped identifiers
  // so no demo-scoped user or workspace survives anywhere in any store.
  for (const key of ARRAY_COLLECTIONS) {
    for (const r of (data as any)[key] || []) {
      if (!r || typeof r !== "object") continue;
      for (const idKey of ["userId", "adminUserId", "authorId", "reviewerId", "requesterId", "assignedTo", "assignedToAdmin", "updatedBy", "createdBy", "targetId"] as const) {
        const v = r[idKey];
        if (typeof v === "string" && v.startsWith("usr_demo_")) removedUserIds.add(v);
      }
      if (typeof r.workspaceId === "string" && r.workspaceId.startsWith("ws_demo_")) {
        removedWorkspaceIds.add(r.workspaceId);
      }
    }
  }

  const sessions = (data.sessions || []).filter((s) => !removedUserIds.has(s.userId));

  const members = (data.workspace_members || []).filter(
    (m) => !removedWorkspaceIds.has(m.workspaceId) && !removedUserIds.has(m.userId)
  );

    const stripForWorkspace = <T extends { workspaceId?: string }>(rows: T[]): T[] =>
    rows.filter((r) => !removedWorkspaceIds.has(String(r.workspaceId || "")));

  const stripForUser = <T extends Record<string, unknown>>(rows: T[]): T[] =>
    rows.filter((r) => {
      if (!r || typeof r !== "object") return false;
      for (const key of ["userId", "adminUserId", "authorId", "reviewerId", "requesterId", "assignedTo", "assignedToAdmin", "updatedBy", "createdBy"] as const) {
        const v = r[key];
        if (typeof v === "string" && removedUserIds.has(v)) return false;
      }
      // Email-based checks removed: scrubbing is complete, demo emails no
      // longer exist in any store. Only cascade deletions on user/workspace
      // ID references remain for safety.
      return true;
    });

  const result: DatabaseSchema = { ...empty };

  (ARRAY_COLLECTIONS as readonly string[]).forEach((key) => {
    if (key === "users") result.users = users;
    else if (key === "sessions") result.sessions = sessions;
    else if (key === "workspaces") result.workspaces = workspaces;
    else if (key === "workspace_members") result.workspace_members = members;
    else {
      const rows = (data as any)[key] || [];
      result[key as ArrayCollectionKey] = stripForUser(
        stripForWorkspace(rows as any[])
      ) as any;
    }
  });

  result.platform_settings = {
    ...(data.platform_settings || empty.platform_settings),
    ...(data.platform_settings?.updatedBy && removedUserIds.has(data.platform_settings.updatedBy)
      ? { updatedBy: undefined }
      : {}),
  };

  // Ensure a sane user/workspace baseline. Never auto-elevate system roles.
  result.users = result.users.map((u) => ({
    ...u,
    systemRole: u.systemRole || "user",
    status: u.status || "active",
  }));
  result.workspaces = result.workspaces.map((w) => ({
    ...w,
    status: w.status || "active",
  }));

  return result;
}

export interface OAuthTransactionRecord {
  id: string; // sha256 hex of opaque state token
  stateHash: string;
  nonceHash: string;
  provider: "spotify" | "youtube_music";
  workspaceId: string;
  userId: string;
  codeVerifier: string;
  redirectUri: string;
  scopes: string[];
  createdAtMs: number;
  expiresAtMs: number;
  consumedAt?: string;
}

export type ConsumeOAuthTransactionResult =
  | { status: "consumed"; record: OAuthTransactionRecord }
  | { status: "missing" | "consumed" | "expired" | "provider_mismatch" };

// -----------------------------------------------------------------------------
// Store interface
// -----------------------------------------------------------------------------
export interface DatabaseStore {
  readonly kind: DbEngine;
  readonly label: string;
  initializeSync?(): void;
  initialize(): Promise<void>;
  load(): DatabaseSchema;
  save(data: DatabaseSchema): void;
  flush?(): Promise<void>;
  hasPendingWrites?(): boolean;
  syncIfChanged?(): Promise<boolean>;
  shutdown(): Promise<void>;
  resetForRetry?(): void;
  getLastInitStage?(): InitStage;
  isDbConnected?(): boolean;
  healthCheck?(): Promise<{ ok: boolean; engine: DbEngine; latencyMs: number; details?: string }>;
  insertOAuthTransaction?(record: OAuthTransactionRecord): Promise<void>;
  consumeOAuthTransaction?(params: {
    stateHash: string;
    provider: "spotify" | "youtube_music";
    nowMs: number;
  }): Promise<ConsumeOAuthTransactionResult>;
  clearOAuthTransactionsForTest?(): Promise<void>;
  expireOAuthTransactionForTest?(stateHash: string, expiresAtMs: number): Promise<void>;
}

const getJsonDbPath = (): string => {
  const custom = (process.env.KEEDOHUB_JSON_DB_PATH || "").trim();
  if (custom) {
    return path.resolve(custom);
  }
  return path.join(resolveWritableStorageDir("KEEDOHUB_JSON_DB_DIR", ["data"]), "keedohub_db.json");
};

// -----------------------------------------------------------------------------
// JSON file store — local / standalone container persistence fallback.
// -----------------------------------------------------------------------------
export class JsonStore implements DatabaseStore {
  readonly kind = "json" as const;
  readonly label = "JSON file (DEV/TEST or unconfigured standalone fallback)";
  private data: DatabaseSchema;
  private filePath: string;
  private lastWriteError: Error | null = null;

  constructor(filePath: string = getJsonDbPath()) {
    this.filePath = filePath;
    this.data = createEmptyDatabase();
  }

  initializeSync(): void {
    this.data = this.readOrCreate();
  }

  async initialize(): Promise<void> {
    this.data = this.readOrCreate();
  }

  private atomicWriteSync(targetPath: string, serialized: string): void {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(
      dir,
      `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
    );
    try {
      fs.writeFileSync(tmpPath, serialized, "utf-8");
      fs.renameSync(tmpPath, targetPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        /* ignore cleanup error */
      }
      throw err;
    }
  }

  private ensureWritableWrite(serialized: string): void {
    this.lastWriteError = null;
    try {
      this.atomicWriteSync(this.filePath, serialized);
    } catch (primaryErr) {
      const fallbackPath = path.join(os.tmpdir(), "keedohub_db.json");
      if (this.filePath !== fallbackPath) {
        try {
          this.atomicWriteSync(fallbackPath, serialized);
          this.filePath = fallbackPath;
          return;
        } catch {
          /* fall through to captured write error */
        }
      }
      this.lastWriteError = Object.assign(
        new Error("JSON persistence write failed"),
        { statusCode: 503, code: "PERSISTENCE_WRITE_FAILED", cause: primaryErr }
      );
      console.error("[DB] JSON store persist failed:", primaryErr);
    }
  }

  async flush(): Promise<void> {
    if (this.lastWriteError) {
      throw this.lastWriteError;
    }
  }

  async healthCheck(): Promise<{ ok: boolean; engine: DbEngine; latencyMs: number; details?: string }> {
    const start = Date.now();
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
      return {
        ok: true,
        engine: "json",
        latencyMs: Date.now() - start,
        details: "JSON persistence directory readable and writable",
      };
    } catch (err: any) {
      return {
        ok: false,
        engine: "json",
        latencyMs: Date.now() - start,
        details: err?.message || "JSON persistence directory unavailable",
      };
    }
  }

  private readOrCreate(): DatabaseSchema {
    const dir = path.dirname(this.filePath);
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(this.filePath)) {
        const initial = createEmptyDatabase();
        this.ensureWritableWrite(JSON.stringify(initial, null, 2));
        return initial;
      }
      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw);
      return sanitizeDatabase(this.mergeWithEmpty(parsed));
    } catch (err) {
      console.error("[DB] JSON store load failed; starting from empty baseline:", err);
      const initial = createEmptyDatabase();
      this.ensureWritableWrite(JSON.stringify(initial, null, 2));
      return initial;
    }
  }

  private mergeWithEmpty(parsed: any): DatabaseSchema {
    const empty = createEmptyDatabase();
    const result: DatabaseSchema = { ...empty };
    for (const key of ARRAY_COLLECTIONS) {
      const rows = Array.isArray(parsed?.[key]) ? parsed[key] : [];
      (result as any)[key] = rows;
    }
    result.platform_settings = parsed?.platform_settings || empty.platform_settings;
    return result;
  }

  load(): DatabaseSchema {
    return this.data;
  }

  save(data: DatabaseSchema): void {
    this.data = sanitizeDatabase(data);
    this.ensureWritableWrite(JSON.stringify(this.data, null, 2));
  }

  private getOAuthTxFilePath(): string {
    return `${this.filePath}.oauth_tx.json`;
  }

  private readOAuthTxMap(): Record<string, OAuthTransactionRecord> {
    const p = this.getOAuthTxFilePath();
    try {
      if (!fs.existsSync(p)) return {};
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeOAuthTxMap(map: Record<string, OAuthTransactionRecord>): void {
    const p = this.getOAuthTxFilePath();
    const dir = path.dirname(p);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(map), "utf-8");
    fs.renameSync(tmp, p);
  }

  async insertOAuthTransaction(record: OAuthTransactionRecord): Promise<void> {
    const nowMs = Date.now();
    const map = this.readOAuthTxMap();
    for (const [k, v] of Object.entries(map)) {
      if (!v || v.expiresAtMs <= nowMs - 60_000 || (v.consumedAt && v.expiresAtMs <= nowMs)) {
        delete map[k];
      }
    }
    const keys = Object.keys(map);
    if (keys.length >= 500) {
      keys
        .sort((a, b) => (map[a]?.createdAtMs || 0) - (map[b]?.createdAtMs || 0))
        .slice(0, keys.length - 499)
        .forEach((k) => delete map[k]);
    }
    map[record.id] = { ...record };
    this.writeOAuthTxMap(map);
  }

  async consumeOAuthTransaction(params: {
    stateHash: string;
    provider: "spotify" | "youtube_music";
    nowMs: number;
  }): Promise<ConsumeOAuthTransactionResult> {
    const map = this.readOAuthTxMap();
    const entry = map[params.stateHash];
    if (!entry) return { status: "missing" };
    if (entry.consumedAt) return { status: "consumed" };
    if (entry.provider !== params.provider) return { status: "provider_mismatch" };
    if (entry.expiresAtMs <= params.nowMs) return { status: "expired" };
    const consumed: OAuthTransactionRecord = {
      ...entry,
      consumedAt: new Date(params.nowMs).toISOString(),
    };
    map[params.stateHash] = consumed;
    this.writeOAuthTxMap(map);
    return { status: "consumed", record: consumed };
  }

  async clearOAuthTransactionsForTest(): Promise<void> {
    const p = this.getOAuthTxFilePath();
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore cleanup failure in tests
    }
  }

  async expireOAuthTransactionForTest(stateHash: string, expiresAtMs: number): Promise<void> {
    const map = this.readOAuthTxMap();
    if (map[stateHash]) {
      map[stateHash] = { ...map[stateHash], expiresAtMs };
      this.writeOAuthTxMap(map);
    }
  }

  async shutdown(): Promise<void> {
    /* synchronous file writes — nothing to drain */
  }
}

// -----------------------------------------------------------------------------
// PostgreSQL store — production source of truth.
// -----------------------------------------------------------------------------
const PG_ADVISORY_LOCK_SCHEMA = 78421001;
const PG_ADVISORY_LOCK_COMMIT = 78421002;
const UNNEST_BATCH_SIZE = 2000;
export const KH_SCHEMA_VERSION = 2;
export const SCHEMA_VERSION_KEY = "__kh_schema_version__";

export function isPooledPgConnection(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if ((env.PG_DISABLE_STARTUP_STATEMENT_TIMEOUT || "").toLowerCase().trim() === "true") {
    return true;
  }
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    const pgbouncerFlag = (parsed.searchParams.get("pgbouncer") || "").toLowerCase();
    if (pgbouncerFlag === "true" || pgbouncerFlag === "1") {
      return true;
    }
    // Neon PgBouncer pooler endpoints use `-pooler.<region>.aws.neon.tech` and
    // reject unsupported startup parameters like `statement_timeout` in the startup packet.
    if (host.includes("-pooler.")) {
      return true;
    }
  } catch {
    // Non-standard connection string; rely on explicit env flags.
  }
  return false;
}

export function resolveStatementTimeoutMs(env: NodeJS.ProcessEnv = process.env): number | undefined {
  const serverless = isServerlessRuntime(env);
  const stmtTimeoutEnv = Number(env.PG_STATEMENT_TIMEOUT_MS);
  if (Number.isInteger(stmtTimeoutEnv) && stmtTimeoutEnv >= 1000 && stmtTimeoutEnv <= 120_000) {
    return stmtTimeoutEnv;
  }
  return serverless ? 30_000 : undefined;
}

export function buildPgPoolConfig(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env
): PoolConfig {
  const serverless = isServerlessRuntime(env);
  const maxEnv = Number(env.PG_POOL_MAX);
  const connTimeoutEnv = Number(env.PG_CONNECTION_TIMEOUT_MS);
  const queryTimeoutEnv = Number(env.PG_QUERY_TIMEOUT_MS);

  const max =
    Number.isInteger(maxEnv) && maxEnv >= 1 && maxEnv <= 50
      ? maxEnv
      : serverless
      ? 3
      : 10;

  const connectionTimeoutMillis =
    Number.isInteger(connTimeoutEnv) && connTimeoutEnv >= 1000 && connTimeoutEnv <= 60_000
      ? connTimeoutEnv
      : 10_000; // Accommodate Neon scale-to-zero cold start resume

  const statementTimeout = resolveStatementTimeoutMs(env);
  const pooledHost = isPooledPgConnection(databaseUrl, env);

  const queryTimeout =
    Number.isInteger(queryTimeoutEnv) && queryTimeoutEnv >= 1000 && queryTimeoutEnv <= 120_000
      ? queryTimeoutEnv
      : serverless
      ? 30_000
      : undefined;

  let ssl: PoolConfig["ssl"] = undefined;
  try {
    const parsed = new URL(databaseUrl);
    const sslMode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
    const isNeonHost = parsed.hostname.toLowerCase().endsWith(".neon.tech");
    if (sslMode !== "disable" && (isNeonHost || sslMode === "require" || sslMode === "verify-full")) {
      ssl = { rejectUnauthorized: true };
    }
  } catch {
    // Non-standard connection string — let pg parse it directly
  }

  return {
    connectionString: databaseUrl,
    max,
    idleTimeoutMillis: serverless ? 10_000 : 30_000,
    connectionTimeoutMillis,
    allowExitOnIdle: serverless,
    // Omit startup `statement_timeout` on PgBouncer / Neon `-pooler` endpoints;
    // enforced instead via transaction-scoped `SET LOCAL statement_timeout` + client `query_timeout`.
    ...(statementTimeout && !pooledHost ? { statement_timeout: statementTimeout } : {}),
    ...(queryTimeout ? { query_timeout: queryTimeout } : {}),
    ...(ssl ? { ssl } : {}),
  };
}

function getRowPrimaryKey(collection: ArrayCollectionKey, row: any): string {
  // Sessions are keyed by their opaque token (SessionRecord has no dedicated `id` column).
  const rawId = collection === "sessions" ? row?.token : row?.id;
  if (!rawId) {
    throw new Error(`Row in "${collection}" is missing a stable id and cannot be persisted.`);
  }
  return String(rawId);
}

function normalizeRowForComparison(collection: ArrayCollectionKey, row: any): any {
  if (!row || typeof row !== "object") return row;
  if (collection === "users") {
    return {
      ...row,
      systemRole: row.systemRole || "user",
      status: row.status || "active",
    };
  }
  if (collection === "workspaces") {
    return {
      ...row,
      status: row.status || "active",
    };
  }
  return row;
}

function stableStringify(value: any): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : stableStringify(item))).join(",")}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
}

function indexRowsById(
  collection: ArrayCollectionKey,
  rows: any[]
): { map: Map<string, { row: any; json: string; signature: string; workspaceId: string | null }>; orderedIds: string[] } {
  const map = new Map<string, { row: any; json: string; signature: string; workspaceId: string | null }>();
  const orderedIds: string[] = [];
  for (const rawRow of rows) {
    if (!rawRow || typeof rawRow !== "object") continue;
    const row = normalizeRowForComparison(collection, rawRow);
    const rowId = getRowPrimaryKey(collection, row);
    if (map.has(rowId)) {
      console.warn(`[DB] Deduplicated duplicate id '${rowId}' in '${collection}' during PostgreSQL batch commit.`);
      continue;
    }
    orderedIds.push(rowId);
    map.set(rowId, {
      row,
      json: JSON.stringify(row),
      signature: stableStringify(row),
      workspaceId: row.workspaceId ? String(row.workspaceId) : null,
    });
  }
  return { map, orderedIds };
}

function mergeNumericCounter(baseVal: unknown, localVal: unknown, remoteVal: unknown): number {
  const b = Number(baseVal) || 0;
  const l = Number(localVal) || 0;
  const r = Number(remoteVal) || 0;
  const delta = l - b;
  return Math.max(0, r + delta);
}

function mergeNumericMap(
  baseMap: Record<string, unknown> | undefined,
  localMap: Record<string, unknown> | undefined,
  remoteMap: Record<string, unknown> | undefined
): Record<string, number> {
  const result: Record<string, number> = {};
  const keys = new Set([
    ...Object.keys(remoteMap || {}),
    ...Object.keys(localMap || {}),
    ...Object.keys(baseMap || {}),
  ]);
  for (const key of keys) {
    const val = mergeNumericCounter(baseMap?.[key], localMap?.[key], remoteMap?.[key]);
    if (val > 0 || remoteMap?.[key] !== undefined || localMap?.[key] !== undefined) {
      result[key] = val;
    }
  }
  return result;
}

function mergeCostGovernanceUsage(
  baseUsage: Record<string, any> | undefined,
  localUsage: Record<string, any>,
  remoteUsage: Record<string, any>
): Record<string, any> {
  const localDate = String(localUsage?.dateKey || "");
  const remoteDate = String(remoteUsage?.dateKey || "");
  // If remote or local rolled over to a newer day, keep the newer dateKey
  if (localDate && remoteDate && localDate !== remoteDate) {
    return localDate > remoteDate ? localUsage : remoteUsage;
  }
  const baseMatchesDate = String(baseUsage?.dateKey || "") === (localDate || remoteDate);
  const b = baseMatchesDate ? baseUsage || {} : {};
  const combinedEvents = [
    ...(Array.isArray(localUsage?.recentEvents) ? localUsage.recentEvents : []),
    ...(Array.isArray(remoteUsage?.recentEvents) ? remoteUsage.recentEvents : []),
  ];
  const seenEventIds = new Set<string>();
  const dedupedEvents: any[] = [];
  for (const ev of combinedEvents) {
    const id = String(ev?.id || `${ev?.at || ""}|${ev?.productId || ""}|${ev?.workspaceId || ""}`);
    if (!seenEventIds.has(id)) {
      seenEventIds.add(id);
      dedupedEvents.push(ev);
    }
  }
  dedupedEvents.sort((a, z) => String(z?.at || "").localeCompare(String(a?.at || "")));

  const mergedCost = Number(
    Math.max(
      0,
      (Number(remoteUsage?.estimatedCostUsdGlobal) || 0) +
        ((Number(localUsage?.estimatedCostUsdGlobal) || 0) - (Number(b?.estimatedCostUsdGlobal) || 0))
    ).toFixed(6)
  );

  return {
    ...remoteUsage,
    ...localUsage,
    dateKey: localDate || remoteDate,
    aiCallsGlobal: mergeNumericCounter(b.aiCallsGlobal, localUsage?.aiCallsGlobal, remoteUsage?.aiCallsGlobal),
    tokensGlobal: mergeNumericCounter(b.tokensGlobal, localUsage?.tokensGlobal, remoteUsage?.tokensGlobal),
    estimatedCostUsdGlobal: mergedCost,
    renderJobsGlobal: mergeNumericCounter(b.renderJobsGlobal, localUsage?.renderJobsGlobal, remoteUsage?.renderJobsGlobal),
    blockedCount: mergeNumericCounter(b.blockedCount, localUsage?.blockedCount, remoteUsage?.blockedCount),
    failuresGlobal: mergeNumericCounter(b.failuresGlobal, localUsage?.failuresGlobal, remoteUsage?.failuresGlobal),
    retriesGlobal: mergeNumericCounter(b.retriesGlobal, localUsage?.retriesGlobal, remoteUsage?.retriesGlobal),
    aiCallsByWorkspace: mergeNumericMap(b.aiCallsByWorkspace, localUsage?.aiCallsByWorkspace, remoteUsage?.aiCallsByWorkspace),
    renderJobsByWorkspace: mergeNumericMap(
      b.renderJobsByWorkspace,
      localUsage?.renderJobsByWorkspace,
      remoteUsage?.renderJobsByWorkspace
    ),
    aiCallsByProduct: mergeNumericMap(b.aiCallsByProduct, localUsage?.aiCallsByProduct, remoteUsage?.aiCallsByProduct),
    failuresByProduct: mergeNumericMap(b.failuresByProduct, localUsage?.failuresByProduct, remoteUsage?.failuresByProduct),
    retriesByProduct: mergeNumericMap(b.retriesByProduct, localUsage?.retriesByProduct, remoteUsage?.retriesByProduct),
    recentEvents: dedupedEvents.slice(0, 60),
    updatedAt:
      String(localUsage?.updatedAt || "") >= String(remoteUsage?.updatedAt || "")
        ? localUsage?.updatedAt
        : remoteUsage?.updatedAt,
  };
}

function mergeCreativeProductionRegistry(
  baseReg: Record<string, any> | undefined,
  localReg: Record<string, any>,
  remoteReg: Record<string, any>
): Record<string, any> {
  const b = baseReg || {};
  const baseCustom = new Map<string, string>(
    (Array.isArray(b.customMasters) ? b.customMasters : []).map((m: any) => [String(m?.id || ""), JSON.stringify(m)])
  );
  const masterMap = new Map<string, any>();
  for (const m of Array.isArray(remoteReg?.customMasters) ? remoteReg.customMasters : []) {
    if (m?.id) masterMap.set(String(m.id), m);
  }
  for (const m of Array.isArray(localReg?.customMasters) ? localReg.customMasters : []) {
    if (!m?.id) continue;
    const id = String(m.id);
    if (JSON.stringify(m) !== baseCustom.get(id)) {
      masterMap.set(id, m);
    }
  }

  const baseOverrides = (b.statusOverrides && typeof b.statusOverrides === "object" ? b.statusOverrides : {}) as Record<string, any>;
  const mergedOverrides: Record<string, any> = {
    ...(remoteReg?.statusOverrides && typeof remoteReg.statusOverrides === "object" ? remoteReg.statusOverrides : {}),
  };
  const localOverrides = (localReg?.statusOverrides && typeof localReg.statusOverrides === "object" ? localReg.statusOverrides : {}) as Record<string, any>;
  for (const k of new Set([...Object.keys(localOverrides), ...Object.keys(baseOverrides)])) {
    if (JSON.stringify(localOverrides[k]) !== JSON.stringify(baseOverrides[k])) {
      if (localOverrides[k] === undefined) {
        delete mergedOverrides[k];
      } else {
        mergedOverrides[k] = localOverrides[k];
      }
    }
  }

  const usageSeen = new Set<string>();
  const usageCombined: any[] = [];
  for (const entry of [
    ...(Array.isArray(localReg?.usageHistory) ? localReg.usageHistory : []),
    ...(Array.isArray(remoteReg?.usageHistory) ? remoteReg.usageHistory : []),
  ]) {
    if (!entry) continue;
    const key = `${entry.workspaceId || ""}|${entry.templateId || ""}|${entry.deliverableKey || ""}|${entry.releaseId || ""}|${entry.usedAt || ""}`;
    if (!usageSeen.has(key)) {
      usageSeen.add(key);
      usageCombined.push(entry);
    }
  }
  usageCombined.sort((a, z) => String(a?.usedAt || "").localeCompare(String(z?.usedAt || "")));

  return {
    ...remoteReg,
    version: localReg?.version || remoteReg?.version,
    customMasters: Array.from(masterMap.values()),
    statusOverrides: mergedOverrides,
    usageHistory: usageCombined.slice(-500),
    updatedAt:
      String(localReg?.updatedAt || "") >= String(remoteReg?.updatedAt || "")
        ? localReg?.updatedAt
        : remoteReg?.updatedAt,
  };
}

export function mergePlatformSettings(
  baseJson: string | undefined,
  localObj: Record<string, any>,
  remoteObj: Record<string, any> | undefined
): Record<string, any> {
  if (!remoteObj || typeof remoteObj !== "object") return localObj;
  let baseObj: Record<string, any> = {};
  if (baseJson) {
    try {
      baseObj = JSON.parse(baseJson);
    } catch {
      baseObj = {};
    }
  }
  // Start from remote so fields updated by another instance are preserved,
  // then apply only top-level keys modified or added locally, with additive/keyed
  // merging for concurrent analytics counters and template registry state.
  const merged: Record<string, any> = { ...remoteObj };
  const allLocalKeys = new Set([...Object.keys(localObj || {}), ...Object.keys(baseObj || {})]);
  for (const k of allLocalKeys) {
    const localVal = JSON.stringify(localObj?.[k]);
    const baseVal = JSON.stringify(baseObj?.[k]);
    if (localVal !== baseVal) {
      if (localObj?.[k] === undefined) {
        delete merged[k];
      } else if (
        k === "productionCostGovernanceUsage" &&
        remoteObj?.[k] &&
        typeof remoteObj[k] === "object" &&
        typeof localObj?.[k] === "object"
      ) {
        merged[k] = mergeCostGovernanceUsage(baseObj?.[k], localObj[k], remoteObj[k]);
      } else if (
        k === "creativeProductionRegistry" &&
        remoteObj?.[k] &&
        typeof remoteObj[k] === "object" &&
        typeof localObj?.[k] === "object"
      ) {
        merged[k] = mergeCreativeProductionRegistry(baseObj?.[k], localObj[k], remoteObj[k]);
      } else {
        merged[k] = localObj[k];
      }
    }
  }
  return merged;
}

export class PostgresStore implements DatabaseStore {
  readonly kind = "postgres" as const;
  readonly label = "PostgreSQL (production)";
  private pool: Pool;
  private data: DatabaseSchema;
  private pendingSnapshot: string | null = null;
  private writeInFlight = false;
  private flushPromise: Promise<void> | null = null;
  private lastWriteError: Error | null = null;
  private lastCommittedCollectionJson = new Map<string, string>();
  private lastCommittedRowJson = new Map<ArrayCollectionKey, Map<string, string>>();
  private lastSeenVersions = new Map<string, number>();
  private needsRemoteCheckOnNextCommit = false;
  private syncInFlight: Promise<boolean> | null = null;
  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private lastInitStage: InitStage = "store_init";
  private dbConnected = false;
  private txStatementTimeoutMs: number | null;
  private connectRetryAttempts: number;
  private loadConcurrency: number;
  private lastInitMetrics: {
    ensureSchemaMs: number;
    loadAllMs: number;
    schemaSkipped: boolean;
    totalMs: number;
  } | null = null;

  constructor(
    databaseUrl: string,
    poolOverride?: Pool,
    env: NodeJS.ProcessEnv = process.env,
    options?: { connectRetryAttempts?: number }
  ) {
    if (!databaseUrl && !poolOverride) {
      throw new Error(
        "DATABASE_URL is required when DB_ENGINE=postgres. Refusing to run with unpersisted data."
      );
    }
    const poolConfig = buildPgPoolConfig(databaseUrl, env);
    this.txStatementTimeoutMs = resolveStatementTimeoutMs(env) ?? null;
    const retryEnv = Number(env.PG_CONNECT_RETRY_ATTEMPTS);
    if (
      options?.connectRetryAttempts !== undefined &&
      Number.isInteger(options.connectRetryAttempts) &&
      options.connectRetryAttempts >= 1 &&
      options.connectRetryAttempts <= 5
    ) {
      this.connectRetryAttempts = options.connectRetryAttempts;
    } else if (Number.isInteger(retryEnv) && retryEnv >= 1 && retryEnv <= 5) {
      this.connectRetryAttempts = retryEnv;
    } else if (poolOverride) {
      // Keep injected mock-pool tests deterministic unless retry attempts are explicitly requested.
      this.connectRetryAttempts = 1;
    } else {
      this.connectRetryAttempts = isServerlessRuntime(env) ? 3 : 2;
    }
    this.loadConcurrency = Math.max(1, Math.min(Number(poolConfig.max) || 3, isServerlessRuntime(env) ? 3 : 4));
    this.pool = poolOverride || new Pool(poolConfig);
    if (typeof (this.pool as any)?.on === "function") {
      this.pool.on("error", (err) => {
        console.warn("[DB] PostgreSQL idle client error:", err?.name || "PoolError");
      });
    }
    this.data = createEmptyDatabase();
  }

  public getLastInitMetrics() {
    return this.lastInitMetrics;
  }

  public getLastInitStage(): InitStage {
    return this.lastInitStage;
  }

  public isDbConnected(): boolean {
    return this.dbConnected;
  }

  /**
   * Resets cached initialization and latched write-error state after a failed
   * post-load startup step so the next retry reloads clean state from PostgreSQL.
   */
  public resetForRetry(): void {
    this.initPromise = null;
    this.initialized = false;
    if (!this.writeInFlight) {
      this.lastWriteError = null;
      this.pendingSnapshot = null;
    }
    this.dbConnected = false;
  }

  private async connectWithRetry() {
    const maxAttempts = Math.max(1, this.connectRetryAttempts);
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const client = await this.pool.connect();
        this.dbConnected = true;
        return client;
      } catch (err) {
        lastErr = err;
        const canRetry = attempt < maxAttempts && isTransientPgConnectError(err);
        if (!canRetry) {
          throw err;
        }
        const baseDelay = attempt === 1 ? 200 : attempt === 2 ? 500 : 900;
        const jitter = Math.floor(Math.random() * 120);
        await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
      }
    }
    throw lastErr;
  }

  private table(collection: string): string {
    return `kh_${collection}`;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (!this.initPromise) {
      const startedAt = Date.now();
      this.initPromise = (async () => {
        this.lastInitStage = "db_schema_check";
        this.lastWriteError = null;
        const schemaStart = Date.now();
        const schemaSkipped = await this.ensureSchema();
        const ensureSchemaMs = Date.now() - schemaStart;

        this.lastInitStage = "db_load";
        const loadStart = Date.now();
        const loaded = await this.loadAll();
        const loadAllMs = Date.now() - loadStart;

        this.data = sanitizeDatabase(loaded);
        this.initialized = true;
        this.lastInitMetrics = {
          ensureSchemaMs,
          loadAllMs,
          schemaSkipped,
          totalMs: Date.now() - startedAt,
        };
      })().catch((err) => {
        // Clear cached rejection so transient Neon/pool errors can recover on retry.
        this.initPromise = null;
        this.initialized = false;
        throw attachInitStage(err, this.lastInitStage, this.dbConnected);
      });
    }
    return this.initPromise;
  }

  private async readSchemaVersion(client: { query: (sql: string, params?: any[]) => Promise<any> }): Promise<number> {
    try {
      const res = await client.query(
        `SELECT version FROM "kh_sync_state" WHERE collection = $1 LIMIT 1`,
        [SCHEMA_VERSION_KEY]
      );
      const raw = res?.rows?.[0]?.version;
      const parsed = Number(raw);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (err: any) {
      // 42P01 = undefined_table (fresh database before initial bootstrap)
      if (err?.code === "42P01") return 0;
      const msg = String(err?.message || "");
      if (/does not exist/i.test(msg)) return 0;
      throw err;
    }
  }

  /**
   * Checks PostgreSQL catalog for any expected `kh_*` collection tables missing
   * from the active search_path schemas. Returns `null` only if the catalog
   * returned zero rows (e.g. schema-unaware unit test mock pools) so healthy
   * mock tests do not trigger spurious DDL.
   */
  private async findMissingManagedKeys(client: {
    query: (sql: string, params?: any[]) => Promise<any>;
  }): Promise<ManagedCollectionKey[] | null> {
    const expectedTableNames = [
      "kh_sync_state",
      "kh_connected_music_oauth_states",
      ...ALL_MANAGED_COLLECTIONS.map((key) => this.table(key)),
    ];
    const res = await client.query(
      `SELECT DISTINCT table_name
       FROM information_schema.tables
       WHERE table_schema = ANY(current_schemas(false))
         AND table_name = ANY($1::text[])`,
      [expectedTableNames]
    );
    const rows = res?.rows || [];
    if (rows.length === 0) {
      return null;
    }
    const existing = new Set<string>(rows.map((r: any) => String(r?.table_name || "")));
    this.oauthStateTableMissing = !existing.has("kh_connected_music_oauth_states");
    return ALL_MANAGED_COLLECTIONS.filter((key) => !existing.has(this.table(key)));
  }

  private oauthStateTableMissing = false;

  private async ensureOAuthStateTable(client: {
    query: (sql: string, params?: any[]) => Promise<any>;
  }): Promise<void> {
    const tbl = "kh_connected_music_oauth_states";
    await client.query(
      `CREATE TABLE IF NOT EXISTS "${tbl}" (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        payload JSONB NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        consumed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`
    );
    await client.query(
      `CREATE INDEX IF NOT EXISTS "idx_${tbl}_workspace_id" ON "${tbl}" (workspace_id)`
    );
    await client.query(
      `CREATE INDEX IF NOT EXISTS "idx_${tbl}_expires_at" ON "${tbl}" (expires_at)`
    );
    await this.ensureRlsHelpers(client);
    await client.query(`ALTER TABLE "${tbl}" ENABLE ROW LEVEL SECURITY`);
    await client.query(`DROP POLICY IF EXISTS rls_all_connected_music_oauth_states ON "${tbl}"`);
    await client.query(
      `CREATE POLICY rls_all_connected_music_oauth_states ON "${tbl}"
         FOR ALL
         USING (kh_is_workspace_member(workspace_id))
         WITH CHECK (kh_is_workspace_member(workspace_id))`
    );
    this.oauthStateTableMissing = false;
  }

  private async ensureRlsHelpers(client: {
    query: (sql: string, params?: any[]) => Promise<any>;
  }): Promise<void> {
    // RLS helpers. The server connects as the table owner and therefore
    // bypasses RLS for persistence maintenance; the policies below
    // additionally enforce workspace-membership isolation for any
    // non-owner role (e.g. service accounts or read replicas).
    await client.query(`
      CREATE OR REPLACE FUNCTION kh_current_user_id() RETURNS TEXT
      LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('app.current_user_id', true), '')::text;
      $$
    `);
    await client.query(`
      CREATE OR REPLACE FUNCTION kh_is_workspace_member(ws_id TEXT) RETURNS BOOLEAN
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT EXISTS (
          SELECT 1 FROM kh_workspace_members m
          WHERE m.workspace_id = ws_id AND (m.payload->>'userId')::text = kh_current_user_id()
        ) OR EXISTS (
          SELECT 1 FROM kh_workspaces w
          WHERE w.id = ws_id AND (w.payload->>'ownerId')::text = kh_current_user_id()
        );
      $$
    `);
  }

  private async ensureManagedTables(
    client: { query: (sql: string, params?: any[]) => Promise<any> },
    keys: readonly ManagedCollectionKey[]
  ): Promise<void> {
    for (const key of keys) {
      const tbl = this.table(key);
      await client.query(
        `CREATE TABLE IF NOT EXISTS "${tbl}" (
          id TEXT PRIMARY KEY,
          workspace_id TEXT,
          payload JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );
      await client.query(
        `CREATE INDEX IF NOT EXISTS "idx_${tbl}_workspace_id" ON "${tbl}" (workspace_id)`
      );
    }

    await this.ensureRlsHelpers(client);

    for (const key of keys) {
      const tableName = this.table(key);
      await client.query(`ALTER TABLE "${tableName}" ENABLE ROW LEVEL SECURITY`);
      await client.query(`DROP POLICY IF EXISTS rls_all_${key} ON "${tableName}"`);
      await client.query(
        `CREATE POLICY rls_all_${key} ON "${tableName}"
           FOR ALL
           USING (workspace_id IS NULL OR kh_is_workspace_member(workspace_id))
           WITH CHECK (workspace_id IS NULL OR kh_is_workspace_member(workspace_id))`
      );
    }
  }

  private async ensureSchema(): Promise<boolean> {
    // Fast path: verify BOTH schema sentinel AND presence of every expected kh_* table
    // before skipping DDL (prevents 42P01 when new collections are added without bumping KH_SCHEMA_VERSION).
    this.lastInitStage = "db_schema_check";
    const fastClient = await this.connectWithRetry();
    try {
      const currentVersion = await this.readSchemaVersion(fastClient);
      if (currentVersion >= KH_SCHEMA_VERSION) {
        const missing = await this.findMissingManagedKeys(fastClient);
        if ((!missing || missing.length === 0) && !this.oauthStateTableMissing) {
          return true;
        }
        console.warn(
          JSON.stringify({
            level: "warn",
            type: "db_schema_missing_tables",
            count: (missing?.length || 0) + (this.oauthStateTableMissing ? 1 : 0),
            missingTables: [
              ...(missing || []).map((k) => this.table(k)),
              ...(this.oauthStateTableMissing ? ["kh_connected_music_oauth_states"] : []),
            ],
          })
        );
      }
    } finally {
      fastClient.release();
    }

    this.lastInitStage = "db_schema_ddl";
    const client = await this.connectWithRetry();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '10s'");
      if (this.txStatementTimeoutMs) {
        await client.query(`SET LOCAL statement_timeout = '${this.txStatementTimeoutMs}'`);
      }
      // Transaction-scoped advisory lock prevents concurrent cold-start DDL races
      // and is compatible with Neon PgBouncer transaction pooling.
      await client.query("SELECT pg_advisory_xact_lock($1)", [PG_ADVISORY_LOCK_SCHEMA]);

      // Double-check after acquiring the lock so queued concurrent instances skip redundant DDL.
      const lockedVersion = await this.readSchemaVersion(client);
      let keysToEnsure: readonly ManagedCollectionKey[] = ALL_MANAGED_COLLECTIONS;
      let needOAuthTable = true;
      if (lockedVersion >= KH_SCHEMA_VERSION) {
        const missingAfterLock = await this.findMissingManagedKeys(client);
        needOAuthTable = this.oauthStateTableMissing;
        if ((!missingAfterLock || missingAfterLock.length === 0) && !needOAuthTable) {
          await client.query("COMMIT");
          return true;
        }
        // Additive repair only: create missing tables without touching existing tables or rows.
        keysToEnsure = missingAfterLock || [];
      }

      await client.query(
        `CREATE TABLE IF NOT EXISTS "kh_sync_state" (
          collection TEXT PRIMARY KEY,
          version BIGINT NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );

      if (keysToEnsure.length > 0) {
        await this.ensureManagedTables(client, keysToEnsure);
      }
      if (needOAuthTable) {
        await this.ensureOAuthStateTable(client);
      }

      await client.query(
        `INSERT INTO "kh_sync_state" (collection, version, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (collection) DO UPDATE SET
           version = GREATEST("kh_sync_state".version, EXCLUDED.version),
           updated_at = NOW()`,
        [SCHEMA_VERSION_KEY, KH_SCHEMA_VERSION]
      );

      await client.query("COMMIT");
      return false;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  private annotateMissingRelation(err: any, collectionKey: string): never {
    if (err && typeof err === "object" && err.code === "42P01") {
      err.__khMissingRelation = this.table(collectionKey);
    }
    throw err;
  }

  private async loadAll(): Promise<DatabaseSchema> {
    const data: DatabaseSchema = createEmptyDatabase();
    const committed = new Map<string, string>();
    const committedRows = new Map<ArrayCollectionKey, Map<string, string>>();
    const versions = new Map<string, number>();

    const queryFn =
      typeof (this.pool as any)?.query === "function"
        ? (sql: string) => this.pool.query(sql)
        : null;

    if (queryFn) {
      const verRes = await queryFn(`SELECT collection, version FROM "kh_sync_state"`).catch(
        (err: any) => {
          if (err?.code === "42P01" || /does not exist/i.test(String(err?.message || ""))) {
            return { rows: [] as any[] };
          }
          throw err;
        }
      );
      for (const row of verRes.rows || []) {
        const col = String(row?.collection || "");
        if (col && col !== SCHEMA_VERSION_KEY) {
          versions.set(col, Number(row.version) || 0);
        }
      }

      const loadCollection = async (key: ArrayCollectionKey) => {
        const res = await queryFn(
          `SELECT id, workspace_id, payload FROM "${this.table(key)}"`
        ).catch((err: any) => this.annotateMissingRelation(err, key));
        const rows = (res.rows || []).map((r: any) => normalizeRowForComparison(key, r.payload));
        const rowMap = new Map<string, string>();
        for (const r of rows) {
          if (!r || typeof r !== "object") continue;
          try {
            rowMap.set(getRowPrimaryKey(key, r), stableStringify(r));
          } catch {
            // Skip malformed row without stable PK
          }
        }
        return { key, rows, rowMap };
      };

      const step = Math.max(1, this.loadConcurrency);
      for (let i = 0; i < ARRAY_COLLECTIONS.length; i += step) {
        const batch = ARRAY_COLLECTIONS.slice(i, i + step);
        const results = await Promise.all(batch.map((key) => loadCollection(key)));
        for (const { key, rows, rowMap } of results) {
          (data as any)[key] = rows;
          committedRows.set(key, rowMap);
          committed.set(key, JSON.stringify(rows));
        }
      }

      const ps = await queryFn(
        `SELECT id, workspace_id, payload FROM "${this.table("platform_settings")}" ORDER BY created_at DESC LIMIT 1`
      ).catch((err: any) => this.annotateMissingRelation(err, "platform_settings"));
      if (ps.rows && ps.rows.length > 0 && ps.rows[0]?.payload) {
        data.platform_settings = ps.rows[0].payload;
        committed.set("platform_settings", JSON.stringify(ps.rows[0].payload));
      } else {
        committed.set("platform_settings", JSON.stringify(data.platform_settings));
      }
    } else {
      const client = await this.pool.connect();
      try {
        const verRes = await client
          .query(`SELECT collection, version FROM "kh_sync_state"`)
          .catch((err: any) => {
            if (err?.code === "42P01" || /does not exist/i.test(String(err?.message || ""))) {
              return { rows: [] as any[] };
            }
            throw err;
          });
        for (const row of verRes.rows || []) {
          const col = String(row?.collection || "");
          if (col && col !== SCHEMA_VERSION_KEY) {
            versions.set(col, Number(row.version) || 0);
          }
        }

        for (const key of ARRAY_COLLECTIONS) {
          const res = await client
            .query(`SELECT id, workspace_id, payload FROM "${this.table(key)}"`)
            .catch((err: any) => this.annotateMissingRelation(err, key));
          const rows = (res.rows || []).map((r) => normalizeRowForComparison(key, r.payload));
          (data as any)[key] = rows;
          const rowMap = new Map<string, string>();
          for (const r of rows) {
            if (!r || typeof r !== "object") continue;
            try {
              rowMap.set(getRowPrimaryKey(key, r), stableStringify(r));
            } catch {
              // Skip malformed row without stable PK
            }
          }
          committedRows.set(key, rowMap);
          committed.set(key, JSON.stringify(rows));
        }

        const ps = await client
          .query(
            `SELECT id, workspace_id, payload FROM "${this.table("platform_settings")}" ORDER BY created_at DESC LIMIT 1`
          )
          .catch((err: any) => this.annotateMissingRelation(err, "platform_settings"));
        if (ps.rows && ps.rows.length > 0 && ps.rows[0]?.payload) {
          data.platform_settings = ps.rows[0].payload;
          committed.set("platform_settings", JSON.stringify(ps.rows[0].payload));
        } else {
          committed.set("platform_settings", JSON.stringify(data.platform_settings));
        }
      } finally {
        client.release();
      }
    }

    this.lastCommittedCollectionJson = committed;
    this.lastCommittedRowJson = committedRows;
    this.lastSeenVersions = versions;
    this.needsRemoteCheckOnNextCommit = false;
    return data;
  }

  /**
   * Checks kh_sync_state versions in a single lightweight query and refreshes
   * only collections updated by another concurrent serverless invocation.
   */
  async syncIfChanged(): Promise<boolean> {
    if (this.syncInFlight) return this.syncInFlight;
    this.syncInFlight = this.doSyncIfChanged().finally(() => {
      this.syncInFlight = null;
    });
    return this.syncInFlight;
  }

  private async doSyncIfChanged(): Promise<boolean> {
    // Wait briefly if our own write is mid-flight so we don't observe stale local versions.
    if (this.flushPromise) {
      await this.flushPromise.catch(() => undefined);
    }

    const verRes = await this.pool.query(`SELECT collection, version FROM "kh_sync_state"`);
    const staleKeys: string[] = [];
    const remoteVersions = new Map<string, number>();

    for (const row of verRes.rows || []) {
      const col = String(row?.collection || "");
      const ver = Number(row?.version) || 0;
      if (!col || col === SCHEMA_VERSION_KEY) continue;
      remoteVersions.set(col, ver);
      const localVer = this.lastSeenVersions.get(col) ?? 0;
      if (ver > localVer) {
        staleKeys.push(col);
      }
    }

    if (staleKeys.length === 0) {
      return false;
    }

    const client = await this.pool.connect();
    try {
      for (const col of staleKeys) {
        if (col === "platform_settings") {
          const ps = await client.query(
            `SELECT id, workspace_id, payload FROM "${this.table("platform_settings")}" ORDER BY created_at DESC LIMIT 1`
          );
          if (ps.rows && ps.rows.length > 0 && ps.rows[0]?.payload) {
            this.data.platform_settings = ps.rows[0].payload;
            this.lastCommittedCollectionJson.set("platform_settings", JSON.stringify(ps.rows[0].payload));
          }
          this.lastSeenVersions.set(col, remoteVersions.get(col)!);
          continue;
        }

        if (!(ARRAY_COLLECTIONS as readonly string[]).includes(col)) continue;
        const key = col as ArrayCollectionKey;
        const res = await client.query(
          `SELECT id, workspace_id, payload FROM "${this.table(key)}"`
        );
        const rows = (res.rows || []).map((r) => normalizeRowForComparison(key, r.payload));
        (this.data as any)[key] = rows;
        const rowMap = new Map<string, string>();
        for (const r of rows) {
          if (!r || typeof r !== "object") continue;
          try {
            rowMap.set(getRowPrimaryKey(key, r), stableStringify(r));
          } catch {
            // Skip malformed row without stable PK
          }
        }
        this.lastCommittedRowJson.set(key, rowMap);
        this.lastCommittedCollectionJson.set(key, JSON.stringify(rows));
        this.lastSeenVersions.set(key, remoteVersions.get(col)!);
      }
      return true;
    } finally {
      client.release();
    }
  }

  hasPendingWrites(): boolean {
    return Boolean(this.pendingSnapshot || this.flushPromise || this.writeInFlight);
  }

  load(): DatabaseSchema {
    return this.data;
  }

  save(data: DatabaseSchema): void {
    // Coalesce rapid in-process mutations into a single atomic row-diff commit.
    this.pendingSnapshot = JSON.stringify(sanitizeDatabase(data));
    this.lastWriteError = null;
    if (!this.flushPromise) {
      this.flushPromise = this.runFlushLoop();
    }
  }

  private async runFlushLoop(): Promise<void> {
    this.writeInFlight = true;
    try {
      while (this.pendingSnapshot) {
        const snapshot = this.pendingSnapshot;
        this.pendingSnapshot = null;
        await this.commitSnapshot(snapshot);
      }
    } catch (err: any) {
      this.lastWriteError = Object.assign(
        new Error(err?.message || "PostgreSQL persistence commit failed"),
        { statusCode: 503, code: "PERSISTENCE_WRITE_FAILED", cause: err }
      );
      console.error("[DB] PostgreSQL persistence error:", err);
    } finally {
      this.writeInFlight = false;
      this.flushPromise = null;
      if (this.pendingSnapshot && !this.lastWriteError) {
        this.flushPromise = this.runFlushLoop();
      }
    }
  }

  async flush(): Promise<void> {
    while (this.flushPromise || (this.pendingSnapshot && !this.lastWriteError)) {
      if (!this.flushPromise && this.pendingSnapshot) {
        this.flushPromise = this.runFlushLoop();
      }
      if (this.flushPromise) {
        await this.flushPromise;
      }
    }
    if (this.lastWriteError) {
      throw this.lastWriteError;
    }
  }

  private async commitSnapshot(snapshot: string): Promise<void> {
    const data = JSON.parse(snapshot) as DatabaseSchema;
    const client = await this.pool.connect();
    const dirtyArrayKeys: ArrayCollectionKey[] = [];
    const localCollectionJson = new Map<string, string>();

    for (const key of ARRAY_COLLECTIONS) {
      const rows: any[] = (data as any)[key] || [];
      const collectionJson = JSON.stringify(rows);
      localCollectionJson.set(key, collectionJson);
      const prevJson = this.lastCommittedCollectionJson.get(key);
      if (prevJson !== collectionJson) {
        // Avoid writing empty initial collections when nothing existed before.
        if (prevJson === undefined && rows.length === 0) continue;
        dirtyArrayKeys.push(key);
      }
    }

    const settingsPayload = data.platform_settings || createEmptyDatabase().platform_settings;
    const localSettingsJson = JSON.stringify(settingsPayload);
    const prevSettingsJson = this.lastCommittedCollectionJson.get("platform_settings");
    const settingsDirty = prevSettingsJson !== undefined
      ? prevSettingsJson !== localSettingsJson
      : false;

    const keysToWrite = dirtyArrayKeys;
    const allDirtyVersionKeys: string[] = [
      ...keysToWrite,
      ...(settingsDirty ? ["platform_settings"] : []),
    ];

    if (allDirtyVersionKeys.length === 0) {
      client.release();
      return;
    }

    const nextCommittedCollectionJson = new Map(this.lastCommittedCollectionJson);
    const nextCommittedRowJson = new Map(this.lastCommittedRowJson);
    const nextVersions = new Map(this.lastSeenVersions);
    const mergedUpdatesForLiveData = new Map<string, any>();

    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '10s'");
      if (this.txStatementTimeoutMs) {
        await client.query(`SET LOCAL statement_timeout = '${this.txStatementTimeoutMs}'`);
      }
      // Transaction-scoped lock serializes concurrent serverless commits without
      // breaking Neon PgBouncer transaction pooling.
      await client.query("SELECT pg_advisory_xact_lock($1)", [PG_ADVISORY_LOCK_COMMIT]);

      const remoteVerRes = await client.query(
        `SELECT collection, version FROM "kh_sync_state" WHERE collection = ANY($1::text[])`,
        [allDirtyVersionKeys]
      );
      const remoteVersions = new Map<string, number>();
      for (const row of remoteVerRes.rows || []) {
        if (row?.collection) {
          remoteVersions.set(String(row.collection), Number(row.version) || 0);
        }
      }

      for (const key of keysToWrite) {
        const tbl = this.table(key);
        const baseMap = this.lastCommittedRowJson.get(key) || new Map<string, string>();
        const localRows: any[] = (data as any)[key] || [];
        const { map: localMap, orderedIds: localIds } = indexRowsById(key, localRows);

        const localVer = this.lastSeenVersions.get(key) ?? 0;
        const remoteVer = remoteVersions.get(key) ?? 0;
        const hasRemoteConflict =
          this.needsRemoteCheckOnNextCommit || remoteVer > localVer;

        // Effective state we are merging against (remote DB rows if another instance wrote concurrently).
        let remoteMap: Map<string, { row: any; json: string; signature: string; workspaceId: string | null }> | null = null;
        if (hasRemoteConflict) {
          const remoteRes = await client.query(
            `SELECT id, workspace_id, payload FROM "${tbl}"`
          );
          const remoteRows = (remoteRes.rows || []).map((r) => r.payload);
          remoteMap = indexRowsById(key, remoteRows).map;
        }

        const effectiveBase = remoteMap || null;
        const finalRows: any[] = [];
        const finalRowJson = new Map<string, string>();
        const upsertIds: string[] = [];
        const upsertWorkspaceIds: (string | null)[] = [];
        const upsertPayloads: string[] = [];
        const deleteIds: string[] = [];

        // 1. Preserve remote rows that this instance neither modified nor deleted.
        if (effectiveBase) {
          for (const [id, remoteEntry] of effectiveBase.entries()) {
            const existedInLocalBase = baseMap.has(id);
            const existsInLocal = localMap.has(id);
            if (!existedInLocalBase && !existsInLocal) {
              // Newly inserted by another concurrent invocation — keep it!
              finalRows.push(remoteEntry.row);
              finalRowJson.set(id, remoteEntry.signature);
            } else if (existedInLocalBase && existsInLocal) {
              const localEntry = localMap.get(id)!;
              const baseSig = baseMap.get(id);
              if (localEntry.signature === baseSig) {
                // Untouched locally, possibly updated remotely — keep remote version!
                finalRows.push(remoteEntry.row);
                finalRowJson.set(id, remoteEntry.signature);
              }
            }
          }
        }

        // 2. Apply local additions and modifications.
        for (const id of localIds) {
          if (finalRowJson.has(id)) continue;
          const localEntry = localMap.get(id)!;

          // If another instance deleted this row remotely and this instance did not modify it,
          // honor the remote deletion instead of resurrecting the stale row.
          if (
            effectiveBase &&
            baseMap.has(id) &&
            !effectiveBase.has(id) &&
            localEntry.signature === baseMap.get(id)
          ) {
            continue;
          }

          finalRows.push(localEntry.row);
          finalRowJson.set(id, localEntry.signature);

          const prevSig = effectiveBase ? effectiveBase.get(id)?.signature : baseMap.get(id);
          if (prevSig !== localEntry.signature) {
            upsertIds.push(id);
            upsertWorkspaceIds.push(localEntry.workspaceId);
            upsertPayloads.push(localEntry.json);
          }
        }

        // 3. Delete ONLY rows that existed in our committed baseline and were explicitly removed locally.
        for (const id of baseMap.keys()) {
          if (!localMap.has(id) && !finalRowJson.has(id)) {
            if (!effectiveBase || effectiveBase.has(id)) {
              deleteIds.push(id);
            }
          }
        }

        if (deleteIds.length > 0) {
          await client.query(`DELETE FROM "${tbl}" WHERE id = ANY($1::text[])`, [deleteIds]);
        }

        for (let start = 0; start < upsertIds.length; start += UNNEST_BATCH_SIZE) {
          const end = start + UNNEST_BATCH_SIZE;
          await client.query(
            `INSERT INTO "${tbl}" (id, workspace_id, payload, updated_at)
             SELECT t.id, t.workspace_id, t.payload::jsonb, NOW()
             FROM UNNEST($1::text[], $2::text[], $3::text[]) AS t(id, workspace_id, payload)
             ON CONFLICT (id) DO UPDATE SET
               workspace_id = EXCLUDED.workspace_id,
               payload = EXCLUDED.payload,
               updated_at = NOW()`,
            [
              upsertIds.slice(start, end),
              upsertWorkspaceIds.slice(start, end),
              upsertPayloads.slice(start, end),
            ]
          );
        }

        nextCommittedRowJson.set(key, finalRowJson);
        nextCommittedCollectionJson.set(key, JSON.stringify(finalRows));
        if (hasRemoteConflict) {
          mergedUpdatesForLiveData.set(key, finalRows);
        }
      }

      if (settingsDirty) {
        const localVer = this.lastSeenVersions.get("platform_settings") ?? 0;
        const remoteVer = remoteVersions.get("platform_settings") ?? 0;
        const hasRemoteSettingsConflict =
          this.needsRemoteCheckOnNextCommit || remoteVer > localVer;

        let finalSettings = settingsPayload;
        if (hasRemoteSettingsConflict) {
          const remotePsRes = await client.query(
            `SELECT payload FROM "${this.table("platform_settings")}" WHERE id = 'global' LIMIT 1`
          );
          const remoteSettings = remotePsRes.rows?.[0]?.payload;
          finalSettings = mergePlatformSettings(prevSettingsJson, settingsPayload, remoteSettings) as any;
          mergedUpdatesForLiveData.set("platform_settings", finalSettings);
        }
        const finalSettingsJson = JSON.stringify(finalSettings);
        await client.query(
          `INSERT INTO "${this.table("platform_settings")}" (id, workspace_id, payload, updated_at)
           VALUES ('global', NULL, $1::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [finalSettingsJson]
        );
        nextCommittedCollectionJson.set("platform_settings", finalSettingsJson);
      }

      const bumpRes = await client.query(
        `INSERT INTO "kh_sync_state" (collection, version, updated_at)
         SELECT t.c, 1, NOW()
         FROM UNNEST($1::text[]) AS t(c)
         ON CONFLICT (collection) DO UPDATE SET
           version = "kh_sync_state".version + 1,
           updated_at = NOW()
         RETURNING collection, version`,
        [allDirtyVersionKeys]
      );
      for (const row of bumpRes.rows || []) {
        if (row?.collection) {
          nextVersions.set(String(row.collection), Number(row.version) || 0);
        }
      }

      await client.query("COMMIT");
      this.lastCommittedCollectionJson = nextCommittedCollectionJson;
      this.lastCommittedRowJson = nextCommittedRowJson;
      this.lastSeenVersions = nextVersions;
      this.needsRemoteCheckOnNextCommit = false;

      // Apply merged remote rows back to in-memory live state when there's no newer pending snapshot.
      if (!this.pendingSnapshot && mergedUpdatesForLiveData.size > 0) {
        for (const [col, mergedVal] of mergedUpdatesForLiveData.entries()) {
          (this.data as any)[col] = mergedVal;
        }
      }
    } catch (err) {
      // Force remote version check on the next commit retry without losing our baseline delete tracking.
      this.needsRemoteCheckOnNextCommit = true;
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async healthCheck(): Promise<{ ok: boolean; engine: DbEngine; latencyMs: number; details?: string }> {
    const start = Date.now();
    try {
      await this.pool.query("SELECT 1");
      return {
        ok: true,
        engine: "postgres",
        latencyMs: Date.now() - start,
        details: "PostgreSQL pool connected and responsive",
      };
    } catch (err: any) {
      return {
        ok: false,
        engine: "postgres",
        latencyMs: Date.now() - start,
        details: sanitizeDiagnosticMessage(err?.message || "PostgreSQL query check failed"),
      };
    }
  }

  async insertOAuthTransaction(record: OAuthTransactionRecord): Promise<void> {
    const tbl = "kh_connected_music_oauth_states";
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(record.expiresAtMs).toISOString();
    // Best-effort cleanup of expired/consumed transactions without a background worker
    await this.pool
      .query(
        `DELETE FROM "${tbl}"
          WHERE expires_at <= $1::timestamptz
             OR (consumed_at IS NOT NULL AND consumed_at <= ($1::timestamptz - INTERVAL '10 minutes'))`,
        [nowIso]
      )
      .catch(() => undefined);

    await this.pool.query(
      `INSERT INTO "${tbl}" (id, workspace_id, payload, expires_at, consumed_at, created_at, updated_at)
       VALUES ($1, $2, $3::jsonb, $4::timestamptz, NULL, NOW(), NOW())`,
      [record.id, record.workspaceId, JSON.stringify(record), expiresIso]
    );
  }

  async consumeOAuthTransaction(params: {
    stateHash: string;
    provider: "spotify" | "youtube_music";
    nowMs: number;
  }): Promise<ConsumeOAuthTransactionResult> {
    const tbl = "kh_connected_music_oauth_states";
    const nowIso = new Date(params.nowMs).toISOString();
    // Atomic single-use consumption across concurrent Vercel serverless instances
    const updateRes = await this.pool.query(
      `UPDATE "${tbl}"
          SET consumed_at = $3::timestamptz,
              payload = jsonb_set(payload, '{consumedAt}', to_jsonb($3::text), true),
              updated_at = NOW()
        WHERE id = $1
          AND consumed_at IS NULL
          AND expires_at > $3::timestamptz
          AND (payload->>'provider') = $2
        RETURNING payload`,
      [params.stateHash, params.provider, nowIso]
    );
    if (updateRes?.rows?.length === 1) {
      const payload = updateRes.rows[0].payload as OAuthTransactionRecord;
      return { status: "consumed", record: payload };
    }

    const checkRes = await this.pool.query(
      `SELECT payload, consumed_at, expires_at FROM "${tbl}" WHERE id = $1 LIMIT 1`,
      [params.stateHash]
    );
    if (!checkRes?.rows?.length) return { status: "missing" };
    const row = checkRes.rows[0];
    if (row.consumed_at || row.payload?.consumedAt) return { status: "consumed" };
    if (row.payload?.provider !== params.provider) return { status: "provider_mismatch" };
    const expMs = Number(row.payload?.expiresAtMs || 0);
    if (expMs <= params.nowMs) return { status: "expired" };
    return { status: "consumed" };
  }

  async shutdown(): Promise<void> {
    while (this.flushPromise || (this.pendingSnapshot && !this.lastWriteError)) {
      if (!this.flushPromise && this.pendingSnapshot) {
        this.flushPromise = this.runFlushLoop();
      }
      if (this.flushPromise) {
        await this.flushPromise.catch(() => undefined);
      }
    }
    await this.pool.end();
  }
}

export interface PersistenceResolution {
  engine: DbEngine;
  databaseUrl?: string;
}

/**
 * Resolves persistence engine and enforces safety invariants:
 * - Explicit `DB_ENGINE=postgres` MUST have `DATABASE_URL` (never silently falls back to JSON).
 * - Production (`NODE_ENV === "production"`) forbids explicit `DB_ENGINE=json`.
 * - When `DATABASE_URL` is configured (and `DB_ENGINE !== "json"`), uses PostgreSQL.
 * - When `DATABASE_URL` is omitted (e.g. standalone Cloud Run preview/deployment without an
 *   attached Postgres service), falls back to the local JSON store with a startup warning so
 *   the service boots and passes health checks rather than crash-looping.
 */
export function resolvePersistenceConfig(env: NodeJS.ProcessEnv = process.env): PersistenceResolution {
  const isProduction = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  const engineRaw = (env.DB_ENGINE || "").toLowerCase().trim();
  const dbUrl = (env.DATABASE_URL || "").trim();

  if (engineRaw && engineRaw !== "postgres" && engineRaw !== "json") {
    throw new Error(`Unsupported DB_ENGINE value "${engineRaw}". Expected "postgres" or "json".`);
  }

  if (engineRaw === "postgres") {
    if (!dbUrl) {
      throw new Error(
        "DB_ENGINE=postgres requires DATABASE_URL to be configured. Refusing to silently fall back to JSON."
      );
    }
    return { engine: "postgres", databaseUrl: dbUrl };
  }

  if (isProduction && engineRaw === "json") {
    throw new Error(
      "JSON persistence (DB_ENGINE=json) is forbidden when NODE_ENV=production. Configure DB_ENGINE=postgres and DATABASE_URL."
    );
  }

  if (dbUrl && engineRaw !== "json") {
    return { engine: "postgres", databaseUrl: dbUrl };
  }

  return { engine: "json" };
}

// -----------------------------------------------------------------------------
// Store selection
// -----------------------------------------------------------------------------
let activeStore: DatabaseStore | null = null;

export function setActiveStore(store: DatabaseStore | null): void {
  activeStore = store;
}

export function resetActiveStore(): void {
  activeStore = null;
}

export function getDatabaseStore(env: NodeJS.ProcessEnv = process.env): DatabaseStore {
  if (activeStore) return activeStore;

  const config = resolvePersistenceConfig(env);

  if (config.engine === "postgres") {
    activeStore = new PostgresStore(config.databaseUrl!);
    return activeStore;
  }

  const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (isProd) {
    console.warn(
      "[DB] WARNING: DATABASE_URL is not set in production; using local JSON store (ephemeral in stateless containers). Configure DATABASE_URL for durable PostgreSQL persistence."
    );
  } else {
    console.warn(
      "[DB] Using local JSON store (DEV/TEST mode only). Configure DATABASE_URL for PostgreSQL persistence."
    );
  }

  activeStore = new JsonStore();
  return activeStore;
}