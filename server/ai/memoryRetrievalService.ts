import {
  db,
  CreativeMemoryItemRecord,
  CreativeMemoryCategory,
  CreativeMemoryScope,
  ProductionJobRecord,
} from "../db";

export type MemoryProvenance = "confirmed" | "inferred";

export interface MemoryRetrievalOptions {
  query?: string;
  entityType?: "release" | "campaign" | "project" | "studio_project" | "identity" | "product" | "asset";
  entityId?: string;
  category?: CreativeMemoryCategory;
  scope?: CreativeMemoryScope;
  limit?: number;
  minConfidence?: number;
  includeArchived?: boolean;
  identityType?: "artist" | "brand";
  serviceType?: string;
  includeDerivedContext?: boolean;
}

export interface RankedMemory {
  memory: CreativeMemoryItemRecord;
  relevanceScore: number;
  retrievalReason: string;
  provenance: MemoryProvenance;
}

export interface MemoryConflict {
  id: string;
  summary: string;
  itemIds: string[];
  titles: string[];
}

export interface MemoryRetrievalResponse {
  memories: CreativeMemoryItemRecord[];
  rankedItems: RankedMemory[];
  confirmedItems: RankedMemory[];
  inferredItems: RankedMemory[];
  conflicts: MemoryConflict[];
  emptyHistory: boolean;
  promptContext: string;
  transparencySummaries: {
    id: string;
    title: string;
    category: string;
    scope: string;
    provenance: MemoryProvenance;
    reason: string;
    snippet: string;
  }[];
  /** Legacy compatibility maps expected by older callers */
  relevanceScores: Record<string, number>;
  usedMemorySummaries: string[];
  retrievalReasons: Record<string, string>;
}

const OPPOSING_DIRECTIVE_PAIRS: Array<[RegExp, RegExp, string]> = [
  [/\b(minimal|minimalist|clean|negative space|restrained)\b/i, /\b(maximalist|collage|busy|dense|crowded)\b/i, "Minimalist vs layered/dense visual styling"],
  [/\b(dark|moody|noir|obsidian|shadow)\b/i, /\b(bright|pastel|airy|sunlit|neon)\b/i, "Dark moody vs bright/airy tone"],
  [/\b(serif|editorial serif|classic serif)\b/i, /\b(sans[- ]serif only|no serif|never use serif)\b/i, "Serif vs strict sans-serif typography"],
  [/\b(bold|loud|brutalist|high[- ]impact)\b/i, /\b(quiet|whisper|soft|subtle)\b/i, "High-impact vs quiet understated energy"],
  [/\b(monochrome|black and white|desaturated)\b/i, /\b(vibrant|multicolor|high saturation|neon)\b/i, "Monochrome vs vibrant multicolor palette"],
];

const SENSITIVE_KEY_TITLE_PATTERN = /^(internalNotes|assignedAdminId|secret_token|bearer_token)$/i;

function sanitizeMemoryText(text: string): string {
  if (!text) return "";
  return String(text)
    .replace(
      /(api[_-]?key\s*[=:]\s*[^\s,;]+|sk_live_[a-zA-Z0-9_-]+|sk-[a-zA-Z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|bearer\s+[a-zA-Z0-9._-]+|password\s*[=:]\s*[^\s,;]+)/gi,
      "[REDACTED]"
    )
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED]")
    .trim();
}

function classifyProvenance(item: CreativeMemoryItemRecord): MemoryProvenance {
  if (item.source === "user_explicit" || item.isPinned) {
    return "confirmed";
  }
  if (
    item.metadata?.provenance === "confirmed" ||
    item.tags?.includes("confirmed") ||
    item.tags?.includes("approval_outcome")
  ) {
    return "confirmed";
  }
  return "inferred";
}

function isRelevantToIdentity(item: CreativeMemoryItemRecord, identityType: "artist" | "brand"): boolean {
  if (item.metadata?.identityType && item.metadata.identityType !== identityType) {
    return false;
  }
  if (identityType === "artist" && item.entityType === "product") {
    return false;
  }
  if (identityType === "brand" && item.entityType === "release") {
    return false;
  }
  return true;
}

function buildSynthesizedContextItems(
  workspaceId: string,
  identityType: "artist" | "brand"
): CreativeMemoryItemRecord[] {
  const now = new Date().toISOString();
  const synthesized: CreativeMemoryItemRecord[] = [];
  const legacyMem = db.getCreativeMemory(workspaceId);

  if (identityType === "brand") {
    const brandCore = db.getBrandCore(workspaceId);
    const brandDNA = db.getBrandDNA(workspaceId);

    if (brandCore?.brandName) {
      const palette = (brandCore.colorPalette || []).map((c) => `${c.name || c.role || "color"} ${c.hex}`).join(", ");
      const traits = (brandCore.voiceAndTone?.traits || []).join(", ");
      const donts = (brandCore.voiceAndTone?.dontSay || []).join(", ");
      const typoHead = brandCore.typographyPairing?.heading;
      const typoBody = brandCore.typographyPairing?.body;
      const summaryParts = [
        brandCore.tagline ? `Tagline: ${brandCore.tagline}` : "",
        brandCore.archetype ? `Archetype: ${brandCore.archetype}` : "",
        palette ? `Palette: ${palette}` : "",
        typoHead ? `Typography: ${typoHead} / ${typoBody || "Sans"}` : "",
        traits ? `Voice: ${traits}` : "",
        donts ? `Avoid: ${donts}` : "",
      ].filter(Boolean);

      if (summaryParts.length > 0) {
        synthesized.push({
          id: `synth_brand_core_${workspaceId}`,
          workspaceId,
          category: "identity",
          scope: "workspace",
          entityType: "identity",
          entityId: brandCore.id,
          entityName: brandCore.brandName,
          title: `Brand Core: ${brandCore.brandName}`,
          content: summaryParts.join(" | "),
          tags: ["confirmed", "brand-core", "identity"],
          source: "user_explicit",
          confidence: 100,
          status: "active",
          isPinned: true,
          metadata: { synthesized: true, provenance: "confirmed", identityType: "brand" },
          createdAt: brandCore.updatedAt || now,
          updatedAt: brandCore.updatedAt || now,
        });
      }
    }

    if (brandDNA && ((brandDNA.thingsToAvoid || []).length > 0 || brandDNA.targetAudience || brandDNA.audience)) {
      const parts = [
        brandDNA.industry || brandDNA.businessCategory ? `Industry: ${brandDNA.industry || brandDNA.businessCategory}` : "",
        brandDNA.targetAudience || brandDNA.audience ? `Audience: ${brandDNA.targetAudience || brandDNA.audience}` : "",
        brandDNA.positioning ? `Positioning: ${brandDNA.positioning}` : "",
        (brandDNA.thingsToAvoid || []).length ? `Avoid: ${(brandDNA.thingsToAvoid || []).join(", ")}` : "",
      ].filter(Boolean);
      if (parts.length > 0) {
        synthesized.push({
          id: `synth_brand_dna_${workspaceId}`,
          workspaceId,
          category: "rule",
          scope: "workspace",
          entityType: "identity",
          entityId: brandDNA.id,
          entityName: brandCore?.brandName || "Brand DNA",
          title: "Brand DNA Positioning & Guardrails",
          content: parts.join(" | "),
          tags: ["confirmed", "brand-dna", "guardrail"],
          source: "user_explicit",
          confidence: 95,
          status: "active",
          isPinned: false,
          metadata: { synthesized: true, provenance: "confirmed", identityType: "brand" },
          createdAt: brandDNA.createdAt || now,
          updatedAt: brandDNA.updatedAt || now,
        });
      }
    }
  } else {
    const artistDNA = db.getArtistDNA(workspaceId);
    const artistLabel = artistDNA?.stageName || artistDNA?.artistName || artistDNA?.artistIdentity;
    if (artistDNA && (artistLabel || artistDNA.visualDirection || (artistDNA.thingsToAvoid || []).length > 0)) {
      const pal = artistDNA.preferredColours || artistDNA.colorPalette;
      const palette = [pal?.primary, pal?.secondary, pal?.accent].filter(Boolean).join(", ");
      const parts = [
        artistDNA.genre ? `Genre: ${artistDNA.genre}` : "",
        artistDNA.visualDirection || artistDNA.preferredVisualDirection ? `Visual Direction: ${artistDNA.visualDirection || artistDNA.preferredVisualDirection}` : "",
        palette ? `Signature Palette: ${palette}` : "",
        (artistDNA.thingsToAvoid || []).length ? `Avoid: ${(artistDNA.thingsToAvoid || []).join(", ")}` : "",
      ].filter(Boolean);
      if (parts.length > 0) {
        synthesized.push({
          id: `synth_artist_dna_${workspaceId}`,
          workspaceId,
          category: "identity",
          scope: "workspace",
          entityType: "identity",
          entityId: artistDNA.id,
          entityName: artistLabel || "Artist DNA",
          title: `Artist DNA: ${artistLabel || "Core Aesthetic"}`,
          content: parts.join(" | "),
          tags: ["confirmed", "artist-dna", "identity"],
          source: "user_explicit",
          confidence: 100,
          status: "active",
          isPinned: true,
          metadata: { synthesized: true, provenance: "confirmed", identityType: "artist" },
          createdAt: artistDNA.createdAt || now,
          updatedAt: artistDNA.updatedAt || now,
        });
      }
    }
  }

  // Legacy CreativeMemory visual rules & decisions if present (excluding untouched bootstrap boilerplate)
  if (legacyMem) {
    const defaultVisualRules = new Set([
      "High-contrast typography",
      "Refined visual hierarchy",
      "Clean asset specifications",
    ]);
    const defaultDontSay = new Set(["Generic clichés"]);
    const customVisualRules = (legacyMem.visualRules || []).filter((r) => r && !defaultVisualRules.has(r));
    const customDontSay = (legacyMem.dontSay || []).filter((d) => d && !defaultDontSay.has(d));
    const rules = [
      ...customVisualRules.map((r) => `Rule: ${r}`),
      ...customDontSay.map((d) => `Avoid: ${d}`),
    ];
    if (rules.length > 0) {
      synthesized.push({
        id: `synth_mem_rules_${workspaceId}`,
        workspaceId,
        category: "rule",
        scope: "workspace",
        entityType: "identity",
        title: "Workspace Visual & Tone Rules",
        content: rules.slice(0, 6).join(" | "),
        tags: ["confirmed", "visual-rules"],
        source: "user_explicit",
        confidence: 95,
        status: "active",
        isPinned: false,
        metadata: { synthesized: true, provenance: "confirmed", identityType },
        createdAt: legacyMem.updatedAt || now,
        updatedAt: legacyMem.updatedAt || now,
      });
    }
  }

  // Recent delivered/approved assets & production outcomes
  const storedItems = db.getCreativeMemoryItems(workspaceId, { status: "active" });
  const storedOutcomeTags = new Set(storedItems.flatMap((m) => m.tags || []));
  const jobs = db.getProductionJobs(workspaceId).filter((j) => j.identity === identityType && j.status !== "CANCELLED");
  for (const job of jobs.slice(0, 5)) {
    const dir = (job as any).creativeDirection;
    const isApprovedOrDelivered = job.status === "APPROVED" || job.status === "DELIVERED" || (job.approvals || []).length > 0;
    const appTag = `outcome:approved_direction:${job.id}`;
    if (isApprovedOrDelivered && dir?.compositionFamilyName && !storedOutcomeTags.has(appTag)) {
      synthesized.push({
        id: `synth_job_outcome_${job.id}`,
        workspaceId,
        category: "project",
        scope: job.releaseId ? "release" : job.projectId ? "project" : "workspace",
        entityType: job.releaseId ? "release" : (job as any).productId ? "product" : "project",
        entityId: job.releaseId || (job as any).productId || job.projectId,
        entityName: job.serviceName,
        title: `Approved Direction: ${job.serviceName}`,
        content: `Delivered using ${dir.compositionFamilyName}${dir.rationale ? ` (${dir.rationale})` : ""}`,
        tags: [appTag, "approval_outcome", "confirmed", dir.compositionFamilyId].filter(Boolean),
        source: "user_explicit",
        confidence: 92,
        status: "active",
        isPinned: false,
        metadata: { synthesized: true, provenance: "confirmed", identityType, jobId: job.id },
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      });
    } else if ((job.revisions || []).length > 0) {
      const latestRev = job.revisions[0];
      const revTag = `outcome:revision_feedback:${job.id}:${latestRev?.id}`;
      if (latestRev?.reason && !storedOutcomeTags.has(revTag)) {
        synthesized.push({
          id: `synth_rev_outcome_${latestRev.id}`,
          workspaceId,
          category: "rule",
          scope: job.releaseId ? "release" : job.projectId ? "project" : "workspace",
          entityType: job.releaseId ? "release" : (job as any).productId ? "product" : "project",
          entityId: job.releaseId || (job as any).productId || job.projectId,
          entityName: job.serviceName,
          title: `Revision Learning: ${job.serviceName}`,
          content: `Client revision note: ${latestRev.reason}${latestRev.requestedChanges ? ` — ${latestRev.requestedChanges}` : ""}`,
          tags: [revTag, "revision_feedback", "inferred"],
          source: "ai_extracted",
          confidence: 82,
          status: "active",
          isPinned: false,
          metadata: { synthesized: true, provenance: "inferred", identityType, jobId: job.id },
          createdAt: latestRev.createdAt,
          updatedAt: latestRev.createdAt,
        });
      }
    }
  }

  return synthesized;
}

function detectMemoryConflicts(items: CreativeMemoryItemRecord[]): MemoryConflict[] {
  const conflicts: MemoryConflict[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const textA = `${a.title} ${a.content}`;
      const textB = `${b.title} ${b.content}`;

      for (const [pat1, pat2, label] of OPPOSING_DIRECTIVE_PAIRS) {
        const matchAB = pat1.test(textA) && pat2.test(textB);
        const matchBA = pat2.test(textA) && pat1.test(textB);
        if (matchAB || matchBA) {
          const pairKey = [a.id, b.id, label].sort().join(":");
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            conflicts.push({
              id: `mconf_${conflicts.length + 1}`,
              summary: `${label} conflict between '${a.title}' and '${b.title}'`,
              itemIds: [a.id, b.id],
              titles: [a.title, b.title],
            });
          }
        }
      }
    }
  }
  return conflicts;
}

export class MemoryRetrievalService {
  /**
   * Retrieves targeted, relevance-scored creative memories for a given workspace and context.
   * Strict workspace and identity isolation is enforced.
   */
  public static retrieve(
    workspaceId: string,
    options: MemoryRetrievalOptions = {}
  ): MemoryRetrievalResponse {
    const limit = options.limit || 8;
    const minConfidence = options.minConfidence ?? 60;
    const ws = db.getWorkspaceById(workspaceId);
    const identityType: "artist" | "brand" =
      options.identityType || (ws?.identityType === "brand" ? "brand" : "artist");

    // 1. Fetch raw items strictly from isolated workspace + optional canonical synthesis
    const storedItems = db.getCreativeMemoryItems(workspaceId, {
      status: options.includeArchived ? undefined : "active",
      category: options.category,
    });

    const derivedItems =
      options.includeDerivedContext !== false
        ? buildSynthesizedContextItems(workspaceId, identityType).filter(
            (item) => !options.category || item.category === options.category
          )
        : [];

    let combinedItems = [...storedItems, ...derivedItems].filter((item) => {
      if (!isRelevantToIdentity(item, identityType)) return false;
      if (SENSITIVE_KEY_TITLE_PATTERN.test(item.title.trim())) {
        return false;
      }
      return true;
    });

    // 2. Fetch block rules to prevent leaking blacklisted concepts
    const blockRules = db.getMemoryBlockRules(workspaceId);
    if (blockRules.length > 0) {
      combinedItems = combinedItems.filter((item) => {
        const textToCheck = `${item.title} ${item.content} ${(item.tags || []).join(" ")}`.toLowerCase();
        for (const rule of blockRules) {
          const pattern = rule.pattern.toLowerCase();
          if (pattern && textToCheck.includes(pattern)) {
            return false;
          }
        }
        return true;
      });
    }

    // 3. Filter out superseded memories by default
    const activeLineageItems = combinedItems.filter((item) => !item.supersededByMemoryId);

    // 4. Score each memory based on entity match, scope, provenance, pinned status, text relevance & confidence
    const queryTokens = `${options.query || ""} ${options.serviceType || ""}`
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 2);

    const ranked: RankedMemory[] = activeLineageItems.map((rawItem) => {
      const item: CreativeMemoryItemRecord = {
        ...rawItem,
        title: sanitizeMemoryText(rawItem.title),
        content: sanitizeMemoryText(rawItem.content),
      };
      const provenance = classifyProvenance(item);
      let score = 0;
      const reasons: string[] = [];

      if (options.entityId && item.entityId === options.entityId) {
        score += 40;
        reasons.push(`Direct entity match (${item.entityName || item.entityType})`);
      } else if (options.entityType && item.entityType === options.entityType) {
        score += 20;
        reasons.push(`Entity type match (${options.entityType})`);
      }

      if (item.isPinned) {
        score += 22;
        reasons.push("Pinned canonical directive");
      }

      if (provenance === "confirmed") {
        score += 10;
        reasons.push("Confirmed workspace preference");
      } else {
        reasons.push("Inferred pattern / feedback");
      }

      if (item.scope === "workspace") {
        score += 12;
      } else if (options.scope && item.scope === options.scope) {
        score += 18;
        reasons.push(`Matching scope (${options.scope})`);
      }

      if (item.category === "rule") {
        score += 18;
        reasons.push("Guardrail / Rule");
      } else if (item.category === "identity") {
        score += 14;
        reasons.push("Identity baseline");
      }

      const confWeight = Math.round(((item.confidence ?? 80) / 100) * 14);
      score += confWeight;

      if (queryTokens.length > 0) {
        const itemText = `${item.title} ${item.content} ${(item.tags || []).join(" ")}`.toLowerCase();
        let matchCount = 0;
        for (const token of queryTokens) {
          if (itemText.includes(token)) {
            matchCount++;
          }
        }
        if (matchCount > 0) {
          const matchScore = Math.min(30, matchCount * 8);
          score += matchScore;
          reasons.push(`Context relevance (${matchCount} match${matchCount > 1 ? "es" : ""})`);
        }
      }

      const finalScore = Math.min(100, Math.max(1, score));
      return {
        memory: item,
        relevanceScore: finalScore,
        retrievalReason: reasons.join(" • ") || "Workspace creative context",
        provenance,
      };
    });

    ranked.sort((a, b) => b.relevanceScore - a.relevanceScore);

    const selectedRanked = ranked
      .filter((r) => (r.memory.confidence ?? 80) >= minConfidence)
      .slice(0, limit);

    const selectedMemories = selectedRanked.map((r) => r.memory);
    const confirmedItems = selectedRanked.filter((r) => r.provenance === "confirmed");
    const inferredItems = selectedRanked.filter((r) => r.provenance === "inferred");
    const conflicts = detectMemoryConflicts(selectedMemories);
    const emptyHistory = selectedRanked.length === 0;

    const promptContext = MemoryRetrievalService.formatForPrompt(selectedRanked, conflicts);

    const transparencySummaries = selectedRanked.map((r) => ({
      id: r.memory.id,
      title: r.memory.title,
      category: r.memory.category,
      scope: r.memory.scope,
      provenance: r.provenance,
      reason: r.retrievalReason,
      snippet:
        r.memory.content.length > 140
          ? r.memory.content.substring(0, 137) + "..."
          : r.memory.content,
    }));

    const relevanceScores: Record<string, number> = {};
    const retrievalReasons: Record<string, string> = {};
    const usedMemorySummaries: string[] = [];
    for (const r of selectedRanked) {
      relevanceScores[r.memory.id] = r.relevanceScore;
      retrievalReasons[r.memory.id] = r.retrievalReason;
      usedMemorySummaries.push(`${r.memory.title} (${r.provenance})`);
    }

    return {
      memories: selectedMemories,
      rankedItems: selectedRanked,
      confirmedItems,
      inferredItems,
      conflicts,
      emptyHistory,
      promptContext,
      transparencySummaries,
      relevanceScores,
      usedMemorySummaries,
      retrievalReasons,
    };
  }

  /**
   * Formats retrieved memories into a concise, provenance-aware prompt block for Gemini.
   */
  public static formatForPrompt(
    rankedItems: RankedMemory[],
    conflicts: MemoryConflict[] = []
  ): string {
    if (rankedItems.length === 0) {
      return "No specific creative memories exist yet for this workspace. Rely strictly on explicit brief specs and workspace identity without inventing historical work.";
    }

    const lines: string[] = [
      "=== CREATIVE MEMORY & ART DIRECTION CONTEXT ===",
      "Honor confirmed preferences/guardrails and weigh inferred patterns with human judgment:",
    ];

    for (const r of rankedItems) {
      const m = r.memory;
      const scopeLabel =
        m.scope === "workspace"
          ? "Global"
          : `${m.scope.toUpperCase()}${m.entityName ? ` (${m.entityName})` : ""}`;
      lines.push(
        `• [${r.provenance.toUpperCase()} | ${m.category.toUpperCase()} | ${scopeLabel}] ${m.title}`
      );
      lines.push(`  Details: ${m.content}`);
    }

    if (conflicts.length > 0) {
      lines.push("CONFLICTING DIRECTIVES DETECTED (clarify before locking visual direction):");
      for (const c of conflicts) {
        lines.push(`  ! ${c.summary}`);
      }
    }

    lines.push("==============================================");
    return lines.join("\n");
  }

  /**
   * Records real workspace production learnings (approved directions, deliveries, revision notes)
   * safely back into workspace-scoped structured memory without duplicating entries.
   */
  public static recordProductionOutcome(
    job: ProductionJobRecord,
    outcome: {
      kind: "approved_direction" | "revision_feedback" | "delivery_outcome";
      note?: string;
      compositionFamilyId?: string;
      compositionFamilyName?: string;
      userId?: string;
    }
  ): CreativeMemoryItemRecord | null {
    try {
      const existing = db.getCreativeMemoryItems(job.workspaceId, { status: "active" });
      const dedupeTag = `outcome:${outcome.kind}:${job.id}`;
      if (existing.some((m) => m.tags?.includes(dedupeTag))) {
        return null;
      }

      const entityType: CreativeMemoryItemRecord["entityType"] = job.releaseId
        ? "release"
        : (job as any).productId
        ? "product"
        : "project";
      const entityId = job.releaseId || (job as any).productId || job.projectId;
      const scope: CreativeMemoryScope = job.releaseId ? "release" : job.projectId ? "project" : "workspace";

      if (outcome.kind === "revision_feedback") {
        if (!outcome.note || !outcome.note.trim()) return null;
        return db.createCreativeMemoryItem(job.workspaceId, {
          userId: outcome.userId,
          category: "rule",
          scope,
          entityType,
          entityId,
          entityName: job.serviceName,
          title: `Revision Guidance: ${job.serviceName}`,
          content: sanitizeMemoryText(outcome.note),
          tags: [dedupeTag, "revision_feedback", "inferred"],
          source: "ai_extracted",
          confidence: 84,
          status: "active",
          isPinned: false,
          metadata: {
            identityType: job.identity,
            provenance: "inferred",
            jobId: job.id,
          },
        });
      }

      const famLabel =
        outcome.compositionFamilyName ||
        (job as any).creativeDirection?.compositionFamilyName;
      const famId =
        outcome.compositionFamilyId ||
        (job as any).creativeDirection?.compositionFamilyId;

      if (!famLabel && !outcome.note) return null;

      const contentParts = [
        famLabel ? `Composition Family: ${famLabel}` : "",
        outcome.note ? `Outcome Note: ${sanitizeMemoryText(outcome.note)}` : "",
      ].filter(Boolean);

      return db.createCreativeMemoryItem(job.workspaceId, {
        userId: outcome.userId,
        category: "project",
        scope,
        entityType,
        entityId,
        entityName: job.serviceName,
        title:
          outcome.kind === "delivery_outcome"
            ? `Delivered Direction: ${job.serviceName}`
            : `Approved Direction: ${job.serviceName}`,
        content: contentParts.join(" — "),
        tags: [dedupeTag, "approval_outcome", "confirmed", ...(famId ? [famId] : [])],
        source: "user_explicit",
        confidence: 95,
        status: "active",
        isPinned: false,
        metadata: {
          identityType: job.identity,
          provenance: "confirmed",
          jobId: job.id,
          ...(famId ? { compositionFamilyId: famId } : {}),
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Inspects a user message and system response to check if an enduring preference was declared.
   * If detected, returns a candidate proposal for user confirmation.
   */
  public static detectMemoryCandidate(
    workspaceId: string,
    userPrompt: string,
    assistantResponse: string
  ): {
    shouldPropose: boolean;
    candidate?: { title: string; content: string; category: CreativeMemoryCategory; tags: string[] };
  } {
    const text = userPrompt.toLowerCase();

    const preferenceTriggers = [
      "always use",
      "never use",
      "from now on",
      "our brand tone is",
      "our visual style is",
      "remember that",
      "note down that",
      "standard for all releases",
      "our target audience is",
      "brand guideline",
      "do not say",
      "must include",
    ];

    const matchedTrigger = preferenceTriggers.find((t) => text.includes(t));
    if (!matchedTrigger) {
      return { shouldPropose: false };
    }

    let category: CreativeMemoryCategory = "preference";
    if (text.includes("audience") || text.includes("target") || text.includes("demographic")) {
      category = "strategy";
    } else if (text.includes("never") || text.includes("do not") || text.includes("ban") || text.includes("prohibit")) {
      category = "rule";
    } else if (text.includes("visual") || text.includes("color") || text.includes("font") || text.includes("artwork")) {
      category = "preference";
    } else if (text.includes("artist") || text.includes("identity") || text.includes("story")) {
      category = "identity";
    }

    const title = userPrompt.length > 60 ? userPrompt.substring(0, 57) + "..." : userPrompt;
    const content = `Captured user instruction: "${userPrompt}"`;
    const tags = ["ai-extracted", category, matchedTrigger.replace(/\s+/g, "-")];

    return {
      shouldPropose: true,
      candidate: {
        title: `Preference: ${title}`,
        content,
        category,
        tags,
      },
    };
  }
}
