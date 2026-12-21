import type {
  ArtistGrowthIntelligence,
  ArtistMeaningfulProgress,
  ArtistNextAction,
  CareerGoalAttributionSummary,
  CareerGoalLinkedReleaseAttribution,
  CareerMapGoalView,
  CareerMapMilestoneItem,
  KhSessionEpisodeRecord,
  ReleaseGrowthConnection,
  ReleasePerformanceComparisonItem,
} from "../../src/types";
import type {
  CollaborationRequestRecord,
  Database,
  MilestoneRecord,
  ReleaseRecord,
  WorkspaceGoalRecord,
} from "../db";
import { isCoverArtworkRequest, resolveCoverMilestoneState } from "./artistReleaseOS";

function toDateOnly(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

function diffDaysFromToday(raw?: string | null, todayStr?: string): number | null {
  const dateOnly = toDateOnly(raw);
  if (!dateOnly) return null;
  const today = todayStr || new Date().toISOString().slice(0, 10);
  const targetMs = Date.parse(`${dateOnly}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(targetMs) || Number.isNaN(todayMs)) return null;
  return Math.round((targetMs - todayMs) / 86400000);
}

export function isActionSnoozeExpired(snoozedUntil?: string, todayStr?: string): boolean {
  if (!snoozedUntil) return true;
  const trimmed = String(snoozedUntil).trim();
  if (!trimmed) return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const today = todayStr || new Date().toISOString().slice(0, 10);
    return trimmed <= today;
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return true;
  return ms <= Date.now();
}

function toCareerMilestoneItem(m: MilestoneRecord, todayStr: string): CareerMapMilestoneItem {
  const completed = Boolean(m.completed || m.status === "achieved");
  const isCancelled = m.status === "cancelled";
  const diff = diffDaysFromToday(m.targetDate, todayStr);
  const isOverdue = !completed && !isCancelled && diff !== null && diff < 0;
  const isApproaching = !completed && !isCancelled && diff !== null && diff >= 0 && diff <= 7;
  return {
    id: m.id,
    goalId: m.goalId,
    releaseId: m.releaseId,
    title: m.title,
    targetDate: m.targetDate,
    status: m.status,
    completed,
    isOverdue,
    isApproaching,
    notes: m.notes,
  };
}

function countReleaseTracks(r: ReleaseRecord): number {
  if (Array.isArray(r.tracks) && r.tracks.length > 0) return r.tracks.length;
  if (r.masterAudioAssetId || r.audioAssetId || r.audioUrl) return 1;
  return 0;
}

function countReleaseSmartLinks(r: ReleaseRecord): number {
  const uniqueUrls = new Set<string>();
  const addUrl = (raw: unknown) => {
    if (typeof raw === "string" && raw.trim().length > 0) {
      uniqueUrls.add(raw.trim());
    }
  };
  for (const v of Object.values(r.smartLinks || {})) {
    addUrl(v);
  }
  addUrl(r.streamingLink);
  addUrl(r.smartLinkUrl);
  addUrl(r.preSaveLink);
  addUrl(r.preSaveUrl);
  return uniqueUrls.size + (r.publicEnabled ? 1 : 0);
}

function hasReleaseOutcomesEntered(r: ReleaseRecord): boolean {
  const gp = r.growthPlan;
  if (!gp) return false;
  if (gp.actualOutcomeNotes && gp.actualOutcomeNotes.trim().length > 0) return true;
  const summary = gp.actualReachSummary;
  if (!summary) return false;
  return (
    summary.streamsEntered !== undefined ||
    summary.preSavesEntered !== undefined ||
    summary.playlistAddsEntered !== undefined ||
    summary.sharesEntered !== undefined
  );
}

function isGoalLinkedToRelease(goal: WorkspaceGoalRecord, release: ReleaseRecord): boolean {
  if (release.growthPlan?.careerGoalId === goal.id) return true;
  if (goal.releaseId === release.id) return true;
  if (goal.entityType === "release" && goal.entityId === release.id) return true;
  return false;
}

function resolveCandidateNextActions(params: {
  ws: NonNullable<ReturnType<Database["getWorkspaceById"]>>;
  dna: Record<string, any>;
  todayStr: string;
  goals: WorkspaceGoalRecord[];
  goalViews: Array<{
    goal: WorkspaceGoalRecord;
    totalMilestones: number;
    linkedReleaseIds: string[];
  }>;
  allMappedMilestones: CareerMapMilestoneItem[];
  releaseConnections: ReleaseGrowthConnection[];
  productionJobs: ReturnType<Database["getProductionJobs"]>;
  creativeRequests: ReturnType<Database["getCreativeRequests"]>;
  assets: ReturnType<Database["getAssets"]>;
  contentItems: ReturnType<Database["getContentItems"]>;
  subscribedFans: ReturnType<Database["getArtistFans"]>;
  opportunities: ReturnType<Database["getArtistOpportunities"]>;
  oppApplications: ReturnType<Database["getArtistOpportunityApplications"]>;
  activeReleases: ReleaseRecord[];
  incomingCollabs?: CollaborationRequestRecord[];
  khSessionEpisodes?: KhSessionEpisodeRecord[];
}): ArtistNextAction[] {
  const {
    ws,
    dna,
    todayStr,
    goalViews,
    allMappedMilestones,
    releaseConnections,
    productionJobs,
    creativeRequests,
    assets,
    contentItems,
    subscribedFans,
    opportunities,
    oppApplications,
    activeReleases,
    incomingCollabs = [],
    khSessionEpisodes = [],
  } = params;

  const candidates: ArtistNextAction[] = [];

  // Rule 1A: Pending studio proofs awaiting artist approval
  const reviewPendingJobs = productionJobs.filter((j) =>
    ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(String(j.status || "").toUpperCase())
  );
  const reviewPendingRequests = creativeRequests.filter((req: any) =>
    ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(
      String(req.lifecycleStatus || req.status || "").toUpperCase()
    )
  );
  const reviewCount = Math.max(reviewPendingJobs.length, reviewPendingRequests.length);
  if (reviewCount > 0) {
    const reviewSignatureIds = [
      ...reviewPendingJobs.map((j) => j.id),
      ...reviewPendingRequests.map((r) => r.id),
    ]
      .sort()
      .join(",");
    const includesCoverReview =
      reviewPendingJobs.some((j) =>
        isCoverArtworkRequest({
          serviceId: j.serviceId,
          serviceName: j.serviceName,
          releaseAssetKey: j.releaseAssetKey,
        })
      ) ||
      reviewPendingRequests.some((r: any) =>
        isCoverArtworkRequest({
          serviceId: r.serviceId,
          serviceName: r.serviceName,
          requestType: r.requestType,
          releaseAssetKey: r.releaseAssetKey,
          metadata: r.metadata,
        })
      );
    candidates.push({
      id: "na_pending_studio_review",
      title: `Review ${reviewCount} studio proof${reviewCount === 1 ? "" : "s"} awaiting your approval`,
      reason: includesCoverReview
        ? "Completed studio proofs are waiting in your Review Room. Approving your cover artwork unlocks downstream release rollout assets."
        : "Completed production drafts are waiting in your Review Room before final delivery.",
      priority: "urgent",
      category: "creative",
      actionLabel: "Open Review Room",
      targetSection: "review",
      ruleBasis: `${reviewCount} studio item(s) in client review status`,
      intendedOutcome: "Approve studio deliverables so artwork and promotional rollout assets unlock.",
      relatedEntityLabel: "Review Room",
      canComplete: false,
      completionNote: "Completes automatically once proofs are approved or revised in the Review Room.",
      conditionSignature: `review:${reviewSignatureIds}`,
    });
  }

  // Rule 1B: Briefs awaiting customer clarification before production can proceed
  const clarificationRequests = creativeRequests.filter(
    (req: any) =>
      String(req.lifecycleStatus || req.status || "").toUpperCase() === "CLARIFICATION_REQUESTED" ||
      String(req.briefReadiness?.status || "") === "clarification_requested"
  );
  for (const req of clarificationRequests) {
    const briefTitle = req.title || req.serviceName || "Creative Brief";
    candidates.push({
      id: `na_clarify_brief_${req.id}`,
      title: `Reply to studio clarification for "${briefTitle}"`,
      reason:
        (req as any).briefReadiness?.missingNotes ||
        "Studio producers requested additional details before this request can move into production.",
      priority: "urgent",
      category: "creative",
      actionLabel: "Reply in My Work",
      targetSection: "requests",
      targetReleaseId: req.releaseId || (req as any).metadata?.releaseId,
      ruleBasis: `Creative request "${briefTitle}" is in CLARIFICATION_REQUESTED state`,
      canComplete: false,
      completionNote: "Completes automatically once clarification is submitted in My Work.",
      conditionSignature: `clarify:${req.id}:${req.updatedAt || ""}`,
    });
  }

  // Rule 2 & 3: Approaching or active releases missing cover, audio, or connected content
  const activeReleaseById = new Map(activeReleases.map((r) => [r.id, r]));
  const sortedUpcoming = [...releaseConnections].sort((a, b) => {
    const aDays = a.daysUntilRelease ?? 9999;
    const bDays = b.daysUntilRelease ?? 9999;
    return aDays - bDays;
  });

  for (const rc of sortedUpcoming) {
    const relRecord = activeReleaseById.get(rc.releaseId);
    const coverMilestone = relRecord
      ? resolveCoverMilestoneState(relRecord, creativeRequests, productionJobs, assets)
      : null;
    const hasOpenCoverClarification = clarificationRequests.some(
      (req: any) =>
        (req.releaseId || req.metadata?.releaseId) === rc.releaseId &&
        isCoverArtworkRequest({
          serviceId: req.serviceId,
          serviceName: req.serviceName,
          requestType: req.requestType,
          releaseAssetKey: req.releaseAssetKey,
          metadata: req.metadata,
        })
    );
    const coverNeedsInitialAction =
      !rc.connectedCreative.coverReady &&
      !hasOpenCoverClarification &&
      (!coverMilestone || coverMilestone.status === "not_requested");

    if (coverNeedsInitialAction) {
      const daysLeft = rc.daysUntilRelease;
      const isSoon = daysLeft !== null && daysLeft <= 21;
      candidates.push({
        id: `na_release_missing_cover_${rc.releaseId}`,
        title: `Add cover artwork for "${rc.title}"`,
        reason:
          daysLeft !== null && daysLeft <= 21
            ? `Release date (${rc.releaseDate}) is ${daysLeft <= 0 ? "here or passed" : `${daysLeft} days away`} and cover art is still missing.`
            : `"${rc.title}" does not have cover artwork attached yet, blocking smart pages and press kits.`,
        priority: isSoon ? "urgent" : "high",
        category: "release",
        actionLabel: "Open Release Artwork",
        targetSection: "releases",
        targetSubTab: "creative",
        targetReleaseId: rc.releaseId,
        targetGoalId: rc.linkedGoal?.id,
        ruleBasis: `Release "${rc.title}" has no coverUrl or coverAssetId`,
        intendedOutcome: "Attach official cover artwork required for DSP delivery and press kits.",
        relatedEntityLabel: rc.title,
        canComplete: false,
        completionNote: "Completes automatically once cover artwork is attached to this release.",
        conditionSignature: `cover_missing:${rc.releaseId}:${isSoon ? "urgent" : "normal"}`,
      });
    }

    if (rc.connectedCreative.masterAudioCount === 0) {
      const daysLeft = rc.daysUntilRelease;
      const isSoon = daysLeft !== null && daysLeft <= 21;
      candidates.push({
        id: `na_release_missing_audio_${rc.releaseId}`,
        title: `Upload master track audio for "${rc.title}"`,
        reason: isSoon
          ? `Launch date is ${rc.releaseDate} with 0 master tracks attached.`
          : `"${rc.title}" has 0 registered audio tracks for playback or curator pitching.`,
        priority: isSoon ? "urgent" : "high",
        category: "release",
        actionLabel: "Open Release",
        targetSection: "releases",
        targetReleaseId: rc.releaseId,
        targetGoalId: rc.linkedGoal?.id,
        ruleBasis: `Release "${rc.title}" has 0 tracks/master audio`,
        intendedOutcome: "Prepare playable track audio for release distribution and curator pitches.",
        relatedEntityLabel: rc.title,
        canComplete: false,
        completionNote: "Completes automatically once audio or track details are added.",
        conditionSignature: `audio_missing:${rc.releaseId}:${isSoon ? "urgent" : "normal"}`,
      });
    }

    if (
      (rc.connectedCreative.coverReady || rc.connectedCreative.masterAudioCount > 0) &&
      rc.connectedContent.total === 0
    ) {
      candidates.push({
        id: `na_release_no_content_${rc.releaseId}`,
        title: `Plan promotional content for "${rc.title}"`,
        reason: `Release assets are in place, but 0 content pieces are connected to "${rc.title}".`,
        priority: "high",
        category: "content",
        actionLabel: "Open Release Promotion",
        targetSection: "promotion-deliverables",
        targetReleaseId: rc.releaseId,
        targetGoalId: rc.linkedGoal?.id,
        ruleBasis: `Release "${rc.title}" has assets ready with 0 linked promo items`,
        canComplete: false,
        completionNote: "Completes automatically once promotional deliverables or items link to this release.",
        conditionSignature: `no_content:${rc.releaseId}`,
      });
    }
  }

  // Rule 4: Past-date or released releases needing outcome review
  for (const rc of releaseConnections) {
    if (rc.isPastReleaseDate && !rc.recordedOutcomes.hasArtistEnteredOutcomes) {
      candidates.push({
        id: `na_release_outcome_review_${rc.releaseId}`,
        title: `Log outcome review for "${rc.title}"`,
        reason: `Release date (${rc.releaseDate || "released"}) has passed with no artist-entered reach numbers or reflection notes recorded yet.`,
        priority: "high",
        category: "outcome",
        actionLabel: "Record Outcomes",
        targetSection: "releases",
        targetSubTab: "results",
        targetReleaseId: rc.releaseId,
        targetGoalId: rc.linkedGoal?.id,
        ruleBasis: `Past-date or released release "${rc.title}" missing actualReachSummary and actualOutcomeNotes`,
        intendedOutcome: "Build an accurate performance record to compare releases and refine rollout strategy.",
        relatedEntityLabel: rc.title,
        canComplete: false,
        completionNote: "Completes automatically once you log results or notes in Launch Room → Results.",
        conditionSignature: `outcome_review:${rc.releaseId}`,
      });
    }
  }

  // Rule 5: Overdue or approaching milestones (directly completable workflow tasks)
  const overdueMilestones = allMappedMilestones
    .filter((m) => m.isOverdue)
    .sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || ""));
  for (const ms of overdueMilestones) {
    candidates.push({
      id: `na_overdue_milestone_${ms.id}`,
      title: `Resolve overdue milestone: "${ms.title}"`,
      reason: `Target date was ${ms.targetDate} and this action is still open.`,
      priority: "urgent",
      category: "milestone",
      actionLabel: ms.releaseId ? "Open Release Timeline" : "Open Career Map",
      targetSection: ms.releaseId ? "releases" : "home",
      targetSubTab: ms.releaseId ? "timeline" : "journey",
      targetGoalId: ms.goalId,
      targetReleaseId: ms.releaseId,
      targetMilestoneId: ms.id,
      ruleBasis: `Milestone targetDate ${ms.targetDate} is before ${todayStr}`,
      canComplete: true,
      completionNote: "Marks this milestone completed directly on your Career Map.",
      conditionSignature: `overdue_ms:${ms.id}:${ms.targetDate || ""}`,
    });
  }

  const approachingMilestones = allMappedMilestones
    .filter((m) => m.isApproaching && !m.isOverdue)
    .sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || ""));
  for (const ms of approachingMilestones) {
    candidates.push({
      id: `na_approaching_milestone_${ms.id}`,
      title: `Complete upcoming milestone: "${ms.title}"`,
      reason: `Due on ${ms.targetDate} (within the next 7 days).`,
      priority: "high",
      category: "milestone",
      actionLabel: ms.releaseId ? "Open Release Timeline" : "Open Career Map",
      targetSection: ms.releaseId ? "releases" : "home",
      targetSubTab: ms.releaseId ? "timeline" : "journey",
      targetGoalId: ms.goalId,
      targetReleaseId: ms.releaseId,
      targetMilestoneId: ms.id,
      ruleBasis: `Milestone targetDate ${ms.targetDate} is within 7 days`,
      canComplete: true,
      completionNote: "Marks this milestone completed directly on your Career Map.",
      conditionSignature: `approaching_ms:${ms.id}:${ms.targetDate || ""}`,
    });
  }

  // Rule 6: Active goals without milestones (or prompt first goal)
  const activeGoalsWithoutMilestones = goalViews.filter(
    (g) => g.goal.status !== "achieved" && g.totalMilestones === 0
  );
  for (const gv of activeGoalsWithoutMilestones) {
    candidates.push({
      id: `na_goal_no_milestones_${gv.goal.id}`,
      title: `Break down "${gv.goal.title}" into actionable milestones`,
      reason: "This career objective has 0 scheduled milestones yet—adding concrete steps keeps progress measurable.",
      priority: "high",
      category: "goal",
      actionLabel: "Add Milestones",
      targetSection: "home",
      targetSubTab: "journey",
      targetGoalId: gv.goal.id,
      targetReleaseId: gv.linkedReleaseIds[0],
      ruleBasis: `Active goal "${gv.goal.title}" has 0 linked milestones`,
      canComplete: false,
      completionNote: "Completes automatically once at least 1 milestone is added to this objective.",
      conditionSignature: `goal_no_ms:${gv.goal.id}`,
    });
  }
  if (goalViews.length === 0) {
    candidates.push({
      id: "na_create_first_goal",
      title: "Define your primary career objective in Career Map",
      reason: "Setting an explicit goal with target outcomes connects your releases, content, and creative requests to one direction.",
      priority: "high",
      category: "goal",
      actionLabel: "Open Career Map",
      targetSection: "home",
      targetSubTab: "journey",
      ruleBasis: "0 workspace career goals defined",
      canComplete: false,
      completionNote: "Completes automatically once your first career objective is created.",
      conditionSignature: "no_goals",
    });
  }

  // Rule 7: Active releases with no linked career objective (when goals exist)
  if (goalViews.length > 0) {
    for (const rc of sortedUpcoming) {
      if (!rc.linkedGoal) {
        candidates.push({
          id: `na_release_link_goal_${rc.releaseId}`,
          title: `Connect "${rc.title}" to a Career Map objective`,
          reason: "Linking this release to one of your career goals tracks how launch work and smart-link traffic advance your objective.",
          priority: "medium",
          category: "goal",
          actionLabel: "Link in Launch Room",
          targetSection: "releases",
          targetSubTab: "overview",
          targetReleaseId: rc.releaseId,
          ruleBasis: `Release "${rc.title}" has no linked careerGoalId`,
          canComplete: false,
          completionNote: "Completes automatically once linked to a Career Map objective.",
          conditionSignature: `rel_no_goal:${rc.releaseId}`,
        });
      }
    }
  }

  // Rule 8: Incomplete professional identity / Artist DNA
  const missingIdentityFields: string[] = [];
  if (!String(dna.genre || ws.genreOrNiche || "").trim()) missingIdentityFields.push("primary genre");
  if (String(dna.bio || dna.story || "").trim().length < 30) missingIdentityFields.push("artist bio (30+ chars)");
  if (
    !String(
      dna.visualDirection || dna.creativeDirection?.visualMood || dna.creativeDirection?.directionNotes || ""
    ).trim()
  ) {
    missingIdentityFields.push("visual direction");
  }
  if (missingIdentityFields.length > 0) {
    candidates.push({
      id: "na_incomplete_artist_dna",
      title: "Complete your Artist DNA & professional identity",
      reason: `Missing ${missingIdentityFields.join(", ")}—completing these improves studio briefs, artwork direction, and press readiness.`,
      priority: "high",
      category: "identity",
      actionLabel: "Update Artist DNA",
      targetSection: "profile",
      ruleBasis: `Missing Artist DNA fields: ${missingIdentityFields.join(", ")}`,
      canComplete: false,
      completionNote: "Completes automatically once genre, bio, and visual direction are saved.",
      conditionSignature: `dna_missing:${missingIdentityFields.join(",")}`,
    });
  }

  // Rule 9: Overdue scheduled posts or published posts missing artist-entered metrics
  const overdueScheduled = contentItems.filter((c) => {
    if (c.status !== "scheduled" || !c.scheduledDate) return false;
    const diff = diffDaysFromToday(c.scheduledDate, todayStr);
    return diff !== null && diff < 0;
  });
  for (const post of overdueScheduled.slice(0, 3)) {
    candidates.push({
      id: `na_overdue_content_${post.id}`,
      title: `Review overdue scheduled post: "${post.title}"`,
      reason: `Scheduled for ${post.scheduledDate} on ${post.platform}—mark it published with the live URL or reschedule.`,
      priority: "high",
      category: "content",
      actionLabel: "Open Promotion & Deliverables",
      targetSection: "promotion-deliverables",
      targetReleaseId: post.releaseId,
      ruleBasis: `Content item scheduledDate ${post.scheduledDate} is past due`,
      canComplete: false,
      completionNote: "Completes automatically once published or updated in Promotion & Deliverables.",
      conditionSignature: `overdue_content:${post.id}:${post.scheduledDate || ""}`,
    });
  }

  const publishedWithoutLog = contentItems.filter((c) => c.status === "published" && !c.performanceLog);
  if (publishedWithoutLog.length > 0 && overdueScheduled.length === 0) {
    candidates.push({
      id: "na_log_content_outcomes",
      title: `Log views & saves on ${publishedWithoutLog.length} published post${publishedWithoutLog.length === 1 ? "" : "s"}`,
      reason: "Recording honest post metrics reveals which formats drive listeners back to your release links.",
      priority: "medium",
      category: "content",
      actionLabel: "Open Release Results",
      targetSection: "releases",
      ruleBasis: `${publishedWithoutLog.length} published content item(s) without performanceLog`,
      canComplete: false,
      completionNote: "Completes automatically once post metrics are recorded.",
      conditionSignature: `content_unlogged:${publishedWithoutLog.length}`,
    });
  }

  // Rule 10: Audience capture
  if (!dna.publicEnabled || subscribedFans.length === 0) {
    candidates.push({
      id: "na_audience_capture",
      title: !dna.publicEnabled
        ? "Publish your public Artist Hub & fan opt-in form"
        : "Capture your first direct fan subscriber",
      reason: !dna.publicEnabled
        ? "Your public Artist Hub is disabled, preventing listeners from following or joining your owned fan list."
        : "Your owned fan list has 0 consented contacts—share your Artist Hub or release link to start building direct relationships.",
      priority: "medium",
      category: "audience",
      actionLabel: "Open Artist DNA",
      targetSection: "profile",
      ruleBasis: !dna.publicEnabled ? "artistDNA.publicEnabled is false" : "0 subscribed fans in CRM",
      canComplete: false,
      completionNote: "Completes automatically once your public hub is live and fan opt-ins start arriving.",
      conditionSignature: `audience:${dna.publicEnabled ? "pub1" : "pub0"}:${subscribedFans.length > 0 ? "fans1" : "fans0"}`,
    });
  }

  // Rule 11: Saved opportunities awaiting application or applied opportunities past follow-up date (active deadlines only)
  const oppById = new Map(opportunities.map((o) => [o.id, o]));
  for (const app of oppApplications.slice(0, 8)) {
    const opp = oppById.get(app.opportunityId);
    if (!opp || opp.verificationStatus !== "verified" || opp.status !== "published") continue;
    const deadlineDate = toDateOnly(opp.deadline);
    if (deadlineDate && deadlineDate < todayStr) continue;
    const deadlineDiff = diffDaysFromToday(opp.deadline, todayStr);
    const closingSoon = deadlineDiff !== null && deadlineDiff >= 0 && deadlineDiff <= 5;
    const isSaved = app.status === "saved";
    const isAppliedDueFollowUp =
      (app.status === "applied" || app.status === "shortlisted") &&
      Boolean(app.followUpDate && app.followUpDate <= todayStr);
    if (!isSaved && !isAppliedDueFollowUp && !closingSoon) continue;
    const linkedRel = app.releaseId
      ? activeReleases.find((r) => r.id === app.releaseId)
      : undefined;
    candidates.push({
      id: `na_opp_followup_${opp.id}`,
      title: isAppliedDueFollowUp
        ? `Follow up on "${opp.title}" (${opp.organizer})`
        : closingSoon && isSaved
        ? `Deadline in ${deadlineDiff}d: "${opp.title}"`
        : `Prepare submission for saved opportunity: "${opp.title}"`,
      reason: isAppliedDueFollowUp
        ? `Follow-up check-in date (${app.followUpDate}) arrived—log any organizer response or next update.`
        : opp.deadline
        ? `Saved to your tracker with deadline ${opp.deadline}${linkedRel ? ` for "${linkedRel.title}"` : ""}.`
        : `Saved to your opportunity tracker—attach an active release or EPK pack and submit.`,
      priority: isAppliedDueFollowUp || closingSoon ? "high" : "medium",
      category: "opportunity",
      actionLabel: "Open Opportunities",
      targetSection: "opportunities",
      targetReleaseId: app.releaseId,
      ruleBasis: isAppliedDueFollowUp
        ? `Opportunity application followUpDate ${app.followUpDate} <= ${todayStr}`
        : `Opportunity "${opp.title}" tracked before deadline`,
      intendedOutcome: isAppliedDueFollowUp
        ? "Confirm organizer status and update your pipeline outcome."
        : "Submit before the official deadline using your prepared EPK or release link.",
      relatedEntityLabel: opp.title,
      canComplete: false,
      completionNote: "Updates automatically once marked applied, archived, or follow-up date is updated.",
      conditionSignature: `opp:${opp.id}:${app.status}:${app.followUpDate || ""}:${closingSoon ? "soon" : "open"}`,
    });
  }

  // Rule 12: Releases ready for KH Culture Spotlight Draft (human editorial review required)
  const releaseById = new Map(activeReleases.map((r) => [r.id, r]));
  for (const rc of sortedUpcoming) {
    const rel = releaseById.get(rc.releaseId);
    if (!rel) continue;
    const hasStoryOrGenre = Boolean(
      (rel.songStory && rel.songStory.trim().length >= 12) || (rel.genre && rel.genre.trim().length >= 2)
    );
    if ((rc.connectedCreative.coverReady || hasStoryOrGenre) && rc.spotlightStatus === "none") {
      candidates.push({
        id: `na_release_editorial_draft_${rc.releaseId}`,
        title: `Draft KH / CULTURE spotlight for "${rc.title}"`,
        reason:
          "Your release metadata is ready to submit as a draft for human editorial review on KH / CULTURE.",
        priority: "medium",
        category: "editorial",
        actionLabel: "Open Launch Room",
        targetSection: "releases",
        targetSubTab: "overview",
        targetReleaseId: rc.releaseId,
        targetGoalId: rc.linkedGoal?.id,
        ruleBasis: `Release "${rc.title}" has cover or story ready with no KH Culture draft yet`,
        intendedOutcome: "Give editorial editors story context for a KH / CULTURE release feature.",
        relatedEntityLabel: rc.title,
        canComplete: false,
        completionNote: "Completes automatically once a spotlight draft is saved from Release Launch Room.",
        conditionSignature: `editorial:${rc.releaseId}:${rc.spotlightStatus}`,
      });
      break; // surface one release spotlight prompt at a time to keep Next Actions focused
    }
  }

  // Rule 13: Pending incoming collaboration requests awaiting artist decision
  for (const col of incomingCollabs.filter((c) => c.status === "pending").slice(0, 3)) {
    candidates.push({
      id: `na_collab_invite_${col.id}`,
      title: `Respond to collaboration request from ${col.senderArtistName}`,
      reason: col.projectTitle
        ? `Invited you for ${col.collaborationType} ("${col.projectTitle}"). Accept or decline directly from your workspace.`
        : `Sent a ${col.collaborationType} collaboration invitation for review.`,
      priority: "high",
      category: "opportunity",
      actionLabel: "Review Invitation",
      targetSection: "opportunities",
      targetSubTab: "collaborations",
      targetReleaseId: col.releaseId,
      ruleBasis: `Pending collaboration request ${col.id} from ${col.senderArtistName}`,
      intendedOutcome: "Accept to start collaborating and exchange contact handles cleanly, or decline to clear your queue.",
      relatedEntityLabel: col.senderArtistName,
      canComplete: false,
      completionNote: "Completes automatically once you accept or decline the collaboration request.",
      conditionSignature: `collab:${col.id}:${col.status}`,
    });
  }

  // Rule 14: KH Sessions interview invitations or artist review approvals pending
  for (const ep of khSessionEpisodes) {
    if (ep.status === "archived") continue;
    const needsArtistReview = ep.artistReviewStatus === "pending";
    const needsInviteReply = Boolean(ep.invitationSentAt && !ep.invitationResponse);
    if (!needsArtistReview && !needsInviteReply) continue;
    candidates.push({
      id: `na_khsessions_action_${ep.id}`,
      title: needsArtistReview
        ? `Review KH Sessions interview cut: "${ep.title}"`
        : `Respond to KH Sessions invitation: "${ep.title}"`,
      reason: needsArtistReview
        ? "KeedoHub editorial prepared an animated interview draft or transcript awaiting your approval."
        : "You were invited to feature on KH Sessions—confirm participation and interview availability.",
      priority: "high",
      category: "editorial",
      actionLabel: "Open Artist Profile",
      targetSection: "profile",
      targetReleaseId: ep.releaseId,
      ruleBasis: needsArtistReview
        ? `KH Sessions episode ${ep.id} artistReviewStatus is pending`
        : `KH Sessions episode ${ep.id} invitation awaiting response`,
      intendedOutcome: "Move your animated KH Sessions episode forward toward publication on KH / CULTURE.",
      relatedEntityLabel: ep.title,
      canComplete: false,
      completionNote: "Completes automatically once you respond or approve the episode.",
      conditionSignature: `khsessions:${ep.id}:${ep.artistReviewStatus}:${ep.invitationResponse || "pending"}`,
    });
  }

  // Deduplicate cleanly by stable action ID, cap repetitive per-release prompts, and enforce backlog purity.
  const deduped = new Map<string, ArtistNextAction>();
  const perReleaseCount = new Map<string, number>();
  for (const item of candidates) {
    if (!item.id || typeof item.id !== "string") continue;
    if (
      item.id.startsWith("notif_") ||
      item.id.startsWith("log_") ||
      item.id.startsWith("outbox_") ||
      (item as any).category === "notification"
    ) {
      continue;
    }
    if (item.targetReleaseId && item.priority !== "urgent") {
      const seen = perReleaseCount.get(item.targetReleaseId) || 0;
      if (seen >= 2) continue;
      perReleaseCount.set(item.targetReleaseId, seen + 1);
    }
    if (!deduped.has(item.id)) {
      deduped.set(item.id, item);
    }
  }
  return Array.from(deduped.values());
}

export function buildArtistGrowthIntelligence(
  db: Database,
  workspaceId: string
): ArtistGrowthIntelligence | null {
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws || ws.identityType === "brand") return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const dna = (db.getArtistDNA(workspaceId) || {}) as Record<string, any>;
  const artistName = dna.stageName || dna.artistName || dna.artistIdentity || ws.name || "Artist";

  const goals = db.getWorkspaceGoals(workspaceId);
  const milestones = db.getMilestones(workspaceId);
  const allReleases = db.getReleases(workspaceId);
  const activeReleases = allReleases.filter(
    (r) => !r.archived && r.status !== "archived" && r.status !== "cancelled"
  );
  const contentItems = db.getContentItems(workspaceId);
  const creativeRequests = db.getCreativeRequests(workspaceId);
  const productionJobs = db.getProductionJobs(workspaceId);
  const assets = db.getAssets(workspaceId).filter((a) => !a.archived);
  const fans = db.getArtistFans(workspaceId);
  const subscribedFans = fans.filter((f) => f.status === "subscribed");
  const trackingEvents = db.getGrowthTrackingEvents(workspaceId);
  const opportunities = db
    .getArtistOpportunities({ publishedOnly: true })
    .filter((o) => {
      const d = toDateOnly(o.deadline);
      return !d || d >= todayStr;
    });
  const oppApplications = db.getArtistOpportunityApplications(workspaceId);
  const playlistSubmissions = db.getPlaylistSubmissions({ artistWorkspaceId: workspaceId });
  const incomingCollabs = (db.getCollaborationRequests ? db.getCollaborationRequests(workspaceId) : []).filter(
    (c) => c.recipientWorkspaceId === workspaceId
  );
  const khSessionEpisodes = db.getKhSessionEpisodes ? db.getKhSessionEpisodes({ workspaceId }) : [];
  const distributionSubmissions = db.getDistributionSubmissions
    ? db.getDistributionSubmissions({ workspaceId })
    : [];
  const allBlogPosts = db.getCmsBlogPosts(false);
  const blogBySlug = new Map(allBlogPosts.map((p) => [p.slug, p]));

  const goalById = new Map(goals.map((g) => [g.id, g]));

  // --- C. Release-to-Growth Connections (built first so Goal Attribution shares identical grounded metrics) ---
  const releaseConnections: ReleaseGrowthConnection[] = activeReleases.map((r) => {
    const daysUntilRelease = diffDaysFromToday(r.releaseDate, todayStr);
    const isPastReleaseDate =
      r.status === "released" || (daysUntilRelease !== null && daysUntilRelease < 0);

    const linkedGoalRecord =
      (r.growthPlan?.careerGoalId ? goalById.get(r.growthPlan.careerGoalId) : undefined) ||
      goals.find((g) => isGoalLinkedToRelease(g, r)) ||
      null;

    const coverReady = Boolean(r.coverUrl || r.coverAssetId);
    const masterAudioCount = countReleaseTracks(r);

    const relRequests = creativeRequests.filter((req) => req.releaseId === r.id);
    const relJobs = productionJobs.filter((j) => j.releaseId === r.id);
    const deliveredCount = relJobs.filter((j) =>
      ["DELIVERED", "APPROVED"].includes(String(j.status || "").toUpperCase())
    ).length;
    const pendingReviewCount = relJobs.filter((j) =>
      ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(
        String(j.status || "").toUpperCase()
      )
    ).length;
    const inProgressCount = relJobs.filter((j) =>
      ["SUBMITTED", "TRIAGED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW", "REVISION_REQUESTED"].includes(
        String(j.status || "").toUpperCase()
      )
    ).length;

    const relContent = contentItems.filter((c) => c.releaseId === r.id);
    const ideaOrDraft = relContent.filter((c) =>
      ["idea", "draft", "drafted", "ready", "approved", "review"].includes(c.status)
    ).length;
    const scheduled = relContent.filter((c) => c.status === "scheduled").length;
    const published = relContent.filter((c) => c.status === "published").length;
    const loggedOutcomes = relContent.filter((c) => Boolean(c.performanceLog)).length;

    const hasOutcomes = hasReleaseOutcomesEntered(r);
    const gp = r.growthPlan || {};
    const reach = gp.actualReachSummary;

    const releaseEvents = trackingEvents.filter((e) => e.releaseId === r.id);
    const measuredPageViews = releaseEvents.filter(
      (e) => e.eventType === "release_page_view" || e.eventType === "artist_page_view"
    ).length;
    const measuredSmartLinkClicks = releaseEvents.filter(
      (e) => e.eventType === "smart_link_click"
    ).length;
    const releaseFans = subscribedFans.filter(
      (f) => f.releaseId === r.id || (r.publicSlug && f.sourceSlug === r.publicSlug)
    ).length;
    const measuredFanSignups = Math.max(
      releaseFans,
      releaseEvents.filter((e) => e.eventType === "fan_signup").length
    );

    const preLaunchChecklist = [
      { key: "cover", label: "Cover artwork attached", done: coverReady, targetSection: "releases" },
      { key: "audio", label: "Master track audio uploaded", done: masterAudioCount > 0, targetSection: "releases" },
      {
        key: "goal",
        label: "Career objective or growth plan connected",
        done: Boolean(linkedGoalRecord || gp.primaryGoal),
        targetSection: "releases",
      },
      {
        key: "content",
        label: "Promotional deliverables ready",
        done: relContent.length > 0,
        targetSection: "promotion-deliverables",
      },
      {
        key: "public_page",
        label: "Public smart link page enabled",
        done: Boolean(r.publicEnabled),
        targetSection: "releases",
      },
    ];

    const remainingPreLaunchActions = preLaunchChecklist
      .filter((item) => !item.done)
      .map((item) => item.label);

    const postReleaseActions = [
      {
        id: "post_publish_smart_link",
        label: "Share smart link & release page",
        reason: r.publicEnabled
          ? `Public release page is active (${measuredPageViews} views, ${measuredSmartLinkClicks} clicks).`
          : "Enable your public release page so smart-link clicks and fan signups are measured.",
        completed: Boolean(r.publicEnabled && (measuredSmartLinkClicks > 0 || relContent.some((c) => c.status === "published"))),
        targetSection: "releases",
      },
      {
        id: "post_record_outcomes",
        label: "Record release outcomes & notes",
        reason: hasOutcomes
          ? "Artist-entered reach numbers or reflection notes are saved."
          : "Log streams, pre-saves, playlist adds, and what resonated so KeedoHub can guide your next move.",
        completed: hasOutcomes,
        targetSection: "releases",
      },
      {
        id: "post_log_content_metrics",
        label: "Review promo deliverables & log results",
        reason:
          loggedOutcomes > 0
            ? `${loggedOutcomes} of ${relContent.length} linked post(s) have artist-entered metrics.`
            : "Review your release promo deliverables and record reach outcomes.",
        completed: loggedOutcomes > 0,
        targetSection: "promotion-deliverables",
      },
      {
        id: "post_capture_fans",
        label: "Grow direct fan list from this release",
        reason:
          measuredFanSignups > 0
            ? `${measuredFanSignups} fan signup${measuredFanSignups === 1 ? "" : "s"} attributed to this release.`
            : "Invite listeners from your smart link and Artist Hub to join your owned fan list.",
        completed: measuredFanSignups > 0,
        targetSection: "profile",
      },
    ];

    let outcomeNextStep: ReleaseGrowthConnection["outcomeNextStep"];
    if (isPastReleaseDate && !hasOutcomes) {
      outcomeNextStep = {
        title: "Record post-release outcomes to unlock next-step guidance",
        reason: `"${r.title}" has passed its release date (${r.releaseDate || "unscheduled"}) with no artist-entered streams or reflection notes logged yet.`,
        actionLabel: "Log Results in Release",
        targetSection: "releases",
      };
    } else if (hasOutcomes && (reach?.streamsEntered ?? 0) > 0 && !r.publicEnabled) {
      outcomeNextStep = {
        title: "Activate your public smart link to capture direct fan traffic",
        reason: `You logged ${(reach?.streamsEntered ?? 0).toLocaleString()} streams, but your KeedoHub /r/ smart page is disabled—turning it on captures owned fan signups alongside DSP streams.`,
        actionLabel: "Enable Release Smart Page",
        targetSection: "releases",
      };
    } else if (hasOutcomes && relContent.length > 0 && loggedOutcomes === 0) {
      outcomeNextStep = {
        title: "Review promotional deliverables & isolate winning hooks",
        reason: `Release outcomes are saved, while ${relContent.length} linked promotional item${relContent.length === 1 ? "" : "s"} have 0 logged metrics.`,
        actionLabel: "Open Promotion & Deliverables",
        targetSection: "promotion-deliverables",
      };
    } else if (hasOutcomes && !linkedGoalRecord) {
      outcomeNextStep = {
        title: "Link this release to a Career Map objective",
        reason: "Connect these recorded outcomes to a long-term goal so your career progress reflects the full release cycle.",
        actionLabel: "Connect Career Objective",
        targetSection: "home",
      };
    } else if (hasOutcomes) {
      outcomeNextStep = {
        title: "Explore opportunities or plan your follow-up milestone from these results",
        reason:
          (reach?.playlistAddsEntered ?? 0) === 0
            ? "Artist-entered outcomes are logged—submit your track to curated opportunities or review your Artist Hub."
            : `${(reach?.playlistAddsEntered ?? 0).toLocaleString()} playlist adds logged—keep momentum moving with opportunities or your next milestone.`,
        actionLabel: (reach?.playlistAddsEntered ?? 0) === 0 ? "Explore Opportunities" : "Update Career Map",
        targetSection: (reach?.playlistAddsEntered ?? 0) === 0 ? "opportunities" : "home",
      };
    } else if (remainingPreLaunchActions.length > 0) {
      const firstIncomplete = preLaunchChecklist.find((item) => !item.done)!;
      outcomeNextStep = {
        title: `Complete next pre-launch step: ${firstIncomplete.label}`,
        reason: `${remainingPreLaunchActions.length} preparation item${remainingPreLaunchActions.length === 1 ? "" : "s"} remaining before launch.`,
        actionLabel: "Open Release Preparation",
        targetSection: firstIncomplete.targetSection,
      };
    } else {
      outcomeNextStep = {
        title: "Pre-launch essentials ready — schedule rollout milestones",
        reason: "Artwork, audio, career goal, content, and smart link are all in place.",
        actionLabel: "Review Launch Room",
        targetSection: "releases",
      };
    }

    return {
      releaseId: r.id,
      title: r.title,
      releaseType: r.releaseType,
      releaseDate: r.releaseDate,
      status: r.status,
      daysUntilRelease,
      isPastReleaseDate,
      linkedGoal: linkedGoalRecord
        ? {
            id: linkedGoalRecord.id,
            title: linkedGoalRecord.title,
            targetOutcome: linkedGoalRecord.targetOutcome,
            status: linkedGoalRecord.status,
          }
        : null,
      preLaunchChecklist,
      remainingPreLaunchActions,
      connectedCreative: {
        coverReady,
        masterAudioCount,
        requestsCount: relRequests.length,
        deliveredCount,
        inProgressCount,
        pendingReviewCount,
      },
      connectedContent: {
        total: relContent.length,
        ideaOrDraft,
        scheduled,
        published,
        loggedOutcomes,
      },
      postReleaseActions,
      recordedOutcomes: {
        hasArtistEnteredOutcomes: hasOutcomes,
        streamsEntered: reach?.streamsEntered,
        preSavesEntered: reach?.preSavesEntered,
        playlistAddsEntered: reach?.playlistAddsEntered,
        sharesEntered: reach?.sharesEntered,
        actualOutcomeNotes: gp.actualOutcomeNotes,
        updatedAt: reach?.updatedAt || gp.updatedAt,
        measuredPageViews,
        measuredSmartLinkClicks,
        measuredFanSignups,
      },
      outcomeNextStep,
      spotlightStatus: (() => {
        const cleanSlug = `release-spotlight-${r.id.replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 88);
        const post = blogBySlug.get(cleanSlug);
        if (!post) return "none" as const;
        return post.status === "published" ? ("published" as const) : ("draft" as const);
      })(),
      spotlightSlug: (() => {
        const cleanSlug = `release-spotlight-${r.id.replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 88);
        return blogBySlug.has(cleanSlug) ? cleanSlug : undefined;
      })(),
      playlistPitchCount: playlistSubmissions.filter((s) => s.releaseId === r.id).length,
    };
  });

  const releaseConnById = new Map(releaseConnections.map((rc) => [rc.releaseId, rc]));

  // --- A. Career Map & Goal Attribution ---
  const goalLinkedReleaseIdsSet = new Set<string>();
  const goalViewsDraft = goals.map((goal) => {
    const linkedReleaseRecords = activeReleases.filter((r) => isGoalLinkedToRelease(goal, r));
    linkedReleaseRecords.forEach((r) => goalLinkedReleaseIdsSet.add(r.id));

    const linkedReleasesAttribution: CareerGoalLinkedReleaseAttribution[] = linkedReleaseRecords.map((r) => {
      const conn = releaseConnById.get(r.id);
      const checklistDone = conn ? conn.preLaunchChecklist.filter((c) => c.done).length : 0;
      const checklistTotal = conn ? conn.preLaunchChecklist.length : 0;
      return {
        releaseId: r.id,
        title: r.title,
        releaseType: r.releaseType,
        releaseDate: r.releaseDate,
        status: r.status,
        publicEnabled: Boolean(r.publicEnabled),
        publicSlug: r.publicSlug,
        smartLinkCount: countReleaseSmartLinks(r),
        coverReady: conn ? conn.connectedCreative.coverReady : Boolean(r.coverUrl || r.coverAssetId),
        masterAudioCount: conn ? conn.connectedCreative.masterAudioCount : countReleaseTracks(r),
        checklistDone,
        checklistTotal,
        measuredPageViews: conn ? conn.recordedOutcomes.measuredPageViews : 0,
        measuredSmartLinkClicks: conn ? conn.recordedOutcomes.measuredSmartLinkClicks : 0,
        consentedFanSignups: conn ? conn.recordedOutcomes.measuredFanSignups : 0,
        contentCount: conn ? conn.connectedContent.total : 0,
        publishedContentCount: conn ? conn.connectedContent.published : 0,
        creativeCount:
          creativeRequests.filter((req) => req.releaseId === r.id).length +
          productionJobs.filter((j) => j.releaseId === r.id).length,
        artistEnteredOutcomes: {
          hasOutcomes: conn ? conn.recordedOutcomes.hasArtistEnteredOutcomes : false,
          streamsEntered: conn?.recordedOutcomes.streamsEntered,
          preSavesEntered: conn?.recordedOutcomes.preSavesEntered,
          playlistAddsEntered: conn?.recordedOutcomes.playlistAddsEntered,
          sharesEntered: conn?.recordedOutcomes.sharesEntered,
          actualOutcomeNotes: conn?.recordedOutcomes.actualOutcomeNotes,
        },
      };
    });

    const primaryLinkedRecord =
      (goal.releaseId && linkedReleaseRecords.find((r) => r.id === goal.releaseId)) ||
      linkedReleaseRecords[0] ||
      null;

    const attribution: CareerGoalAttributionSummary = {
      linkedReleasesCount: linkedReleasesAttribution.length,
      activeSmartLinksCount: linkedReleasesAttribution.reduce((sum, r) => sum + r.smartLinkCount, 0),
      measuredPageViews: linkedReleasesAttribution.reduce((sum, r) => sum + r.measuredPageViews, 0),
      measuredSmartLinkClicks: linkedReleasesAttribution.reduce((sum, r) => sum + r.measuredSmartLinkClicks, 0),
      consentedFanSignups: linkedReleasesAttribution.reduce((sum, r) => sum + r.consentedFanSignups, 0),
      artistEnteredStreams: linkedReleasesAttribution.reduce(
        (sum, r) => sum + Number(r.artistEnteredOutcomes.streamsEntered || 0),
        0
      ),
      artistEnteredPreSaves: linkedReleasesAttribution.reduce(
        (sum, r) => sum + Number(r.artistEnteredOutcomes.preSavesEntered || 0),
        0
      ),
      artistEnteredPlaylistAdds: linkedReleasesAttribution.reduce(
        (sum, r) => sum + Number(r.artistEnteredOutcomes.playlistAddsEntered || 0),
        0
      ),
      artistEnteredShares: linkedReleasesAttribution.reduce(
        (sum, r) => sum + Number(r.artistEnteredOutcomes.sharesEntered || 0),
        0
      ),
      releasesWithOutcomesCount: linkedReleasesAttribution.filter((r) => r.artistEnteredOutcomes.hasOutcomes).length,
      attributionBasis:
        linkedReleasesAttribution.length > 0
          ? `Aggregated solely from ${linkedReleasesAttribution.length} release${linkedReleasesAttribution.length === 1 ? "" : "s"} linked to this objective.`
          : "No releases are linked to this objective yet. Link a release here or in Launch Room to attribute its smart-link activity.",
    };

    const goalMilestones = milestones
      .filter((m) => m.goalId === goal.id)
      .map((m) => toCareerMilestoneItem(m, todayStr))
      .sort((a, b) => (a.targetDate || "9999-99-99").localeCompare(b.targetDate || "9999-99-99"));

    const completedMilestones = goalMilestones.filter((m) => m.completed).length;
    const overdueMilestones = goalMilestones.filter((m) => m.isOverdue).length;
    const deadlineDiff = diffDaysFromToday(goal.deadline, todayStr);
    const isOverdue = goal.status !== "achieved" && deadlineDiff !== null && deadlineDiff < 0;

    const linkedContentCount = linkedReleasesAttribution.reduce((sum, r) => sum + r.contentCount, 0);
    const linkedCreativeCount = linkedReleasesAttribution.reduce((sum, r) => sum + r.creativeCount, 0);

    return {
      goal: { ...goal },
      isOverdue,
      linkedRelease: primaryLinkedRecord
        ? {
            id: primaryLinkedRecord.id,
            title: primaryLinkedRecord.title,
            releaseType: primaryLinkedRecord.releaseType,
            releaseDate: primaryLinkedRecord.releaseDate,
            status: primaryLinkedRecord.status,
          }
        : null,
      linkedReleases: linkedReleasesAttribution,
      linkedReleaseIds: linkedReleaseRecords.map((r) => r.id),
      attribution,
      milestones: goalMilestones,
      completedMilestones,
      totalMilestones: goalMilestones.length,
      overdueMilestones,
      linkedContentCount,
      linkedCreativeCount,
    };
  });

  const unassignedMilestones: CareerMapMilestoneItem[] = milestones
    .filter((m) => !m.goalId || !goalById.has(m.goalId))
    .map((m) => toCareerMilestoneItem(m, todayStr))
    .sort((a, b) => (a.targetDate || "9999-99-99").localeCompare(b.targetDate || "9999-99-99"));

  const allMappedMilestones = [
    ...goalViewsDraft.flatMap((g) => g.milestones),
    ...unassignedMilestones,
  ];

  const careerMapSummary = {
    totalGoals: goalViewsDraft.length,
    activeGoals: goalViewsDraft.filter((g) => g.goal.status !== "achieved").length,
    achievedGoals: goalViewsDraft.filter((g) => g.goal.status === "achieved").length,
    overdueGoals: goalViewsDraft.filter((g) => g.isOverdue).length,
    goalsWithoutMilestones: goalViewsDraft.filter(
      (g) => g.goal.status !== "achieved" && g.totalMilestones === 0
    ).length,
    totalMilestones: allMappedMilestones.length,
    completedMilestones: allMappedMilestones.filter((m) => m.completed).length,
    overdueMilestones: allMappedMilestones.filter((m) => m.isOverdue).length,
  };

  // Unassigned activity: releases without goals + workspace/hub-level views & fan opt-ins
  const unassignedReleases = activeReleases.filter((r) => !goalLinkedReleaseIdsSet.has(r.id));
  const unassignedReleaseIds = new Set(unassignedReleases.map((r) => r.id));
  const unassignedPageViews = trackingEvents.filter((e) => {
    if (e.eventType !== "artist_page_view" && e.eventType !== "release_page_view") return false;
    if (e.releaseId && goalLinkedReleaseIdsSet.has(e.releaseId)) return false;
    return true;
  }).length;
  const unassignedSmartLinkClicks = trackingEvents.filter((e) => {
    if (e.eventType !== "smart_link_click") return false;
    if (e.releaseId && goalLinkedReleaseIdsSet.has(e.releaseId)) return false;
    return true;
  }).length;
  const attributedFanIds = new Set(
    subscribedFans
      .filter((f) => f.releaseId && goalLinkedReleaseIdsSet.has(f.releaseId))
      .map((f) => f.id)
  );
  const unassignedFanSignups = Math.max(
    subscribedFans.filter((f) => !attributedFanIds.has(f.id)).length,
    trackingEvents.filter(
      (e) => e.eventType === "fan_signup" && (!e.releaseId || unassignedReleaseIds.has(e.releaseId) || !goalLinkedReleaseIdsSet.has(e.releaseId))
    ).length
  );

  const unassignedActivity = {
    unassignedReleasesCount: unassignedReleases.length,
    unassignedSmartLinksCount: unassignedReleases.reduce((sum, r) => sum + countReleaseSmartLinks(r), 0),
    unassignedPageViews,
    unassignedSmartLinkClicks,
    unassignedFanSignups,
    note: "Activity from releases without a Career Objective, plus Artist Hub visits and direct fan opt-ins, stays separated here rather than forced into a goal conversion.",
  };

  // --- B. Artist Next Actions & Persisted Lifecycle Resolution ---
  const candidateActions = resolveCandidateNextActions({
    ws,
    dna,
    todayStr,
    goals,
    goalViews: goalViewsDraft.map((gv) => ({
      goal: gv.goal,
      totalMilestones: gv.totalMilestones,
      linkedReleaseIds: gv.linkedReleaseIds,
    })),
    allMappedMilestones,
    releaseConnections,
    productionJobs,
    creativeRequests,
    assets,
    contentItems,
    subscribedFans,
    opportunities,
    oppApplications,
    activeReleases,
    incomingCollabs,
    khSessionEpisodes,
  });

  if (typeof db.cleanupStaleGrowthRecommendationStates === "function") {
    db.cleanupStaleGrowthRecommendationStates(
      workspaceId,
      candidateActions.map((c) => c.id)
    );
  }

  const recStates = db.getGrowthRecommendationStates(workspaceId);
  const stateById = new Map(recStates.map((s) => [s.recommendationId, s]));

  const activeNextActions: ArtistNextAction[] = [];
  const snoozedActions: ArtistNextAction[] = [];
  const dismissedActions: ArtistNextAction[] = [];
  const completedActions: ArtistNextAction[] = [];

  for (const candidate of candidateActions) {
    const state = stateById.get(candidate.id);
    if (!state || state.status === "active") {
      activeNextActions.push({
        ...candidate,
        lifecycleStatus: state?.reopenedAt ? "reopened" : "active",
        updatedAt: state?.updatedAt,
      });
      continue;
    }

    if (state.status === "snoozed") {
      if (isActionSnoozeExpired(state.snoozedUntil, todayStr)) {
        // Snooze window expired — reopen consistently into active queue
        const reopened = db.upsertGrowthRecommendationState(
          workspaceId,
          candidate.id,
          "active",
          state.updatedBy,
          { conditionSignature: candidate.conditionSignature }
        );
        activeNextActions.push({
          ...candidate,
          lifecycleStatus: "reopened",
          updatedAt: reopened.updatedAt,
        });
      } else {
        snoozedActions.push({
          ...candidate,
          lifecycleStatus: "snoozed",
          snoozedUntil: state.snoozedUntil,
          updatedAt: state.updatedAt,
        });
      }
      continue;
    }

    if (state.status === "dismissed") {
      // Only automatically resurface if the underlying condition materially changed
      if (
        state.conditionSignature &&
        candidate.conditionSignature &&
        state.conditionSignature !== candidate.conditionSignature
      ) {
        const reopened = db.upsertGrowthRecommendationState(
          workspaceId,
          candidate.id,
          "active",
          state.updatedBy,
          { conditionSignature: candidate.conditionSignature }
        );
        activeNextActions.push({
          ...candidate,
          lifecycleStatus: "reopened",
          updatedAt: reopened.updatedAt,
        });
      } else {
        dismissedActions.push({
          ...candidate,
          lifecycleStatus: "dismissed",
          updatedAt: state.updatedAt,
        });
      }
      continue;
    }

    if (state.status === "completed") {
      // If a milestone action is back in candidates, the underlying milestone was reopened (not completed)
      if (candidate.targetMilestoneId) {
        const reopened = db.upsertGrowthRecommendationState(
          workspaceId,
          candidate.id,
          "active",
          state.updatedBy,
          { conditionSignature: candidate.conditionSignature }
        );
        activeNextActions.push({
          ...candidate,
          lifecycleStatus: "reopened",
          updatedAt: reopened.updatedAt,
        });
      } else {
        completedActions.push({
          ...candidate,
          lifecycleStatus: "completed",
          updatedAt: state.completedAt || state.updatedAt,
        });
      }
    }
  }

  // Also include completed milestone action logs whose underlying milestone is genuinely completed
  const candidateIds = new Set(candidateActions.map((c) => c.id));
  const milestoneById = new Map(milestones.map((m) => [m.id, m]));
  for (const state of recStates) {
    if (state.status !== "completed" || candidateIds.has(state.recommendationId)) continue;
    if (!state.recommendationId.startsWith("na_")) continue;

    if (
      state.recommendationId.startsWith("na_overdue_milestone_") ||
      state.recommendationId.startsWith("na_approaching_milestone_")
    ) {
      const msId = state.recommendationId
        .replace("na_overdue_milestone_", "")
        .replace("na_approaching_milestone_", "");
      const ms = milestoneById.get(msId);
      if (!ms || !ms.completed) continue;
      completedActions.push({
        id: state.recommendationId,
        title: `Completed milestone: "${ms.title}"`,
        reason: `Completed in your Career Map (target was ${ms.targetDate}).`,
        priority: "medium",
        category: "milestone",
        actionLabel: ms.releaseId ? "Open Release Timeline" : "Open Career Map",
        targetSection: ms.releaseId ? "releases" : "home",
        targetSubTab: ms.releaseId ? "timeline" : "journey",
        targetGoalId: ms.goalId,
        targetReleaseId: ms.releaseId,
        targetMilestoneId: ms.id,
        ruleBasis: "Milestone marked completed",
        lifecycleStatus: "completed",
        canComplete: true,
        updatedAt: state.completedAt || state.updatedAt,
      });
    }
  }

  const priorityRank: Record<ArtistNextAction["priority"], number> = {
    urgent: 0,
    high: 1,
    medium: 2,
  };
  activeNextActions.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  // Attach highest-priority active nextAction per Career Objective card
  const goalViews: CareerMapGoalView[] = goalViewsDraft.map((gv) => {
    const linkedSet = new Set(gv.linkedReleaseIds);
    const matchedAction =
      activeNextActions.find(
        (a) =>
          a.targetGoalId === gv.goal.id ||
          (a.targetReleaseId && linkedSet.has(a.targetReleaseId))
      ) || null;
    const { linkedReleaseIds: _omit, ...rest } = gv;
    return {
      ...rest,
      nextAction: matchedAction,
    };
  });

  // --- D. Meaningful Progress (Strictly separated provenance) ---
  const thirtyDaysAgoMs = Date.now() - 30 * 86400000;
  const recentEvents = trackingEvents.filter(
    (e) => new Date(e.createdAt).getTime() >= thirtyDaysAgoMs
  );

  const careerMilestones = allMappedMilestones.filter((m) => !m.releaseId);
  const releasePrepMilestones = allMappedMilestones.filter((m) => Boolean(m.releaseId));
  const readyDeliverables =
    productionJobs.filter((j) => ["DELIVERED", "APPROVED"].includes(String(j.status || "").toUpperCase())).length +
    assets.length;
  const activeCreativeWork = productionJobs.filter((j) =>
    ["SUBMITTED", "TRIAGED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "REVISION_REQUESTED"].includes(
      String(j.status || "").toUpperCase()
    )
  ).length;

  const publishedContent = contentItems.filter((c) => c.status === "published");
  const scheduledContent = contentItems.filter((c) => c.status === "scheduled");
  const loggedContent = contentItems.filter((c) => Boolean(c.performanceLog));

  const releasesWithOutcomes = activeReleases.filter(hasReleaseOutcomesEntered);
  const latestOutcomeRelease = [...releasesWithOutcomes].sort((a, b) =>
    String(b.growthPlan?.updatedAt || b.updatedAt || "").localeCompare(
      String(a.growthPlan?.updatedAt || a.updatedAt || "")
    )
  )[0];

  const progress: ArtistMeaningfulProgress = {
    systemDerived: {
      goalsAchieved: careerMapSummary.achievedGoals,
      goalsActive: careerMapSummary.activeGoals,
      goalsTotal: careerMapSummary.totalGoals,
      careerMilestonesCompleted: careerMilestones.filter((m) => m.completed).length,
      careerMilestonesTotal: careerMilestones.length,
      overdueMilestonesCount: careerMapSummary.overdueMilestones,
      releasePrepMilestonesCompleted: releasePrepMilestones.filter((m) => m.completed).length,
      releasePrepMilestonesTotal: releasePrepMilestones.length,
      creativeDeliverablesReady: readyDeliverables,
      creativeWorkInProgress: activeCreativeWork,
      plannedContentPublished: publishedContent.length,
      plannedContentScheduled: scheduledContent.length,
      plannedContentTotal: contentItems.length,
      releasesRegistered: activeReleases.length,
      releasesWithPublicPage: activeReleases.filter((r) => Boolean(r.publicEnabled)).length,
      directFansConsented: subscribedFans.length,
      measuredPageViews30d: recentEvents.filter(
        (e) => e.eventType === "artist_page_view" || e.eventType === "release_page_view"
      ).length,
      measuredSmartLinkClicks30d: recentEvents.filter(
        (e) => e.eventType === "smart_link_click"
      ).length,
    },
    artistEntered: {
      releasesWithOutcomesLogged: releasesWithOutcomes.length,
      releasesTotal: activeReleases.length,
      contentWithOutcomesLogged: loggedContent.length,
      contentTotal: contentItems.length,
      totalStreamsEntered: activeReleases.reduce(
        (sum, r) => sum + Number(r.growthPlan?.actualReachSummary?.streamsEntered || 0),
        0
      ),
      totalPreSavesEntered: activeReleases.reduce(
        (sum, r) => sum + Number(r.growthPlan?.actualReachSummary?.preSavesEntered || 0),
        0
      ),
      totalPlaylistAddsEntered: activeReleases.reduce(
        (sum, r) => sum + Number(r.growthPlan?.actualReachSummary?.playlistAddsEntered || 0),
        0
      ),
      totalSharesEntered: activeReleases.reduce(
        (sum, r) => sum + Number(r.growthPlan?.actualReachSummary?.sharesEntered || 0),
        0
      ),
      totalPostViewsEntered: loggedContent.reduce(
        (sum, c) => sum + Number(c.performanceLog?.views || 0),
        0
      ),
      totalPostSavesEntered: loggedContent.reduce(
        (sum, c) => sum + Number(c.performanceLog?.saves || 0),
        0
      ),
      latestOutcomeNote: latestOutcomeRelease?.growthPlan?.actualOutcomeNotes,
    },
    verifiedExternal: {
      connectedProvidersCount: 0,
      providers: [
        {
          id: "spotify_for_artists",
          name: "Spotify for Artists",
          status: "Not connected",
          note: "Live stream & listener sync is not connected. Log streams manually in Release Launch Room → Results.",
        },
        {
          id: "apple_music_artists",
          name: "Apple Music for Artists",
          status: "Not connected",
          note: "External play & Shazam feeds are not connected. Record Apple Music totals manually in your release log.",
        },
        {
          id: "social_insights",
          name: "Instagram / TikTok / YouTube Insights",
          status: "Not connected",
          note: "Social platform APIs are not connected. Track post views and saves manually in Content Engine.",
        },
      ],
    },
    unavailable: [
      {
        metric: "Verified DSP Stream Counts & Monthly Listeners",
        reason: "No third-party distributor or streaming analytics provider is connected.",
        alternative: "Use Artist-Entered Release Outcomes in Launch Room → Results and KeedoHub Smart Link clicks.",
      },
      {
        metric: "External Social Reach & Watch-Time Sync",
        reason: "Social network analytics OAuth is not enabled in this workspace.",
        alternative: "Log per-post views, likes, saves, and live URLs inside Content Engine.",
      },
      {
        metric: "Automated Streaming Playlist Tracking",
        reason: "External playlist crawler/sync is not connected.",
        alternative: "Track KeedoHub curator submissions directly and log external playlist adds on your release.",
      },
    ],
  };

  const releaseComparisons: ReleasePerformanceComparisonItem[] = activeReleases
    .slice()
    .sort((a, b) => String(b.releaseDate || b.updatedAt).localeCompare(String(a.releaseDate || a.updatedAt)))
    .map((r) => {
      const conn = releaseConnById.get(r.id);
      const latestSub = distributionSubmissions.find((s) => s.releaseId === r.id);
      const views = conn?.recordedOutcomes.measuredPageViews || 0;
      const clicks = conn?.recordedOutcomes.measuredSmartLinkClicks || 0;
      const signups = conn?.recordedOutcomes.measuredFanSignups || 0;
      return {
        releaseId: r.id,
        title: r.title,
        releaseType: r.releaseType,
        releaseDate: r.releaseDate,
        status: r.status,
        distributionStatus: r.distributionStatus || latestSub?.status || "not_submitted",
        distributorProvider: r.distributionProviderId || latestSub?.providerId || undefined,
        publicEnabled: Boolean(r.publicEnabled),
        publicSlug: r.publicSlug,
        keedohubMeasured: {
          pageViews: views,
          smartLinkClicks: clicks,
          consentedFanSignups: signups,
          clickThroughRatePct: views > 0 ? Math.round((clicks / views) * 1000) / 10 : null,
          fanConversionRatePct: views > 0 ? Math.round((signups / views) * 1000) / 10 : null,
        },
        artistEntered: {
          streams: conn?.recordedOutcomes.streamsEntered,
          preSaves: conn?.recordedOutcomes.preSavesEntered,
          playlistAdds: conn?.recordedOutcomes.playlistAddsEntered,
          shares: conn?.recordedOutcomes.sharesEntered,
          hasOutcomes: Boolean(conn?.recordedOutcomes.hasArtistEnteredOutcomes),
        },
        campaignExecution: {
          publishedContentCount: conn?.connectedContent.published || 0,
          totalContentCount: conn?.connectedContent.total || 0,
          playlistPitchCount: conn?.playlistPitchCount || 0,
        },
      };
    });

  const recentActivity = (db.getActivityLogs ? db.getActivityLogs(workspaceId) : [])
    .slice(0, 10)
    .map((log) => ({
      id: log.id,
      kind: log.entityType || "workspace",
      title: log.details || log.action || "Workspace activity",
      detail: log.actorName || log.userEmail ? `Updated by ${log.actorName || log.userEmail}` : undefined,
      targetSection:
        log.entityType === "release"
          ? "releases"
          : log.entityType === "goal" || log.entityType === "milestone"
          ? "home"
          : "my-work",
      timestamp: log.createdAt,
    }));

  return {
    workspaceId,
    artistName,
    evaluatedAt: new Date().toISOString(),
    careerMap: {
      goals: goalViews,
      unassignedMilestones,
      summary: careerMapSummary,
      unassignedActivity,
    },
    nextActions: activeNextActions.slice(0, 10),
    managedActions: {
      snoozed: snoozedActions,
      dismissed: dismissedActions,
      completed: completedActions.slice(0, 20),
    },
    releaseConnections,
    releaseComparisons,
    recentActivity,
    progress,
  };
}
