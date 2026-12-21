import type {
  ArtistCareerJourney,
  ArtistFeedCategory,
  ArtistFeedItem,
  ArtistFeedResponse,
  CareerJourneyDimension,
  CareerJourneyStageStatus,
} from "../../src/types";
import { validateHttpUrl } from "./artistGrowthEngine";

function toLower(v: unknown): string {
  return String(v || "").trim().toLowerCase();
}

function tokenize(v: unknown): string[] {
  return toLower(v)
    .split(/[^a-z0-9]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

function overlapScore(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setB = new Set(bTokens);
  let hits = 0;
  for (const t of aTokens) {
    if (setB.has(t)) hits++;
  }
  return hits;
}

function deriveStatus(completedCount: number, totalCount: number): CareerJourneyStageStatus {
  if (completedCount >= totalCount && totalCount > 0) return "completed";
  if (completedCount > 0) return "in_progress";
  return "upcoming";
}

export function buildArtistCareerJourney(db: any, workspaceId: string): ArtistCareerJourney | null {
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws || ws.identityType === "brand") return null;

  const dna = db.getArtistDNA(workspaceId) || {};
  const releases = (db.getReleases(workspaceId) || []).filter((r: any) => !r.archived);
  const contentItems = db.getContentItems(workspaceId) || [];
  const fans = (db.getArtistFans(workspaceId) || []).filter((f: any) => f.status !== "unsubscribed");
  const followerCount = db.getArtistFollowCount ? db.getArtistFollowCount(workspaceId) : 0;
  const playlists = db.getPlaylists({ workspaceId }) || [];
  const submissions = db.getPlaylistSubmissions({ artistWorkspaceId: workspaceId }) || [];
  const oppApps = db.getArtistOpportunityApplications(workspaceId) || [];
  const requests = db.getCreativeRequests(workspaceId) || [];
  const jobs = db.getProductionJobs(workspaceId) || [];
  const assets = db.getAssets(workspaceId) || [];
  const generatedDocs = db.getGeneratedDocuments(workspaceId) || [];
  const docRequests = db.getDocumentRequests(workspaceId) || [];
  const activityLogs = db.getActivityLogs(workspaceId) || [];
  const tasks = db.getTasks ? db.getTasks(workspaceId) || [] : [];

  const artistName = dna.stageName || dna.artistName || dna.artistIdentity || ws.name || "Artist";
  const careerStage =
    dna.careerStage || dna.preferences?.careerStage || dna.preferences?.stage || ws.settings?.stage || "Emerging Artist";

  const hasName = Boolean((dna.stageName || dna.artistName || ws.name || "").trim());
  const hasGenre = Boolean((dna.genre || ws.genreOrNiche || "").trim());
  const hasBio = Boolean((dna.bio || dna.story || "").trim().length >= 30);
  const hasVisualDirection = Boolean(
    (dna.visualDirection || dna.creativeDirection?.visualMood || dna.creativeDirection?.directionNotes || "").trim()
  );

  const hasSocialOrStreaming = Boolean(
    Object.values(dna.streamingLinks || {}).some((u: any) => Boolean(String(u || "").trim())) ||
      Object.values(dna.socialLinks || {}).some((u: any) => Boolean(String(u || "").trim())) ||
      (Array.isArray(dna.featuredLinks) && dna.featuredLinks.length > 0)
  );
  const hasPressDocsOrEpk =
    generatedDocs.length > 0 ||
    docRequests.some((d: any) => d.status === "ready" || d.status === "approved") ||
    assets.some((a: any) => /press|epk|bio|one-sheet/i.test(`${a.category || ""} ${a.title || ""}`));
  const hasApprovedAssets = assets.some((a: any) => !a.archived);

  const activeOrUpcomingRelease =
    releases.find((r: any) => r.status !== "archived" && r.status !== "released") || releases[0];
  const hasAnyRelease = releases.length > 0;
  const hasReleaseCover = releases.some((r: any) => Boolean(r.coverUrl || r.coverAssetId));
  const hasReleaseTracks = releases.some(
    (r: any) =>
      (Array.isArray(r.tracks) && r.tracks.length > 0) ||
      Boolean(r.masterAudioAssetId || r.audioAssetId || r.audioUrl)
  );
  const hasGrowthPlan = releases.some((r: any) => Boolean(r.growthPlan));

  const scheduledOrPublishedContent = contentItems.filter(
    (c: any) => c.status === "scheduled" || c.status === "published"
  );
  const trackedPerformance = contentItems.filter(
    (c: any) =>
      c.performanceLog &&
      ((c.performanceLog.views || 0) > 0 ||
        (c.performanceLog.saves || 0) > 0 ||
        (c.performanceLog.clicks || 0) > 0)
  );

  const publicHubEnabled = Boolean(dna.publicEnabled);
  const hasAudienceReach = publicHubEnabled || followerCount > 0 || submissions.length > 0;
  const hasFans = fans.length > 0;
  const hasSupportCta = Boolean(dna.supportCta?.url);

  const collabRequests = db.getCollaborationRequests ? db.getCollaborationRequests(workspaceId) : [];
  const acceptedCollabs = collabRequests.filter((r: any) => r.status === "accepted");
  const publishedSessions = db.getKhSessionEpisodes
    ? db.getKhSessionEpisodes({ workspaceId, onlyPublished: true })
    : [];

  const openCollab = Boolean(dna.openToCollaborations);
  const hasCollabRoles = Array.isArray(dna.collaborationRoles) && dna.collaborationRoles.length > 0;
  const hasPlaylistOrCredit =
    playlists.length > 0 ||
    acceptedCollabs.length > 0 ||
    releases.some((r: any) => (r.credits || []).length > 0);

  const hasShows = Array.isArray(dna.upcomingShows) && dna.upcomingShows.length > 0;
  const hasAnnouncements = Array.isArray(dna.announcements) && dna.announcements.length > 0;

  const hasSavedOrAppliedOpp = oppApps.length > 0;
  const hasStudioCollaboration = requests.length > 0 || jobs.length > 0 || publishedSessions.length > 0;

  const nowMs = Date.now();
  const recentActivityCount = activityLogs.filter((l: any) => {
    const ts = new Date(l.createdAt || 0).getTime();
    return Number.isFinite(ts) && nowMs - ts <= 14 * 86400000;
  }).length;
  const completedTasksCount = tasks.filter((t: any) => t.completed).length;

  const makeDim = (
    order: number,
    id: string,
    title: string,
    categoryLabel: string,
    checks: Array<{ label: string; done: boolean }>,
    evidenceSummary: string,
    whyItMatters: string,
    nextMilestoneLabel: string,
    targetSection: string,
    targetSubTab?: string
  ): CareerJourneyDimension => {
    const completedChecks = checks.filter((c) => c.done).map((c) => c.label);
    const remainingChecks = checks.filter((c) => !c.done).map((c) => c.label);
    const ratio = checks.length > 0 ? Math.round((completedChecks.length / checks.length) * 100) / 100 : 0;
    return {
      id,
      order,
      title,
      categoryLabel,
      status: deriveStatus(completedChecks.length, checks.length),
      completionRatio: ratio,
      evidenceSummary,
      whyItMatters,
      nextMilestoneLabel: remainingChecks[0] || nextMilestoneLabel,
      targetSection,
      targetSubTab,
      completedChecks,
      remainingChecks,
    };
  };

  const dimensions: CareerJourneyDimension[] = [
    makeDim(
      1,
      "artist_identity",
      "Artist Identity & Positioning",
      "Foundation",
      [
        { label: "Stage or artist name configured", done: hasName },
        { label: "Primary genre defined", done: hasGenre },
        { label: "Editorial artist bio (>= 30 chars)", done: hasBio },
        { label: "Visual direction & mood documented", done: hasVisualDirection },
      ],
      hasBio && hasVisualDirection
        ? `${artistName} identity and visual codes are active across Creative Dept.`
        : "Complete your bio and visual codes so studio briefs and artwork align automatically.",
      "Every release brief, press kit, and artwork direction draws directly from your Artist DNA.",
      "Complete Artist DNA profile",
      "profile"
    ),
    makeDim(
      2,
      "professional_readiness",
      "Professional & Press Readiness",
      "Infrastructure",
      [
        { label: "Streaming or social destinations linked", done: hasSocialOrStreaming },
        { label: "EPK, press bio, or professional document prepared", done: hasPressDocsOrEpk },
        { label: "Visual or press asset stored in Library", done: hasApprovedAssets },
      ],
      hasPressDocsOrEpk
        ? `${generatedDocs.length + docRequests.length} document records and ${assets.length} library assets ready.`
        : "Prepare press-ready bios, one-sheets, or media assets for curators and promoters.",
      "Promoters, venues, and sync supervisors evaluate your press readiness before listening twice.",
      "Prepare an EPK or press asset",
      "documents"
    ),
    makeDim(
      3,
      "release_preparation",
      "Release Preparation",
      "Catalog",
      [
        { label: "Release created in catalog", done: hasAnyRelease },
        { label: "Master cover artwork attached", done: hasReleaseCover },
        { label: "Tracklist & metadata registered", done: hasReleaseTracks },
        { label: "Rollout timeline & growth plan active", done: hasGrowthPlan },
      ],
      hasAnyRelease
        ? `${releases.length} release${releases.length === 1 ? "" : "s"} registered${activeOrUpcomingRelease ? ` · Focus: ${activeOrUpcomingRelease.title}` : ""}.`
        : "No releases registered yet — seed your next single, EP, or catalog milestone.",
      "Structured releases connect artwork, rollout tasks, smart links, and playlist pitching in one timeline.",
      "Register release & cover artwork",
      "creative-department",
      "releases"
    ),
    makeDim(
      4,
      "creative_consistency",
      "Creative Consistency",
      "Output",
      [
        { label: "Content items planned or drafted", done: contentItems.length > 0 },
        { label: "Items scheduled or published", done: scheduledOrPublishedContent.length > 0 },
        { label: "Performance outcomes logged", done: trackedPerformance.length > 0 },
      ],
      `${scheduledOrPublishedContent.length} scheduled/published items across ${contentItems.length} total campaign drafts.`,
      "Consistent between-release storytelling keeps listeners engaged without waiting for drop week.",
      "Review promotion & deliverables",
      "creative-department",
      "promotion-deliverables"
    ),
    makeDim(
      5,
      "audience_development",
      "Audience Development",
      "Reach",
      [
        { label: "Public Artist Hub published", done: publicHubEnabled },
        { label: "Track pitched or playlist curated", done: submissions.length > 0 || playlists.length > 0 },
        { label: "Listener followers or discovery presence active", done: hasAudienceReach },
      ],
      publicHubEnabled
        ? `Public Artist Hub live · ${followerCount} KeedoHub follower${followerCount === 1 ? "" : "s"} · ${submissions.length} playlist pitch${submissions.length === 1 ? "" : "es"}.`
        : "Publish your public Artist Hub and link your release distribution pages.",
      "Owned destinations turn casual streams into discoverable, repeatable listener visits.",
      "Configure public Artist Hub",
      "profile"
    ),
    makeDim(
      6,
      "direct_fan_relationships",
      "Direct Fan Relationships",
      "Ownership",
      [
        { label: "First direct fan subscriber captured", done: hasFans },
        { label: "Public Hub fan signup & support CTA configured", done: publicHubEnabled || hasSupportCta },
        { label: "5+ direct fans in owned list", done: fans.length >= 5 },
      ],
      `${fans.length} active fan subscriber${fans.length === 1 ? "" : "s"} captured cleanly with consent.`,
      "Direct email/SMS fan lists insulate your career from algorithm shifts on social apps.",
      "Enable fan capture on your Artist Hub",
      "profile"
    ),
    makeDim(
      7,
      "collaboration_readiness",
      "Collaboration Readiness",
      "Network",
      [
        { label: "Open to collaborations opt-in set", done: openCollab },
        { label: "Collaboration roles or creative note defined", done: hasCollabRoles || Boolean(dna.collaborationNote) },
        { label: "Accepted collaboration, credits, or curated playlist active", done: hasPlaylistOrCredit },
      ],
      acceptedCollabs.length > 0
        ? `${acceptedCollabs.length} active collaboration connection${acceptedCollabs.length === 1 ? "" : "s"}${openCollab ? " · Public directory enabled" : ""}.`
        : openCollab
        ? `Discoverable for ${(dna.collaborationRoles || []).join(", ") || "artist collaborations"}.`
        : "Opt in to collaboration discovery or connect with collaborators in Growth Network.",
      "Clear roles, split readiness, and active connections attract aligned producers and vocalists.",
      "Open Collaborations Directory",
      "creative-department",
      "opportunities"
    ),
    makeDim(
      8,
      "live_performance_community",
      "Live Performance & Community",
      "Stage & Scene",
      [
        { label: "City or territory configured for local visibility", done: Boolean((dna.location || "").trim()) },
        { label: "Upcoming show or community announcement posted", done: hasShows || hasAnnouncements },
      ],
      hasShows
        ? `${dna.upcomingShows.length} upcoming live date${dna.upcomingShows.length === 1 ? "" : "s"} listed.`
        : dna.location
        ? `Territory set to ${dna.location} · Add live dates or scene updates anytime.`
        : "Add your city and upcoming live dates or community announcements.",
      "Local promoters, festival bookers, and hometown fans look for live dates and active city presence.",
      "Add territory & live show dates",
      "profile"
    ),
    makeDim(
      9,
      "industry_opportunities",
      "Industry & Career Opportunities",
      "Access",
      [
        { label: "Artist bio & links ready for applications", done: hasBio && hasSocialOrStreaming },
        { label: "Verified grant, sync, or showcase call tracked", done: hasSavedOrAppliedOpp },
      ],
      `${oppApps.length} opportunity application${oppApps.length === 1 ? "" : "s"} tracked in your pipeline.`,
      "Grants, sync briefs, competitions, and residencies require readiness before deadlines arrive.",
      "Review matched verified opportunities",
      "creative-department",
      "opportunities"
    ),
    makeDim(
      10,
      "sustainable_routine",
      "Sustainable Creative Routine",
      "Cadence",
      [
        { label: "Creative studio request or production active", done: hasStudioCollaboration || hasGrowthPlan },
        { label: "Recent workspace activity or completed tasks", done: recentActivityCount >= 2 || completedTasksCount > 0 },
      ],
      `${recentActivityCount} workspace updates recorded in the last 14 days · ${completedTasksCount} checklist tasks completed.`,
      "Sustainable careers compound through steady weekly habits, not last-minute release sprints.",
      "Review today's command focus",
      "home"
    ),
  ];

  const completedDimensions = dimensions.filter((d) => d.status === "completed").length;
  const inProgressDimensions = dimensions.filter((d) => d.status === "in_progress").length;
  const avgRatio = dimensions.reduce((sum, d) => sum + d.completionRatio, 0) / dimensions.length;
  const overallCompletionPct = Math.round(avgRatio * 100);

  const focusDim =
    dimensions.find((d) => d.status === "in_progress") ||
    dimensions.find((d) => d.status === "upcoming") ||
    dimensions[0];

  return {
    workspaceId,
    artistName,
    careerStage,
    completedDimensions,
    inProgressDimensions,
    totalDimensions: dimensions.length,
    overallCompletionPct,
    currentFocus: {
      dimensionId: focusDim.id,
      title: focusDim.title,
      reason: focusDim.remainingChecks[0] || focusDim.whyItMatters,
      actionLabel: focusDim.nextMilestoneLabel,
      targetSection: focusDim.targetSection,
      targetSubTab: focusDim.targetSubTab,
    },
    honestMethodologyNote:
      "Progress reflects verified actions stored in your KeedoHub workspace — completed profile records, releases, creative deliverables, fan capture, and tracked applications. No artificial scores or stream guarantees.",
    dimensions,
    evaluatedAt: new Date().toISOString(),
  };
}

export function buildPersonalizedArtistFeed(
  db: any,
  workspaceId: string,
  userId: string,
  options?: {
    category?: ArtistFeedCategory | "all";
    includeDismissed?: boolean;
  }
): ArtistFeedResponse | null {
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws || ws.identityType === "brand") return null;

  const dna = db.getArtistDNA(workspaceId) || {};
  const artistName = dna.stageName || dna.artistName || dna.artistIdentity || ws.name || "Artist";
  const genre = dna.genre || ws.genreOrNiche || "";
  const location = dna.location || ws.settings?.location || "";
  const stage = dna.careerStage || dna.preferences?.careerStage || dna.preferences?.stage || ws.settings?.stage || "";
  const interests: string[] = Array.isArray(dna.careerInterests)
    ? dna.careerInterests
    : Array.isArray(ws.settings?.careerInterests)
    ? ws.settings.careerInterests
    : [];

  const artistTokens = tokenize(`${genre} ${dna.subgenre || ""} ${location} ${stage} ${interests.join(" ")}`);
  const genreTokens = tokenize(`${genre} ${dna.subgenre || ""}`);
  const locationTokens = tokenize(location);

  const releases = (db.getReleases(workspaceId) || []).filter((r: any) => !r.archived);
  const activeRelease = releases.find((r: any) => r.status !== "released") || releases[0] || null;
  const contentItems = db.getContentItems(workspaceId) || [];
  const jobs = db.getProductionJobs(workspaceId) || [];
  const assets = (db.getAssets(workspaceId) || []).filter((a: any) => !a.archived);

  const dismissals = db.getGuidanceDismissals(workspaceId, userId) || [];
  const dismissedFeedIds = new Set<string>();
  const nowMs = Date.now();
  for (const d of dismissals) {
    if (!String(d.guidanceId || "").startsWith("feed_")) continue;
    const rawId = String(d.guidanceId).slice(5);
    if (d.action === "dismissed" || d.action === "completed") {
      dismissedFeedIds.add(rawId);
    } else if (d.action === "snoozed" && d.snoozeUntil && new Date(d.snoozeUntil).getTime() > nowMs) {
      dismissedFeedIds.add(rawId);
    }
  }
  const savedSet = new Set<string>(db.getSavedFeedIds ? db.getSavedFeedIds(workspaceId) : []);

  const items: ArtistFeedItem[] = [];

  // 1. Verified Opportunities (strictly exclude expired deadlines)
  const todayStr = new Date().toISOString().slice(0, 10);
  const opportunities = (db.getArtistOpportunities({ publishedOnly: true }) || []).filter((o: any) => {
    if (o.status !== "published" || o.verificationStatus !== "verified") return false;
    const deadlineDay = o.deadline ? String(o.deadline).trim().slice(0, 10) : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(deadlineDay) && deadlineDay < todayStr) return false;
    return true;
  });
  const apps = new Set((db.getArtistOpportunityApplications(workspaceId) || []).map((a: any) => a.opportunityId));

  for (const opp of opportunities.slice(0, 12)) {
    const oppTokens = tokenize(`${(opp.genres || []).join(" ")} ${(opp.tags || []).join(" ")} ${opp.title} ${opp.location || ""}`);
    const gHits = overlapScore(genreTokens, oppTokens);
    const lHits = overlapScore(locationTokens, tokenize(opp.location || ""));
    const iHits = overlapScore(artistTokens, oppTokens);
    const signals: string[] = ["Verified partner call"];
    if (gHits > 0 && genre) signals.push(`Matches ${genre}`);
    if (lHits > 0 && location) signals.push(`Relevant in ${location}`);
    if (opp.deadline) signals.push(`Deadline ${opp.deadline.slice(0, 10)}`);
    if (apps.has(opp.id)) signals.push("In your pipeline");

    const score = 62 + gHits * 12 + lHits * 10 + iHits * 5 + (apps.has(opp.id) ? 4 : 0);
    const itemId = `opp:${opp.id}`;
    items.push({
      id: itemId,
      category: "opportunity",
      categoryLabel: "Opportunity",
      title: opp.title,
      subtitle: `${opp.organizer} · ${opp.opportunityType.replace(/_/g, " ")}`,
      summary: opp.summary || opp.eligibilityNotes || "Verified independent artist opportunity.",
      whyRecommended:
        gHits > 0 && genre
          ? `Matched to your ${genre} sound and career stage.`
          : lHits > 0 && location
          ? `Open to artists active in ${location}.`
          : "Verified career opportunity open for applications.",
      matchSignals: signals.slice(0, 3),
      relevanceScore: Math.min(99, score),
      metaLabel: opp.location || "Open territory",
      deadline: opp.deadline,
      ctaLabel: apps.has(opp.id) ? "Track Application" : "View & Apply",
      targetSection: "creative-department",
      targetSubTab: "opportunities",
      externalUrl: opp.applicationUrl && validateHttpUrl(opp.applicationUrl).ok ? opp.applicationUrl : undefined,
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: opp.updatedAt || opp.createdAt,
    });
  }

  // 2. Open Collaborators (Strict public opt-in only — zero private fields)
  const allWorkspaces = db.getAllWorkspaces ? db.getAllWorkspaces() : [];
  for (const otherWs of allWorkspaces) {
    if (!otherWs || otherWs.id === workspaceId || otherWs.status === "suspended" || otherWs.identityType === "brand") {
      continue;
    }
    const otherDna = db.getArtistDNA(otherWs.id);
    if (!otherDna?.publicEnabled || !otherDna?.openToCollaborations) continue;

    const colName = otherDna.stageName || otherDna.artistName || otherWs.name;
    const colTokens = tokenize(`${otherDna.genre || ""} ${otherDna.subgenre || ""} ${otherDna.location || ""} ${(otherDna.collaborationRoles || []).join(" ")}`);
    const gHits = overlapScore(genreTokens, colTokens);
    const lHits = overlapScore(locationTokens, tokenize(otherDna.location || ""));
    const roles = Array.isArray(otherDna.collaborationRoles) ? otherDna.collaborationRoles : [];
    const signals: string[] = ["Open to collaborate"];
    if (roles.length > 0) signals.push(roles.slice(0, 2).join(" / "));
    if (gHits > 0 && genre) signals.push(`Shared ${genre} territory`);
    if (lHits > 0 && location) signals.push(`Based in ${otherDna.location}`);

    const slug = otherDna.publicSlug || otherWs.slug || otherWs.id;
    const itemId = `collab:${otherWs.id}`;
    items.push({
      id: itemId,
      category: "collaborator",
      categoryLabel: "Collaborator",
      title: colName,
      subtitle: `${otherDna.genre || "Independent"}${otherDna.location ? ` · ${otherDna.location}` : ""}`,
      summary:
        otherDna.collaborationNote ||
        (roles.length > 0
          ? `Available for ${roles.join(", ")}.`
          : "Public KeedoHub artist open for songwriting, features, or production collaborations."),
      whyRecommended:
        gHits > 0
          ? `Shared ${genre || otherDna.genre} direction and public collaboration opt-in.`
          : "Verified KeedoHub artist currently open to collaborating.",
      matchSignals: signals.slice(0, 3),
      relevanceScore: Math.min(96, 56 + gHits * 14 + lHits * 10),
      metaLabel: roles.join(" · ") || "Creator",
      ctaLabel: "View Public Hub",
      internalPath: `/artist/${encodeURIComponent(slug)}`,
      targetSection: "profile",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: otherDna.updatedAt || otherWs.updatedAt || new Date().toISOString(),
    });
  }

  // 3. Curated & Editorial Playlists accepting submissions or editorial discovery
  const publicPlaylists = (db.getPlaylists({ publicOnly: true }) || []).filter(
    (p: any) => p.workspaceId !== workspaceId && (p.acceptingSubmissions || p.playlistKind === "keedohub_editorial")
  );
  for (const pl of publicPlaylists.slice(0, 8)) {
    const plTokens = tokenize(`${(pl.genres || []).join(" ")} ${(pl.moodTags || []).join(" ")} ${pl.title} ${pl.description || ""}`);
    const gHits = overlapScore(genreTokens, plTokens);
    const signals: string[] = [
      pl.playlistKind === "keedohub_editorial" ? "KeedoHub Editorial" : "Verified Playlist",
    ];
    if (pl.acceptingSubmissions) signals.push("Open for pitches");
    if (gHits > 0 && genre) signals.push(`Fits ${genre}`);
    const itemId = `playlist:${pl.id}`;
    items.push({
      id: itemId,
      category: "playlist",
      categoryLabel: "Playlist",
      title: pl.title,
      subtitle: `${pl.curatorName || "KeedoHub Curator"} · ${(pl.genres || []).slice(0, 2).join(", ") || "Curated"}`,
      summary: pl.description || "Editorial playlist curated inside KeedoHub Discovery.",
      whyRecommended:
        gHits > 0 && genre
          ? `Playlist sound aligns with ${genre}${activeRelease ? ` and your release "${activeRelease.title}"` : ""}.`
          : "Open discovery playlist accepting artist pitches.",
      matchSignals: signals.slice(0, 3),
      relevanceScore: Math.min(95, 58 + gHits * 12 + (pl.featured ? 8 : 0)),
      metaLabel: `${(pl.tracks || []).length} tracks`,
      ctaLabel: "Open Opportunities",
      targetSection: "creative-department",
      targetSubTab: "opportunities",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: pl.updatedAt || pl.createdAt,
    });
  }

  // 4. Release & Creative Action Prompts (strictly grounded in real workspace state)
  const reviewPendingJob = jobs.find((j: any) => j.status === "in_review");
  if (reviewPendingJob) {
    const itemId = `prompt:review:${reviewPendingJob.id}`;
    items.push({
      id: itemId,
      category: "release_creative",
      categoryLabel: "Release & Creative",
      title: `Proof ready to review: ${reviewPendingJob.title}`,
      subtitle: "Studio Review Queue",
      summary: "KeedoHub Studio delivered a draft waiting for your approval or revision notes.",
      whyRecommended: "Direct production milestone awaiting your decision to unblock delivery.",
      matchSignals: ["Action needed", "Studio proof"],
      relevanceScore: 98,
      metaLabel: "In Review",
      ctaLabel: "Review Deliverable",
      targetSection: "my-work",
      targetSubTab: "review",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      pinned: true,
      createdAt: reviewPendingJob.updatedAt || reviewPendingJob.createdAt || new Date().toISOString(),
    });
  }

  if (activeRelease) {
    if (!(activeRelease.coverUrl || activeRelease.coverAssetId)) {
      const itemId = `prompt:cover:${activeRelease.id}`;
      items.push({
        id: itemId,
        category: "release_creative",
        categoryLabel: "Release & Creative",
        title: `Develop cover artwork for "${activeRelease.title}"`,
        subtitle: `${activeRelease.releaseType || "Release"} · Visual Identity`,
        summary: "Your release does not have final 3000×3000px cover artwork linked yet.",
        whyRecommended: `Required asset before distribution & rollout packaging for "${activeRelease.title}".`,
        matchSignals: ["Linked to active release", "Cover Artwork"],
        relevanceScore: 92,
        metaLabel: activeRelease.releaseDate ? `Target ${activeRelease.releaseDate.slice(0, 10)}` : "Active Release",
        ctaLabel: "Open Release Artwork",
        targetSection: "creative-department",
        targetSubTab: "releases",
        isSaved: savedSet.has(itemId),
        isDismissed: dismissedFeedIds.has(itemId),
        createdAt: activeRelease.updatedAt || activeRelease.createdAt,
      });
    }
    const scheduledCount = contentItems.filter(
      (c: any) => c.releaseId === activeRelease.id && (c.status === "scheduled" || c.status === "published")
    ).length;
    if (scheduledCount === 0) {
      const itemId = `prompt:campaign:${activeRelease.id}`;
      items.push({
        id: itemId,
        category: "release_creative",
        categoryLabel: "Release & Creative",
        title: `Review promotion deliverables for "${activeRelease.title}"`,
        subtitle: "Promotion & Deliverables",
        summary: "Review studio deliverables, press materials, and rollout promotion linked to your upcoming release.",
        whyRecommended: "No scheduled promotional assets attached to your active release yet.",
        matchSignals: ["Release momentum", "Promotion & Deliverables"],
        relevanceScore: 86,
        metaLabel: "0 scheduled items",
        ctaLabel: "Open Promotion & Deliverables",
        targetSection: "creative-department",
        targetSubTab: "promotion-deliverables",
        isSaved: savedSet.has(itemId),
        isDismissed: dismissedFeedIds.has(itemId),
        createdAt: activeRelease.updatedAt || activeRelease.createdAt,
      });
    }
  } else {
    const itemId = `prompt:seed_release`;
    items.push({
      id: itemId,
      category: "release_creative",
      categoryLabel: "Release & Creative",
      title: "Map your next release or evergreen promo pack",
      subtitle: "Catalog & Creative Dept",
      summary: "Even between releases, registering your next milestone unlocks artwork, promo briefs, and playlist pitching.",
      whyRecommended: "Your workspace does not have an active release registered yet.",
      matchSignals: ["Workspace activation"],
      relevanceScore: 84,
      ctaLabel: "Create Release",
      targetSection: "creative-department",
      targetSubTab: "releases",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: ws.updatedAt || ws.createdAt,
    });
  }

  if (!dna.publicEnabled) {
    const itemId = `prompt:public_hub`;
    items.push({
      id: itemId,
      category: "release_creative",
      categoryLabel: "Release & Creative",
      title: "Publish your official Artist Hub & fan signup page",
      subtitle: "Direct Fan Capture · Owned Links",
      summary: "Give listeners, press, and collaborators one official KeedoHub link with fan signup built in.",
      whyRecommended: "Public Artist Hub is currently private to your workspace.",
      matchSignals: ["Direct-to-fan growth"],
      relevanceScore: 80,
      ctaLabel: "Configure Artist Hub",
      targetSection: "profile",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: ws.updatedAt || ws.createdAt,
    });
  }

  if (assets.length > 0 && contentItems.length === 0) {
    const itemId = `prompt:repurpose_assets`;
    items.push({
      id: itemId,
      category: "release_creative",
      categoryLabel: "Release & Creative",
      title: `Turn ${assets.length} library deliverable${assets.length === 1 ? "" : "s"} into weekly posts`,
      subtitle: "Creative Consistency",
      summary: "You already have approved creative assets in your Library ready for rollout snippets and captions.",
      whyRecommended: "Bridges finished creative assets into audience reach.",
      matchSignals: ["Assets ready"],
      relevanceScore: 76,
      ctaLabel: "Open Promotion & Deliverables",
      targetSection: "creative-department",
      targetSubTab: "promotion-deliverables",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: assets[0]?.createdAt || new Date().toISOString(),
    });
  }

  // 5. Admin Platform Announcements + Published KH/Culture Guides & Resource Drops
  const announcements = (db.getFeedAnnouncements ? db.getFeedAnnouncements() : []).filter(
    (a: any) => a && a.status === "published"
  );
  for (const ann of announcements) {
    const annTokens = tokenize(`${(ann.genres || []).join(" ")} ${(ann.stages || []).join(" ")} ${ann.title} ${ann.summary}`);
    const gHits = overlapScore(genreTokens, annTokens);
    const sHits = overlapScore(tokenize(stage), tokenize((ann.stages || []).join(" ")));
    const itemId = `ann:${ann.id}`;
    const ctaTarget = String(ann.ctaTarget || "").trim();
    const isUrl = /^https?:\/\//i.test(ctaTarget) && validateHttpUrl(ctaTarget).ok;
    const isInternal = ctaTarget.startsWith("/");
    items.push({
      id: itemId,
      category: "guide_update",
      categoryLabel: "Updates & Guides",
      title: ann.title,
      subtitle: `KeedoHub Dispatch · ${ann.category.replace(/_/g, " ")}`,
      summary: ann.summary,
      whyRecommended:
        ann.pinned
          ? "Pinned studio update from KeedoHub."
          : gHits > 0 || sHits > 0
          ? `Tailored to ${genre || "your sound"} & career stage.`
          : "Relevant KeedoHub artist community update.",
      matchSignals: [ann.pinned ? "Pinned update" : "Platform update", ...(ann.genres || []).slice(0, 2)],
      relevanceScore: ann.pinned ? 97 : Math.min(92, 65 + gHits * 10 + sHits * 8),
      ctaLabel: ann.ctaLabel || "Explore",
      externalUrl: isUrl ? ctaTarget : undefined,
      internalPath: isInternal ? ctaTarget : undefined,
      targetSection: !isUrl && !isInternal && ctaTarget ? ctaTarget : "creative-department",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      pinned: Boolean(ann.pinned),
      createdAt: ann.updatedAt || ann.createdAt,
    });
  }

  const blogPosts = (db.getCmsBlogPosts ? db.getCmsBlogPosts(true) : [])
    .filter((p: any) => !p.identityTrack || p.identityTrack === "all" || p.identityTrack === "artist")
    .slice(0, 4);
  for (const post of blogPosts) {
    const postTokens = tokenize(`${post.title} ${(post.tags || []).join(" ")} ${post.excerpt || ""}`);
    const iHits = overlapScore(artistTokens, postTokens);
    const itemId = `article:${post.slug}`;
    items.push({
      id: itemId,
      category: "guide_update",
      categoryLabel: "Updates & Guides",
      title: post.title,
      subtitle: `KH / CULTURE · ${post.readTime || "Editorial"}`,
      summary: post.excerpt || "Artist development and release intelligence dispatch.",
      whyRecommended:
        iHits > 0
          ? "Aligned with your artist goals and current career stage."
          : "Editorial career strategy from KH / CULTURE.",
      matchSignals: ["Editorial guide", ...(post.tags || []).slice(0, 2)],
      relevanceScore: Math.min(88, 60 + iHits * 9),
      ctaLabel: "Read Guide",
      internalPath: `/journal/${encodeURIComponent(post.slug)}`,
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: post.publishedAt || post.updatedAt || post.createdAt,
    });
  }

  const drops = (db.getCultureResourceDrops ? db.getCultureResourceDrops(true) : [])
    .filter((d: any) => !d.identityTrack || d.identityTrack === "all" || d.identityTrack === "artist")
    .slice(0, 3);
  for (const drop of drops) {
    const itemId = `drop:${drop.id}`;
    items.push({
      id: itemId,
      category: "guide_update",
      categoryLabel: "Updates & Guides",
      title: drop.title,
      subtitle: `Resource Drop · ${drop.category || "Toolkit"}`,
      summary: drop.summary || "Practical release and artist career toolkit.",
      whyRecommended: "Practical framework selected for independent artists.",
      matchSignals: ["Resource toolkit"],
      relevanceScore: 74,
      ctaLabel: "View Releases",
      targetSection: "creative-department",
      targetSubTab: "releases",
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: drop.updatedAt || drop.createdAt,
    });
  }

  // 6. Published KH Sessions Episodes (never drafts or archived episodes)
  const khEpisodes = (db.getKhSessionEpisodes ? db.getKhSessionEpisodes({ onlyPublished: true }) : []).slice(0, 5);
  for (const ep of khEpisodes) {
    const itemId = `session:${ep.id}`;
    items.push({
      id: itemId,
      category: "guide_update",
      categoryLabel: "KH Sessions",
      title: ep.title,
      subtitle: `KH Sessions${ep.episodeNumber ? ` · Ep. ${ep.episodeNumber}` : ""} · ${ep.artistName}`,
      summary: ep.description || `Animated artist conversation with ${ep.artistName}.`,
      whyRecommended:
        ep.workspaceId === workspaceId
          ? "Your published KH Sessions feature is live on KH / CULTURE."
          : "Published KH Sessions interview offering real behind-the-release perspective.",
      matchSignals: [
        "KH Sessions",
        ep.workspaceId === workspaceId ? "Your Episode" : ep.artistName,
        ep.durationLabel || "Interview",
      ].filter(Boolean) as string[],
      relevanceScore: ep.featured ? 90 : 81,
      ctaLabel: "Watch Episode",
      internalPath: `/sessions/${encodeURIComponent(ep.slug)}`,
      isSaved: savedSet.has(itemId),
      isDismissed: dismissedFeedIds.has(itemId),
      createdAt: ep.publishedAt || ep.updatedAt || ep.createdAt,
    });
  }

  // Deduplicate items cleanly by ID before computing visibility and counts
  const dedupedItems = Array.from(new Map(items.map((item) => [item.id, item])).values());

  // Filter visibility & sort cleanly (pinned -> saved/score -> recency)
  const visibleItems = dedupedItems.filter((item) => options?.includeDismissed || !item.isDismissed);

  const categoryCounts: Record<"all" | ArtistFeedCategory, number> = {
    all: visibleItems.length,
    opportunity: 0,
    collaborator: 0,
    playlist: 0,
    release_creative: 0,
    guide_update: 0,
  };
  for (const it of visibleItems) {
    categoryCounts[it.category] = (categoryCounts[it.category] || 0) + 1;
  }

  const categoryFilter = options?.category && options.category !== "all" ? options.category : null;
  const filtered = categoryFilter
    ? visibleItems.filter((it) => it.category === categoryFilter)
    : visibleItems;

  filtered.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  return {
    workspaceId,
    matchingProfile: {
      artistName,
      genre,
      location,
      stage,
      interests,
      hasActiveRelease: Boolean(activeRelease),
    },
    items: filtered.slice(0, 30),
    savedCount: visibleItems.filter((it) => it.isSaved).length,
    dismissedCount: dedupedItems.filter((it) => it.isDismissed).length,
    categoryCounts,
    evaluatedAt: new Date().toISOString(),
  };
}

export function evaluateAndEmitReturnNudges(
  db: any,
  workspaceId: string,
  userId: string
): { createdCount: number; suppressedReason?: string; notifications: any[] } {
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws || ws.identityType === "brand") {
    return { createdCount: 0, suppressedReason: "unsupported_workspace", notifications: [] };
  }

  const prefs = db.getWorkspaceNotificationPreferences(workspaceId);
  if (prefs.quietMode) {
    return { createdCount: 0, suppressedReason: "quiet_mode_enabled", notifications: [] };
  }
  if (prefs.digestFrequency === "off") {
    return { createdCount: 0, suppressedReason: "digest_off", notifications: [] };
  }

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const existingNotifs = db.getNotifications(workspaceId, userId, { limit: 120 }) || [];
  const emitted: any[] = [];

  const alreadyHasFingerprint = (fp: string) =>
    existingNotifs.some((n: any) => n.fingerprint === fp && !n.resolved);

  const releases = (db.getReleases(workspaceId) || []).filter((r: any) => !r.archived);
  const activeRelease = releases.find((r: any) => r.status !== "released");
  if (activeRelease && prefs.releaseAlerts !== false) {
    if (activeRelease.releaseDate) {
      const daysUntil = Math.ceil((new Date(activeRelease.releaseDate).getTime() - now.getTime()) / 86400000);
      if (daysUntil >= 0 && daysUntil <= 14) {
        const fp = `return_release_window_${activeRelease.id}_${dateStamp}`;
        if (!alreadyHasFingerprint(fp)) {
          const hasReleaseCover = Boolean(activeRelease.coverUrl || activeRelease.coverAssetId);
          const n = db.emitOperationalNotification(workspaceId, {
            eventType: "releaseAlerts",
            fingerprint: fp,
            title: `Release window: "${activeRelease.title}" in ${daysUntil === 0 ? "today" : `${daysUntil}d`}`,
            message: hasReleaseCover
              ? "Confirm your release checklist, smart links, and launch day promo assets."
              : "Cover artwork is still missing before release day — develop it in Creative Dept.",
            category: "release",
            severity: daysUntil <= 3 ? "high" : "medium",
            type: "info",
            actionTab: "creative-department",
            actionLabel: hasReleaseCover ? "Open Releases" : "Create Cover Artwork",
            entityType: "release",
            entityId: activeRelease.id,
            entityTitle: activeRelease.title,
            userId,
          });
          if (n) emitted.push(n);
        }
      }
    }
  }

  // Matched new verified opportunities (respects opportunityAlerts)
  if (prefs.opportunityAlerts !== false) {
    const feed = buildPersonalizedArtistFeed(db, workspaceId, userId, { category: "opportunity" });
    const topOpp = feed?.items.find((it) => !it.isDismissed && it.relevanceScore >= 70);
    if (topOpp) {
      const oppRawId = topOpp.id.replace(/^opp:/, "");
      const fp = `return_opportunity_${oppRawId}`;
      if (!alreadyHasFingerprint(fp)) {
        const n = db.emitOperationalNotification(workspaceId, {
          eventType: "opportunityAlerts",
          fingerprint: fp,
          title: `Matched opportunity: ${topOpp.title}`,
          message: `${topOpp.whyRecommended}${topOpp.deadline ? ` Deadline: ${topOpp.deadline.slice(0, 10)}.` : ""}`,
          category: "opportunity",
          severity: "low",
          type: "info",
          actionTab: "creative-department",
          actionLabel: "View Opportunities",
          entityType: "opportunity",
          entityId: oppRawId,
          entityTitle: topOpp.title,
          userId,
        });
        if (n) emitted.push(n);
      }
    }

    // Tracked opportunity approaching deadline (within 5 days)
    const oppApps = db.getArtistOpportunityApplications ? db.getArtistOpportunityApplications(workspaceId) : [];
    const opps = db.getArtistOpportunities ? db.getArtistOpportunities({ publishedOnly: true }) : [];
    const oppMap = new Map<string, any>(opps.map((o: any) => [o.id, o]));
    for (const app of oppApps) {
      if (app.status !== "saved" && app.status !== "applied") continue;
      const opp = oppMap.get(app.opportunityId);
      if (!opp || !opp.deadline) continue;
      const daysToDeadline = Math.ceil((new Date(opp.deadline).getTime() - now.getTime()) / 86400000);
      if (daysToDeadline >= 0 && daysToDeadline <= 5) {
        const fp = `return_opp_deadline_${opp.id}_${dateStamp}`;
        if (!alreadyHasFingerprint(fp)) {
          const n = db.emitOperationalNotification(workspaceId, {
            eventType: "opportunityAlerts",
            fingerprint: fp,
            title: `Opportunity deadline in ${daysToDeadline === 0 ? "today" : `${daysToDeadline}d`}: ${opp.title}`,
            message: `${opp.organizer} closes on ${String(opp.deadline).slice(0, 10)}. Review your saved submission or follow-up notes.`,
            category: "opportunity",
            severity: daysToDeadline <= 2 ? "high" : "medium",
            type: "info",
            actionTab: "creative-department",
            actionLabel: "Open Opportunities",
            entityType: "opportunity",
            entityId: opp.id,
            entityTitle: opp.title,
            userId,
          });
          if (n) emitted.push(n);
          break;
        }
      }
    }
  }

  // Career Journey return check-in when dormant >= 7 days (respects careerJourneyAlerts & lifecycleUpdates)
  const lifecycle = db.getLifecycleState(workspaceId);
  const lastActiveIso = lifecycle?.lastMemberActivityAt || ws.updatedAt;
  const dormantDays = lastActiveIso
    ? Math.floor((now.getTime() - new Date(lastActiveIso).getTime()) / 86400000)
    : 0;

  if (dormantDays >= 7 && prefs.careerJourneyAlerts !== false && prefs.lifecycleUpdates !== false) {
    const journey = buildArtistCareerJourney(db, workspaceId);
    if (journey) {
      const fp = `return_journey_focus_${journey.currentFocus.dimensionId}_${dateStamp.slice(0, 7)}`;
      if (!alreadyHasFingerprint(fp)) {
        const n = db.emitOperationalNotification(workspaceId, {
          eventType: "careerJourneyAlerts",
          fingerprint: fp,
          title: `Continue your career journey: ${journey.currentFocus.title}`,
          message: `You have ${journey.completedDimensions}/${journey.totalDimensions} artist pillars complete. Next step: ${journey.currentFocus.actionLabel}.`,
          category: "lifecycle",
          severity: "low",
          type: "info",
          actionTab: journey.currentFocus.targetSection || "home",
          actionLabel: "Open Command Center",
          entityType: "career_journey",
          entityId: journey.currentFocus.dimensionId,
          entityTitle: journey.currentFocus.title,
          userId,
        });
        if (n) emitted.push(n);
      }
    }
  }

  return {
    createdCount: emitted.length,
    notifications: emitted,
  };
}
