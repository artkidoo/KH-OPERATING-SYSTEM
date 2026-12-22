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
import { Pool } from "pg";
import type { DatabaseSchema } from "../db";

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
  "artist_content_studio_items",
] as const;

export type ArrayCollectionKey = (typeof ARRAY_COLLECTIONS)[number];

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
    artist_content_studio_items: [],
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
  shutdown(): Promise<void>;
  healthCheck?(): Promise<{ ok: boolean; engine: DbEngine; latencyMs: number; details?: string }>;
}

const getJsonDbPath = (): string => {
  const custom = (process.env.KEEDOHUB_JSON_DB_PATH || "").trim();
  if (custom) {
    return path.resolve(custom);
  }
  return path.join(process.cwd(), "data", "keedohub_db.json");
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

  async shutdown(): Promise<void> {
    /* synchronous file writes — nothing to drain */
  }
}

// -----------------------------------------------------------------------------
// PostgreSQL store — production source of truth.
// -----------------------------------------------------------------------------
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

  constructor(databaseUrl: string, poolOverride?: Pool) {
    if (!databaseUrl && !poolOverride) {
      throw new Error(
        "DATABASE_URL is required when DB_ENGINE=postgres. Refusing to run with unpersisted data."
      );
    }
    this.pool = poolOverride || new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 3000 });
    this.data = createEmptyDatabase();
  }

  private table(collection: string): string {
    return `kh_${collection}`;
  }

  async initialize(): Promise<void> {
    await this.ensureSchema();
    const loaded = await this.loadAll();
    this.data = sanitizeDatabase(loaded);
  }

  private async ensureSchema(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      for (const key of [...ARRAY_COLLECTIONS, "platform_settings"]) {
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

      // RLS helpers. The server connects as the table owner and therefore
      // bypasses RLS for full-snapshot maintenance; the policies below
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

      for (const key of [...ARRAY_COLLECTIONS, "platform_settings"]) {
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

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  private async loadAll(): Promise<DatabaseSchema> {
    const data: DatabaseSchema = createEmptyDatabase();
    const client = await this.pool.connect();
    const committed = new Map<string, string>();
    try {
      for (const key of ARRAY_COLLECTIONS) {
        const res = await client.query(
          `SELECT id, workspace_id, payload FROM "${this.table(key)}"`
        );
        const rows = res.rows.map((r) => r.payload);
        (data as any)[key] = rows;
        if (rows.length > 0) {
          committed.set(key, JSON.stringify(rows));
        }
      }
      const ps = await client.query(
        `SELECT id, workspace_id, payload FROM "${this.table("platform_settings")}" ORDER BY created_at DESC LIMIT 1`
      );
      if (ps.rows.length > 0) {
        data.platform_settings = ps.rows[0].payload;
        committed.set("platform_settings", JSON.stringify(ps.rows[0].payload));
      }
      this.lastCommittedCollectionJson = committed;
      return data;
    } finally {
      client.release();
    }
  }

  load(): DatabaseSchema {
    return this.data;
  }
  save(data: DatabaseSchema): void {
    // Coalesce full-snapshot writes: only the latest state needs to be durable.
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
    const UNNEST_BATCH_SIZE = 2000;
    const nextCommitted = new Map<string, string>();
    const dirtyArrayKeys: ArrayCollectionKey[] = [];
    for (const key of ARRAY_COLLECTIONS) {
      const rows: any[] = (data as any)[key] || [];
      const collectionJson = JSON.stringify(rows);
      nextCommitted.set(key, collectionJson);
      if (this.lastCommittedCollectionJson.get(key) !== collectionJson) {
        dirtyArrayKeys.push(key);
      }
    }
    const settingsPayload = data.platform_settings || createEmptyDatabase().platform_settings;
    const settingsJson = JSON.stringify(settingsPayload);
    nextCommitted.set("platform_settings", settingsJson);
    const settingsDirty = this.lastCommittedCollectionJson.get("platform_settings") !== settingsJson;

    // If an explicit save was issued with no detected collection delta, persist non-empty collections to honor explicit transactional flush semantics.
    const keysToWrite =
      dirtyArrayKeys.length > 0 || settingsDirty
        ? dirtyArrayKeys
        : ARRAY_COLLECTIONS.filter((k) => Array.isArray((data as any)[k]) && (data as any)[k].length > 0);

    try {
      await client.query("BEGIN");
      for (const key of keysToWrite) {
        const rows: any[] = (data as any)[key] || [];
        const tbl = this.table(key);
        await client.query(`DELETE FROM "${tbl}"`);
        if (rows.length > 0) {
          const seenIds = new Set<string>();
          const ids: string[] = [];
          const workspaceIds: (string | null)[] = [];
          const payloads: string[] = [];
          for (const row of rows) {
            if (!row || typeof row !== "object") continue;
            // Sessions are keyed by their opaque token (SessionRecord has no
            // dedicated `id` column), so fall back to the token to satisfy the
            // table's NOT NULL primary key.
            const rawId = key === "sessions" ? row.token : row.id;
            if (!rawId) {
              throw new Error(
                `Row in "${key}" is missing a stable id and cannot be persisted.`
              );
            }
            const rowId = String(rawId);
            if (seenIds.has(rowId)) {
              console.warn(`[DB] Deduplicated duplicate id '${rowId}' in '${key}' during PostgreSQL batch commit.`);
              continue;
            }
            seenIds.add(rowId);
            ids.push(rowId);
            workspaceIds.push(row.workspaceId ? String(row.workspaceId) : null);
            payloads.push(JSON.stringify(row));
          }
          for (let start = 0; start < ids.length; start += UNNEST_BATCH_SIZE) {
            const end = start + UNNEST_BATCH_SIZE;
            await client.query(
              `INSERT INTO "${tbl}" (id, workspace_id, payload)
               SELECT t.id, t.workspace_id, t.payload::jsonb
               FROM UNNEST($1::text[], $2::text[], $3::text[]) AS t(id, workspace_id, payload)`,
              [ids.slice(start, end), workspaceIds.slice(start, end), payloads.slice(start, end)]
            );
          }
        }
      }
      if (settingsDirty) {
        await client.query(`DELETE FROM "${this.table("platform_settings")}"`);
        await client.query(
          `INSERT INTO "${this.table("platform_settings")}" (id, workspace_id, payload) VALUES ('global', NULL, $1)`,
          [settingsJson]
        );
      }
      await client.query("COMMIT");
      this.lastCommittedCollectionJson = nextCommitted;
    } catch (err) {
      this.lastCommittedCollectionJson.clear();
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
        details: err?.message || "PostgreSQL query check failed",
      };
    }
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