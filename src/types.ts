export type ActiveTab =
  | 'overview'
  | 'command-center'
  | 'artist-os'
  | 'brand-os'
  | 'workspace-hub'
  | 'project-console'
  | 'resource-vault'
  | 'admin'
  | 'requests'
  | 'membership'
  | 'profile'
  | 'production-center'
  | 'studio'
  | 'about'
  | 'vision'
  | 'story'
  | 'contact'
  | 'faq'
  | 'help'
  | 'docs'
  | 'resources'
  | 'privacy'
  | 'terms'
  | 'security'
  | 'forum'
  | 'trending'
  | 'journal'
  | 'portfolio'
  | 'for-artists'
  | 'for-businesses'
  | 'how-it-works'
  | 'integrations'
  | 'public-artist'
  | 'public-release'
  | 'public-brand'
  | 'removed';

export type IdentityType = 'artist' | 'brand';

export interface OnboardingPayload {
  workspaceId?: string;
  identityType: IdentityType;
  name: string;
  genreOrNiche?: string;
  stage?: string;
  primaryGoal?: string;
  targetAudience?: string;
  positioning?: string;
  platforms?: string[];
  upcomingRelease?: {
    title?: string;
    releaseDate?: string;
    format?: string;
  };
  currentProject?: {
    title?: string;
    description?: string;
    targetDate?: string;
  };
  mainOffer?: string;
  saveAsMemory?: boolean;
  rawDescription?: string;
  location?: string;
  careerInterests?: string[];
  enablePublicHub?: boolean;
  idempotencyKey?: string;
}

export interface OnboardingInitializationResult {
  message: string;
  workspace: Workspace;
  initializedEntities: {
    releases: number;
    campaigns: number;
    projects: number;
    pillars: number;
    memories: number;
  };
}

export interface OnboardingAIInterpretation {
  interpreted: {
    identityType: IdentityType;
    suggestedGenreOrNiche: string;
    suggestedGoal: string;
    suggestedMilestone: {
      title?: string;
      format?: string;
      targetDate?: string;
      goal?: string;
      description?: string;
    };
    suggestedPlatforms: string[];
    reasoning: string;
  };
}

export interface ActivationChecklistItem {
  id: string;
  label: string;
  description: string;
  completed: boolean;
  actionTab: ActiveTab;
  actionLabel: string;
  category: 'core' | 'launch' | 'content' | 'assets' | 'intelligence';
}

export type ProjectStatus = 'planning' | 'in-progress' | 'review' | 'completed';
export type ProjectPriority = 'low' | 'medium' | 'high' | 'urgent';
export type AssetCategory = 'cover' | 'audio' | 'image' | 'video' | 'document' | 'epk' | 'brand' | 'artwork' | 'motion' | 'working' | 'dsp' | 'social' | 'print' | 'merch' | 'copy' | 'web' | 'other';
export type ReleaseStatus = 
  | 'draft' 
  | 'planning' 
  | 'cover_in_progress'
  | 'cover_approved'
  | 'preparing' 
  | 'ready' 
  | 'in_production'
  | 'in-production'
  | 'rollout_active'
  | 'scheduled'
  | 'postponed'
  | 'cancelled'
  | 'launching' 
  | 'released' 
  | 'post-release'
  | 'archived'
  | 'in-progress'
  | 'in_progress'
  | 'ready-to-distribute';

export type ReleaseStage = 'Planning' | 'Preparing' | 'Ready' | 'Launching' | 'Released' | 'Post-Release';

export interface ReadinessRequirement {
  id: string;
  label: string;
  description: string;
  weight: number;
  completed: boolean;
  category: 'artwork' | 'audio' | 'dsp-pitch' | 'presave' | 'lyrics' | 'splits' | 'epk' | 'content' | 'metadata';
  actionTab: ActiveTab;
  actionLabel: string;
  detail?: string;
}

export interface ReleaseReadinessSummary {
  score: number;
  stage: ReleaseStage;
  stageColor: string;
  requirements: ReadinessRequirement[];
  completedCount: number;
  totalCount: number;
  completedPillars?: number;
  totalPillars?: number;
  missingItems: {
    id: string;
    label: string;
    actionTab: ActiveTab;
    actionLabel: string;
    reason: string;
    priority: 'critical' | 'high' | 'medium';
  }[];
  daysUntilRelease: number | null;
  formattedDays: string;
}

/**
 * @deprecated Campaign functionality has been replaced by Projects.
 * Kept for legacy data compatibility only. Do not use in new code.
 */
export interface CampaignRequirement {
  id: string;
  label: string;
  description: string;
  weight: number;
  completed: boolean;
  category: 'brand-core' | 'product' | 'creative-direction' | 'hero-asset' | 'content-pipeline' | 'sprint-tasks' | 'approvals';
  actionTab: ActiveTab;
  actionLabel: string;
  detail?: string;
}

/**
 * @deprecated Campaign functionality has been replaced by Projects.
 * Kept for legacy data compatibility only. Do not use in new code.
 */
export interface CampaignReadinessSummary {
  score: number;
  stage: 'Planning' | 'Preparing' | 'Ready' | 'Launching' | 'Active' | 'Completed';
  stageColor: string;
  requirements: CampaignRequirement[];
  completedCount: number;
  totalCount: number;
  missingItems: {
    id: string;
    label: string;
    actionTab: ActiveTab;
    actionLabel: string;
    reason: string;
    priority: 'critical' | 'high' | 'medium';
  }[];
  daysUntilLaunch: number | null;
  formattedDays: string;
}
export type ContentStatus = 
  | 'idea' 
  | 'draft' 
  | 'drafted' 
  | 'review' 
  | 'approved' 
  | 'ready' 
  | 'scheduled' 
  | 'published' 
  | 'archived';

export type ContentPlatform = 
  | 'instagram' 
  | 'tiktok' 
  | 'youtube' 
  | 'facebook' 
  | 'twitter' 
  | 'x' 
  | 'linkedin' 
  | 'threads' 
  | 'spotify' 
  | 'website' 
  | 'blog' 
  | 'other';

export interface ContentPillar {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  color: string;
  icon?: string;
  targetRatio?: number; // e.g. 25 (%)
  createdAt?: string;
}

export interface ContentQualityIssue {
  id: string;
  contentId: string;
  type: 'missing_hook' | 'missing_cta' | 'missing_asset' | 'missing_objective' | 'platform_mismatch' | 'missing_relationship';
  severity: 'warning' | 'suggestion';
  message: string;
  fixHint: string;
}

export interface ContentGapRecommendation {
  id: string;
  type: 'release_content' | 'campaign_content' | 'unused_asset' | 'calendar_gap' | 'milestone_coverage' | 'quality_alert';
  title: string;
  entityType?: 'release' | 'campaign' | 'asset' | 'milestone' | 'product';
  entityId?: string;
  entityTitle?: string;
  whatIsMissing: string;
  whyItMatters: string;
  whatToDoNext: string;
  priority: 'critical' | 'high' | 'medium';
  suggestedPlatform?: ContentPlatform;
  suggestedContentType?: string;
  suggestedPillar?: string;
  suggestedDate?: string;
  suggestedAssetId?: string;
  suggestedHook?: string;
  suggestedConcept?: string;
  suggestedCta?: string;
}

export interface ContentItem {
  id: string;
  workspaceId: string;
  releaseId?: string;
  releaseTitle?: string;
  campaignId?: string;
  campaignTitle?: string;
  projectId?: string;
  productId?: string;
  productName?: string;
  contentPillar?: string;
  title: string;
  concept: string;
  hook?: string;
  captionHook: string; // backwards compatibility
  copy?: string; // full post copy / body text
  caption?: string;
  content?: string;
  format?: string;
  audioReference?: string;
  callToAction?: string;
  contentType: string;
  platform: ContentPlatform;
  status: ContentStatus;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  scheduledDate?: string;
  scheduledTime?: string;
  cta?: string;
  notes?: string;
  soundSnippet?: string;
  assetId?: string;
  assetIds?: string[];
  attachedAssets?: Asset[];
  publicationUrl?: string;
  platformFormat?: string;
  publishedAt?: string;
  performanceLog?: {
    views?: number;
    likes?: number;
    saves?: number;
    clicks?: number;
    shares?: number;
    comments?: number;
    notes?: string;
    entrySource: 'artist_entered';
    loggedAt: string;
  };
  aiMetadata?: {
    generatedByBrain?: boolean;
    promptUsed?: string;
    stage?: 'pre-release' | 'launch' | 'post-release' | 'sprint' | 'evergreen';
    suggestedReason?: string;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  name?: string;
  avatarUrl: string;
  defaultWorkspaceId?: string;
  systemRole?: SystemAdminRole;
  status?: 'active' | 'suspended';
  suspendedReason?: string;
  lastLoginAt?: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  createdAt?: string;
  isDemo?: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  identityType: IdentityType;
  avatarUrl: string;
  bio?: string;
  genreOrNiche?: string;
  website?: string;
  positioning?: string;
  targetAudience?: string;
  role?: MemberRole;
  status?: 'active' | 'archived' | 'suspended';
  suspendedReason?: string;
  settings?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in-progress' | 'in_progress' | 'pending' | 'review' | 'approved' | 'completed' | 'blocked' | 'cancelled';
export type WorkflowState = 'pending' | 'in_progress' | 'review' | 'approved' | 'completed';
export type NotificationCategory =
  | 'radar'
  | 'task'
  | 'approval'
  | 'studio'
  | 'release'
  | 'campaign'
  | 'deadline'
  | 'system'
  | 'content'
  | 'project'
  | 'workflow'
  | 'collaboration'
  | 'documents'
  | 'support'
  | 'billing'
  | 'security'
  | 'brand'
  | 'production';
export type NotificationSeverity = 'critical' | 'high' | 'warning' | 'info' | 'success' | 'request';

export interface TaskItem {
  id: string;
  workspaceId?: string;
  projectId?: string;
  projectTitle?: string;
  releaseId?: string;
  campaignId?: string;
  studioId?: string;
  entityType?: 'release' | 'campaign' | 'project' | 'content' | 'studio' | 'radar' | 'asset' | 'custom';
  entityId?: string;
  entityTitle?: string;
  actionTab?: ActiveTab | string;
  actionLabel?: string;
  text: string;
  title?: string;
  description?: string;
  completed: boolean;
  priority?: TaskPriority;
  status?: TaskStatus;
  category?: string;
  assignedTo?: string;
  assignedAvatar?: string;
  assignedRole?: string;
  deadline?: string;
  dueDate?: string;
  reminderDate?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string;
  resolvedNotificationIds?: string[];
}

export interface Milestone {
  id: string;
  workspaceId: string;
  projectId?: string;
  projectTitle?: string;
  releaseId?: string;
  goalId?: string;
  title: string;
  targetDate: string;
  status: 'pending' | 'in-progress' | 'achieved' | 'postponed' | 'cancelled';
  deliverables?: string[];
  notes?: string;
  completed: boolean;
  momentCategory?: string;
  recurrence?: string;
  linkedProductId?: string;
  previousTargetDate?: string;
  postponedReason?: string;
  rescheduledAt?: string;
  cancelledAt?: string;
  createdAt?: string;
}

export interface Folder {
  id: string;
  workspaceId: string;
  name: string;
  color?: string;
  icon?: string;
  category?: AssetCategory;
  assetCount?: number;
  createdAt: string;
}

export interface AttentionItem {
  id: string;
  title: string;
  description: string;
  level: 'critical' | 'warning' | 'info';
  category: 'release' | 'task' | 'artwork' | 'campaign' | 'legal';
  actionLabel: string;
  actionTab: ActiveTab;
  entityId?: string;
  severity?: 'critical' | 'warning' | 'info';
  type?: string;
  message?: string;
}

export interface CreativeRecommendation {
  id: string;
  title: string;
  insight: string;
  benefit: string;
  actionLabel: string;
  actionTab: ActiveTab;
  tags: string[];
  recommendation?: string;
  suggestedWorkstation?: ActiveTab;
  impact?: string;
  category?: string;
}

export interface GlobalSearchResult {
  id: string;
  title: string;
  subtitle: string;
  type: 'project' | 'asset' | 'release' | 'campaign' | 'content' | 'task' | 'folder';
  tab: ActiveTab;
  meta?: string;
}

export interface Project {
  id: string;
  workspaceId: string;
  releaseId?: string;
  /** @deprecated legacy link — projects no longer belong to campaigns. */
  campaignId?: string;
  /** Set when this project was migrated from a legacy campaign. */
  migratedFromCampaignId?: string;
  /** Logical sections inside the project (Step 4). Defaults per identity via defaultProjectSections(). */
  sections?: string[];
  title: string;
  name?: string;
  description: string;
  category: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  budget: number;
  currency: string;
  deadline: string;
  clientName?: string;
  tags: string[];
  tasks: TaskItem[];
  milestones?: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export interface Asset {
  id: string;
  workspaceId: string;
  projectId?: string;
  releaseId?: string;
  campaignId?: string;
  folderId?: string;
  folderName?: string;
  name: string;
  title?: string;
  type?: string;
  status?: string;
  category: AssetCategory;
  url: string;
  size: number;
  mimeType: string;
  dimensions?: string;
  tags: string[];
  metadata?: Record<string, any>;
  assetKind?: "cover" | "master_audio" | "visual" | "document" | "deliverable" | "other";
  visibility?: "workspace_private" | "workspace_shared" | "public_share";
  isMasterAudio?: boolean;
  archived?: boolean;
  fileExtension?: string;
  sha256?: string;
  createdAt: string;
}

export interface ReleaseTrack {
  id: string;
  trackNumber: number;
  title: string;
  assetId?: string;
  audioAssetId?: string;
  fileName: string;
  mimeType: string;
  format: string;
  sizeBytes: number;
  sha256?: string;
  uploadedAt: string;
  durationSec?: number;
  isrc?: string;
  explicitContent?: 'clean' | 'explicit' | 'unknown';
  notes?: string;
}

export interface ReleaseCoverMetadata {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  aspectRatio: string;
  warnings?: string[];
  sha256?: string;
  uploadedAt: string;
}

export interface ReleaseSmartLinks {
  spotify?: string;
  appleMusic?: string;
  youtubeMusic?: string;
  audiomack?: string;
  boomplay?: string;
  deezer?: string;
  tidal?: string;
  youtube?: string;
  presave?: string;
  custom?: string;
}

export interface ReleaseDspLinks {
  spotify?: string;
  appleMusic?: string;
  youtube?: string;
  audiomack?: string;
  boomplay?: string;
  deezer?: string;
  tidal?: string;
  distributorUrl?: string;
}

export interface PlaylistPitchItem {
  id: string;
  targetPlaylist: string;
  curatorOrChannel?: string;
  pitchAngle: string;
  status: 'planned' | 'pitched' | 'added' | 'declined';
  notes?: string;
  updatedAt?: string;
}

export interface CollaboratorCreditItem {
  id: string;
  name: string;
  role: string;
  handle?: string;
  shareStatus: 'pending' | 'ready' | 'shared';
  platform?: string;
}

export interface ReleaseAudioHookAngle {
  hookTimestamp?: string;
  hookDurationSec?: number;
  hookLine?: string;
  campaignAngle?: string;
  beatNotes?: string;
}

export type ReleaseDestinationPlatform = 'spotify' | 'appleMusic' | 'youtubeMusic';

export type ReleaseDestinationIntelligenceStatus =
  | 'supplied'
  | 'resolved'
  | 'verified'
  | 'unavailable'
  | 'mismatch'
  | 'needs_review';

export type ReleaseLinkRole =
  | 'distributor'
  | 'streaming_destination'
  | 'release_discovery'
  | 'campaign_listening_link';

export interface ReleaseDestinationEntry {
  url: string;
  source: 'artist_supplied' | 'provider_verified';
  verificationStatus: 'unverified' | 'verified' | 'mismatch';
  intelligenceStatus?: ReleaseDestinationIntelligenceStatus;
  linkRole?: ReleaseLinkRole;
  confidenceScore?: number;
  externalId?: string;
  titleMatched?: string;
  artistMatched?: string;
  mismatchReason?: string;
  releaseDateDiscovered?: string;
  isrcDiscovered?: string;
  upcDiscovered?: string;
  trackCountDiscovered?: number;
  artworkUrlDiscovered?: string;
  checkedVia?: string;
  lastCheckedAt?: string;
}

export interface ReleaseVisualDirectionOverride {
  visualMood?: string;
  preferredImagery?: string;
  typographyCharacter?: string;
  directionNotes?: string;
}

export interface ReleaseBlueprintDocument {
  summary: string;
  positioning: string;
  targetAudience: string;
  hooks: string[];
  stageFocus: {
    foundation: string;
    pre_release: string;
    release_day: string;
    post_release: string;
  };
  recommendedNextAction: string;
  honestDisclosure: string;
  updatedAt: string;
  source: "artist_edited" | "release_grounded";
}

export interface Release {
  id: string;
  workspaceId: string;
  projectId?: string;
  campaignId?: string;
  title: string;
  artistName: string;
  genre: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  subgenres?: string[];
  releaseType: string;
  releaseDate: string;
  status: ReleaseStatus;
  stage?: ReleaseStage;
  coverAssetId?: string;
  coverUrl?: string;
  coverStatus?: CoverMilestoneStatus;
  coverMetadata?: ReleaseCoverMetadata;
  audioAssetId?: string;
  audioUrl?: string;
  masterAudioAssetId?: string;
  masterAudioName?: string;
  masterAudioMimeType?: string;
  masterAudioFormat?: string;
  masterAudioSizeBytes?: number;
  masterAudioSha256?: string;
  masterAudioUploadedAt?: string;
  tracks?: ReleaseTrack[];
  upc?: string;
  isrc?: string;
  explicitContent?: 'clean' | 'explicit' | 'unknown';
  primaryLanguage?: string;
  identifierMetadata?: {
    upcSource?: 'artist_supplied' | 'distributor_assigned' | 'verified';
    upcConfirmed?: boolean;
    isrcSource?: 'artist_supplied' | 'distributor_assigned' | 'verified';
    isrcConfirmed?: boolean;
    tracks?: Record<
      string,
      {
        isrcSource?: 'artist_supplied' | 'distributor_assigned' | 'verified';
        isrcConfirmed?: boolean;
      }
    >;
  };
  narrative?: string;
  notes?: string;
  platforms?: string[];
  type?: string;
  marketingBudget?: number;
  currency?: string;
  phases: RolloutPhase[];
  checklist: { id: string; task: string; category: string; deadline: string; completed: boolean }[];
  presaveSlug?: string;
  presaveData?: Partial<PresavePageData>;
  smartLinks?: ReleaseSmartLinks;
  destinationMetadata?: Partial<Record<ReleaseDestinationPlatform, ReleaseDestinationEntry>>;
  publicEnabled?: boolean;
  publicSlug?: string;
  visualDirectionOverride?: ReleaseVisualDirectionOverride;
  releaseBlueprint?: ReleaseBlueprintDocument;
  studioProduction?: {
    serviceRequest: string;
    briefSummary: string;
    targetDeliverables: string[];
    status: string;
  };
  lyrics?: {
    fullText?: string;
    lines?: LyricLine[];
    bpm?: number;
    synced?: boolean;
    writers?: string[];
    producers?: string[];
  };
  splits?: {
    splitsList?: CollaboratorSplit[];
    isExecuted?: boolean;
    executedDate?: string;
    totalMaster?: number;
    totalPublishing?: number;
    disputed?: boolean;
    masterDisputed?: boolean;
    publishingDisputed?: boolean;
  };
  epkData?: Partial<EPKData>;
  masterAudioDetails?: {
    sampleRate?: string;
    bitDepth?: string;
    integratedLufs?: number;
    truePeakDbfs?: number;
    truePeakDbtp?: number;
    dynamicRangeDr?: number;
    stereoWidthPct?: number;
    targetDsp?: string;
    format?: string;
    validated?: boolean;
  };
  featuredArtists?: string[];
  producer?: string;
  songwriter?: string;
  songStory?: string;
  goals?: string;
  targetPlatforms?: string[];
  streamingLink?: string;
  preSaveLink?: string;
  distributionStatus?: 'not_started' | 'not_submitted' | 'pending_delivery' | 'submitted' | 'processing' | 'accepted' | 'scheduled' | 'live' | 'rejected' | 'failed' | 'delayed';
  distributionPath?: 'independent' | 'keedohub_assisted';
  distributionNotes?: string;
  distributionRequestId?: string;
  distributionReadinessStage?: 'missing_info' | 'validation_error' | 'ready_for_distribution' | 'submitted' | 'accepted' | 'rejected' | 'scheduled' | 'live' | 'failed';
  distributionProviderId?: string;
  distributionExternalId?: string;
  distributionSubmittedAt?: string;
  distributionScheduledFor?: string;
  distributionLastError?: string;
  pressKitConfig?: ReleasePressKitConfig;
  preSaveUrl?: string;
  smartLinkUrl?: string;
  dspLinks?: ReleaseDspLinks;
  distributionVerifiedAt?: string;
  distributionVerifiedBy?: string;
  playlistPitches?: PlaylistPitchItem[];
  collaboratorCredits?: CollaboratorCreditItem[];
  audioHookAngle?: ReleaseAudioHookAngle;
  referenceImages?: string[];
  creativeNotes?: string;
  assetKitStatus?: Record<string, "Requested" | "Briefing" | "In Production" | "Review" | "Approved" | "Delivered" | string>;
  postponedReason?: string;
  previousReleaseDate?: string;
  rescheduledAt?: string;
  cancelledAt?: string;
  archived?: boolean;
  archivedAt?: string;
  archiveReason?: string;
  archivedBy?: string;
  growthPlan?: ReleaseGrowthPlan;
  campaignPackage?: ReleaseCampaignPackage | null;
  createdAt: string;
  updatedAt: string;
}

export type CampaignStageKey = 'foundation' | 'pre_release' | 'release_day' | 'post_release';

export interface CampaignPlatformVariant {
  id: string;
  platform: string;
  placement: string;
  aspectRatio: string;
  width: number;
  height: number;
  notes: string;
}

export interface CampaignDeliverableItem {
  key: string;
  templateId: string;
  templateVersion: string;
  title: string;
  stage: CampaignStageKey;
  stageLabel: string;
  dayOffset: number;
  offsetLabel: string;
  scheduledDate: string;
  suggestedTimeLocal?: string;
  suggestedWindowLabel?: string;
  timezone?: string;
  category: string;
  deliverableKind: 'graphic' | 'storyboard' | 'editorial_pack' | 'thumbnail' | 'carousel';
  purpose: string;
  executionMode: 'ai_image_or_copy' | 'deterministic_render' | 'human_production';
  deliveryNature: 'visual_png_and_copy' | 'editorial_copy_pack' | 'storyboard_and_visual_frame';
  provenanceLabel: string;
  compositionFamilyId: string;
  primaryDimensions: {
    width: number;
    height: number;
    aspectRatio: string;
    label: string;
  };
  platformVariants: CampaignPlatformVariant[];
  headline: string;
  subline: string;
  caption: string;
  platformCaptions?: Record<string, string>;
  hashtags: string[];
  cta: string;
  smartLinkUrl: string;
  visualPreviewUrl: string;
  visualPreviewWidth: number;
  visualPreviewHeight: number;
  storyboard?: {
    durationSeconds: number;
    hookWindow: string;
    shots: Array<{ timecode: string; visualAction: string; textOverlay: string; audioCue: string }>;
  };
  carouselSlide?: {
    slideIndex: number;
    totalSlides: number;
    chapterTitle: string;
    slideRole: 'hook' | 'narrative' | 'payoff';
  };
  videoStatus?: 'rendered_mp4' | 'storyboard_only';
  videoPreviewUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  videoDurationSeconds?: number;
  videoSizeBytes?: number;
  videoHasAudio?: boolean;
  audioSection?: AudioSectionPreset;
  audioStartSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  exportFormats: Array<'png' | 'txt' | 'json' | 'mp4'>;
  qcPassed?: boolean;
  qcChecks?: Array<{ id: string; label: string; passed: boolean; detail: string }>;
  approvalStatus?: 'pending_approval' | 'approved' | 'adjustment_requested';
  versionNumber: number;
  reviewedAt?: string;
  reviewedByName?: string;
  adjustmentReason?: string;
  internalFounderNote?: string;
  deliveredAssetId?: string;
  deliveredContentItemId?: string;
  artistStatus: 'not_started' | 'in_progress' | 'posted';
  artistNote?: string;
  artistUpdatedAt?: string;
  postedAt?: string;
  unlocked?: boolean;
  lockReason?: string;
  sequenceIndex?: number;
  sequenceTotal?: number;
  sequenceState?: 'posted' | 'unlocked' | 'locked';
  sequenceUnlocked?: boolean;
  prerequisiteDeliverableKey?: string;
  prerequisiteDeliverableTitle?: string;
  dailyPaceLocked?: boolean;
  canMarkPostedToday?: boolean;
  nextPostEligibleDate?: string | null;
  dailyPaceReason?: string;
}

export type PromoPackPostKey =
  | 'promo_01_next_gig'
  | 'promo_02_night_club'
  | 'promo_03_weekend_tour'
  | 'promo_04_artist_poster'
  | 'promo_05_out_now'
  | 'promo_06_booking_promo'
  | 'promo_07_mixtape_download'
  | 'promo_08_listening_party'
  | 'promo_09_social_media'
  | 'promo_10_event_recap';

export interface PromoPackDetails {
  gigTitle?: string;
  gigVenue?: string;
  gigCity?: string;
  gigDate?: string;
  gigDoorsTime?: string;
  ticketUrl?: string;
  clubName?: string;
  clubCity?: string;
  clubDate?: string;
  clubTime?: string;
  tourTitle?: string;
  tourDatesSummary?: string;
  tourCities?: string;
  bookingEmail?: string;
  bookingPhone?: string;
  bookingAgent?: string;
  downloadUrl?: string;
  listeningPartyVenue?: string;
  listeningPartyDate?: string;
  listeningPartyTime?: string;
  listeningPartyRsvp?: string;
  socialHandle?: string;
  recapHeadline?: string;
  recapSubline?: string;
  recapVenueOrCity?: string;
}

export interface PromoPackPostItem {
  index: number;
  id: string;
  key: PromoPackPostKey;
  title: string;
  creativePurpose: string;
  compositionFamilyId: string;
  compositionDirection: string;
  artDirectionNotes: string[];
  width: 1080;
  height: 1080;
  aspectRatio: '1:1';
  visualPreviewUrl: string;
  visualPreviewSha256: string;
  visualPreviewSizeBytes: number;
  rendererUsed: 'sharp_resvg' | 'imagemagick_native' | 'node_png_fallback';
  usedCoverArt: boolean;
  usedArtistPhoto: boolean;
  hasPlaceholders: boolean;
  missingPlaceholders: string[];
  approvalStatus: 'pending_approval' | 'approved' | 'adjustment_requested';
  versionNumber: number;
  reviewedAt?: string;
  reviewedByName?: string;
  adjustmentReason?: string;
  internalFounderNote?: string;
  internalQcNotes?: string[];
  deliveredAssetId?: string;
  videoStatus?: 'rendered_mp4' | 'poster_only';
  videoHasAudio?: boolean;
  videoPreviewUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  videoDurationSeconds?: number;
  videoSizeBytes?: number;
  audioSection?: AudioSectionPreset;
  audioStartSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  updatedAt: string;
}

export type AudioSectionPreset =
  | 'intro'
  | 'verse'
  | 'pre_chorus'
  | 'chorus'
  | 'drop'
  | 'bridge'
  | 'outro'
  | 'custom';

export type MotionPreset =
  | 'slow_push'
  | 'detail_macro_pan'
  | 'vinyl_spin_split'
  | 'beat_pulse_cut'
  | 'widescreen_glide';

export type ImageCropMode =
  | 'full_frame'
  | 'detail_upper'
  | 'detail_center'
  | 'detail_lower'
  | 'split_diptych';

export interface ReleasePromoPack {
  enabled: boolean;
  libraryVersion: string;
  status: 'pending_founder_review' | 'changes_requested' | 'approved' | 'delivered';
  delivered?: boolean;
  contactSheetUrl: string;
  contactSheetSha256: string;
  contactSheetSizeBytes: number;
  promoDetails: PromoPackDetails;
  missingFields: Array<{ key: keyof PromoPackDetails; label: string; placeholderToken: string }>;
  honestNotices: string[];
  usedCoverArt: boolean;
  usedArtistPhoto: boolean;
  posts: PromoPackPostItem[];
  qcSummary: {
    totalPosts: number;
    approvedCount: number;
    pendingApprovalCount: number;
    adjustmentRequestedCount: number;
    postsWithPlaceholdersCount: number;
  };
  promoPackAssetIds?: string[];
  updatedAt: string;
}

export type CampaignTemplateSuiteId =
  | 'vector_blueprint'
  | 'classic_rollout'
  | 'streaming_velocity'
  | 'underground_zine';

export interface CampaignTemplateSuiteMeta {
  id: CampaignTemplateSuiteId;
  name: string;
  shortName: string;
  version: string;
  tagline: string;
  visualStyle: string;
  cadenceWindow: string;
  accentLabel: string;
  templateCount: number;
}

export interface ReleaseCampaignPackage {
  id: string;
  releaseId: string;
  workspaceId?: string;
  releaseTitle: string;
  artistName: string;
  releaseDate: string;
  templateSuiteId?: CampaignTemplateSuiteId;
  templateSuiteName?: string;
  templateLibraryVersion: string;
  renderRevision?: string;
  status:
    | 'assembling'
    | 'pending_founder_review'
    | 'changes_requested'
    | 'approved_ready_to_deliver'
    | 'delivered'
    | 'failed';
  delivered?: boolean;
  statusMessage?: string;
  executionRunId?: string;
  campaignSpanDays: number;
  earliestScheduledDate: string;
  latestScheduledDate: string;
  coverAnchored: boolean;
  dnaCompletenessScore: number;
  missingDnaFields: string[];
  honestReadinessNotes: string[];
  contextBrief: {
    summary: string;
    sonicDirection: string;
    visualPalette: string[];
    compositionDirection: string;
    memorySignalsUsed: string[];
    creativeIdentityVersionId?: string;
    creativeIdentityVersionNumber?: number;
    creativeIdentityDirectionName?: string;
    visualIdentitySource?: 'approved' | 'selected_style' | 'custom_dna' | 'genre_default';
    visualIdentityDirectionId?: string;
    visualIdentityDirectionName?: string;
    visualIdentityPalette?: {
      primary: string;
      secondary: string;
      accent: string;
      canvas: string;
      ink: string;
    };
    visualIdentityTypography?: {
      headingFont: string;
      bodyFont: string;
      mood?: string;
    };
    styleArchetypeId?: string;
    styleArchetypeName?: string;
    styleSeedTag?: string;
    styleMotif?: string;
    styleSignature?: {
      themeMode?: 'dark' | 'light';
      archetypeId?: string;
      archetypeName?: string;
      typographyMood?: string;
      [key: string]: any;
    };
  };
  stageBreakdown: Array<{
    stage: CampaignStageKey;
    label: string;
    windowLabel: string;
    summary: string;
    totalCount: number;
    approvedCount: number;
    postedCount: number;
  }>;
  deliverables: CampaignDeliverableItem[];
  promoPack?: ReleasePromoPack | null;
  masterAudioInfo?: {
    assetId?: string;
    durationSeconds?: number;
    hasAudio: boolean;
    rightsCleared: boolean;
  };
  unlockedDeliverableCount?: number;
  unlockedPromoCount?: number;
  lockedDeliverables?: Array<{
    key: string;
    title: string;
    stage: CampaignStageKey;
    stageLabel: string;
    dayOffset: number;
    offsetLabel: string;
    scheduledDate: string;
    category: string;
    deliverableKind: CampaignDeliverableItem['deliverableKind'];
    approvalStatus: string;
    lockReason: string;
  }>;
  lockedPromoCount?: number;
  sequentialProgress?: {
    total: number;
    postedCount: number;
    unlockedCount: number;
    lockedCount: number;
    currentStepIndex: number | null;
    currentDeliverableKey: string | null;
    currentDeliverableTitle: string | null;
    completedAll: boolean;
    dailyLimit?: number;
    postedTodayCount?: number;
    dailyCapReached?: boolean;
    nextPostEligibleDate?: string | null;
    lastPostedAt?: string | null;
  };
  qcSummary: {
    totalDeliverables: number;
    qcPassedCount?: number;
    approvedCount: number;
    pendingApprovalCount: number;
    adjustmentRequestedCount: number;
  };
  aiProvenance?: {
    aiConfigured: boolean;
    aiUsed: boolean;
    fallbackUsed: boolean;
    modelUsed?: string;
    summary: string;
  };
  requestedAt: string;
  approvedAt?: string;
  approvedByName?: string;
  deliveredAt?: string;
  deliveredByName?: string;
  updatedAt: string;
}

export interface AdminProductionCampaignEntry {
  releaseId: string;
  workspaceId: string;
  workspaceName: string;
  releaseTitle: string;
  artistName: string;
  releaseType: string;
  releaseDate: string;
  releaseStatus: string;
  distributionStatus?: Release['distributionStatus'];
  distributionPath?: Release['distributionPath'];
  distributionNotes?: string;
  distributionRequestId?: string;
  preSaveUrl?: string;
  smartLinkUrl?: string;
  dspLinks?: Release['dspLinks'];
  hasCover: boolean;
  coverUrl?: string;
  hasPackage: boolean;
  needsVisualUpgrade?: boolean;
  campaignPackage: ReleaseCampaignPackage | null;
  updatedAt: string;
}

export type ReadinessCheckStatus = 'ready' | 'needs_attention' | 'requires_confirmation' | 'not_assessed';

export type ReadinessCheckCategory =
  | 'artwork'
  | 'audio'
  | 'metadata'
  | 'identifiers'
  | 'rights_master'
  | 'rights_publishing'
  | 'destinations';

export type IdentifierOriginStatus =
  | 'missing'
  | 'invalid'
  | 'artist_supplied'
  | 'distributor_assigned'
  | 'verified';

export interface DistributorRequirementProfile {
  id: string;
  name: string;
  category: 'universal_baseline' | 'aggregator_preset';
  description: string;
  liveSubmissionSupported: false;
  artwork: {
    minWidthPx: number;
    minHeightPx: number;
    recommendedSizePx: number;
    requireSquare: boolean;
    allowedFormats: ('JPEG' | 'PNG')[];
    requireSrgbColorSpace: boolean;
  };
  audio: {
    requireLossless: boolean;
    allowedLosslessFormats: ('WAV' | 'FLAC')[];
    minSampleRateHz: number;
    acceptedBitDepths: number[];
    allowedReleaseTypes: string[];
  };
  metadataAndRights: {
    requireExplicitFlag: boolean;
    requirePrimaryLanguage: boolean;
    minimumReleaseLeadDays: number;
    canAssignIsrcIfMissing: boolean;
    canAssignUpcIfMissing: boolean;
    notes: string;
  };
}

export interface ReadinessCheckItem {
  id: string;
  category: ReadinessCheckCategory;
  title: string;
  status: ReadinessCheckStatus;
  critical: boolean;
  summary: string;
  whyItMatters: string;
  whatNeedsCorrection?: string;
  whereToFix: {
    screenLabel: string;
    sectionTarget: string;
    releaseTab?: 'overview' | 'timeline' | 'creative' | 'content' | 'links' | 'results' | 'readiness';
    actionHint: string;
  };
  distributorDependency: 'universal' | 'distributor_specific';
  distributorNote?: string;
}

export interface TrackAudioInspectionSummary {
  trackId: string;
  trackNumber: number;
  title: string;
  fileName: string;
  formatDetected: string;
  lossless: boolean;
  sampleRateHz?: number;
  bitDepth?: number;
  channels?: number;
  durationSeconds?: number;
  sizeBytes: number;
  readable: boolean;
  fileExists: boolean;
  sha256Matches?: boolean;
  isrc: string;
  isrcStatus: IdentifierOriginStatus;
  isrcValid: boolean;
  warnings: string[];
  errors: string[];
}

export interface OwnershipCategorySummary {
  documented: boolean;
  totalPercentage: number | null;
  balanced100: boolean;
  collaboratorCount: number;
  disputed: boolean;
  executed: boolean;
  legalVerifiedByKeedoHub: false;
  collaboratorsRedacted?: boolean;
  collaborators?: Array<{
    name: string;
    role: string;
    percentage: number;
    ipiNumber?: string;
    proAffiliation?: string;
  }>;
  status: ReadinessCheckStatus;
  disclosure: string;
}

export interface ReleaseDistributionReadinessReport {
  releaseId: string;
  workspaceId: string;
  releaseTitle: string;
  releaseType: string;
  generatedAt: string;
  overallStatus: ReadinessCheckStatus;
  readinessStage: 'missing_info' | 'validation_error' | 'ready_for_distribution' | 'submitted' | 'accepted' | 'rejected' | 'scheduled' | 'live' | 'failed';
  blockingReasons: string[];
  profile: DistributorRequirementProfile;
  availableProfiles: Array<{ id: string; name: string; category: string }>;
  counts: {
    ready: number;
    needs_attention: number;
    requires_confirmation: number;
    not_assessed: number;
    total: number;
  };
  externalDistributionActive: false;
  liveSubmissionClaimed: false;
  connectedAccountsRequired: false;
  artwork: {
    present: boolean;
    source: 'uploaded' | 'commissioned' | 'external_url' | 'missing';
    format?: string;
    width?: number;
    height?: number;
    aspectRatio?: number;
    colorSpace?: string;
    colorProfileStatus: 'srgb' | 'rgb_untagged' | 'non_srgb_icc' | 'cmyk' | 'grayscale' | 'unknown' | 'not_inspected';
    iccProfileName?: string;
    sha256Matches?: boolean;
    warnings: string[];
    errors: string[];
  };
  audio: {
    trackCount: number;
    expectedRangeLabel: string;
    allLossless: boolean;
    allReadable: boolean;
    tracks: TrackAudioInspectionSummary[];
  };
  identifiers: {
    upc: {
      value: string;
      status: IdentifierOriginStatus;
      validFormat: boolean;
      formatKind?: 'UPC-A' | 'EAN-13';
    };
    isrcSummary: {
      tracksWithValidIsrc: number;
      totalTracks: number;
      missingCount: number;
      invalidCount: number;
    };
  };
  metadata: {
    title: string;
    artistName: string;
    featuredArtists: string[];
    genre: string;
    releaseType: string;
    releaseDate: string;
    explicitContent: 'clean' | 'explicit' | 'unknown';
    primaryLanguage: string;
  };
  ownership: {
    master: OwnershipCategorySummary;
    publishing: OwnershipCategorySummary;
    separationNotice: string;
  };
  checks: ReadinessCheckItem[];
  honestDisclosures: string[];
}

export interface CreativeIdentityRevisionEvent {
  id: string;
  versionId?: string;
  versionNumber?: number;
  event:
    | 'created'
    | 'updated_draft'
    | 'brief_submitted'
    | 'submitted_internal_review'
    | 'published'
    | 'revision_requested'
    | 'approved'
    | 'superseded';
  actorName: string;
  actorRole: 'admin' | 'artist';
  note?: string;
  at: string;
}

export interface ArtistVisualIdentitySpec {
  id: string;
  status: 'proposed' | 'approved' | 'superseded';
  versionNumber?: number;
  directionName: string;
  directionSummary: string;
  visualMood: string;
  themeMode: 'dark' | 'light';
  colorPalette: {
    primary: string;
    secondary: string;
    accent: string;
    canvas: string;
    ink: string;
  };
  typographyDirection: {
    headingFont: string;
    bodyFont: string;
    mood: string;
    treatmentNotes: string;
  };
  imageryRules: string[];
  compositionRules: string[];
  avoidRules: string[];
  photographyTreatment?: string;
  graphicElements?: string[];
  motionIdentity?: string;
  preferredVisualFamilies?: string[];
  visualDirectionId?: string;
  genreCulturalInfluences?: string[];
  consistencyRules?: string[];
  referenceArtworkUrls?: string[];
  groundedSignalsUsed: string[];
  referencesInput?: string[];
  evolutionNotes?: string;
  source?: 'gemini' | 'creative_brain_deterministic';
  generatedAt: string;
  createdBy?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  publishedAt?: string;
  publishedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  supersededAt?: string;
  supersededByVersionId?: string;
}

export type CreativeIdentityStatus =
  | 'unassigned'
  | 'draft_internal'
  | 'internal_review'
  | 'pending_artist_approval'
  | 'approved'
  | 'changes_requested'
  | 'superseded';

export interface ArtistDnaCorrectionRequest {
  id: string;
  field: string;
  currentValue?: string;
  requestedValue: string;
  note?: string;
  status: 'pending' | 'applied' | 'dismissed';
  requestedBy: string;
  requestedAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface ArtistPressMention {
  id?: string;
  publication: string;
  headline: string;
  date?: string;
  quote?: string;
  url?: string;
}

export interface ArtistPersonalBrandSystem {
  humanBeing?: {
    archetype?: string;
    coreValues?: string;
    brandMyth?: string;
    tagline?: string;
  };
  artist?: {
    manifesto?: string;
    livePromise?: string;
    brandVoice?: string;
    sonicAesthetic?: string;
    visualDirectionId?: string;
  };
  citizen?: {
    missionStatement?: string;
    listenerCommunity?: string;
    brandPromise?: string;
    partnerCollabs?: string;
  };
}

export interface ArtistDNA {
  id?: string;
  workspaceId?: string;
  // Identity
  artistName?: string;
  stageName?: string;
  tagline?: string;
  bio?: string;
  shortBio?: string;
  genre?: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  subgenre?: string;
  subgenres?: string[];
  location?: string;
  timezone?: string;
  bookingContact?: string;
  pressEmail?: string;
  pressPhone?: string;
  pressPhotoUrl?: string;
  highlights?: string[];
  pressCoverage?: ArtistPressMention[];
  socialLinks?: {
    instagram?: string;
    tiktok?: string;
    twitter?: string;
    youtube?: string;
  };
  website?: string;
  streamingLinks?: {
    spotify?: string;
    appleMusic?: string;
    audiomack?: string;
    soundcloud?: string;
    youtubeMusic?: string;
  };
  // Creative Identity
  story?: string;
  visualPersonality?: string;
  preferredColours?: {
    primary?: string;
    secondary?: string;
    accent?: string;
    canvas?: string;
    ink?: string;
  };
  personalBrandSystem?: ArtistPersonalBrandSystem;
  typographyPreferences?: {
    heading?: string;
    body?: string;
    notes?: string;
  };
  visualReferences?: string[];
  moodReferences?: string[];
  photography?: string[];
  logoUrl?: string;
  designDirection?: string;
  contentTone?: {
    traits?: string[];
    dos?: string[];
    donts?: string[];
  };
  visualIdentity?: ArtistVisualIdentitySpec | null;
  creativeIdentityStatus?: CreativeIdentityStatus;
  proposedVisualIdentity?: ArtistVisualIdentitySpec | null;
  creativeIdentityHistory?: ArtistVisualIdentitySpec[];
  creativeIdentityRevisionHistory?: CreativeIdentityRevisionEvent[];
  artistIdentityFeedback?: string;
  artistIdentityRespondedAt?: string;
  brandBriefPendingReview?: boolean;
  brandBriefSubmittedAt?: string;
  brandBriefNote?: string;
  likenessConsentApproved?: boolean;
  likenessConsentUpdatedAt?: string;
  factualCorrectionRequests?: ArtistDnaCorrectionRequest[];
  // Release Information
  preferredReleaseStyle?: string;
  preferredVisualDirection?: string;
  recurringCreativePreferences?: string;
  // Phase 26.1 simplified creative direction & public artist settings
  creativeDirection?: {
    visualMood?: string;
    preferredImagery?: string;
    typographyCharacter?: string;
    references?: string[];
    directionNotes?: string;
  };
  allowPerReleaseVisualOverride?: boolean;
  rolloutPace?: string;
  publicEnabled?: boolean;
  publicSlug?: string;
  // Canonical Phase 2/3 fields
  artistIdentity?: string;
  soundDescription?: string;
  audienceDemographics?: string;
  voiceAndLanguage?: string;
  visualDirection?: string;
  contentPillars?: string[];
  recurringThemes?: string[];
  goals?: string;
  positioning?: string;
  platforms?: string[];
  preferences?: Record<string, any>;
  thingsToAvoid?: string[];
  upcomingShows?: Array<{ id: string; title: string; venue: string; city: string; date: string; ticketUrl?: string }>;
  announcements?: Array<{ id: string; title: string; body: string; createdAt: string; linkUrl?: string }>;
  featuredLinks?: Array<{ id: string; label: string; url: string }>;
  supportCta?: { label: string; url: string; note?: string } | null;
  careerInterests?: string[];
  careerStage?: string;
  openToCollaborations?: boolean;
  collaborationNote?: string;
  collaborationRoles?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductService {
  id: string;
  workspaceId: string;
  name: string;
  type: 'product' | 'service' | 'offer' | 'digital_good' | 'subscription' | 'merch';
  tagline: string;
  description: string;
  category: string;
  pricing: {
    amount: number;
    currency: string;
    billingInterval?: 'one_time' | 'monthly' | 'annually' | 'tiered';
    tierName?: string;
  };
  targetAudience: string;
  keyFeatures: string[];
  benefits: string[];
  uniqueSellingPoints: string[];
  heroAssetId?: string;
  heroImageUrl?: string;
  assetIds?: string[];
  status: 'draft' | 'active' | 'launching' | 'archived';
  launchDate?: string;
  createdAt: string;
  updatedAt: string;
}

export type CampaignObjective = 
  | 'product_launch' 
  | 'lead_generation' 
  | 'brand_awareness' 
  | 'rebrand' 
  | 'seasonal_promo' 
  | 'growth_sprint' 
  | 'event_announcement';

export interface Campaign {
  /**
   * @deprecated Campaign-first architecture was removed in Phase 1.
   * Campaigns are read-only legacy data. New work belongs in Projects
   * (see src/domain/campaignMigration.ts). campaignId fields elsewhere
   * are optional legacy links only.
   */
  id: string;
  workspaceId: string;
  releaseId?: string;
  projectId?: string;
  productId?: string;
  productName?: string;
  title: string;
  name?: string;
  slug?: string;
  goal: string;
  objective?: CampaignObjective;
  targetAudience?: string;
  audienceSegments?: string[];
  startDate: string;
  endDate: string;
  status: 'planning' | 'preparing' | 'ready' | 'active' | 'completed' | 'paused';
  platforms: string[];
  budget: number;
  currency: string;
  leadOwner?: string;
  
  // Creative Direction
  creativeDirection?: {
    themeName: string;
    visualStyle: string;
    coreMessage: string;
    heroHeadline: string;
    subHeadline: string;
    keyHashtags: string[];
    moodboardUrls?: string[];
  };

  // Assets Attached
  heroAssetId?: string;
  heroAssetUrl?: string;
  assetIds?: string[];

  // Timeline & Sprint Days
  sprintDays: { day: string; task: string; completed?: boolean }[];
  milestones?: { id: string; title: string; date: string; completed: boolean }[];

  // Approvals Workflow
  approvals?: {
    creativeApproved: boolean;
    creativeApprovedBy?: string;
    budgetApproved: boolean;
    budgetApprovedBy?: string;
    launchApproved: boolean;
    launchApprovedBy?: string;
    signoffNotes?: string;
  };

  // Results & Goals Architecture
  goals?: {
    targetImpressions?: number;
    targetLeadsOrSales?: number;
    targetRevenue?: number;
    actualImpressions?: number;
    actualLeadsOrSales?: number;
    actualRevenue?: number;
  };

  // Studio Request Link
  studioRequestId?: string;

  createdAt: string;
  updatedAt: string;
}

export interface CreativeMemoryDecision {
  id: string;
  decision: string;
  category?: string;
  timestamp: string;
}

export interface CreativeMemory {
  id: string;
  workspaceId: string;
  identitySummary: string;
  coreNarrative: string;
  toneTraits: string[];
  visualRules: string[];
  audioSignatures: string[];
  doSay: string[];
  dontSay: string[];
  brandColors?: BrandColor[];
  recentLearnings: string[];
  keyMilestones: string[];
  keyDecisions?: CreativeMemoryDecision[];
  recurringGoals?: string[];
  audienceInsights?: string[];
  updatedAt: string;
}

export interface BrainActionReceipt {
  id: string;
  toolName: string;
  actionSummary: string;
  entityType: 'task' | 'project' | 'release' | 'campaign' | 'content_item' | 'creative_memory' | 'creative_request';
  entityId: string;
  actionTab: string;
  actionLabel: string;
  payload?: any;
  status: 'executed' | 'failed';
  error?: string;
  timestamp: string;
}

export interface PinnedBrainContext {
  type: 'release' | 'campaign' | 'project' | 'brand_core' | 'general';
  id?: string;
  title?: string;
  details?: any;
}

export interface CreativeBrainRecommendation {
  id: string;
  title: string;
  category: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  whatIsMissing: string;
  whyItMatters: string;
  recommendedAction: string;
  actionTab: ActiveTab;
  actionLabel: string;
  executableTool?: {
    toolName: string;
    args: Record<string, any>;
  };
}

export interface NotificationItem {
  id: string;
  workspaceId: string;
  userId?: string;
  identityContext?: 'artist' | 'brand' | 'all';
  eventType?: string;
  fingerprint?: string;
  title: string;
  message: string;
  category?: NotificationCategory;
  severity?: NotificationSeverity;
  type: 'info' | 'success' | 'warning' | 'request' | 'critical';
  read: boolean;
  resolved?: boolean;
  resolvedAt?: string;
  link?: string;
  actionTab?: ActiveTab;
  actionLabel?: string;
  entityType?: string;
  entityId?: string;
  entityTitle?: string;
  expiresAt?: string;
  deliveryChannels?: ('in_app' | 'email')[];
  deliveryStatus?: {
    in_app: 'delivered';
    email?: 'pending' | 'sent' | 'failed' | 'disabled' | 'skipped';
  };
  metadata?: Record<string, any>;
  createdAt: string;
  timestamp?: string;
}

export interface AdminNotificationItem {
  id: string;
  title: string;
  message: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: 'production' | 'approval' | 'documents' | 'support' | 'billing' | 'system';
  targetTab: string;
  actionLabel: string;
  workspaceId?: string;
  workspaceName?: string;
  jobId?: string;
  entityId?: string;
  createdAt: string;
  read: boolean;
}

export interface NotificationOutboxItem {
  id: string;
  workspaceId: string;
  notificationId?: string;
  userId?: string;
  recipientEmail?: string;
  recipientName?: string;
  channel: 'in_app' | 'email';
  eventType: string;
  title: string;
  message: string;
  status: 'pending' | 'delivered' | 'failed' | 'disabled' | 'skipped';
  attempts: number;
  maxAttempts: number;
  nextAttemptAt?: string;
  lastAttemptAt?: string;
  deliveredAt?: string;
  lastError?: string;
  idempotencyKey: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  workspaceId: string;
  userId: string;
  userEmail: string;
  userName?: string;
  action: string;
  entityType: string;
  entityId: string;
  entityTitle?: string;
  actionTab?: ActiveTab;
  details: string;
  metadata?: Record<string, any>;
  createdAt: string;
  timestamp?: string;
}

export interface DeadlineReminder {
  id: string;
  workspaceId: string;
  title: string;
  subtitle: string;
  dueDate: string;
  formattedDate: string;
  daysRemaining: number;
  isOverdue: boolean;
  urgency: 'critical' | 'high' | 'medium' | 'low';
  category: 'release' | 'campaign' | 'studio_deliverable' | 'studio_quote' | 'task' | 'milestone' | 'project';
  entityId: string;
  entityTitle: string;
  entityType?: string;
  status?: string;
  actionTab: ActiveTab;
  actionLabel: string;
}

export interface WorkflowSummary {
  workspaceId: string;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  byStatus: {
    pending: number;
    in_progress: number;
    review: number;
    approved: number;
    completed: number;
    blocked: number;
  };
  byPriority: {
    urgent: number;
    high: number;
    medium: number;
    low: number;
  };
  approvalsPending: number;
  overdueDeadlinesCount: number;
  approachingDeadlinesCount: number;
  unreadNotificationsCount: number;
  activeRadarSignalsCount: number;
  // Additional properties for compatibility
  inProgressTasks?: number;
  reviewTasks?: number;
  overdueTasks?: number;
  pendingApprovals?: number;
}

export interface WorkspaceNotificationPreferences {
  lifecycleUpdates: boolean;
  clarificationAlerts: boolean;
  reviewReadyAlerts: boolean;
  revisionAlerts: boolean;
  deliveryAlerts: boolean;
  blockedAlerts: boolean;
  billingAlerts?: boolean;
  releaseAlerts?: boolean;
  opportunityAlerts?: boolean;
  careerJourneyAlerts?: boolean;
  emailNotifications?: boolean;
  weeklyDigestOptIn?: boolean;
  digestFrequency?: "daily" | "weekly" | "biweekly" | "off";
  resourceDropAlerts?: boolean;
  quietMode?: boolean;
  maxWeeklyLifecycleEmails?: number;
  unsubscribedAt?: string | null;
}

export interface BriefClarification {
  id: string;
  prompt: string;
  missingFields: string[];
  requestedBy: string;
  requestedByName: string;
  requestedAt: string;
  response?: string;
  respondedBy?: string;
  respondedByName?: string;
  respondedAt?: string;
  status: 'open' | 'answered' | 'resolved';
}

export interface BriefReadiness {
  status: 'complete' | 'missing_required' | 'clarification_requested';
  missingFields: string[];
  optionalRecommendations: string[];
  confirmedAt?: string;
}

export interface ProductionCollaborator {
  userId?: string;
  name: string;
  role?: string;
}

export interface AssignmentHistoryEntry {
  id: string;
  studio: string;
  producer?: string;
  adminId?: string;
  collaborators?: ProductionCollaborator[];
  assignedBy?: string;
  assignedByName: string;
  assignedAt: string;
  reason?: string;
}

export interface ProductionLifecycleEvent {
  id: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  visibility: 'client' | 'internal';
  note?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface InternalQcCheckItem {
  id: string;
  label: string;
  type: 'technical' | 'creative';
  passed: boolean;
  note?: string;
}

export interface InternalQcReview {
  id: string;
  jobId: string;
  deliverableId?: string;
  versionNumber?: number;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: string;
  verdict: 'passed' | 'changes_needed';
  technicalChecks: InternalQcCheckItem[];
  creativeNotes?: string;
  blockingIssues?: string[];
  createdAt: string;
}

export interface ProductionDeliveryState {
  status: 'idle' | 'ready' | 'failed' | 'delivered';
  attemptCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  lastErrorCode?: string;
  idempotencyKey?: string;
}

export interface ProductionQueuesAndWorkload {
  queues: {
    all: number;
    intake: number;
    awaiting_clarification: number;
    unassigned: number;
    in_production: number;
    internal_review: number;
    client_review: number;
    revisions: number;
    delivery_ready: number;
    blocked: number;
    overdue: number;
    delivered: number;
  };
  producers: Array<{
    producer: string;
    adminId?: string;
    activeCount: number;
    blockedCount: number;
    reviewCount: number;
    overdueCount: number;
  }>;
  studios: Array<{
    studio: string;
    activeCount: number;
    unassignedCount: number;
    overdueCount: number;
  }>;
  staff: Array<{
    id: string;
    fullName: string;
    email: string;
    systemRole: string;
  }>;
}

export interface CreativeRequest {
  id: string;
  workspaceId: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  budget: number;
  currency: string;
  deadline: string;
  briefDetails: string;
  originalBriefDetails?: string;
  briefReadiness?: BriefReadiness;
  clarifications?: BriefClarification[];
  status: 'pending' | 'quoted' | 'in-production' | 'review' | 'revision' | 'completed' | 'cancelled';
  // ---- Phase 1 foundation (all optional for backward compatibility) ----
  projectId?: string;
  releaseId?: string;
  releaseAssetKey?: string;
  sourceAudioAssetId?: string;
  momentId?: string;
  productId?: string;
  brandOpportunityKey?: string;
  metadata?: Record<string, any>;
  requesterId?: string;
  requestType?: string;
  title?: string;
  description?: string;
  instructions?: string;
  references?: string[];
  assetIds?: string[];
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  membershipEntitlement?: string;
  lifecycleStatus?: string;
  assignedStudio?: 'artwork' | 'content' | 'motion' | 'lyrics' | 'epk' | 'document' | 'brand_asset' | 'template_engine' | 'export_engine';
  assignedAdminId?: string;
  assignedProducer?: string;
  collaborators?: ProductionCollaborator[];
  blockedReason?: string;
  productionStage?: string;
  internalNotes?: string;
  clientVisibleNotes?: string;
  revisionCount?: number;
  revisions?: { id?: string; revisionNumber: number; reason: string; instructions?: string; status: string; createdAt: string }[];
  approvals?: { by: string; at: string; note?: string }[];
  deliverableIds?: string[];
  idempotencyKey?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
}

// ============================================================
// PRODUCTION JOB ENGINE TYPES (Step 1-6)
// Supporting generic production lifecycle for all Studio Services
// ============================================================

export type ProductionJobStatus =
  | 'SUBMITTED'
  | 'AWAITING_CLARIFICATION'
  | 'TRIAGED'
  | 'ASSIGNED'
  | 'IN_PRODUCTION'
  | 'BLOCKED'
  | 'INTERNAL_REVIEW'
  | 'CLIENT_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface DeliverableComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'client' | 'producer' | 'admin';
  content: string;
  createdAt: string;
}

export type DeliverableArtifactOrigin =
  | 'ai_generated_draft'
  | 'human_refined_draft'
  | 'deterministic_render';

export type DeliverableProvenanceStage =
  | 'ai_generated_draft'
  | 'human_refined_draft'
  | 'internal_qc_approved'
  | 'admin_approved'
  | 'client_approved'
  | 'final_delivery';

export type BrainExecutionStage =
  | 'context_resolution'
  | 'creative_brief'
  | 'planning'
  | 'execution_routing'
  | 'asset_execution'
  | 'internal_qc'
  | 'review_ready'
  | 'delivered';

export type BrainExecutionMode =
  | 'ai_image_or_copy'
  | 'deterministic_render'
  | 'human_production';

export interface BrainExecutionStageLog {
  stage: BrainExecutionStage;
  status: 'completed' | 'failed' | 'skipped';
  summary: string;
  at: string;
}

export interface BrainExecutionRun {
  id: string;
  workspaceId: string;
  userId?: string;
  identity: 'artist' | 'brand';
  jobId?: string;
  serviceId: string;
  title: string;
  prompt?: string;
  executionMode: BrainExecutionMode;
  currentStage: BrainExecutionStage;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  attemptCount: number;
  idempotencyKey?: string;
  failedStage?: BrainExecutionStage;
  errorMessage?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  startedAt?: string;
  completedAt?: string;
  stageLogs: BrainExecutionStageLog[];
  failureHistory?: Array<{ attempt: number; stage: BrainExecutionStage; error: string; at: string }>;
  uniquenessCheck?: {
    passed: boolean;
    antiRepetitionRisk: 'low' | 'moderate' | 'high';
    collisionCount: number;
    explanations: string[];
  };
  costMetrics?: {
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
    estimatedCostUsd: number;
    geminiCallsCount: number;
    modelUsed: string;
  };
  outputArtifact?: {
    brief: string;
    contextDigest: string;
    compositionFamilyId: string;
    compositionFamilyName: string;
    aspectRatio: string;
    executionMode: BrainExecutionMode;
    aiDraftCopy?: string;
    checklist: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface ProductionDeliverableVersion {
  id: string;
  deliverableId: string;
  jobId: string;
  versionNumber: number;
  title: string;
  previewUrl: string;
  fileUrl: string;
  fileSize?: string;
  fileSizeBytes?: number;
  fileType?: string;
  checksum?: string;
  specsVerified?: boolean;
  validationSummary?: string;
  notes?: string;
  uploadedBy: string;
  uploadedAt: string;
  status: 'internal' | 'internal_review' | 'client_review' | 'revision_requested' | 'approved' | 'delivered';
  artifactOrigin?: DeliverableArtifactOrigin;
  provenanceStage?: DeliverableProvenanceStage;
  executionRunId?: string;
  qcApprovedAt?: string;
  qcApprovedBy?: string;
  qcApprovedByName?: string;
  adminApprovedAt?: string;
  adminApprovedBy?: string;
  adminApprovedByName?: string;
  clientApprovedAt?: string;
  clientApprovedBy?: string;
  clientApprovedByName?: string;
  finalDeliveredAt?: string;
  immutableSnapshotHash?: string;
  comments?: DeliverableComment[];
}

export interface ProductionDeliverable {
  id: string;
  jobId: string;
  title: string;
  category: string;
  format: string;
  specs: string;
  downloadAllowed: boolean;
  status: 'pending' | 'in_production' | 'internal_review' | 'client_review' | 'revision_requested' | 'approved' | 'delivered';
  currentVersionNumber: number;
  versions: ProductionDeliverableVersion[];
}

export interface ProductionRevision {
  id: string;
  jobId: string;
  deliverableId?: string;
  deliverableTitle?: string;
  versionNumber?: number;
  reason: string;
  requestedChanges: string;
  referenceUrl?: string;
  requestedBy: string;
  requesterId: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string;
}

export interface ProductionApproval {
  id: string;
  jobId: string;
  deliverableId?: string;
  versionNumber?: number;
  approvedBy: string;
  approvedByName: string;
  note?: string;
  superseded?: boolean;
  supersededAt?: string;
  supersededByVersionNumber?: number;
  createdAt: string;
}

export interface ProductionFinalDelivery {
  deliveredAt: string;
  deliveredBy: string;
  deliveredByName: string;
  note?: string;
  createdAssetIds: string[];
}

export interface ProductionJob {
  id: string;
  requestId: string;
  workspaceId: string;
  userId: string;
  customerName: string;
  customerEmail?: string;
  identity: 'artist' | 'brand';
  projectId?: string;
  projectTitle?: string;
  releaseId?: string;
  releaseAssetKey?: string;
  sourceAudioAssetId?: string;
  momentId?: string;
  productId?: string;
  brandOpportunityKey?: string;
  metadata?: Record<string, any>;
  serviceId: string;
  serviceName: string;
  deliverables: ProductionDeliverable[];
  assignedStudio: string;
  assignedProducer?: string;
  assignedAdminId?: string;
  collaborators?: ProductionCollaborator[];
  assignmentHistory?: AssignmentHistoryEntry[];
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate: string;
  status: ProductionJobStatus;
  version?: number;
  originalBriefDetails?: string;
  briefReadiness?: BriefReadiness;
  clarifications?: BriefClarification[];
  blockedReason?: string;
  blockedAt?: string;
  blockedBy?: string;
  qcReviews?: InternalQcReview[];
  history?: ProductionLifecycleEvent[];
  deliveryState?: ProductionDeliveryState;
  internalNotes?: string;
  clientVisibleNotes?: string;
  revisions: ProductionRevision[];
  approvals: ProductionApproval[];
  finalDelivery?: ProductionFinalDelivery;
  executionRunId?: string;
  orchestrationSummary?: {
    executionMode: BrainExecutionMode;
    routeRationale: string;
    recommendedStudio: string;
    briefSummary: string;
    recommendedCompositionId: string;
    recommendedCompositionName: string;
    antiRepetitionRisk: 'low' | 'moderate' | 'high';
    uniquenessScore: number;
    generatedAt: string;
  };
  adminApproval?: {
    approvedAt: string;
    approvedBy?: string;
    approvedByName: string;
    note?: string;
  };
  creativeDirection?: {
    compositionFamilyId: string;
    compositionFamilyName: string;
    aspectRatio: string;
    rationale?: string;
    motifTags?: string[];
    selectedBy?: string;
    selectedAt?: string;
  };
  intelligenceSnapshot?: {
    recommendedFamilyId?: string;
    antiRepetitionRisk?: 'none' | 'low' | 'moderate' | 'high';
    readinessVerdict?: 'ready' | 'review_recommended' | 'needs_attention';
    evaluatedAt?: string;
    humanOverride?: HumanArtDirectionOverride;
  };
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// PHASE 3 — ARTIST RELEASE OS TYPES
// ============================================================

export type CanonicalReleaseType = "Single" | "EP" | "Album" | "Mixtape" | "Remix" | "Deluxe";

export type ReleaseDeliverableStage =
  | "cover_milestone"
  | "announcement"
  | "pre_release"
  | "teasers"
  | "countdown"
  | "release_day"
  | "post_release";

export type ReleaseDeliverableStatus =
  | "suggested_opportunity"
  | "requested"
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "delivered";

export type CoverMilestoneStatus =
  | "not_requested"
  | "requested"
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "delivered";

export interface CoverMilestoneState {
  status: CoverMilestoneStatus;
  coverUnlocked: boolean;
  label: string;
  summary: string;
  latestRequestId?: string;
  latestJobId?: string;
  clientReviewVersionsCount: number;
  deliveredAssets: Asset[];
  coverUrl?: string;
}

export type CanonicalRolloutStage = "foundation" | "pre_release" | "release_day" | "post_release";

export interface RolloutStageSummary {
  stage: CanonicalRolloutStage;
  label: string;
  description: string;
  unlocked: boolean;
  items: ReleasePlanDeliverableItem[];
}

export interface ReleasePlanDeliverableItem {
  key: string;
  title: string;
  stage: ReleaseDeliverableStage;
  stageLabel: string;
  rolloutStage?: CanonicalRolloutStage;
  rolloutStageLabel?: string;
  dayOffset: number;
  offsetLabel: string;
  targetDate: string | null;
  status: ReleaseDeliverableStatus;
  completedAt?: string;
  isCoverMilestone: boolean;
  unlocked: boolean;
  lockReason?: string;
  serviceId: string;
  serviceName: string;
  assignedStudio: string;
  format: string;
  recommendedPlatforms: string[];
  description?: string;
  whyItMatters?: string;
  rationale: string;
  briefHint: string;
  includedByTier?: boolean;
  commissionable?: boolean;
  recommendedForRelease?: boolean;
  priorityScore?: number;
  entitlementNote: string;
  proRecommended?: boolean;
  requestId?: string;
  jobId?: string;
  jobStatus?: string;
  clientReviewCount?: number;
  deliveredAssets: Asset[];
}

export interface ReleaseTimelinePhaseSummary {
  stage: ReleaseDeliverableStage;
  label: string;
  description: string;
  windowLabel: string;
  targetDate: string | null;
  unlocked: boolean;
  status: "locked" | "cancelled" | "paused" | "completed" | "in_progress" | "awaiting_review" | "upcoming";
  items: ReleasePlanDeliverableItem[];
}

export interface ArtistReleasePlan {
  releaseId: string;
  releaseTitle: string;
  releaseType: string;
  releaseStatus: ReleaseStatus;
  releaseDate: string;
  previousReleaseDate?: string;
  postponedReason?: string;
  daysUntilRelease: number | null;
  coverMilestone: CoverMilestoneState;
  timelinePhases: ReleaseTimelinePhaseSummary[];
  stageGroups?: RolloutStageSummary[];
  deliverables: ReleasePlanDeliverableItem[];
  releaseAssets: Asset[];
  activeJobs: ProductionJob[];
  releaseBlueprint?: ReleaseBlueprintDocument;
  stats: {
    suggested: number;
    requested: number;
    inProduction: number;
    awaitingReview: number;
    revisionRequested: number;
    approved: number;
    delivered: number;
    total: number;
  };
  personalizationContext: {
    artistName: string;
    genre: string;
    subgenre?: string;
    visualDirection?: string;
    visualMood?: string;
    preferredImagery?: string;
    typographyCharacter?: string;
    preferredReleaseStyle?: string;
    trackCount?: number;
    platforms: string[];
    memorySignalsUsed: string[];
  };
  entitlementContext: {
    planTier: string;
    isPro: boolean;
    revisionLimit: number;
    capabilities: string[];
  };
  warnings: string[];
}

export interface ReleaseAiRecommendations {
  source: string;
  focusPriority: string;
  creativeAngles: {
    stage: string;
    angle: string;
    deliverableSuggestion: string;
  }[];
  recommendedNextStep: string;
  groundedFactsUsed: {
    releaseTitle: string;
    releaseType: string;
    releaseDate: string;
    coverStatus: CoverMilestoneStatus;
    platforms: string[];
    memorySignalsCount: number;
  };
}

// ============================================================
// PHASE 4 — BRAND CREATIVE DEPARTMENT OS TYPES
// ============================================================

export type CanonicalBrandIndustry =
  | "restaurant_hospitality"
  | "fashion_retail"
  | "beauty_wellness"
  | "real_estate"
  | "professional_services"
  | "technology_saas"
  | "education_coaching"
  | "events_entertainment"
  | "automotive"
  | "creator_media"
  | "general_business";

export type BrandOpportunityStatus =
  | "suggested_opportunity"
  | "planned"
  | "deferred"
  | "dismissed"
  | "requested"
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "delivered";

export type BrandOpportunityDecisionAction = "pursue" | "plan" | "defer" | "dismiss" | "restore";

export type BrandMomentCategory =
  | "anniversary"
  | "product_launch"
  | "menu_collection"
  | "seasonal"
  | "holiday"
  | "promotion"
  | "event"
  | "customer_appreciation"
  | "recurring"
  | "business_milestone";

export type BrandMomentStatus = "pending" | "in-progress" | "achieved" | "postponed" | "cancelled";

export interface BrandIndustryDefinition {
  id: CanonicalBrandIndustry;
  label: string;
  shortLabel: string;
  description: string;
  typicalSubIndustries: string[];
  priorityKitIds: string[];
  recommendedServices: string[];
  typicalMoments: {
    title: string;
    category: BrandMomentCategory;
    recurrence: "one_time" | "monthly" | "quarterly" | "seasonal" | "annual";
    rationale: string;
  }[];
}

export interface BrandDesignTokenSnapshot {
  brandName: string;
  tagline: string;
  industry: CanonicalBrandIndustry;
  industryLabel: string;
  subIndustry?: string;
  geographicMarket?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  logoUrl: string;
  logoVariants?: string;
  voiceTraits: string[];
  preferredTerms: string[];
  thingsToAvoid: string[];
  visualDirection: string;
  audience: string;
  positioning: string;
}

export interface BrandCreativeOpportunityItem {
  id?: string;
  key: string;
  title: string;
  category: string;
  source: "industry_fit" | "product_spotlight" | "business_moment" | "brand_foundation";
  status: BrandOpportunityStatus;
  serviceId: string;
  serviceName: string;
  requestType: string;
  assignedStudio: string;
  format: string;
  rationale: string;
  briefHint: string;
  recommendedPlatforms: string[];
  proRecommended?: boolean;
  linkedProductId?: string;
  linkedProductName?: string;
  linkedMomentId?: string;
  linkedMomentTitle?: string;
  targetDate?: string;
  requestId?: string;
  jobId?: string;
  jobStatus?: string;
  clientReviewCount?: number;
  deliveredAssets: Asset[];
  deferredUntil?: string;
  decisionNote?: string;
}

export interface BrandKitPlanItem {
  id: string;
  name: string;
  tagline: string;
  description: string;
  requestType: string;
  deliverables: string[];
  recommendedRank: number;
  isIndustryPriority: boolean;
  status: "Ready to Request" | "Requested" | "In Review" | "Approved" | "Delivered";
  requestId?: string;
  jobId?: string;
  deliveredAssetsCount: number;
}

export interface BrandBusinessMomentView extends Milestone {
  status: BrandMomentStatus;
  momentCategory: BrandMomentCategory;
  recurrence: string;
  daysUntilTarget: number | null;
  linkedProductId?: string;
  linkedProductName?: string;
  linkedRequestsCount: number;
  linkedAssetsCount: number;
  creativeCoverageStatus: "covered" | "in_progress" | "needs_creative" | "cancelled" | "completed";
  previousTargetDate?: string;
  postponedReason?: string;
}

export interface BrandCreativePlan {
  workspaceId: string;
  industry?: CanonicalBrandIndustry;
  brandProfile: {
    brandName: string;
    tagline: string;
    industry: CanonicalBrandIndustry;
    industryLabel: string;
    subIndustry: string;
    geographicMarket: string;
    businessModel: string;
    audience: string;
    positioning: string;
    voiceTraits: string[];
    preferredTerms: string[];
    thingsToAvoid: string[];
    businessObjectives: string[];
    promotionalPriorities: string[];
    platforms: string[];
  };
  designTokens: BrandDesignTokenSnapshot;
  industryProfile: BrandIndustryDefinition;
  readiness: {
    score: number;
    completedCount: number;
    totalCount: number;
    missingItems: string[];
    readyForProduction: boolean;
  };
  creativeOpportunities: BrandCreativeOpportunityItem[];
  opportunities?: BrandCreativeOpportunityItem[];
  kits: BrandKitPlanItem[];
  moments: BrandBusinessMomentView[];
  products: Array<ProductService & { linkedRequestsCount: number; linkedAssetsCount: number }>;
  activeJobs: ProductionJob[];
  brandAssets: Asset[];
  stats: {
    suggested: number;
    planned: number;
    deferred: number;
    dismissed: number;
    requested: number;
    inProduction: number;
    awaitingReview: number;
    revisionRequested: number;
    approved: number;
    delivered: number;
    upcomingMoments: number;
  };
  entitlementContext: {
    planTier: string;
    isPro: boolean;
    revisionLimit: number;
    capabilities: string[];
  };
  warnings: string[];
}

export type WorkspaceNavKey =
  | 'home'
  | 'projects'
  | 'music'
  | 'content'
  | 'library'
  | 'requests'
  | 'membership'
  | 'profile'
  | 'brand'
  | 'creative'
  | 'business'
  | 'documents';

export type ColorTheme = 'keedohub-red' | 'flame-gold' | 'neon-emerald' | 'royal-amethyst';
export type ThemeMode = 'dark' | 'light';

export interface ThemeOption {
  id: ColorTheme;
  name: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  badgeBg: string;
  badgeText: string;
  glowColor: string;
}

export interface RolloutDayAction {
  day: string;
  platform: string;
  contentType: string;
  concept: string;
  captionHook: string;
  timeToPost?: string;
  algorithmTip?: string;
  soundSnippet?: string;
  hashtags?: string[];
  priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM';
}

export interface RolloutPhase {
  phaseName: string;
  focus: string;
  timeframe: string;
  actions: RolloutDayAction[];
}

export interface RolloutPlan {
  tagline: string;
  diasporaAngle: string;
  phases: RolloutPhase[];
  studioProduction?: {
    serviceRequest: string;
    briefSummary: string;
    targetDeliverables: string[];
    status: string;
  };
  pressReleaseExcerpt: string;
  contentHooks: string[];
  hashtags?: string[];
  algorithmStrategy?: {
    soundBiteRule: string;
    retentionMetric: string;
    postingCadence: string;
    smartLinkTactic: string;
  };
  releaseChecklist?: {
    id: string;
    task: string;
    category: 'METADATA' | 'CREATIVE' | 'EDITORIAL' | 'PROMO';
    deadline: string;
    completed: boolean;
  }[];
}

export interface BrandColor {
  name: string;
  hex: string;
  role: string;
}

export interface BrandCore {
  id: string;
  workspaceId: string;
  brandName: string;
  tagline: string;
  industry: string;
  identityType?: 'artist' | 'brand';
  archetype: string;
  logoAssets: {
    primaryLogoUrl: string;
    darkLogoUrl?: string;
    iconMarkUrl?: string;
    faviconUrl?: string;
  };
  colorPalette: BrandColor[];
  typographyPairing: {
    heading: string;
    body: string;
    monospace: string;
  };
  visualDirection: {
    aestheticKeywords: string[];
    moodSummary: string;
    imageryGuidelines: string;
    dos: string[];
    donts: string[];
  };
  voiceAndTone: {
    traits: string[];
    doSay: string[];
    dontSay: string[];
    vocabulary: string[];
    communicationPrinciples: string[];
    guidingPrinciples?: string[];
  };
  audience: {
    primaryICP: string;
    targetSegments: string[];
    painPoints: string[];
    coreDesires: string[];
    demographics?: string;
  };
  positioning: {
    marketCategory: string;
    valueProposition: string;
    uniqueSellingPoints: string[];
    competitorDifferentiators: string[];
    positioningStatement: string;
  };
  // Flattened accessors for compatibility
  mission?: string;
  typography?: { heading?: string; body?: string };
  contentPillars?: string[];
  targetAudience?: string;
  valueProposition?: string;
  positioningStatement?: string;
  brandGuidelinesText?: string;
  updatedAt: string;
}

export interface EPKData {
  artistName: string;
  genre: string;
  hometown: string;
  tagline: string;
  heroImage?: string;
  bioShort: string;
  bioFull: string;
  monthlyListeners: string;
  totalStreams: string;
  instagramFollowers: string;
  tiktokFollowers: string;
  keyTracks: { title: string; duration: string; streams: string; dsp: string }[];
  pressQuotes: { quote: string; source: string }[];
  bookingEmail: string;
  management: string;
}

export interface LegalContract {
  id: string;
  title: string;
  category: 'Music' | 'Design' | 'Business' | 'Creator';
  description: string;
  templateText: string;
}

export interface IntelArticle {
  id: string;
  title: string;
  category: string;
  readTime: string;
  date: string;
  author: string;
  summary: string;
  tags: string[];
  content: string[];
}

// 1. Lyric Studio Types
export interface LyricLine {
  id: string;
  timeMs: number; // e.g. 14500 (14.5s)
  timeFormatted: string; // "00:14.50"
  text: string;
  section?: 'intro' | 'verse' | 'pre-chorus' | 'chorus' | 'hook' | 'bridge' | 'outro';
}

export interface LyricProject {
  title: string;
  artist: string;
  bpm: number;
  genre: string;
  lines: LyricLine[];
  theme: 'cyber-crimson' | 'golden-afro' | 'neon-midnight' | 'minimal-noir' | 'cassette-lofi' | 'acid-green';
  fontStyle: 'space-grotesk' | 'cinematic-serif' | 'mono-terminal' | 'bold-impact';
  showWaveform: boolean;
  glowIntensity: 'subtle' | 'vibrant' | 'hyper';
}

// 3. Audio Mastering & Loudness Types
export interface MasteringReport {
  integratedLufs: number; // e.g. -14.2
  truePeakDbfs: number; // e.g. -0.8
  dynamicRangeDr: number; // e.g. 9
  stereoWidthPct: number; // e.g. 110%
  lowEndMonoCheck: 'PASS' | 'WARNING' | 'FAIL';
  clippingAlert: boolean;
  dspCompatibility: {
    spotify: 'OPTIMAL' | 'TOO_LOUD' | 'TOO_QUIET';
    appleMusic: 'OPTIMAL' | 'TOO_LOUD' | 'TOO_QUIET';
    youtube: 'OPTIMAL' | 'TOO_LOUD' | 'TOO_QUIET';
    clubDJ: 'OPTIMAL' | 'TOO_LOUD' | 'TOO_QUIET';
  };
  recommendations: string[];
}

// 4. Splits & Royalty Calculator Types
export interface CollaboratorSplit {
  id: string;
  name: string;
  role: 'Primary Artist' | 'Music Producer' | 'Featured Artist' | 'Songwriter / Topliner' | 'Mixing / Mastering' | 'Executive Producer';
  masterPercentage: number;
  publishingPercentage: number;
  ipiNumber: string;
  proAffiliation: 'BMI' | 'ASCAP' | 'PRS' | 'SAMRO' | 'MCSN' | 'SOCAN' | 'Other';
  payoutWallet: string;
}

// 5. Smart Link & Pre-Save Hub Types
export interface PresavePageData {
  title: string;
  artist: string;
  releaseDate: string;
  coverArtUrl: string;
  bioSnippet: string;
  audioPreviewUrl?: string;
  vanitySlug: string;
  themeStyle: 'dark-crimson' | 'emerald-glow' | 'sunset-gold' | 'glass-minimal';
  dspLinks: {
    spotify: string;
    appleMusic: string;
    audiomack: string;
    youtubeMusic: string;
    boomplay: string;
    deezer: string;
    tidal: string;
    soundcloud: string;
  };
}

export interface FanLead {
  id: string;
  email: string;
  phone: string;
  country: string;
  subscribedAt: string;
}

// ==========================================
// PHASE 7: KEEDOHUB STUDIO (CREATIVE SERVICES OS)
// ==========================================

export type StudioServiceCategory = 
  | 'brand_identity'
  | 'business_documents'
  | 'cover_design'
  | 'web_ui_ux'
  | 'social_media'
  | 'print_design'
  | 'motion_animation'
  | 'artist_promotion'
  | 'digital_marketing'
  | 'content_creation'
  | 'custom_creative';

export type StudioRequestStatus = 
  | 'REQUEST'
  | 'BRIEF'
  | 'REVIEW'
  | 'QUOTE_PENDING'
  | 'QUOTE_SENT'
  | 'CLIENT_APPROVED'
  | 'PROJECT_ACTIVE'
  | 'IN_PRODUCTION'
  | 'DELIVERABLE_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED';

export type StudioQuoteStatus = 
  | 'DRAFT'
  | 'SENT'
  | 'VIEWED'
  | 'APPROVED'
  | 'DECLINED'
  | 'EXPIRED';

export type StudioProjectStatus = 
  | 'PLANNING'
  | 'PRODUCTION'
  | 'REVIEW'
  | 'REVISION'
  | 'APPROVAL'
  | 'DELIVERY'
  | 'COMPLETED';

export type StudioDeliverableStatus = 
  | 'in_progress'
  | 'ready_for_review'
  | 'revision_requested'
  | 'approved'
  | 'delivered';

export type StudioRevisionStatus = 
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'READY_FOR_REVIEW'
  | 'ACCEPTED';

export interface StudioBrief {
  serviceCategory: StudioServiceCategory;
  title: string;
  // Specific to category
  artistOrBrandName?: string;
  releaseTitle?: string;
  genreOrIndustry?: string;
  concept?: string;
  visualDirection?: string;
  references?: string[];
  dimensions?: string;
  targetAudience?: string;
  positioning?: string;
  personalityTraits?: string[];
  identityAssetsRequired?: string[];
  durationSeconds?: number;
  motionFormat?: string;
  aspectRatio?: string;
  scriptOrHook?: string;
  requiredDeliverables?: string[];
  deadline?: string;
  targetBudget?: number;
  currency?: 'USD' | 'NGN';
  additionalNotes?: string;
  // AI assist metadata
  aiAssisted?: boolean;
  aiSuggestedQuestions?: string[];
  aiClarifications?: string[];
  missingElementsDetected?: string[];
}

export interface StudioRequest {
  id: string;
  workspaceId: string;
  userId: string;
  serviceId: StudioServiceCategory;
  serviceName: string;
  title: string;
  origin: 'direct' | 'artist_release' | 'brand_campaign' | 'brain_assisted';
  releaseId?: string;
  releaseTitle?: string;
  campaignId?: string;
  campaignTitle?: string;
  brief: StudioBrief;
  status: StudioRequestStatus;
  quoteId?: string;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioQuote {
  id: string;
  workspaceId: string;
  requestId: string;
  projectId?: string;
  serviceName: string;
  scopeSummary: string;
  deliverables: string[];
  price: number;
  currency: 'USD' | 'NGN';
  timeline: string; // e.g. "48-72 Hours", "3-5 Business Days"
  revisionAllowance: number;
  notes: string;
  expirationDate: string;
  status: StudioQuoteStatus;
  approvedAt?: string;
  approvedBy?: string;
  declinedAt?: string;
  declinedReason?: string;
  clarificationNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioDeliverable {
  id: string;
  projectId: string;
  workspaceId: string;
  name: string;
  description: string;
  format: string; // e.g. "PNG (3000x3000px)", "MP4 4K", "Figma Design System", "PDF Manual"
  version: string; // e.g. "V1", "V2", "Final Master"
  status: StudioDeliverableStatus;
  assetId?: string; // Connected to Asset Vault
  assetUrl?: string;
  previewUrl?: string;
  fileSize?: number;
  dueDate: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  approvedAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRevision {
  id: string;
  projectId: string;
  deliverableId: string;
  deliverableName?: string;
  workspaceId: string;
  userId: string;
  version: string;
  reason: string;
  requestedChanges: string;
  status: StudioRevisionStatus;
  createdAt: string;
  resolvedAt?: string;
}

export interface StudioMessage {
  id: string;
  workspaceId: string;
  projectId?: string;
  requestId?: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'producer' | 'lead_designer' | 'studio_admin';
  content: string;
  attachments?: { id: string; name: string; url: string; category?: string }[];
  createdAt: string;
}

export interface StudioProject {
  id: string;
  workspaceId: string;
  requestId: string;
  quoteId: string;
  releaseId?: string;
  campaignId?: string;
  title: string;
  serviceCategory: StudioServiceCategory;
  status: StudioProjectStatus;
  budget: number;
  currency: 'USD' | 'NGN';
  deadline: string;
  brief: StudioBrief;
  deliverables: StudioDeliverable[];
  revisions: StudioRevision[];
  messages: StudioMessage[];
  milestones: { id: string; title: string; targetDate: string; completed: boolean }[];
  leadProducer: { name: string; role: string; avatarUrl: string };
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// PHASE 8: CREATIVE MEMORY & LONG-TERM INTELLIGENCE
// ==========================================

export type CreativeMemoryCategory = 
  | 'identity'      // artist, creator, brand, business, startup identity
  | 'preference'    // visual preferences, tone, writing style, recurring formats
  | 'strategy'      // audience ICP, positioning, recurring objectives, playbooks
  | 'project'       // key decisions, approved directions, requirements
  | 'asset'         // relationships to vault assets, color palettes, cover specs
  | 'rule';         // do say, don't say, guardrails, non-negotiable standards

export type CreativeMemoryScope = 
  | 'workspace'     // global to workspace
  | 'identity'      // identity-specific
  | 'release'       // release-specific
  | 'campaign'      // campaign-specific
  | 'project'       // project-specific
  | 'content'       // content-specific
  | 'studio_project'; // studio order/deliverable specific

export type CreativeMemorySource = 
  | 'user_explicit'    // created directly by user
  | 'ai_extracted'     // proposed by AI and approved by user
  | 'studio_decision'  // derived from studio production decisions
  | 'system_inferred'; // verified system pattern

export interface CreativeMemoryItem {
  id: string;
  workspaceId: string;
  userId?: string;
  category: CreativeMemoryCategory;
  scope: CreativeMemoryScope;
  entityType?: 'release' | 'campaign' | 'project' | 'studio_project' | 'identity' | 'product' | 'asset';
  entityId?: string;
  entityName?: string;
  title: string;
  content: string;
  tags: string[];
  source: CreativeMemorySource;
  confidence: number; // 0 - 100
  status: 'active' | 'archived';
  isPinned: boolean; // Marked as Key Memory
  supersedesMemoryId?: string; // Creative evolution: old era/positioning
  supersededByMemoryId?: string;
  assetReferenceId?: string;
  assetReferenceName?: string;
  assetReferenceUrl?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryCandidate {
  id: string;
  workspaceId: string;
  title: string;
  content: string;
  category: CreativeMemoryCategory;
  scope: CreativeMemoryScope;
  entityType?: string;
  entityId?: string;
  entityName?: string;
  sourceContext: string;
  confidence: number;
  tags: string[];
  status: 'pending' | 'saved' | 'dismissed';
  createdAt: string;
}

export interface MemoryBlockRule {
  id: string;
  workspaceId: string;
  pattern: string;
  reason: string;
  createdAt: string;
}

export interface MemoryRetrievalResult {
  memories: CreativeMemoryItem[];
  relevanceScores: Record<string, number>;
  usedMemorySummaries: string[];
  retrievalReasons: Record<string, string>;
}

// ==========================================
// PHASE 9: CREATIVE RADAR & PROACTIVE INTELLIGENCE
// ==========================================

export type RadarSeverity = 'critical' | 'high' | 'medium' | 'low';
export type RadarSignalStatus = 'new' | 'acknowledged' | 'actioned' | 'dismissed' | 'expired';
export type RadarCategory = 'release' | 'campaign' | 'project' | 'content' | 'asset' | 'studio' | 'system';

export type RadarSignalType =
  // Artist / Release Signals
  | 'release_approaching'
  | 'release_readiness_blocker'
  | 'release_content_gap'
  | 'release_asset_gap'
  | 'release_task_deadline'
  | 'release_studio_dependency'
  // Brand / Campaign Signals
  | 'campaign_launch_approaching'
  | 'campaign_readiness_blocker'
  | 'campaign_hero_asset_missing'
  | 'campaign_content_gap'
  | 'campaign_milestone_incomplete'
  | 'campaign_approval_pending'
  | 'campaign_task_overdue'
  | 'campaign_product_unlinked'
  | 'campaign_studio_blocker'
  // Project Signals
  | 'project_task_overdue'
  | 'project_milestone_blocked'
  | 'project_deadline_approaching'
  | 'project_pending_review'
  | 'project_revision_pending'
  | 'project_inactive'
  // Content Signals
  | 'content_pipeline_empty'
  | 'content_stuck_draft'
  | 'content_gap'
  | 'content_unutilized_asset'
  | 'content_schedule_conflict'
  // Asset Signals
  | 'asset_missing_connection'
  | 'asset_missing_requirement'
  | 'asset_approval_pending'
  | 'asset_duplicate_detected'
  // Studio Signals
  | 'studio_request_unreviewed'
  | 'studio_quote_pending_approval'
  | 'studio_feedback_pending'
  | 'studio_revision_in_progress'
  | 'studio_deliverable_approaching'
  | 'studio_delivery_pending_approval'
  // System / General
  | 'system_configuration_needed';

export interface RadarAffectedEntity {
  type: 'release' | 'campaign' | 'project' | 'content' | 'asset' | 'studio_request' | 'studio_quote' | 'studio_project' | 'studio_deliverable' | 'workspace';
  id: string;
  name: string;
  secondaryInfo?: string;
}

export interface RadarRecommendedAction {
  type: 'navigate_tab' | 'open_modal' | 'ask_brain' | 'create_task' | 'generate_content' | 'request_studio';
  label: string;
  targetTab?: ActiveTab;
  actionDescription?: string;
  payload?: Record<string, any>;
}

export interface RadarSignal {
  id: string;
  workspaceId: string;
  fingerprint: string; // Deterministic deduplication key
  category: RadarCategory;
  type: RadarSignalType;
  severity: RadarSeverity;
  priority: number; // 0 to 100 calculated score
  title: string;
  explanation: string;
  details?: string;
  affectedEntity: RadarAffectedEntity;
  recommendedAction: RadarRecommendedAction;
  status: RadarSignalStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  acknowledgedAt?: string;
  actionedAt?: string;
  dismissedAt?: string;
  metadata?: Record<string, any>;
}

export interface RadarDigest {
  workspaceId: string;
  generatedAt: string;
  headline: string;
  totalActiveSignals: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  topAttentionItems: RadarSignal[];
  recommendationsSummary: string[];
}

export interface RadarStats {
  totalActive: number;
  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  byCategory: {
    release: number;
    campaign: number;
    project: number;
    content: number;
    asset: number;
    studio: number;
  };
  byStatus: {
    new: number;
    acknowledged: number;
    actioned: number;
    dismissed: number;
  };
}

// ==========================================
// PHASE 10: UNIFIED COMMAND CENTER & CROSS-OS INTELLIGENCE
// ==========================================

export interface NextActionItem {
  id: string;
  title: string;
  reason: string;
  urgency: 'critical' | 'high' | 'medium' | 'low';
  category: 'release' | 'campaign' | 'studio' | 'project' | 'content' | 'asset' | 'system';
  actionTab: ActiveTab;
  actionLabel: string;
  entityId?: string;
  entityType?: string;
  badge: string;
}

export interface CommandCenterItem {
  id: string;
  title: string;
  subtitle: string;
  type: 'release' | 'campaign' | 'project' | 'content' | 'task' | 'milestone' | 'studio' | 'radar';
  status: string;
  urgency: 'critical' | 'high' | 'medium' | 'low';
  dueDate?: string;
  actionTab: ActiveTab;
  actionLabel: string;
  entityId?: string;
  progress?: number;
  badge?: string;
}

export interface EntityRelationConnection {
  targetType: 'release' | 'campaign' | 'project' | 'content' | 'asset' | 'task' | 'studio_request' | 'radar_signal';
  targetId: string;
  targetTitle: string;
  relationship: string;
  actionTab: ActiveTab;
  status?: string;
}

export interface EntityRelationNode {
  id: string;
  entityType: 'release' | 'campaign' | 'product' | 'project';
  title: string;
  subtitle?: string;
  status: string;
  actionTab: ActiveTab;
  connections: EntityRelationConnection[];
}

export interface GlobalSearchResultItem {
  id: string;
  type: 'release' | 'campaign' | 'project' | 'content' | 'asset' | 'task' | 'milestone' | 'studio_request' | 'product' | 'service' | 'memory';
  title: string;
  subtitle: string;
  badge: string;
  actionTab: ActiveTab;
  actionLabel: string;
  matchReason?: string;
  data?: any;
}

export interface CommandCenterData {
  workspaceId: string;
  identityType: IdentityType;
  workspaceName: string;
  summary: {
    healthScore: number;
    counts: {
      releases: number;
      campaigns: number;
      projects: number;
      contentItems: number;
      studioRequests: number;
      assets: number;
      tasks: number;
      milestones: number;
      activeRadarSignals: number;
      activeBlockers: number;
    };
  };
  performancePulse?: {
    trend: 'up' | 'down' | 'stable';
    percentage: number;
    label: string;
    status?: string;
    topInsight?: string;
  };
  today: {
    priority: CommandCenterItem[];
    upcoming: CommandCenterItem[];
    blocked: CommandCenterItem[];
    recentlyCompleted: CommandCenterItem[];
    nextActions: NextActionItem[];
  };
  activeEntities: {
    activeRelease?: Release;
    releaseReadiness?: ReleaseReadinessSummary;
    activeCampaign?: Campaign;
    campaignReadiness?: CampaignReadinessSummary;
    activeProjects: Project[];
    activeStudioRequests: StudioRequest[];
    upcomingContent: ContentItem[];
  };
  radarDigest: RadarDigest | null;
  recentActivity: ActivityLog[];
  relationshipGraph: EntityRelationNode[];
}

// ==========================================
// PHASE 11: ANALYTICS & GROWTH INTELLIGENCE
// ==========================================

export type PerformanceMetricSource = 'manual' | 'imported' | 'api' | 'calculated';

export interface PerformanceMetricsData {
  views?: number | null;
  reach?: number | null;
  impressions?: number | null;
  engagement?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
  clicks?: number | null;
  conversions?: number | null;
  streams?: number | null;
  downloads?: number | null;
  revenue?: number | null;
  spend?: number | null;
}

export interface PerformanceMetric {
  id: string;
  workspaceId: string;
  entityType: 'content' | 'release' | 'campaign' | 'project' | 'product' | 'studio' | 'platform';
  entityId: string;
  entityTitle: string;
  platform: ContentPlatform;
  format?: string;
  metricDate: string;
  source: PerformanceMetricSource;
  isVerified: boolean;
  metrics: PerformanceMetricsData;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type GrowthInsightConfidence = 'high' | 'medium' | 'experimental';
export type GrowthInsightStatus = 'active' | 'applied' | 'saved_to_memory' | 'dismissed';
export type GrowthInsightCategory = 
  | 'content_format' 
  | 'platform_momentum' 
  | 'campaign_roi' 
  | 'release_velocity' 
  | 'audience_behavior' 
  | 'growth_opportunity';

export interface GrowthInsight {
  id: string;
  workspaceId: string;
  title: string;
  explanation: string;
  evidence: string;
  relatedEntity: {
    type: 'content' | 'campaign' | 'release' | 'platform' | 'pillar' | 'format' | 'product' | 'workspace';
    id?: string;
    name: string;
  };
  confidence: GrowthInsightConfidence;
  category: GrowthInsightCategory;
  status: GrowthInsightStatus;
  recommendedAction: {
    label: string;
    actionType: 'navigate_tab' | 'create_content' | 'adjust_campaign' | 'save_memory' | 'ask_brain';
    targetTab?: ActiveTab;
    payload?: Record<string, any>;
  };
  savedMemoryId?: string;
  generatedAt: string;
}

export type WorkspaceGoalCategory = 'release' | 'campaign' | 'content' | 'engagement' | 'conversion' | 'audience' | 'creative' | 'identity' | 'opportunities' | 'live' | 'custom';
export type WorkspaceGoalStatus = 'on_track' | 'at_risk' | 'behind' | 'achieved';

export interface WorkspaceGoal {
  id: string;
  workspaceId: string;
  title: string;
  category: WorkspaceGoalCategory;
  targetMetric: 'views' | 'streams' | 'content_count' | 'engagement_rate' | 'conversions' | 'reach' | 'revenue' | 'milestones' | 'fans' | 'releases' | 'custom';
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline?: string;
  timeframe?: string;
  targetOutcome?: string;
  objectiveArea?: string;
  releaseId?: string;
  notes?: string;
  completedAt?: string;
  entityId?: string;
  entityType?: 'release' | 'campaign' | 'platform' | 'workspace';
  status: WorkspaceGoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ContentPerformanceItem {
  content: ContentItem;
  metrics: PerformanceMetricsData;
  totalViews: number;
  totalEngagement: number;
  engagementRate: number;
  metricCount: number;
  lastUpdated?: string;
  format: string;
  platform: ContentPlatform;
  pillar?: string;
  hook?: string;
  isTopPerformer: boolean;
}

export interface FormatPerformanceSummary {
  format: string;
  contentCount: number;
  totalViews: number;
  avgViews: number;
  avgEngagementRate: number;
  topItemTitle?: string;
  topPerformingSample?: string;
}

export interface PlatformPerformanceSummary {
  platform: ContentPlatform;
  contentCount: number;
  totalViews: number;
  totalReach: number;
  totalEngagement: number;
  avgEngagementRate: number;
  totalStreams?: number;
  totalConversions?: number;
  shareOfTotalViews?: number;
  topPerformingTitle?: string;
}

export interface PillarPerformanceSummary {
  pillar: string;
  pillarName?: string;
  contentCount: number;
  totalViews: number;
  avgViews?: number;
  avgEngagementRate: number;
}

export interface CampaignPerformanceSummary {
  campaignId: string;
  title: string;
  status: string;
  impressions: number;
  leadsOrSales: number;
  revenue: number;
  spend: number;
  roi: number;
}

export interface ReleasePerformanceSummary {
  releaseId: string;
  title: string;
  stage: string;
  streams: number;
  saves: number;
  contentCount: number;
  momentumScore: number;
}

export interface PerformanceTrendPoint {
  date: string;
  views: number;
  reach: number;
  engagementRate: number;
  streams?: number;
}

export interface TopContentItemSummary {
  contentId: string;
  title: string;
  platform: ContentPlatform;
  format: string;
  views: number;
  engagementRate: number;
  conversions: number;
  source: PerformanceMetricSource;
  metricDate?: string;
  isVerified?: boolean;
}

export interface HookPerformanceSummary {
  hookText: string;
  contentId: string;
  contentTitle: string;
  views: number;
  engagementRate: number;
  platform: string;
}

export interface CampaignAnalyticsSummary {
  campaign: Campaign;
  totalViews: number;
  totalReach: number;
  totalEngagement: number;
  totalClicks: number;
  totalConversions: number;
  totalSpend: number;
  conversionRate: number;
  roi?: number;
  contentContributions: {
    contentId: string;
    title: string;
    platform: string;
    views: number;
    engagement: number;
  }[];
  platformBreakdown: {
    platform: ContentPlatform;
    views: number;
    conversions: number;
  }[];
  goalsProgress: {
    impressionsProgress: number;
    leadsProgress: number;
    salesProgress: number;
  };
}

export interface ReleaseAnalyticsSummary {
  release: Release;
  totalEstimatedStreams: number;
  totalSocialViews: number;
  totalSocialEngagement: number;
  contentCount: number;
  campaignsCount: number;
  platformBreakdown: {
    platform: string;
    views: number;
    engagement: number;
  }[];
  contentFunnel: {
    contentId: string;
    title: string;
    platform: string;
    views: number;
    engagementRate: number;
    stage?: string;
  }[];
  timelineEvents: {
    date: string;
    label: string;
    type: 'milestone' | 'content_drop' | 'campaign_push' | 'metric_spike';
    value?: string;
  }[];
}

export interface PerformanceTimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  category: 'release_drop' | 'content_publish' | 'campaign_launch' | 'metric_spike' | 'milestone_achieved';
  relatedEntityType: 'release' | 'campaign' | 'content' | 'platform';
  relatedEntityId?: string;
  impactMetrics?: {
    views?: number;
    engagementRate?: number;
    streams?: number;
    changePercent?: number;
  };
}

export interface ComparativeAnalysisResult {
  compareType: 'content' | 'campaign' | 'release' | 'platform' | 'period';
  itemA: {
    id: string;
    title: string;
    subtitle?: string;
    views: number;
    reach: number;
    engagementRate: number;
    conversions?: number;
    streams?: number;
    additional?: Record<string, any>;
  };
  itemB: {
    id: string;
    title: string;
    subtitle?: string;
    views: number;
    reach: number;
    engagementRate: number;
    conversions?: number;
    streams?: number;
    additional?: Record<string, any>;
  };
  winnerKey?: 'itemA' | 'itemB' | 'tie';
  variance: {
    viewsDiff: number;
    viewsPercent: number;
    engagementRateDiff: number;
    engagementRatePercent: number;
  };
  takeaway: string;
  recommendation: string;
}

export interface GrowthOpportunityItem {
  id: string;
  title: string;
  category: 'winning_format' | 'strong_asset' | 'underused_platform' | 'rising_pillar' | 'release_momentum' | 'campaign_efficiency';
  summary: string;
  evidence: string;
  potentialImpact: 'high' | 'medium' | 'transformational';
  actionLabel: string;
  actionTab: ActiveTab;
  actionPayload?: Record<string, any>;
}

export interface AnalyticsSummaryDashboard {
  workspaceId: string;
  identityType: IdentityType;
  totalViews: number;
  totalReach: number;
  avgEngagementRate: number;
  totalStreams: number;
  totalConversions: number;
  totalRecordedMetrics: number;
  sourcesBreakdown: {
    manual: number;
    imported: number;
    api: number;
    calculated: number;
  };
  topContent: ContentPerformanceItem[];
  formatPerformance: FormatPerformanceSummary[];
  platformPerformance: PlatformPerformanceSummary[];
  pillarPerformance: PillarPerformanceSummary[];
  topHooks: HookPerformanceSummary[];
  insights: GrowthInsight[];
  opportunities: GrowthOpportunityItem[];
  goals: WorkspaceGoal[];
  recentTimeline: PerformanceTimelineEvent[];
}

export interface CommandCenterPerformancePulse {
  headline: string;
  status: 'strong' | 'stable' | 'needs_attention';
  signals: {
    label: string;
    type: 'positive' | 'neutral' | 'warning';
    detail: string;
  }[];
  topInsight?: {
    title: string;
    recommendation: string;
  };
  topPerformerSummary?: string;
  goalsSummary: {
    total: number;
    onTrack: number;
    atRisk: number;
  };
}

// ==========================================
// PHASE 15: COLLABORATION, APPROVALS & REVISIONS
// ==========================================

export type MemberRole = 'owner' | 'admin' | 'editor' | 'member' | 'collaborator' | 'client' | 'viewer';

export interface MemberPermissions {
  canManageWorkspace: boolean;
  canManageMembers: boolean;
  canEditEntities: boolean;
  canApprove: boolean;
  canRequestChanges: boolean;
  canComment: boolean;
  canViewInternalNotes: boolean;
  canAccessStudio: boolean;
  canAccessBilling: boolean;
}

export interface MemberAccessScope {
  allEntities: boolean;
  projectIds?: string[];
  releaseIds?: string[];
  campaignIds?: string[];
  studioProjectIds?: string[];
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: MemberRole;
  title?: string;
  department?: string;
  status: 'active' | 'invited' | 'suspended';
  invitedAt?: string;
  joinedAt?: string;
  permissions: MemberPermissions;
  accessScope: MemberAccessScope;
  createdAt: string;
  updatedAt: string;
}

export interface CommentAttachment {
  id: string;
  name: string;
  url: string;
  size?: number;
  mimeType?: string;
}

export interface CommentReaction {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface CommentItem {
  id: string;
  workspaceId: string;
  entityType: 'studio_deliverable' | 'studio_quote' | 'studio_project' | 'project' | 'release' | 'campaign' | 'content_item' | 'task' | 'asset' | 'custom';
  entityId: string;
  entityTitle: string;
  parentId?: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  authorAvatar?: string;
  authorRole: MemberRole;
  content: string;
  isInternal: boolean;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: string;
  attachments?: CommentAttachment[];
  reactions?: CommentReaction[];
  timestampMarker?: string;
  canvasCoordinate?: { x: number; y: number };
  createdAt: string;
  updatedAt: string;
  replies?: CommentItem[];
}

export type ApprovalStatus = 'pending' | 'approved' | 'changes_requested' | 'declined' | 'cancelled';
export type ApprovalDecisionType = 'approved' | 'changes_requested' | 'declined';

export interface ApprovalDecision {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: MemberRole;
  decision: ApprovalDecisionType;
  feedback?: string;
  actionItems?: string[];
  decidedAt: string;
}

export interface ApprovalRequest {
  id: string;
  workspaceId: string;
  entityType: 'studio_deliverable' | 'studio_quote' | 'studio_project' | 'project' | 'release' | 'campaign' | 'content_item' | 'custom';
  entityId: string;
  entityTitle: string;
  title: string;
  description?: string;
  requestedBy: {
    id: string;
    name: string;
    email: string;
    role: MemberRole;
  };
  requiredReviewers: Array<{
    userId?: string;
    email: string;
    name?: string;
    role: MemberRole;
    hasDecided: boolean;
    decision?: ApprovalDecisionType;
  }>;
  status: ApprovalStatus;
  urgency: 'critical' | 'high' | 'medium' | 'low';
  dueDate?: string;
  version?: string;
  decisions: ApprovalDecision[];
  finalApprovedAt?: string;
  finalApprovedBy?: string;
  actionTab?: ActiveTab;
  actionLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RevisionItem {
  id: string;
  workspaceId: string;
  entityType: 'studio_deliverable' | 'project' | 'release' | 'campaign' | 'content_item' | 'custom';
  entityId: string;
  entityTitle: string;
  versionNumber: number;
  versionLabel: string;
  previousVersionLabel?: string;
  authorId: string;
  authorName: string;
  summaryOfChanges: string;
  assetUrl?: string;
  assetPreviewUrl?: string;
  diffSummary?: string;
  approvalRequestId?: string;
  status: 'draft' | 'in_review' | 'approved' | 'superseded';
  createdAt: string;
}

export interface CollaborationSummary {
  workspaceId: string;
  totalComments: number;
  unresolvedComments: number;
  internalComments: number;
  clientVisibleComments: number;
  pendingApprovalsCount: number;
  approvedCount: number;
  changesRequestedCount: number;
  totalRevisions: number;
  activeMembersCount: number;
  clientMembersCount: number;
}

export interface FeedbackSummaryResult {
  summary: string;
  positiveHighlights: string[];
  actionableChangesRequested: string[];
  keyQuestions: string[];
  overallSentiment: 'positive' | 'neutral' | 'mixed' | 'action_required';
  recommendedNextStep: string;
  disclaimer: string;
}

// ==========================================
// PHASE 16: ADMIN CONTROL CENTER TYPES
// ==========================================

export type SystemAdminRole = 'super_admin' | 'admin' | 'support' | 'user';

export interface AdminUserSummary {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  systemRole: SystemAdminRole;
  status: 'active' | 'suspended';
  suspendedReason?: string;
  suspendedAt?: string;
  workspaceCount: number;
  workspaces: {
    id: string;
    name: string;
    slug: string;
    role: MemberRole;
    identityType: IdentityType;
    status: 'active' | 'archived' | 'suspended';
  }[];
  recentActivity?: { id?: string; action: string; details?: string; entityType?: string; createdAt?: string; timestamp?: string }[];
  createdAt: string;
  lastLoginAt?: string;
}

export interface AdminWorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  identityType: IdentityType;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  memberCount: number;
  projectCount: number;
  releaseCount: number;
  campaignCount: number;
  deliverableCount: number;
  assetCount: number;
  memoryCount: number;
  status: 'active' | 'archived' | 'suspended';
  suspendedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogItem {
  id: string;
  adminUserId: string;
  adminEmail: string;
  adminName: string;
  adminRole: SystemAdminRole;
  action: string;
  targetType: 'user' | 'workspace' | 'feature_flag' | 'system' | 'support' | 'security' | 'brand_room' | 'brand_creative_catalog' | 'cms' | 'creative_request' | 'production_job' | 'asset' | 'billing';
  targetId: string;
  targetName?: string;
  details: string | Record<string, any>;
  ipAddress?: string;
  result: 'success' | 'denied' | 'failed';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  workspaceId: string;
  workspaceName: string;
  userId: string;
  userEmail: string;
  userName: string;
  category: 'sync_error' | 'asset_storage' | 'approval_stuck' | 'billing' | 'account_access' | 'feature_inquiry';
  priority: 'critical' | 'high' | 'medium' | 'low';
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  diagnosticData?: {
    clientVersion?: string;
    identityType?: IdentityType;
    storageUsageBytes?: number;
    recentErrorCount?: number;
    openApprovalsCount?: number;
    stalledDeliverablesCount?: number;
    rawDiagnostics?: Record<string, any>;
  };
  assignedToAdmin?: string;
  assignedAdminName?: string;
  resolutionNotes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  category: 'ai' | 'studio' | 'core' | 'distribution' | 'growth' | 'security';
  enabled: boolean;
  rolloutPercentage: number;
  allowedIdentities?: IdentityType[];
  requiresRole?: SystemAdminRole;
  updatedAt: string;
  updatedBy?: string;
}

export interface PlatformSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowNewSignups: boolean;
  systemNoticeBanner: {
    enabled: boolean;
    type: 'info' | 'warning' | 'critical';
    text: string;
  };
  maxUploadSizeMb: number;
  aiRateLimitPerMin: number;
  auditRetentionDays: number;
  updatedAt: string;
  updatedBy?: string;
}

export type AiProviderId = 'google_gemini' | 'openai';

export type AiFailureCategory =
  | 'request_rate_limit'
  | 'token_rate_limit'
  | 'daily_or_project_quota'
  | 'billing_or_credit_exhausted'
  | 'provider_auth_failed'
  | 'invalid_request'
  | 'model_unavailable'
  | 'safety_refusal'
  | 'provider_timeout'
  | 'provider_unavailable'
  | 'invalid_output'
  | 'provider_unconfigured'
  | 'cancelled'
  | 'deadline_exhausted'
  | 'provider_error';

export type AiCircuitState = 'closed' | 'open' | 'half_open';

export interface AiProviderGovernanceConfig {
  openAiFallbackEnabled?: boolean;
  allowFallbackOnQuotaExhausted: boolean;
  allowFallbackOnBillingErrors: boolean;
  allowedFallbackTaskIds?: string[];
  disabledFallbackTaskIds?: string[];
  maxPrimaryRetries: number;
  cooldownSeconds: number;
  requestTimeoutMs: number;
  updatedAt?: string;
  updatedBy?: string;
  envFallbackFlag?: boolean;
  effectiveOpenAiFallbackEnabled?: boolean;
}

export interface AiProviderRuntimeSnapshot {
  provider: AiProviderId;
  label: string;
  role: 'primary' | 'optional_fallback';
  configured: boolean;
  enabled: boolean;
  models: {
    text: string;
    reasoning?: string;
    image?: string;
  };
  circuitState: AiCircuitState;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  cooldownRemainingSeconds: number;
  lastErrorCategory: AiFailureCategory | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
  lastVerifiedAt: string | null;
  lastTestStatus: 'healthy' | 'error' | 'unconfigured' | 'untested';
  lastTestLatencyMs: number | null;
  lastTestMessage: string | null;
  resetAt: string | null;
}

export interface AiTaskDefinitionView {
  taskId: string;
  label: string;
  surface: string;
  audience: 'artist_workspace' | 'admin_hq' | 'internal_engine';
  modality: 'text' | 'structured_json' | 'image' | 'audio' | 'video';
  responseFormat: 'text' | 'markdown' | 'json_object' | 'json_schema' | 'image_binary' | 'roadmap';
  primaryProvider: 'google_gemini';
  primaryModelKind: 'text' | 'reasoning' | 'image' | 'none';
  openAiFallbackSupported: boolean;
  defaultAllowedForFallback: boolean;
  requiresSchemaValidation: boolean;
  maxInputChars: number;
  maxOutputTokens: number;
  costRisk: 'low' | 'medium' | 'high';
  eligibilityReason: string;
  effectiveFallbackAllowed: boolean;
  effectiveBlockReason?: string;
}

export interface AiExecutionTelemetryEvent {
  id: string;
  requestId: string;
  workspaceId?: string;
  taskId: string;
  provider: AiProviderId | 'deterministic_fallback';
  model: string;
  outcome: 'success' | 'fallback_success' | 'failed' | 'skipped';
  failureCategory?: AiFailureCategory;
  usedFallback: boolean;
  fallbackReasonCategory?: AiFailureCategory;
  attempts: number;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd: number | null;
  costBasis: 'estimated_from_reported_tokens' | 'estimated_from_chars' | 'not_reported' | 'zero_cost';
  createdAt: string;
}

export interface AiProvidersStatusSnapshot {
  config: AiProviderGovernanceConfig & {
    envFallbackFlag: boolean;
    effectiveOpenAiFallbackEnabled: boolean;
  };
  providers: AiProviderRuntimeSnapshot[];
  tasks: AiTaskDefinitionView[];
  telemetry: AiExecutionTelemetryEvent[];
  summaryStats: {
    totalEvents: number;
    geminiSuccessCount: number;
    openAiFallbackSuccessCount: number;
    failureCount: number;
    rateLimitCount: number;
  };
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  newUsersLast7Days: number;
  newUsersLast30Days: number;
  totalWorkspaces: number;
  activeWorkspaces: number;
  workspacesByIdentity: Record<IdentityType, number>;
  activeReleases: number;
  activeCampaigns: number;
  activeProjects: number;
  totalAssets: number;
  totalDeliverables: number;
  pendingApprovals: number;
  openSupportTickets: number;
  criticalTicketsCount: number;
  totalAuditEventsCount: number;
  systemHealth: {
    status: 'operational' | 'degraded' | 'maintenance';
    uptimeSeconds: number;
    memoryUsageMb: number;
    dbRecordsCount: number;
    lastPingAt: string;
    aiStatus: 'healthy' | 'unconfigured' | 'error';
    aiLatencyMs: number | null;
    activeTextModel?: string;
    dbEngine?: 'postgres' | 'json';
    databaseSizeKb: number;
    nodeVersion: string;
  };
  operationalQueues?: {
    unassignedRequests: number;
    pendingQcJobs: number;
    clientReviewJobs: number;
    blockedJobs: number;
    overdueJobs: number;
    failedPayments: number;
    pendingPayments: number;
    graceSubscriptions: number;
    pastDueSubscriptions: number;
    suspendedUsers: number;
    suspendedWorkspaces: number;
    outboxFailed: number;
    outboxPending: number;
    pendingDocumentRequests?: number;
    brandRoomDrafts: number;
    brandRoomApproved: number;
    cmsPublishedPosts: number;
  };
  operationalAlerts?: Array<{
    id: string;
    severity: 'critical' | 'warning' | 'info';
    title: string;
    detail: string;
    targetTab: string;
    count: number;
  }>;
  recentAuditLogs?: AdminAuditLogItem[];
  brandRoomSummary?: {
    totalAssets: number;
    approvedAssets: number;
    draftAssets: number;
    collectionsCount: number;
    manualPublishedCount: number;
  };
  catalogHealth?: {
    totalProductsServices: number;
    publishedBlogPosts: number;
    activeFeatureFlags: number;
  };
}

export interface WorkspaceDiagnosticReport {
  workspaceId: string;
  workspaceName: string;
  identityType: IdentityType;
  generatedAt: string;
  overallHealth: 'healthy' | 'warning' | 'critical';
  checks: {
    id: string;
    title: string;
    status: 'pass' | 'warning' | 'fail';
    details: string;
    itemCount?: number;
  }[];
  counts: {
    members: number;
    projects: number;
    releases: number;
    campaigns: number;
    contentItems: number;
    assets: number;
    studioDeliverables: number;
    approvalRequests: number;
    memories: number;
  };
  storageUsedBytes: number;
  recommendations: string[];
}

// ==========================================
// EXTERNAL INTEGRATION FRAMEWORK (PHASE: LAUNCH READINESS)
// ==========================================

export type IntegrationCategory = 'music_dsp';

export type MusicProviderId = 'spotify' | 'apple_music' | 'youtube_music';

export type IntegrationProviderId = MusicProviderId;

export type ConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'configuring'
  | 'config_required'
  | 'degraded'
  | 'expired'
  | 'revoked'
  | 'error';

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'success'
  | 'partial'
  | 'failed';

export type SyncFrequency = 'manual' | 'hourly' | 'daily' | 'realtime';

export type SyncTargetEntity = 'analytics' | 'content' | 'release' | 'campaign';

export interface ProviderScopeDefinition {
  id: string;
  name: string;
  description: string;
  isDefault?: boolean;
}

export interface IntegrationProviderDefinition {
  id: IntegrationProviderId;
  name: string;
  category: IntegrationCategory;
  description: string;
  icon: string;
  accentColor: string;
  authType: 'oauth2' | 'musickit' | 'api_key' | 'webhook';
  availableScopes: ProviderScopeDefinition[];
  targetEntities: SyncTargetEntity[];
  supportsAutoSync: boolean;
  docUrl: string;
  badge?: string;
  sandboxAvailable?: boolean;
  capabilitiesSummary?: string[];
  limitationsSummary?: string[];
}

export interface IntegrationConnection {
  id: string;
  workspaceId: string;
  providerId: IntegrationProviderId;
  category: IntegrationCategory;
  name: string;
  status: ConnectionStatus;
  connectedAt?: string;
  expiresAt?: string;
  accountIdentifier?: string; // Masked identifier, e.g. "acct_***8921", NEVER access tokens or secrets!
  grantedScopes: string[];
  syncFrequency: SyncFrequency;
  lastSyncAt?: string;
  lastSyncStatus: SyncStatus;
  lastError?: {
    code: string;
    message: string;
    timestamp: string;
  };
  syncCount: number;
  environment: 'production' | 'sandbox';
  metadata?: Record<string, any>;
}

export interface IntegrationSyncLog {
  id: string;
  workspaceId: string;
  connectionId: string;
  providerId: IntegrationProviderId;
  timestamp: string;
  status: SyncStatus;
  durationMs: number;
  recordsProcessed: number;
  targetEntities: SyncTargetEntity[];
  details: string;
  errorCode?: string;
  errorMessage?: string;
  triggeredBy: 'manual' | 'scheduled' | 'webhook';
}

export interface IntegrationsHealthOverview {
  totalConfigured: number;
  activeConnected: number;
  degradedCount: number;
  failedSyncs24h: number;
  overallStatus: 'ready' | 'degraded' | 'attention_needed';
  launchReadinessScore: number; // 0 - 100
  lastGlobalSyncAt?: string;
}

export type PlaylistPrivacyStatus = 'public' | 'unlisted' | 'private';

export interface ConnectedMusicProviderReadiness {
  provider: MusicProviderId;
  displayName: string;
  configured: boolean;
  authMethod: 'oauth2_pkce' | 'musickit_jwt' | 'google_oauth2';
  tierMode?: 'personal' | 'business';
  publicProductionAllowed: boolean;
  missingEnvVars: string[];
  redirectUri?: string;
  credentialSource?: 'spotify_env' | 'apple_music_env' | 'youtube_env' | 'google_fallback' | 'mixed' | 'unset';
  deprecatedFallbackActive?: boolean;
  approvalStatus?: string;
  featureSupport?: {
    catalogueSearch: boolean;
    profileOrChannelRead: boolean;
    playlistWrite: boolean;
    playback: boolean;
  };
  capabilities: string[];
  limitations: string[];
  honestDisclosure: string;
  quotaStatus: 'normal' | 'limited' | 'warning';
}

export interface ConnectedMusicAdminDiagnostics {
  generatedAt: string;
  appOrigin: string;
  appOriginSource?: 'APP_BASE_URL' | 'APP_URL_DEV' | 'request_host_dev' | 'localhost_dev' | 'unset' | 'conflict';
  appOriginValid?: boolean;
  appOriginConflict?: boolean;
  appOriginIssue?: string;
  encryptionKeyConfigured: boolean;
  encryption?: {
    configured: boolean;
    canEncryptNew: boolean;
    state: 'ready' | 'missing_dedicated_key' | 'invalid_key' | 'ephemeral_dev';
    activeKeyId: string | null;
    activeKeyFormat: 'hex32' | 'base64_32' | 'sha256_passphrase' | 'none' | 'invalid';
    previousKeysCount: number;
    legacyFallbackDecryptReady: boolean;
    legacySourcesAvailable: string[];
    issue?: string;
  };
  oauthStateStore?: {
    durable: boolean;
    mode: 'postgres' | 'json_dev' | 'unavailable';
    ready: boolean;
    issue?: string;
  };
  csp?: {
    appleMusicKitScriptAllowed: boolean;
    appleMusicKitFrameAllowed: boolean;
    scriptOrigins: string[];
    frameOrigins: string[];
  };
  providers: Array<
    ConnectedMusicProviderReadiness & {
      connectedWorkspacesCount: number;
      errorOrExpiredCount: number;
    }
  >;
  recentEvents: Array<{
    id: string;
    workspaceId: string;
    provider: MusicProviderId | 'system';
    action: string;
    status: 'success' | 'error' | 'info';
    message: string;
    createdAt: string;
  }>;
}

export interface ConnectedMusicConnectionView {
  id: string;
  workspaceId: string;
  provider: MusicProviderId;
  status: 'connected' | 'disconnected' | 'expired' | 'revoked' | 'error' | 'config_required';
  authMethod: 'oauth2_pkce' | 'musickit_jwt' | 'google_oauth2';
  accountDisplayName?: string;
  accountHandle?: string;
  externalAccountId?: string;
  externalProfileUrl?: string;
  avatarUrl?: string;
  countryOrStorefront?: string;
  grantedScopes: string[];
  tierMode?: 'personal' | 'business';
  tokenExpiresAt?: string;
  hasRefreshToken?: boolean;
  connectedAt?: string;
  lastVerifiedAt?: string;
  lastSyncAt?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  updatedAt: string;
}

export interface ConnectedMusicEventView {
  id: string;
  workspaceId: string;
  provider: MusicProviderId | 'system';
  action: string;
  status: 'success' | 'error' | 'info';
  message: string;
  createdAt: string;
}

export interface ConnectedMusicCatalogItem {
  provider: MusicProviderId;
  kind: 'album' | 'single' | 'track' | 'artist' | 'video';
  externalId: string;
  uri?: string;
  title: string;
  artistName: string;
  url: string;
  secondaryUrl?: string;
  releaseDate?: string;
  coverUrl?: string;
  isrc?: string;
  trackCount?: number;
}

export interface ConnectedMusicDashboardState {
  providers: ConnectedMusicProviderReadiness[];
  connections: ConnectedMusicConnectionView[];
  events: ConnectedMusicEventView[];
  entitlements: {
    tier: 'free' | 'pro';
    monthlyPlaylistPushesUsed: number;
    monthlyPlaylistPushLimit: number | null;
    automatedPromoDraftsAllowed: boolean;
    crossPlatformUtmAllowed: boolean;
  };
  archivedLegacyCount: number;
}

export type MusicIdentityStatus =
  | 'suggested'
  | 'needs_review'
  | 'artist_confirmed'
  | 'admin_verified'
  | 'rejected';

export interface MusicIntelligenceIdentityView {
  id: string;
  workspaceId: string;
  provider: MusicProviderId;
  externalId: string;
  externalUrl: string;
  displayName: string;
  handle?: string;
  avatarUrl?: string;
  genres?: string[];
  confidenceScore: number;
  confidenceLevel: 'high' | 'medium' | 'low';
  ambiguityFlag: boolean;
  matchBasis: string[];
  status: MusicIdentityStatus;
  mismatchReason?: string;
  lastCheckedAt: string;
  updatedAt: string;
}

export interface MusicIntelligenceConfigView {
  capabilities: {
    artistMatching: boolean;
    releaseVerification: boolean;
    playlistDiscovery: boolean;
    epkPromotionContext: boolean;
  };
  providers: {
    spotify: boolean;
    apple_music: boolean;
    youtube_music: boolean;
  };
  cacheTtlMinutes: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface MusicIntelligenceHomeCue {
  id: string;
  kind: 'identity_review' | 'link_attention' | 'discovered_destination' | 'playlist_match';
  title: string;
  summary: string;
  targetSection: 'profile' | 'releases' | 'opportunities';
  releaseId?: string;
  provider?: MusicProviderId;
  tone: 'amber' | 'emerald' | 'sky';
}

export interface ReleaseDestinationCandidateView {
  provider: MusicProviderId;
  platform: ReleaseDestinationPlatform;
  externalId: string;
  title: string;
  artistName: string;
  url: string;
  releaseDate?: string;
  coverUrl?: string;
  isrc?: string;
  upc?: string;
  trackCount?: number;
  confidenceScore: number;
  verificationStatus: ReleaseDestinationIntelligenceStatus;
  mismatchReason?: string;
}

export interface ReleaseIntelligenceReport {
  releaseId: string;
  artistName: string;
  title: string;
  verifiedCount: number;
  attentionCount: number;
  destinations: Partial<Record<ReleaseDestinationPlatform, ReleaseDestinationEntry>>;
  discoveredCandidates: ReleaseDestinationCandidateView[];
  optionalMetadataSuggestions: {
    isrc?: string;
    upc?: string;
    releaseDate?: string;
    trackCount?: number;
    artworkUrl?: string;
    sourceLabel?: string;
  };
  groundedBriefContext: {
    verifiedDestinationUrls: Array<{ platform: string; url: string; status: string }>;
    confirmedArtistProfiles: Array<{ provider: MusicProviderId; displayName: string; url: string }>;
    isrc?: string;
    upc?: string;
    spotifyComplianceNote: string;
  };
  checkedAt: string;
  staleFallbackUsed?: boolean;
  providerNotices: Array<{ provider: MusicProviderId; message: string; code?: string }>;
}

export interface MusicIntelligencePlaylistResult {
  provider: MusicProviderId;
  externalPlaylistId: string;
  title: string;
  curatorName: string;
  description?: string;
  url: string;
  coverUrl?: string;
  trackCount?: number;
  provenance: 'provider_discovered';
  relevanceReason?: string;
  matchedGenreOrKeyword?: string;
  containsTrack?: boolean | null;
  trackCheckNote?: string;
  disclaimer: string;
}

export interface MusicIntelligenceWorkspaceSummary {
  capabilities: MusicIntelligenceConfigView['capabilities'];
  platformReadiness: Array<{
    provider: MusicProviderId;
    displayName: string;
    publicLookupReady: boolean;
    authModeLabel: string;
    restrictionNote?: string;
  }>;
  identities: MusicIntelligenceIdentityView[];
  homeCues: MusicIntelligenceHomeCue[];
  generatedAt: string;
}

export interface MusicIntelligenceAdminOverview {
  config: MusicIntelligenceConfigView;
  providerCapabilities: Array<{
    provider: MusicProviderId;
    displayName: string;
    publicLookupReady: boolean;
    mode: string;
    restrictionNote?: string;
  }>;
  conflictQueue: Array<
    MusicIntelligenceIdentityView & {
      workspaceName?: string;
      artistStageName?: string;
    }
  >;
  metrics: {
    totalIdentities: number;
    confirmedOrVerified: number;
    needsReviewCount: number;
    rejectedCount: number;
    recentEventsCount: number;
    recentErrorsCount: number;
    cacheEntries: number;
    cacheHits: number;
    cacheMisses: number;
    staleFallbacks: number;
  };
  recentEvents: Array<{
    id: string;
    workspaceId: string;
    provider: MusicProviderId | 'system';
    capability: string;
    action: string;
    status: 'success' | 'error' | 'info' | 'stale';
    message: string;
    createdAt: string;
  }>;
}

// ==========================================
// PHASE 5 — CREATIVE INTELLIGENCE & ART DIRECTION
// ==========================================

export type CompositionAspect =
  | '1:1'
  | '4:5'
  | '9:16'
  | '16:9'
  | '3:2'
  | '4:3'
  | 'print_a4'
  | 'presentation_16_9';

export interface CompositionFamilyInfo {
  id: string;
  name: string;
  category:
    | 'editorial'
    | 'hero_focal'
    | 'minimalist'
    | 'structured_grid'
    | 'collage'
    | 'geometric'
    | 'product_spotlight'
    | 'photographic'
    | 'kinetic_typo';
  summary: string;
  identities: Array<'artist' | 'brand'>;
  aspectRatios: CompositionAspect[];
  supportedFormats: string[];
  unsuitableFormats: string[];
  bestFor: string[];
  avoidWhen: string[];
  visualGrammar: {
    focalPoint: string;
    hierarchy: string;
    typographyTreatment: string;
    gridAndSpacing: string;
    colorApplication: string;
  };
  motifKeywords: string[];
}

export interface CompositionRecommendationItem {
  family: CompositionFamilyInfo;
  fitScore: number;
  rationale: string[];
  executionNotes: string;
}

export interface CompositionSelectionResult {
  recommended: CompositionRecommendationItem;
  alternatives: CompositionRecommendationItem[];
  rejectedOrUnsuitable: Array<{
    familyId: string;
    name: string;
    reason: string;
  }>;
  appliedAspectRatio: CompositionAspect;
  formatKey: string;
}

export interface AntiRepetitionPattern {
  dimension:
    | 'composition_family'
    | 'visual_hierarchy'
    | 'typography_treatment'
    | 'color_direction'
    | 'concept_or_motif';
  severity: 'low' | 'moderate' | 'high';
  summary: string;
  evidenceItems: Array<{ sourceType: 'job' | 'asset' | 'memory'; id: string; title: string; date?: string }>;
}

export interface AntiRepetitionAnalysis {
  repetitionRisk: 'low' | 'moderate' | 'high';
  historyCount: number;
  preservedIdentityConstants: string[];
  detectedPatterns: AntiRepetitionPattern[];
  explanations: string[];
  suggestedAlternatives: Array<{
    familyId: string;
    name: string;
    reason: string;
  }>;
}

export interface TechnicalRequirementCheck {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'fail';
  detail: string;
}

export interface ArtDirectionJudgmentCheck {
  id: string;
  dimension: string;
  assessment: 'strong' | 'review_recommended' | 'needs_direction';
  guidance: string;
}

export interface HumanArtDirectionOverride {
  decision: 'approved_by_human' | 'revision_directed_by_human' | 'override_warnings';
  decidedBy: string;
  decidedByName: string;
  decidedByRole: string;
  decidedAt: string;
  rationale: string;
  overriddenCheckIds?: string[];
}

export interface CreativeQualityRubricResult {
  advisoryOnly: true;
  autoDecisionPerformed: false;
  technicalRequirements: TechnicalRequirementCheck[];
  artDirectionJudgments: ArtDirectionJudgmentCheck[];
  readinessVerdict:
    | 'ready_for_human_review'
    | 'needs_brief_clarification'
    | 'needs_art_direction_revision'
    | 'technical_blocker';
  effectiveStatus: string;
  humanOverride?: HumanArtDirectionOverride;
}

export interface ClientBriefDirectionAssist {
  identityType: 'artist' | 'brand';
  inferredFormat: { formatKey: string; aspectRatio: CompositionAspect };
  memoryContext: {
    emptyHistory: boolean;
    confirmedCount: number;
    inferredCount: number;
    highlights: Array<{
      id: string;
      title: string;
      category: string;
      provenance: 'confirmed' | 'inferred';
      reason: string;
      snippet: string;
    }>;
    conflicts: Array<{ id: string; summary: string }>;
  };
  composition: CompositionSelectionResult;
  antiRepetition: AntiRepetitionAnalysis;
  briefReadiness: {
    technicalRequirements: TechnicalRequirementCheck[];
    artDirectionJudgments: ArtDirectionJudgmentCheck[];
    readinessVerdict:
      | 'ready_for_human_review'
      | 'needs_brief_clarification'
      | 'needs_art_direction_revision'
      | 'technical_blocker';
    effectiveStatus: string;
  };
}

export interface AdminJobIntelligenceReport {
  jobId: string;
  workspaceId: string;
  identityType: 'artist' | 'brand';
  serviceName: string;
  inferredFormat: { formatKey: string; aspectRatio: CompositionAspect };
  catalog: CompositionFamilyInfo[];
  memoryRetrieval: {
    emptyHistory: boolean;
    confirmedItems: Array<{
      id: string;
      title: string;
      category: string;
      provenance: 'confirmed' | 'inferred';
      reason: string;
      snippet: string;
    }>;
    inferredItems: Array<{
      id: string;
      title: string;
      category: string;
      provenance: 'confirmed' | 'inferred';
      reason: string;
      snippet: string;
    }>;
    conflicts: Array<{
      id: string;
      summary: string;
      itemIds: string[];
      titles: string[];
    }>;
  };
  composition: CompositionSelectionResult;
  antiRepetition: AntiRepetitionAnalysis;
  rubric: CreativeQualityRubricResult;
  savedCreativeDirection?: ProductionJob['creativeDirection'];
}

// ==========================================
// PHASE 7: MEMBERSHIP, BILLING & ACCOUNT LIFECYCLE
// ==========================================

export type SubscriptionLifecycleStatus =
  | 'inactive'
  | 'pending'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'cancelled'
  | 'expired'
  | 'suspended'
  | 'refunded';

export type PaymentProviderId = 'paystack';
export type BillingCurrency = 'USD' | 'NGN';
export type BillingInterval = 'monthly' | 'annual';

export interface PaymentProviderStatusItem {
  provider: PaymentProviderId;
  label: string;
  configured: boolean;
  webhookConfigured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
  missingEnvVars: string[];
  supportedCurrencies: BillingCurrency[];
  supportsDirectCheckout: boolean;
  summary: string;
  configError?: string;
  configCode?: string;
  testModeExplicit?: boolean;
  designatedTestOnly?: boolean;
  publicKey?: string;
}

export interface PlanPricingSpec {
  monthlyUSD: number;
  annualUSD: number;
  monthlyNGN: number;
  annualNGN: number;
}

export interface ReleaseActivationPackageItem {
  key: 'single' | 'two_track' | 'ep' | 'album';
  label: string;
  trackRangeLabel: string;
  priceUSD: number;
  priceNGN: number;
  isFromPrice?: boolean;
  summary: string;
  deliverables: string[];
  excludesNote: string;
}

export interface ReleaseCampaignActivationState {
  status: 'locked' | 'active' | 'admin_granted' | 'demo_sandbox' | 'legacy_unlocked' | 'refunded';
  packageKey?: 'single' | 'two_track' | 'ep' | 'album';
  amountPaid?: number;
  currency?: BillingCurrency;
  provider?: PaymentProviderId | 'manual' | 'demo';
  reference?: string;
  transactionId?: string;
  activatedAt?: string;
}

export interface CatalogPlanItem {
  plan: string;
  identityType: 'artist' | 'brand' | 'shared';
  tier: 'free' | 'pro' | 'premier' | 'expansion';
  availability: 'active' | 'legacy' | 'coming_soon';
  purchasable: boolean;
  name: string;
  label: string;
  tagline: string;
  audienceDescription: string;
  pricing: PlanPricingSpec;
  storageMB: number;
  generations: number;
  exports: number;
  productionRequests: number;
  revisions: number;
  contentStudioMonthlyLimit?: number;
  capabilities: string[];
  features: string[];
  studioServicesNote: string;
  downgradePolicy: string;
}

export interface EvaluatedWorkspaceEntitlements {
  workspaceId: string;
  identityType: 'artist' | 'brand';
  freePlanCode: string;
  proPlanCode: string;
  premierPlanCode?: string;
  effectivePlanCode: string;
  effectiveTier: 'free' | 'pro' | 'premier';
  subscriptionStatus: SubscriptionLifecycleStatus;
  hasPaidEntitlement: boolean;
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: string;
  gracePeriodEndsAt?: string;
  capabilities: string[];
  limits: {
    storageMB: number;
    storageBytes: number;
    generations: number;
    exports: number;
    productionRequests: number;
    revisions: number;
    contentStudioMonthlyLimit?: number;
  };
  entitlementReason: string;
  renewalSummary: string;
}

export interface SubscriptionState {
  id: string;
  workspaceId: string;
  userId: string;
  identityType: 'artist' | 'brand';
  planCode: string;
  tier: 'free' | 'pro' | 'premier';
  status: SubscriptionLifecycleStatus;
  provider?: PaymentProviderId | 'manual' | 'legacy_migration';
  billingInterval?: BillingInterval;
  currency?: BillingCurrency;
  amount?: number;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  gracePeriodEndsAt?: string;
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string;
  cancellationReason?: string;
  manualOverride?: {
    tier: 'free' | 'pro' | 'premier';
    planCode: string;
    reason: string;
    grantedByUserId: string;
    grantedByEmail: string;
    grantedAt: string;
    expiresAt?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceUsageMetrics {
  storageBytesUsed: number;
  assetCount: number;
  requestsUsedThisCycle: number;
  activeRequestCount: number;
}

export interface PaymentTransactionItem {
  id: string;
  reference: string;
  workspaceId: string;
  workspaceName?: string;
  userEmail?: string;
  purchaseType?: 'membership' | 'release_activation';
  releaseId?: string;
  activationPackageKey?: 'single' | 'two_track' | 'ep' | 'album';
  planCode: string;
  billingInterval: BillingInterval;
  provider: PaymentProviderId;
  amount: number;
  currency: BillingCurrency;
  status: 'pending' | 'succeeded' | 'failed' | 'abandoned' | 'refunded' | 'disputed';
  paymentMode?: 'live' | 'test';
  isTestTransaction?: boolean;
  entitlementDisposition?: 'pending' | 'granted' | 'test_isolated' | 'withheld' | 'revoked';
  entitlementNote?: string;
  failureReason?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
  isSandbox?: boolean;
}

export interface BillingAuditLogItem {
  id: string;
  workspaceId?: string;
  subscriptionId?: string;
  actorUserId?: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  previousPlan?: string;
  newPlan?: string;
  previousStatus?: string;
  newStatus?: string;
  reason: string;
  createdAt: string;
}

export interface WorkspaceMembershipResponse {
  workspace: {
    id: string;
    name: string;
    identityType: 'artist' | 'brand';
  };
  entitlements: EvaluatedWorkspaceEntitlements;
  subscription: SubscriptionState | null;
  usage: WorkspaceUsageMetrics;
  availablePlans: CatalogPlanItem[];
  releaseActivationPackages?: ReleaseActivationPackageItem[];
  transactions: PaymentTransactionItem[];
  auditHistory: BillingAuditLogItem[];
  providers: PaymentProviderStatusItem[];
  sandboxPaymentsAvailable?: boolean;
  paystackTestAccountAllowed?: boolean;
  paystackRestrictedToTestAccounts?: boolean;
  isDemo?: boolean;
}

export interface BillingWebhookEventItem {
  id: string;
  provider: PaymentProviderId;
  eventId: string;
  eventType: string;
  reference?: string;
  paymentMode?: 'live' | 'test';
  domain?: string;
  signatureVerified: boolean;
  processingStatus: 'processed' | 'ignored' | 'ignored_duplicate' | 'rejected' | 'failed';
  rejectionReason?: string;
  rawSummary: string;
  receivedAt: string;
  processedAt?: string;
}

export interface AdminBillingOverviewResponse {
  providers: PaymentProviderStatusItem[];
  paystackConfigSummary?: {
    mode: 'live' | 'test' | 'unconfigured';
    isTestMode: boolean;
    explicitTestMode: boolean;
    runtimeConfigured: boolean;
    webhookConfigured: boolean;
    designatedTestOnly: boolean;
    allowedTestEmails: string[];
    configError?: string;
    configCode?: string;
    webhookUrlPath: string;
  };
  catalog: CatalogPlanItem[];
  releaseActivationPackages?: ReleaseActivationPackageItem[];
  subscriptions: Array<
    SubscriptionState & {
      workspaceName: string;
      workspaceIdentity: 'artist' | 'brand';
      ownerEmail: string;
      ownerName: string;
      effectivePlanCode: string;
      effectiveTier: 'free' | 'pro' | 'premier';
      entitlementReason: string;
    }
  >;
  transactions: PaymentTransactionItem[];
  auditLogs: BillingAuditLogItem[];
  webhookEvents?: BillingWebhookEventItem[];
}

// ==========================================
// PHASE 12: KEEDOHUB BRAND ROOM & PUBLIC CMS
// ==========================================

export type BrandRoomCategoryId =
  | 'platform_awareness'
  | 'product_announcement'
  | 'feature_launch'
  | 'membership_promotion'
  | 'artist_focused'
  | 'brand_focused'
  | 'creative_education'
  | 'creative_inspiration'
  | 'behind_the_scenes'
  | 'showcase_portfolio'
  | 'testimonials_stories'
  | 'promotional_offer'
  | 'launch_campaign'
  | 'seasonal_content'
  | 'community_engagement'
  | 'thought_leadership';

export type BrandRoomFormatId =
  | 'ig_feed'
  | 'ig_carousel'
  | 'ig_story'
  | 'ig_reel_cover'
  | 'tiktok_cover'
  | 'facebook_post'
  | 'x_post'
  | 'linkedin_post'
  | 'og_banner'
  | 'youtube_thumb'
  | 'editorial_cover'
  | 'print_flyer';

export type BrandRoomLayoutId =
  | 'swiss_editorial'
  | 'kinetic_poster'
  | 'split_showcase'
  | 'monolith_quote'
  | 'product_release_grid'
  | 'cinematic_banner'
  | 'manifesto_column'
  | 'spotlight_metric'
  | 'illustrated_story'
  | 'brutalist_typo'
  | 'diagram_explainer'
  | 'collage_poster';

export type BrandRoomIllustrationId =
  | 'artist_studio_session'
  | 'brand_identity_architecture'
  | 'creative_ops_pipeline'
  | 'membership_ecosystem'
  | 'creative_brain_network'
  | 'african_creative_futures'
  | 'release_rollout_stages'
  | 'audio_mastering_waveform'
  | 'community_creative_circle'
  | 'abstract_editorial_sculpture';

export type BrandRoomContactTreatmentId =
  | 'signature'
  | 'minimal_footer'
  | 'cta_footer'
  | 'contact_panel'
  | 'end_card'
  | 'website_strip'
  | 'whatsapp_response'
  | 'none';

export type BrandRoomAssetStatus = 'draft' | 'in_review' | 'approved' | 'archived';

export interface BrandRoomCategoryMeta {
  id: BrandRoomCategoryId;
  label: string;
  description: string;
  defaultObjective: string;
  defaultAudience: 'Artists' | 'Brands & Businesses' | 'Creators & Agencies' | 'All Audiences';
}

export interface BrandRoomFormatMeta {
  id: BrandRoomFormatId;
  label: string;
  channel: string;
  aspectRatio: string;
  width: number;
  height: number;
  usageNote: string;
}

export interface BrandRoomLayoutMeta {
  id: BrandRoomLayoutId;
  label: string;
  description: string;
  mood: string;
}

export interface BrandRoomIllustrationMeta {
  id: BrandRoomIllustrationId;
  label: string;
  subject: string;
  description: string;
}

export interface BrandRoomContactTreatmentMeta {
  id: BrandRoomContactTreatmentId;
  label: string;
  description: string;
  bestFor: string;
}

export interface BrandRoomSeriesMeta {
  id: string;
  name: string;
  category: BrandRoomCategoryId;
  cadence: string;
  description: string;
  defaultLayoutId: BrandRoomLayoutId;
  defaultIllustrationId: BrandRoomIllustrationId;
}

export interface BrandRoomBrandKit {
  brandName: string;
  tagline: string;
  officialEmail: string;
  emailConfirmedByOwner?: boolean;
  phoneNumber: string;
  whatsappNumber: string;
  whatsappUrl: string;
  location: string;
  websiteUrl: string;
  instagramHandle: string;
  xHandle: string;
  linkedinHandle: string;
  youtubeHandle: string;
  logoVariant: 'official_kh' | 'official_kh_light' | 'official_kh_dark';
  customLogoUrl?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface BrandRoomContentIdea {
  id: string;
  title: string;
  category: BrandRoomCategoryId;
  seriesTitle: string;
  angle: string;
  objective: string;
  targetAudience: string;
  topic: string;
  keyMessage: string;
  formatId: BrandRoomFormatId;
  layoutId: BrandRoomLayoutId;
  illustrationId: BrandRoomIllustrationId;
  paletteId: string;
  contactTreatment: BrandRoomContactTreatmentId;
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  caption: string;
  hashtags: string[];
  suggestedTiming: string;
}

export interface BrandRoomPaletteMeta {
  id: string;
  name: string;
  background: string;
  surface: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
}

export interface BrandRoomExportEntry {
  id: string;
  format: 'png' | 'jpeg' | 'svg' | 'pdf' | 'copy_pack';
  width?: number;
  height?: number;
  exportedBy: string;
  exportedByEmail: string;
  exportedAt: string;
}

export interface BrandRoomPublicationEntry {
  id: string;
  platform: string;
  status: 'scheduled_manual' | 'published_manual';
  scheduledFor?: string;
  publishedUrl?: string;
  notes?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface BrandRoomVariantSpec {
  id: string;
  formatId: BrandRoomFormatId;
  layoutId: BrandRoomLayoutId;
  illustrationId?: BrandRoomIllustrationId;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  caption?: string;
  createdAt: string;
}

export interface BrandRoomCollection {
  id: string;
  name: string;
  category: BrandRoomCategoryId;
  description: string;
  targetChannel?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandRoomAsset {
  id: string;
  title: string;
  collectionId?: string;
  category: BrandRoomCategoryId;
  objective: string;
  targetAudience: string;
  topic: string;
  keyMessage: string;
  formatId: BrandRoomFormatId;
  layoutId: BrandRoomLayoutId;
  illustrationId?: BrandRoomIllustrationId;
  contactTreatment?: BrandRoomContactTreatmentId;
  paletteId: string;
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  visualAccent?: string;
  backgroundImageUrl?: string;
  caption: string;
  hashtags: string[];
  altText?: string;
  seriesTitle?: string;
  suggestedTiming?: string;
  scheduledDate?: string;
  status: BrandRoomAssetStatus;
  reviewNotes?: string;
  approvedBy?: string;
  approvedAt?: string;
  aiAssisted?: boolean;
  aiSource?: 'gemini' | 'editorial_engine' | 'manual';
  variants: BrandRoomVariantSpec[];
  exportHistory: BrandRoomExportEntry[];
  publicationLog: BrandRoomPublicationEntry[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type CultureFranchiseId =
  | 'the_creative_autopsy'
  | 'next_up'
  | 'fix_this_brand'
  | 'kh_creative_challenge'
  | 'opportunity_radar'
  | 'creative_drop'
  | 'creative_futures';

export type CultureEditorialStage =
  | 'idea'
  | 'research'
  | 'brief'
  | 'draft'
  | 'editorial_review'
  | 'fact_check'
  | 'design'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived';

export type CultureContentType =
  | 'original_reporting'
  | 'opinion'
  | 'education'
  | 'opportunity'
  | 'community'
  | 'resource_drop'
  | 'case_study';

export type CultureCoverImageKey =
  | 'lead_release'
  | 'creative_autopsy'
  | 'next_up'
  | 'creative_futures'
  | 'brand_architecture';

export type CultureThumbnailStyle = 'auto' | 'generated' | 'editorial_photo';

export type CultureInteractiveToolId =
  | 'brand_audit'
  | 'release_planner'
  | 'creative_brief_builder'
  | 'content_idea_engine'
  | 'creative_direction_builder'
  | 'campaign_planner';

export interface CultureSourceCitation {
  label: string;
  url: string;
  verifiedAt?: string;
}

export interface CultureRevisionEntry {
  id: string;
  stage: CultureEditorialStage;
  status: 'published' | 'draft';
  actorName: string;
  note: string;
  timestamp: string;
}

export interface CultureRepurposedAssets {
  carouselSlides: string[];
  shortFormScript: string;
  newsletterSummary: string;
  quoteCards: string[];
  editorialExcerpts: string[];
  discussionPrompts: string[];
  generatedAt: string;
  source?: 'gemini' | 'editorial_engine';
}

export interface CmsBlogPost {
  id: string;
  slug: string;
  pillar: string;
  pillarLabel: string;
  title: string;
  subtitle: string;
  readTime: string;
  publishedAt: string;
  thumbnailSvg: 'release' | 'dsp' | 'brand' | 'ai';
  author: {
    name: string;
    role: string;
    initials: string;
  };
  tags: string[];
  excerpt: string;
  content: string[];
  takeaways: string[];
  ctaText: string;
  ctaAction: 'artist_signup' | 'brand_signup';
  status: 'published' | 'draft';
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
  // ---- Phase 24 Culture & Editorial Intelligence (optional for full backward compatibility) ----
  franchise?: CultureFranchiseId;
  editorialStage?: CultureEditorialStage;
  contentType?: CultureContentType;
  featured?: boolean;
  coverImageKey?: CultureCoverImageKey;
  coverImageUrl?: string;
  coverCaption?: string;
  thumbnailStyle?: CultureThumbnailStyle;
  viewCount?: number;
  uniqueViewCount?: number;
  lastViewedAt?: string;
  scheduledFor?: string;
  expiresAt?: string;
  lastVerifiedAt?: string;
  sources?: CultureSourceCitation[];
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  relatedSlugs?: string[];
  repurposedAssets?: CultureRepurposedAssets;
  revisionHistory?: CultureRevisionEntry[];
  linkedToolId?: CultureInteractiveToolId;
  linkedWorkspaceAction?: {
    label: string;
    tab: string;
    section?: string;
    identity?: 'artist' | 'brand' | 'all';
  };
  sourceOrigin?: 'editorial' | 'ai_assisted_human_reviewed';
  sourceReleaseId?: string;
  sourceWorkspaceId?: string;
  autoGeneratedFromRelease?: boolean;
  // ---- Phase 2 KH Culture & Artist Media fields ----
  editorialKind?: 'feature' | 'artist_story' | 'release_announcement' | 'culture_essay' | 'session_companion';
  artistSlug?: string;
  releaseSlug?: string;
  editorialSelected?: boolean;
  announcementState?: 'draft_pending_review' | 'approved' | 'rejected' | 'published' | 'withdrawn';
}

// ==========================================
// PHASE 14: PORTFOLIO CMS, EVERGREEN BRAND ROOM, SEO & SYSTEM INVENTORY
// ==========================================

export type PortfolioTrack = 'artist' | 'brand';
export type PortfolioVisibility = 'public' | 'anonymized' | 'confidential';
export type PortfolioStatus = 'draft' | 'published';

export interface PortfolioCaseStudy {
  id: string;
  slug: string;
  title: string;
  track: PortfolioTrack;
  category: string;
  clientLabel: string;
  summary: string;
  challenge: string;
  approach: string;
  deliverables: string[];
  outcomeSummary?: string;
  imageUrl?: string;
  tags: string[];
  visibility: PortfolioVisibility;
  clientApproval: boolean;
  featured: boolean;
  displayOrder: number;
  status: PortfolioStatus;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type BrandRoomIdeaStatus =
  | 'idea'
  | 'brief'
  | 'draft'
  | 'creative_direction'
  | 'artwork'
  | 'review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'repurposed'
  | 'archived';

export interface BrandRoomSimilarityWarning {
  targetType: 'asset' | 'idea';
  targetId: string;
  targetTitle: string;
  targetHeadline: string;
  similarityScore: number;
}

export interface BrandRoomIdeaRecord extends BrandRoomContentIdea {
  status: BrandRoomIdeaStatus;
  isFavorite?: boolean;
  isPinned?: boolean;
  pillar?: string;
  problemSolved?: string;
  featureSpotlight?: string;
  culturalContext?: string;
  similarityScore?: number;
  similarityWarnings?: BrandRoomSimilarityWarning[];
  linkedAssetId?: string;
  source?: 'curated_library' | 'combinatorial_engine' | 'gemini' | 'manual';
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandRoomMemoryDiagnostics {
  totalSavedAssets: number;
  totalSavedIdeas: number;
  usedCategoryCounts: Record<string, number>;
  underrepresentedCategories: string[];
  usedSeriesCounts: Record<string, number>;
  staleTopicsCount: number;
  freshnessPercent: number;
}

export interface GenerationStatusInfo {
  layerA: { label: string; status: 'active' };
  layerB: { label: string; status: 'active' | 'not_configured'; detail: string };
  layerC: { label: string; status: 'active' };
  layerD: { label: string; status: 'active' };
  activeSource: 'gemini' | 'editorial_engine' | 'curated_library';
  geminiConfigured: boolean;
}

export interface SeoRouteOverride {
  title?: string;
  description?: string;
  keywords?: string;
  noindex?: boolean;
  ogTitle?: string;
  ogDescription?: string;
}

export interface SeoPublicRouteDefault {
  path: string;
  label: string;
  defaultTitle: string;
  defaultDescription: string;
  schemaType: string;
  priority: string;
  changefreq: string;
}

export interface SeoRouteAuditEntry {
  path: string;
  label: string;
  title: string;
  description: string;
  schemaType: string;
  indexable: boolean;
  status: 'complete' | 'needs_attention';
  issues: string[];
}

export interface SeoPlatformConfig {
  siteUrl: string;
  defaultTitle: string;
  defaultDescription: string;
  ogImageUrl: string;
  googleSiteVerification?: string;
  bingSiteVerification?: string;
  ga4MeasurementId?: string;
  organizationName: string;
  organizationLocation: string;
  routeOverrides?: Record<string, SeoRouteOverride>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SeoAuditCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'not_configured';
  detail: string;
}

export interface SeoActionableIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  affectedRoutes: string[];
  remediation: string;
}

export interface SeoVerificationStates {
  googleSearchConsole: 'configured_meta_tag' | 'not_configured';
  bingWebmaster: 'configured_meta_tag' | 'not_configured';
  ga4Analytics: 'not_configured' | 'invalid_id' | 'configured_public_consent_gated';
  externalApiTelemetryConnected: boolean;
  note: string;
}

export interface SeoAuditReport {
  checkedAt: string;
  seoScore: number;
  operationalStatus?: 'healthy' | 'needs_attention';
  publicRoutesCount: number;
  publishedBlogPostsCount: number;
  publishedPortfolioCount: number;
  publishedArtistsCount?: number;
  publishedReleasesCount?: number;
  excludedDraftOrConfidentialCount: number;
  sitemapUrlCount: number;
  robotsConfigured: boolean;
  sitemapConfigured: boolean;
  structuredDataTypes: string[];
  checks: SeoAuditCheckItem[];
  actionableIssues?: SeoActionableIssue[];
  verificationStates?: SeoVerificationStates;
  routeEntries: SeoRouteAuditEntry[];
  contentAudit: {
    totalBlogPosts: number;
    publishedBlogPosts: number;
    blogMissingMetadataCount: number;
    totalPortfolioItems: number;
    publishedPortfolioItems: number;
    portfolioMissingMetadataCount: number;
    unapprovedOrConfidentialCount: number;
    publishedArtistsCount?: number;
    publishedReleasesCount?: number;
    artistReleaseMissingMetadataCount?: number;
  };
  brokenLinks: Array<{ source: string; target: string; issue: string }>;
  verifiedNavigationPaths: string[];
  disallowedCrawlPrefixes: string[];
}

export type SystemConnectionCategory =
  | 'Core Platform'
  | 'Infrastructure'
  | 'Payments'
  | 'AI'
  | 'Messaging'
  | 'Creative Studio'
  | 'Discoverability'
  | 'External Workspace Connectors';

export type SystemConnectionStatus =
  | 'Active'
  | 'Configured'
  | 'Ready'
  | 'Fallback Active'
  | 'Manual Mode'
  | 'Metadata Only'
  | 'Disabled'
  | 'Missing Key'
  | 'Error';

export type SystemOperationalState =
  | 'Operational'
  | 'Configured, Unverified'
  | 'Missing Configuration'
  | 'Fallback Mode'
  | 'Metadata Only'
  | 'Manual Operation'
  | 'Disabled'
  | 'Degraded'
  | 'Failed Health Check';

export type SystemHealthCheckMethod =
  | 'runtime_probe'
  | 'env_presence'
  | 'db_query'
  | 'static_declaration'
  | 'none';

export interface SystemConnectionItem {
  id: string;
  name: string;
  category: SystemConnectionCategory;
  purpose: string;
  configSource: string;
  backendModule: string;
  apiRoutes: string[];
  frontendSurface: string;
  persistence: string;
  status: SystemConnectionStatus;
  operationalState?: SystemOperationalState;
  healthCheckMethod?: SystemHealthCheckMethod;
  capabilities?: string[];
  remediationGuidance?: string;
  canTestSafe: boolean;
  honestNote: string;
  provider?: string;
  environmentMode?: string;
  credentialPresence?: 'Configured' | 'Not Set' | 'Not Required' | 'Managed Internally';
  dependencies?: string[];
  operationalLimitations?: string;
  lastVerifiedAt?: string;
}

export interface DocumentedSupportModule {
  module: string;
  role: string;
  classification: 'inventory_orchestrator' | 'schema_types' | 'dev_seed_fixture';
  note: string;
}

export interface SystemInventoryReport {
  generatedAt: string;
  totals: {
    total: number;
    operational: number;
    notConfigured: number;
    metadataOnly: number;
    configuredUnverified?: number;
    fallbackMode?: number;
    manualOperation?: number;
    documentedSupportModules?: number;
  };
  categoryCounts?: Record<string, number>;
  items: SystemConnectionItem[];
  documentedModules?: DocumentedSupportModule[];
}

// ==========================================
// PHASE 16: BRAND ROOM CREATIVE STUDIO — PLANNER & MOTION FOUNDATIONS
// ==========================================

export type BrandRoomCuratedPillarId =
  | 'brand_positioning'
  | 'artist_release'
  | 'business_growth'
  | 'creative_ops'
  | 'culture_launch'
  | 'direct_conversion';

export interface BrandRoomCuratedPillarMeta {
  id: BrandRoomCuratedPillarId;
  label: string;
  description: string;
  categoryIds: BrandRoomCategoryId[];
}

export type BrandRoomContentPlanStatus =
  | 'planned'
  | 'draft'
  | 'in_production'
  | 'approved'
  | 'published';

export type BrandRoomIndustryType =
  | 'keedohub_platform'
  | 'creative_agency'
  | 'music_entertainment'
  | 'fashion_apparel'
  | 'tech_saas'
  | 'hospitality_lifestyle'
  | 'beauty_wellness'
  | 'b2b_consulting';

export type BrandRoomPlatformChannel =
  | 'Instagram'
  | 'LinkedIn'
  | 'X'
  | 'TikTok'
  | 'YouTube'
  | 'Newsletter'
  | 'Blog';

export interface BrandRoomIndustryMeta {
  id: BrandRoomIndustryType;
  label: string;
  audienceSummary: string;
  editorialTone: string;
}

export interface BrandRoomDailyRecommendation {
  id: string;
  dayOfWeek: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  dayIndex: number;
  dateIso: string;
  industry: BrandRoomIndustryType;
  platform: BrandRoomPlatformChannel;
  formatId: BrandRoomFormatId;
  category: BrandRoomCategoryId;
  pillarLabel: string;
  title: string;
  hookHeadline: string;
  subheadline: string;
  creativeAngle: string;
  visualDirection: string;
  motionPresetId?: BrandRoomMotionPresetId;
  motionDirectionId?: BrandRoomMotionDirectionId;
  recommendedTiming: string;
  ctaLabel: string;
  captionStarter: string;
}

export interface BrandRoomContentPlanItem {
  id: string;
  title: string;
  scheduledDate: string; // YYYY-MM-DD
  platform: BrandRoomPlatformChannel;
  industry: BrandRoomIndustryType;
  formatId: BrandRoomFormatId;
  category: BrandRoomCategoryId;
  status: BrandRoomContentPlanStatus;
  objective: string;
  headline: string;
  creativeDirection: string;
  visualNote: string;
  caption: string;
  ctaLabel: string;
  linkedAssetId?: string;
  linkedMotionId?: string;
  recommendationId?: string;
  publishedUrl?: string;
  notes?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type BrandRoomMotionPresetId =
  | 'kinetic_typography'
  | 'editorial_sweep'
  | 'brutalist_stutter'
  | 'signal_pulse'
  | 'split_reveal'
  | 'product_spotlight';

export type BrandRoomMotionDirectionId =
  | 'kinetic_typo_ad'
  | 'brand_typo_lockup'
  | 'motion_poster'
  | 'product_promo'
  | 'social_loop'
  | 'animated_announcement';

export type BrandRoomMotionAspectRatio = '1:1' | '4:5' | '9:16' | '16:9';

export interface BrandRoomMotionPresetMeta {
  id: BrandRoomMotionPresetId;
  label: string;
  pacing: string;
  durationSec: number;
  description: string;
  defaultSpeed: 0.5 | 1 | 1.5;
  recommendedUse: string;
}

export interface BrandRoomMotionDirectionMeta {
  id: BrandRoomMotionDirectionId;
  label: string;
  categoryLabel: string;
  description: string;
  defaultPresetId: BrandRoomMotionPresetId;
  defaultAspectRatio: BrandRoomMotionAspectRatio;
}

export interface BrandRoomMotionExportEntry {
  id: string;
  format: 'html_motion' | 'poster_png' | 'svg_frame';
  exportedBy: string;
  exportedAt: string;
}

export interface BrandRoomMotionComposition {
  id: string;
  title: string;
  directionId: BrandRoomMotionDirectionId;
  presetId: BrandRoomMotionPresetId;
  aspectRatio: BrandRoomMotionAspectRatio;
  paletteId: string;
  illustrationId: BrandRoomIllustrationId;
  eyebrow: string;
  headline: string;
  subheadline: string;
  kineticWords: string[];
  ctaLabel: string;
  durationSec: number;
  defaultSpeed: 0.5 | 1 | 1.5;
  loop: boolean;
  showBrandKitFooter: boolean;
  status: BrandRoomAssetStatus;
  linkedPlanId?: string;
  exportHistory: BrandRoomMotionExportEntry[];
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// PHASE 17: HOMEPAGE EXPERIENCE MANAGER & SWITCHABLE VARIANTS
// ==========================================

export type HomepageVariantId =
  | 'studio_os_classic'
  | 'cinematic_infrastructure'
  | 'experimental_culture';

export type HomepageVariantStatus = 'active' | 'published' | 'draft';

export type HomepageMotionIntensity = 'subtle' | 'balanced' | 'expressive';

export type HomepageSectionId =
  | 'hero'
  | 'tracks'
  | 'portfolio'
  | 'journal'
  | 'capabilities'
  | 'workflow'
  | 'membership';

export interface HomepageVariantConfig {
  id: HomepageVariantId;
  slug: string;
  name: string;
  shortLabel: string;
  tagline: string;
  creativeDirection: string;
  typographyDirection: string;
  layoutPattern: string;
  heroEyebrow: string;
  artistHeadline: string;
  artistSubheadline: string;
  brandHeadline: string;
  brandSubheadline: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  motionIntensity: HomepageMotionIntensity;
  featuredSections: HomepageSectionId[];
  accentEmphasis: 'signal_red' | 'obsidian_contrast' | 'editorial_mono';
  isDefaultBaseline: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface HomepagePublishHistoryEntry {
  id: string;
  variantId: HomepageVariantId;
  previousVariantId?: HomepageVariantId | null;
  action: 'published' | 'reverted' | 'config_updated';
  actorEmail: string;
  actorRole: string;
  note?: string;
  timestamp: string;
}

export interface HomepageExperienceState {
  activeVariantId: HomepageVariantId;
  previousVariantId: HomepageVariantId | null;
  variants: Record<HomepageVariantId, HomepageVariantConfig>;
  history: HomepagePublishHistoryEntry[];
  updatedAt: string;
  updatedBy?: string;
}

export interface HomepageSharedMembershipTier {
  plan: string;
  tier?: 'free' | 'pro' | 'premier' | 'expansion';
  availability?: 'active' | 'legacy' | 'coming_soon';
  purchasable?: boolean;
  label: string;
  blurb: string;
  audienceDescription?: string;
  storageMB: number;
  productionRequests: number;
  revisions: number;
  contentStudioMonthlyLimit?: number;
  features?: string[];
  pricing?: {
    monthlyUSD: number;
    annualUSD: number;
    monthlyNGN: number;
    annualNGN: number;
  };
}

export interface HomepageSharedStudioCapability {
  studio: string;
  label: string;
  description: string;
  categories: string[];
}

export interface HomepageSharedContentBundle {
  portfolio: PortfolioCaseStudy[];
  journalPosts: CmsBlogPost[];
  membershipPlans: HomepageSharedMembershipTier[];
  releaseActivationPackages?: ReleaseActivationPackageItem[];
  studios: HomepageSharedStudioCapability[];
  systemNoticeBanner: {
    enabled: boolean;
    type: 'info' | 'warning' | 'critical';
    text: string;
  } | null;
  publicContact: {
    officialEmail: string | null;
    whatsappNumber: string;
    whatsappHref: string;
    location: string;
    websiteUrl: string;
  };
  featuredPromotions?: NativePromotionCampaign[];
  radarHighlights?: CultureRadarItem[];
  discoveredArtists?: Array<{
    workspaceId: string;
    slug: string;
    name: string;
    stageName: string;
    genre: string;
    subgenre?: string;
    location?: string;
    bio?: string;
    visualMood?: string;
    followerCount: number;
    releasesCount: number;
    openToCollaborations?: boolean;
  }>;
  discoveredReleases?: Array<{
    id: string;
    slug: string;
    title: string;
    artistName: string;
    artistPublicSlug?: string;
    releaseType: string;
    genre: string;
    mood?: string;
    releaseDate: string;
    coverUrl?: string;
    streamingLink?: string;
    preSaveLink?: string;
  }>;
  publishedOpportunities?: Array<{
    id: string;
    title: string;
    organizationName: string;
    opportunityType: string;
    summary: string;
    location?: string;
    deadline?: string;
    genres: string[];
  }>;
}

export interface PublicHomepageBundle {
  activeVariantId: HomepageVariantId;
  variantConfig: HomepageVariantConfig;
  previewMode?: boolean;
  sharedContent: HomepageSharedContentBundle;
}

// ==========================================
// PHASE 18: BRAND CREATIVE ECOSYSTEM & SELF-SERVE CATALOG
// ==========================================

export type BrandCreativeFormatId =
  | 'sq_1_1'
  | 'portrait_4_5'
  | 'story_9_16'
  | 'landscape_16_9'
  | 'banner_wide'
  | 'doc_a4';

export type BrandCreativeTreatmentId =
  | 'clean'
  | 'paper_grain'
  | 'halftone_dots'
  | 'risograph_offset'
  | 'editorial_grid'
  | 'duotone_wash'
  | 'frame_rule';

export type BrandCreativeObjective =
  | 'launch'
  | 'awareness'
  | 'promotion'
  | 'education'
  | 'trust'
  | 'direct_response';

export type BrandCreativeContentType =
  | 'social_post'
  | 'campaign_banner'
  | 'story_reel'
  | 'editorial_poster'
  | 'one_sheet'
  | 'motion_promo';

export type BrandCreativeTemplateStatus =
  | 'draft'
  | 'staging'
  | 'published'
  | 'retired'
  | 'archived';

export type BrandCreativeTierAccess = 'free' | 'pro';

export type BrandCreativePaletteVariantId =
  | 'brand_dark'
  | 'brand_light'
  | 'brand_primary'
  | 'brand_secondary'
  | 'editorial_stone'
  | 'high_contrast_ink';

export interface BrandCreativeFormatMeta {
  id: BrandCreativeFormatId;
  label: string;
  shortLabel: string;
  aspectRatio: string;
  width: number;
  height: number;
  channelHint: string;
  supportsPrint?: boolean;
}

export interface BrandCreativeTreatmentMeta {
  id: BrandCreativeTreatmentId;
  label: string;
  description: string;
  mood: string;
}

export interface BrandCreativeCollection {
  id: string;
  slug: string;
  name: string;
  seasonLabel: string;
  description: string;
  targetObjectives: BrandCreativeObjective[];
  recommendedIndustries: string[];
  featured: boolean;
  status: BrandCreativeTemplateStatus;
  displayOrder: number;
  isPack?: boolean;
  releaseAt?: string;
  retireAt?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandCreativeTemplateVersionEntry {
  version: number;
  status: BrandCreativeTemplateStatus;
  note?: string;
  updatedBy: string;
  updatedAt: string;
  snapshot: {
    name: string;
    layoutId: BrandRoomLayoutId;
    compositionFamilyId: string;
    supportedFormats: BrandCreativeFormatId[];
    tierAccess: BrandCreativeTierAccess;
  };
}

export interface BrandCreativeTemplate {
  id: string;
  slug: string;
  collectionId: string;
  name: string;
  summary: string;
  objective: BrandCreativeObjective;
  contentType: BrandCreativeContentType;
  compositionFamilyId: string;
  layoutId: BrandRoomLayoutId;
  defaultIllustrationId: BrandRoomIllustrationId;
  supportedFormats: BrandCreativeFormatId[];
  defaultFormatId: BrandCreativeFormatId;
  supportedTreatments: BrandCreativeTreatmentId[];
  defaultTreatmentId: BrandCreativeTreatmentId;
  defaultPaletteVariant: BrandCreativePaletteVariantId;
  recommendedIndustries: string[];
  motionPresetId?: BrandRoomMotionPresetId;
  motionDirectionId?: BrandRoomMotionDirectionId;
  supportsImageSlot: boolean;
  defaultCopy: {
    eyebrowTemplate: string;
    headlineTemplate: string;
    subheadlineTemplate: string;
    bodyTemplate: string;
    ctaLabel: string;
    categoryLabel: string;
  };
  tierAccess: BrandCreativeTierAccess;
  featured: boolean;
  status: BrandCreativeTemplateStatus;
  version: number;
  versionHistory?: BrandCreativeTemplateVersionEntry[];
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemberBrandCreativeDesignState {
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  categoryLabel: string;
  layoutId: BrandRoomLayoutId;
  illustrationId: BrandRoomIllustrationId;
  paletteVariant: BrandCreativePaletteVariantId;
  treatmentIds: BrandCreativeTreatmentId[];
  imageUrl?: string;
  showLogo: boolean;
  showFooterContact: boolean;
  motionEnabled: boolean;
  motionPresetId?: BrandRoomMotionPresetId;
  motionDirectionId?: BrandRoomMotionDirectionId;
}

export interface BrandCreativeProject {
  id: string;
  workspaceId: string;
  title: string;
  templateId: string;
  templateVersion: number;
  templateCapabilities?: {
    supportedFormats: BrandCreativeFormatId[];
    supportsImageSlot: boolean;
  };
  collectionId?: string;
  compositionFamilyId: string;
  activeFormatId: BrandCreativeFormatId;
  linkedProductId?: string;
  linkedMomentId?: string;
  design: MemberBrandCreativeDesignState;
  status?: "draft" | "in_progress" | "ready" | "downloaded" | "published" | "archived";
  savedAssetIds: string[];
  exportCount: number;
  lastExportedAt?: string;
  version: number;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandCreativeUsageLog {
  id: string;
  workspaceId: string;
  userId: string;
  kind: 'generation' | 'export' | 'ai_copy' | 'library_save';
  templateId?: string;
  projectId?: string;
  formatId?: string;
  exportType?: 'png' | 'jpeg' | 'svg' | 'pdf' | 'batch_pack' | 'html_motion';
  count: number;
  createdAt: string;
}

export interface BrandCreativeQuotaSummary {
  planCode: string;
  tier: 'free' | 'pro';
  generationsUsed: number;
  generationsLimit: number;
  exportsUsed: number;
  exportsLimit: number;
  storageBytesUsed: number;
  storageBytesLimit: number;
  canUseProTemplates: boolean;
  canBatchExport: boolean;
}

export interface BrandCreativeCatalogItemView extends BrandCreativeTemplate {
  collectionName?: string;
  compositionFamilyName?: string;
  compositionGrammarSummary?: string;
  industryMatchScore: number;
  industryMatchReason?: string;
  lockedByPlan: boolean;
  hydratedPreviewDesign: MemberBrandCreativeDesignState;
}

// ==========================================
// PHASE 24: CULTURE, DISCOVERY & GROWTH ENGINE
// ==========================================

export interface CultureFranchiseMeta {
  id: CultureFranchiseId;
  name: string;
  tagline: string;
  description: string;
  cadence: string;
  primaryTrack: 'artist' | 'brand' | 'all';
  editorialStandard: string;
}

export type CultureRadarCategory =
  | 'opportunity'
  | 'artist_spotlight'
  | 'tool_resource'
  | 'culture_trend'
  | 'industry_shift';

export type CultureRadarFreshness =
  | 'verified_fresh'
  | 'verify_soon'
  | 'expiring_soon'
  | 'expired';

export interface CultureRadarItem {
  id: string;
  title: string;
  category: CultureRadarCategory;
  track: 'artist' | 'brand' | 'all';
  summary: string;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
  expiresAt?: string;
  urgency: 'now' | 'this_week' | 'evergreen';
  status: 'active' | 'expired' | 'archived';
  actionLabel?: string;
  tags: string[];
  freshness?: CultureRadarFreshness;
  featured?: boolean;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type CultureSubmissionType =
  | 'creative_challenge'
  | 'fix_this_brand'
  | 'feature_nomination'
  | 'resource_suggestion'
  | 'editorial_pitch'
  | 'opportunity_submission';

export type CultureSubmissionStatus =
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'featured';

export interface CultureSubmission {
  id: string;
  submissionType: CultureSubmissionType;
  identityTrack: 'artist' | 'brand' | 'all';
  submitterName: string;
  submitterEmail: string;
  userId?: string;
  workspaceId?: string;
  title: string;
  summary: string;
  details: string;
  externalUrl?: string;
  challengeId?: string;
  consentOriginalRights: boolean;
  consentPublishFeature: boolean;
  status: CultureSubmissionStatus;
  moderatorNote?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  promotedPortfolioId?: string;
  promotedArticleId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CultureChallengeBrief {
  id: string;
  slug: string;
  title: string;
  franchiseId: 'kh_creative_challenge' | 'fix_this_brand';
  track: 'artist' | 'brand' | 'all';
  summary: string;
  prompt: string;
  deliverableFormat: string;
  deadlineAt: string;
  status: 'open' | 'judging' | 'closed';
  featured: boolean;
  prizeNote: string;
  criteria: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CultureResourceDrop {
  id: string;
  slug: string;
  title: string;
  category: string;
  track: 'artist' | 'brand' | 'all';
  summary: string;
  format: string;
  deliverableItems: string[];
  contentMarkdown: string;
  downloadCount: number;
  featured: boolean;
  status: 'published' | 'draft' | 'archived';
  linkedTemplateId?: string;
  createdAt: string;
  updatedAt: string;
}

export type NativePromotionPlacement =
  | 'editorial_native'
  | 'homepage_featured'
  | 'resource_drop'
  | 'workspace_contextual'
  | 'creative_dept'
  | 'membership_upgrade';

export type NativePromotionAudience = 'artist' | 'brand' | 'all';

export interface NativePromotionCampaign {
  id: string;
  slug: string;
  name: string;
  disclosureLabel: string; // e.g., "KeedoHub Feature" | "Sponsored by KeedoHub"
  placement: NativePromotionPlacement;
  targetAudience: NativePromotionAudience;
  eyebrow: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaTargetType: 'signup_artist' | 'signup_brand' | 'workspace_tab' | 'membership' | 'external_safe';
  ctaTargetValue: string;
  priority: number; // higher renders first
  maxImpressionsPerVisitor: number; // frequency cap per visitor/campaign
  suppressOnConversion: boolean;
  status: 'active' | 'paused' | 'scheduled' | 'archived';
  startAt?: string;
  endAt?: string;
  tags: string[];
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type NativePromotionEventType = 'impression' | 'click' | 'dismiss' | 'signup' | 'workspace_action' | 'conversion';

export interface NativePromotionEventRecord {
  id: string;
  campaignId: string;
  placement: NativePromotionPlacement;
  eventType: NativePromotionEventType;
  visitorKey: string;
  userId?: string;
  workspaceId?: string;
  identityTrack?: 'artist' | 'brand' | 'public';
  dayKey: string; // YYYY-MM-DD
  surfacePath?: string;
  createdAt: string;
}

export interface NativePromotionAnalyticsItem {
  campaignId: string;
  campaignName: string;
  placement: NativePromotionPlacement;
  targetAudience: NativePromotionAudience;
  status: NativePromotionCampaign['status'];
  impressions: number;
  uniqueViewers: number;
  clicks: number;
  dismissals: number;
  signups: number;
  workspaceActions: number;
  conversions: number;
  ctrPercent: number;
  conversionRatePercent: number;
  alerts: string[];
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  name?: string;
  frequency: 'weekly' | 'biweekly';
  interests: string[];
  followedFranchises: CultureFranchiseId[];
  preferredTrack: 'artist' | 'brand' | 'all';
  status: 'active' | 'unsubscribed';
  unsubscribeToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserCulturePreferences {
  id: string;
  userId: string;
  savedArticleSlugs: string[];
  savedDropIds: string[];
  savedRadarIds: string[];
  followedFranchises: CultureFranchiseId[];
  followedCategories: string[];
  weeklyDigestOptIn: boolean;
  digestFrequency: 'weekly' | 'biweekly';
  updatedAt: string;
}

export interface CultureRecommendationItem {
  id: string;
  kind: 'article' | 'radar' | 'drop' | 'tool';
  title: string;
  subtitle: string;
  slugOrId: string;
  whyRecommended: string;
  track: 'artist' | 'brand' | 'all';
  ctaLabel: string;
}

export interface CultureInteractiveToolResult {
  toolId: CultureInteractiveToolId;
  title: string;
  score?: number;
  readinessLabel?: string;
  summary: string;
  sections: Array<{
    heading: string;
    items: string[];
  }>;
  exportMarkdown: string;
  workspaceSavePayload: {
    entityHint: 'creative_memory' | 'release' | 'project' | 'content_item';
    title: string;
    summary: string;
    items: string[];
  };
  generatedAt: string;
}

export interface ArticleViewEventRecord {
  id: string;
  postId: string;
  slug: string;
  visitorKey: string;
  dayKey: string;
  createdAt: string;
}

// =============================================================================
// PHASE 25: MEMBER ACTIVATION & LIFECYCLE INTELLIGENCE
// =============================================================================

export type LifecycleStateName =
  | "registered"
  | "onboarding_incomplete"
  | "activated"
  | "exploring"
  | "active_project"
  | "awaiting_customer_action"
  | "awaiting_production"
  | "deliverable_available"
  | "dormant"
  | "returning"
  | "membership_eligible"
  | "membership_active";

export interface ActivationMilestone {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  completedAt?: string;
  actionSection: string;
  actionLabel: string;
  weight: number;
}

export interface PendingPublicHandoff {
  source: string;
  track?: IdentityType;
  toolId?: CultureInteractiveToolId;
  toolInput?: Record<string, string>;
  toolTitle?: string;
  cultureSlug?: string;
  promotionId?: string;
  savedArticleSlugs?: string[];
  savedDropIds?: string[];
  savedRadarIds?: string[];
  followedFranchises?: CultureFranchiseId[];
  createdAt: string;
  appliedAt?: string;
}

export interface OnboardingDraftRecord {
  id: string;
  userId: string;
  workspaceId?: string;
  identityType: IdentityType;
  currentStep: number;
  skipped: boolean;
  skippedAt?: string;
  completed: boolean;
  completedAt?: string;
  fields: Record<string, any>;
  pendingHandoff?: PendingPublicHandoff | null;
  createdAt: string;
  updatedAt: string;
}

export interface LifecycleTransitionEntry {
  from: LifecycleStateName | null;
  to: LifecycleStateName;
  reason: string;
  triggerEvent: string;
  at: string;
}

export interface LifecycleStateRecord {
  id: string;
  workspaceId: string;
  userId: string;
  identityType: IdentityType;
  state: LifecycleStateName;
  previousState?: LifecycleStateName;
  activationScore: number;
  isActivated: boolean;
  activatedAt?: string;
  milestonesCompleted: string[];
  lastTransitionReason: string;
  stateEnteredAt: string;
  lastMemberActivityAt: string;
  dormantSince?: string;
  transitionHistory: LifecycleTransitionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface LifecycleAttributionContext {
  channel?: string;
  cultureSlug?: string;
  toolId?: string;
  promotionId?: string;
  challengeId?: string;
  dropId?: string;
}

export interface LifecycleEventRecord {
  id: string;
  workspaceId?: string;
  userId: string;
  identityType?: IdentityType;
  eventType: string;
  source?: string;
  idempotencyKey: string;
  entityType?: string;
  entityId?: string;
  attribution?: LifecycleAttributionContext;
  payload?: Record<string, any>;
  status: "processed" | "deduplicated" | "failed";
  attempts: number;
  lastError?: string;
  createdAt: string;
  processedAt?: string;
}

export interface GuidanceDismissalRecord {
  id: string;
  workspaceId: string;
  userId: string;
  guidanceId: string;
  action: "dismissed" | "snoozed" | "completed";
  snoozeUntil?: string;
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContextualGuidanceItem {
  id: string;
  category:
    | "activation"
    | "onboarding"
    | "continuation"
    | "review"
    | "tool"
    | "resource"
    | "editorial"
    | "membership";
  priority: number;
  title: string;
  summary: string;
  reason: string;
  ctaLabel: string;
  targetSection?: string;
  targetTab?: string;
  targetSlug?: string;
  dismissible: boolean;
  entityId?: string;
  badge?: string;
}

export interface LifecycleContinueWorkItem {
  id: string;
  kind: "release" | "project" | "request" | "review" | "creative_project" | "document";
  title: string;
  subtitle: string;
  status: string;
  targetSection: string;
  entityId?: string;
  updatedAt: string;
}

export interface LifecycleRecentDeliverableItem {
  id: string;
  title: string;
  kind: "asset" | "deliverable" | "document";
  url?: string;
  format?: string;
  createdAt: string;
  targetSection: string;
}

export interface LifecycleWorkspaceSummary {
  lifecycle: LifecycleStateRecord;
  activation: {
    score: number;
    completedCount: number;
    totalCount: number;
    isActivated: boolean;
    bannerDismissed: boolean;
    milestones: ActivationMilestone[];
  };
  onboarding: {
    completed: boolean;
    skipped: boolean;
    currentStep: number;
    hasDraft: boolean;
    missingEssentialFields: string[];
    completenessPct: number;
  };
  guidance: ContextualGuidanceItem[];
  continueWork: LifecycleContinueWorkItem[];
  recentDeliverables: LifecycleRecentDeliverableItem[];
  savedCulture: {
    savedArticles: Array<{ id: string; slug: string; title: string; category: string }>;
    savedDrops: Array<{ id: string; title: string; resourceType: string }>;
    followedFranchises: CultureFranchiseId[];
  };
  membershipContext: {
    effectiveTier: "free" | "pro" | "premier";
    effectivePlanCode: string;
    planLabel: string;
    usage: {
      storagePct: number;
      requestsPct: number;
      generationsPct: number;
      exportsPct: number;
    };
    upgradeRecommended: boolean;
    upgradeReason?: string;
    proValueHighlights: string[];
  };
}

export interface MembershipDiscoverySummary {
  workspaceId: string;
  identityType: IdentityType;
  effectiveTier: "free" | "pro" | "premier";
  effectivePlanCode: string;
  plans: Array<{
    plan: string;
    name: string;
    tier: string;
    availability: "active" | "legacy" | "coming_soon";
    purchasable: boolean;
    tagline: string;
    storageMB: number;
    generations: number;
    exports: number;
    productionRequests: number;
    revisions: number;
    pricing: {
      monthlyUSD: number;
      annualUSD: number;
      monthlyNGN: number;
      annualNGN: number;
    };
    features: string[];
  }>;
  breakdown: {
    includedInCurrentPlan: Array<{ label: string; detail: string }>;
    unlockedWithPro: Array<{ label: string; detail: string }>;
    bespokeStudioServices: Array<{ label: string; detail: string }>;
    futureExpansionRoadmap: Array<{ label: string; detail: string }>;
  };
  usageHeadroom: {
    storagePct: number;
    requestsPct: number;
    generationsPct: number;
    exportsPct: number;
    nearLimitReasons: string[];
  };
}

export interface AdminLifecycleOverview {
  generatedAt: string;
  totals: {
    totalUsers: number;
    totalWorkspaces: number;
    artistWorkspaces: number;
    brandWorkspaces: number;
    onboardingCompleted: number;
    onboardingIncomplete: number;
    onboardingSkipped: number;
    onboardingCompletionRatePct: number;
    activatedWorkspaces: number;
    activationRatePct: number;
    dormantWorkspaces: number;
    returningWorkspaces: number;
    activeMembershipWorkspaces: number;
    membershipEligibleWorkspaces: number;
  };
  stateDistribution: Array<{
    state: LifecycleStateName;
    count: number;
    artistCount: number;
    brandCount: number;
  }>;
  activationFunnel: Array<{
    stage: string;
    count: number;
    ratePct: number;
  }>;
  featureAdoption: Array<{
    feature: string;
    workspacesUsing: number;
    adoptionRatePct: number;
  }>;
  conversionAttribution: Array<{
    source: string;
    events: number;
    activatedWorkspaces: number;
    proSubscriptions: number;
  }>;
  notificationHealth: {
    providerReadiness: string;
    activeProvider: string;
    workerActive: boolean;
    totalOutbox: number;
    delivered: number;
    failed: number;
    deadLetter: number;
    disabled: number;
    pending: number;
    optedOutWorkspaces: number;
    frequencyCappedEvents: number;
  };
  recentEvents: LifecycleEventRecord[];
  automationFailures: LifecycleEventRecord[];
}

export type ArtworkProjectLifecycleStatus =
  | "brief"
  | "direction"
  | "generating"
  | "concept_review"
  | "refinement"
  | "approved"
  | "exported"
  | "archived";

export type ArtworkAspectRatio = "1:1" | "4:5" | "16:9" | "9:16";

export interface IllustratedVisualDirection {
  id: string;
  name: string;
  familyLabel: string;
  tagline: string;
  visualLanguage: string;
  lineworkAndShading: string;
  colorStrategy: string;
  textureNotes: string;
  typographyPairing: string;
  avoidNotes: string;
  swatchHexes: string[];
  tierAccess: "free" | "pro";
  enabled: boolean;
  featured: boolean;
  sortOrder: number;
}

export interface ArtistArtworkTypographyConfig {
  enabled: boolean;
  cleanTextFree: boolean;
  artistName: string;
  releaseTitle: string;
  subtitle?: string;
  explicitAdvisory: boolean;
  position: "top" | "center" | "bottom" | "split_top_bottom";
  alignment: "left" | "center" | "right";
  fontStyle: "editorial_bold" | "comic_display" | "classic_serif" | "mono_street";
  titleSizeScale: number;
  artistSizeScale: number;
  textColor: string;
  accentColor: string;
  contrastMode: "scrim_dark" | "scrim_light" | "solid_strip" | "shadow_only";
  uppercase: boolean;
}

export type ArtworkPurpose = "cover_artwork" | "artist_visual" | "promotional_artwork";

export interface ArtistArtworkBrief {
  artworkPurpose?: ArtworkPurpose;
  projectTitle: string;
  artistName: string;
  genre: string;
  mood: string;
  concept: string;
  characterSubject?: string;
  environmentMood?: string;
  colorFocus?: string;
  colorPaletteId?: string;
  symbolism?: string;
  customStyleNotes?: string;
  avoidList: string[];
  allowLikenessReference: boolean;
}

export interface ArtistArtworkReference {
  id: string;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  sha256: string;
  purpose: "style" | "likeness" | "composition" | "palette";
  likenessConsentGranted: boolean;
  consentTimestamp?: string;
  uploadedAt: string;
  fileUrl: string;
}

export interface ArtistArtworkRevision {
  id: string;
  versionNumber: number;
  parentRevisionId?: string;
  directionId: string;
  directionName: string;
  structuredSpecSummary: {
    artistContextSummary: string;
    releaseContextSummary: string;
    briefSummary: string;
    styleSummary: string;
    compositionSummary: string;
    negativeConstraints: string;
    revisionDeltaSummary?: string;
  };
  providerId: string;
  model: string;
  generationMode: "initial" | "reference_guided" | "full_regeneration" | "edit";
  referenceIdsUsed: string[];
  mimeType: string;
  format: string;
  width: number;
  height: number;
  sizeBytes: number;
  sha256: string;
  fileUrl: string;
  revisionNotes?: string;
  adjustments?: {
    paletteShift?: string;
    sceneChange?: string;
    characterChange?: string;
    compositionChange?: string;
    lightingChange?: string;
    addRemoveElements?: string;
  };
  moderationStatus: "clear" | "flagged" | "approved";
  moderationNote?: string;
  createdAt: string;
  createdBy: string;
}

export interface ArtistArtworkGenerationJob {
  status: "idle" | "queued" | "generating" | "succeeded" | "failed" | "cancelled";
  requestId?: string;
  startedAt?: string;
  finishedAt?: string;
  errorMessage?: string;
  errorCode?: string;
  providerId?: string;
  model?: string;
}

export interface ArtistArtworkExportRecord {
  id: string;
  revisionId: string;
  format: "png" | "jpeg";
  targetResolution: "native" | "3000x3000";
  textFree: boolean;
  typographyIncluded: boolean;
  width: number;
  height: number;
  nativeWidth: number;
  nativeHeight: number;
  upscaled: boolean;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  createdBy: string;
}

export interface ArtistArtworkProject {
  id: string;
  workspaceId: string;
  releaseId?: string;
  title: string;
  visualDirectionId: string;
  aspectRatio: ArtworkAspectRatio;
  status: ArtworkProjectLifecycleStatus;
  brief: ArtistArtworkBrief;
  typography: ArtistArtworkTypographyConfig;
  references: ArtistArtworkReference[];
  revisions: ArtistArtworkRevision[];
  activeRevisionId?: string;
  approvedRevisionId?: string;
  generationJob: ArtistArtworkGenerationJob;
  savedAssetIds: string[];
  releaseCoverAppliedAt?: string;
  exportHistory: ArtistArtworkExportRecord[];
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArtistArtworkQuotaSummary {
  planCode: string;
  tier: "free" | "pro";
  generationsUsed: number;
  generationsLimit: number;
  exportsUsed: number;
  exportsLimit: number;
  storageBytesUsed: number;
  storageBytesLimit: number;
  canUseProDirections: boolean;
  canExport3000: boolean;
  dailyRequestsUsed: number;
  dailyThrottleLimit: number;
}

export interface ArtworkProviderCapabilities {
  providerId: string;
  providerLabel: string;
  configured: boolean;
  model: string;
  supportsTextToImage: boolean;
  supportsReferenceImages: boolean;
  supportsTrueImageToImageEdit: boolean;
  supportsInpainting: boolean;
  supportsMaskEditing: boolean;
  regenerationBehavior: "regeneration_with_reference" | "text_only_regeneration" | "native_edit";
  maxReferenceImages: number;
  supportedAspectRatios: ArtworkAspectRatio[];
  nativeOutputResolutionLabel: string;
  masterExportResolutionLabel: string;
  timeoutMs: number;
  honestNotice: string;
}

export interface AdminArtworkStudioConfig {
  enabled: boolean;
  activeProviderId: string;
  preferredModel: string;
  allowReferenceUpload: boolean;
  allowFreeTierGeneration: boolean;
  maxRefUploadsPerProject: number;
  dailyThrottlePerWorkspace: number;
  blockedTerms: string[];
  requireModerationBeforePublic: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AdminArtworkStudioOverview {
  capabilities: ArtworkProviderCapabilities;
  config: AdminArtworkStudioConfig;
  directions: IllustratedVisualDirection[];
  coverDirections?: IllustratedVisualDirection[];
  stats: {
    totalProjects: number;
    approvedProjects: number;
    exportedProjects: number;
    totalRevisions: number;
    totalGenerations: number;
    totalExports: number;
    totalFailures: number;
    estimatedCostUsd: number;
    flaggedRevisions: number;
  };
  recentUsageLogs: Array<{
    id: string;
    workspaceId: string;
    userId: string;
    projectId?: string;
    kind: "generation" | "export" | "library_save" | "failure";
    providerId?: string;
    model?: string;
    count: number;
    estimatedCostUsd?: number;
    errorCode?: string;
    errorMessage?: string;
    createdAt: string;
  }>;
  moderationQueue: Array<{
    projectId: string;
    workspaceId: string;
    projectTitle: string;
    artistName: string;
    directionName: string;
    status: ArtworkProjectLifecycleStatus;
    revisionCount: number;
    latestRevision?: {
      id: string;
      versionNumber: number;
      moderationStatus: "clear" | "flagged" | "approved";
      moderationNote?: string;
      fileUrl: string;
      createdAt: string;
    };
    updatedAt: string;
  }>;
}

// ============================================================
// ARTIST GROWTH ENGINE TYPES (WAVES 1-3)
// ============================================================

export interface ReleaseGrowthExperiment {
  id: string;
  title: string;
  hypothesis: string;
  variantA: string;
  variantB: string;
  status: 'planned' | 'running' | 'completed';
  winner?: 'A' | 'B' | 'inconclusive';
  outcomeNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseGrowthPlan {
  careerGoalId?: string;
  targetAudiencePersona?: string;
  primaryGoal?: string;
  campaignStartDate?: string;
  campaignEndDate?: string;
  keyThemes?: string[];
  coreHooks?: string[];
  channels?: string[];
  budgetNotes?: string;
  actualOutcomeNotes?: string;
  actualReachSummary?: {
    streamsEntered?: number;
    preSavesEntered?: number;
    playlistAddsEntered?: number;
    sharesEntered?: number;
    entrySource: 'artist_entered';
    updatedAt: string;
  };
  experiments?: ReleaseGrowthExperiment[];
  updatedAt?: string;
}

export interface GrowthRecommendationItem {
  id: string;
  title: string;
  why: string;
  category: 'release' | 'content' | 'audience' | 'discovery' | 'opportunity';
  priority: 'critical' | 'high' | 'medium';
  targetSection: string;
  actionLabel: string;
  dataBasis: string;
  source: 'gemini' | 'deterministic';
  status: 'active' | 'completed' | 'dismissed';
}

export interface PlatformTimingGuidance {
  platform: string;
  label: string;
  bestFormats: string[];
  bestPostingWindows: string[];
  cadenceNote: string;
  autoPostSupported: boolean;
  honestDisclosure: string;
}

export interface ArtistGrowthOverview {
  workspaceId: string;
  generatedAt: string;
  intelligenceSource: 'gemini' | 'deterministic';
  releaseMomentum: {
    hasActiveRelease: boolean;
    activeReleaseId?: string;
    activeReleaseTitle?: string;
    releaseDate?: string;
    daysUntilRelease: number | null;
    publicPageEnabled: boolean;
    publicSlug?: string;
    smartLinksCount: number;
    hasCover: boolean;
    tracksCount: number;
    growthPlanComplete: boolean;
    experimentsCount: number;
  };
  contentReadiness: {
    totalItems: number;
    draftOrReadyCount: number;
    scheduledCount: number;
    publishedCount: number;
    loggedOutcomesCount: number;
    totalArtistEnteredViews: number;
    totalArtistEnteredSaves: number;
    gapCount: number;
  };
  audienceSummary: {
    subscribedFansCount: number;
    totalFansCount: number;
    followerCount: number;
    recentSignups30d: number;
    measuredPageViews30d: number;
    measuredSmartLinkClicks30d: number;
    topUtmSources: Array<{ source: string; count: number; provenance: 'measured' }>;
  };
  discoverySummary: {
    playlistsCount: number;
    publicPlaylistsCount: number;
    submissionsCount: number;
    acceptedSubmissionsCount: number;
  };
  opportunityReadiness: {
    scorePct: number;
    hasBio: boolean;
    hasRelease: boolean;
    hasVisualAssets: boolean;
    hasPublicShowcase: boolean;
    savedCount: number;
    appliedCount: number;
    publishedOpportunitiesCount: number;
  };
  recommendations: GrowthRecommendationItem[];
  timingGuidance: PlatformTimingGuidance[];
}

export interface ArtistFan {
  id: string;
  workspaceId: string;
  email: string;
  name?: string;
  phone?: string;
  city?: string;
  country?: string;
  tags: string[];
  consentMarketing: boolean;
  consentSms: boolean;
  consentTextVersion: string;
  consentTimestamp: string;
  status: 'subscribed' | 'unsubscribed';
  sourcePage: 'artist_profile' | 'release_page' | 'manual_import' | 'workspace_entry';
  sourceSlug?: string;
  releaseId?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrer?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoveryPlaylistTrack {
  id: string;
  title: string;
  artistName: string;
  releaseId?: string;
  releaseSlug?: string;
  coverUrl?: string;
  streamUrl?: string;
  durationLabel?: string;
  addedAt: string;
}

export interface DiscoveryPlaylist {
  id: string;
  workspaceId: string;
  curatorId?: string;
  curatorName?: string;
  title: string;
  slug: string;
  description: string;
  moodTags: string[];
  genres: string[];
  coverUrl?: string;
  visibility: 'private' | 'public';
  playlistKind: 'artist_curated' | 'curator_editorial' | 'keedohub_editorial';
  acceptingSubmissions?: boolean;
  featured?: boolean;
  sponsored?: boolean;
  sponsorLabel?: string;
  verificationStatus?: 'unverified' | 'verified' | 'pending_review' | 'inactive' | 'flagged' | 'archived';
  lastCheckedAt?: string;
  submissionRequirements?: string;
  officialDestinationUrl?: string;
  status: 'active' | 'hidden' | 'archived';
  tracks: DiscoveryPlaylistTrack[];
  createdAt: string;
  updatedAt: string;
}

export interface CuratorProfile {
  id: string;
  workspaceId?: string;
  userId: string;
  displayName: string;
  bio: string;
  genres: string[];
  location?: string;
  websiteUrl?: string;
  socialUrl?: string;
  officialSubmissionUrl?: string;
  contactRequirement?: string;
  submissionGuidelines?: string;
  verificationStatus: 'pending' | 'pending_review' | 'unverified' | 'verified' | 'inactive' | 'flagged' | 'suspended';
  verificationNotes?: string;
  lastCheckedAt?: string;
  acceptingSubmissions: boolean;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistSubmission {
  id: string;
  artistWorkspaceId: string;
  artistName: string;
  releaseId: string;
  releaseTitle: string;
  trackTitle: string;
  trackStreamUrl?: string;
  genre: string;
  moodTags: string[];
  pitchNote: string;
  playlistId: string;
  playlistTitle: string;
  curatorProfileId: string;
  curatorDisplayName: string;
  status: 'pending' | 'under_review' | 'accepted' | 'declined';
  isSponsored: boolean;
  disclosureLabel?: string;
  curatorFeedback?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ArtistOpportunityType =
  | 'live_show'
  | 'grant'
  | 'commission'
  | 'competition'
  | 'collaboration'
  | 'press'
  | 'sync'
  | 'open_call'
  | 'local_event'
  | 'development_program';

export interface ArtistOpportunityItem {
  id: string;
  sourceRadarId?: string;
  title: string;
  organizer: string;
  sourceName?: string;
  opportunityType: ArtistOpportunityType;
  summary: string;
  eligibilityNotes?: string;
  genres: string[];
  location?: string;
  deadline?: string;
  applicationUrl?: string;
  actionLabel?: string;
  verificationStatus: 'unverified' | 'verified' | 'pending_review' | 'inactive' | 'flagged' | 'archived';
  lastCheckedAt?: string;
  expiryStatus?: 'active' | 'closing_soon' | 'expired';
  status: 'draft' | 'published' | 'archived';
  readinessRequirements: string[];
  tags: string[];
  matchScore?: number;
  matchReasons?: string[];
  applicationState?: {
    id: string;
    status: 'saved' | 'applied' | 'shortlisted' | 'rejected' | 'archived';
    notes?: string;
    releaseId?: string;
    followUpDate?: string;
    outcomeSummary?: string;
    appliedAt?: string;
    updatedAt?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface GrowthIntegrationStatus {
  id: string;
  name: string;
  category: 'dsp' | 'email_sms' | 'social' | 'payments' | 'analytics';
  status: 'Not connected' | 'Connecting' | 'Connected' | 'Needs authorization' | 'Error' | 'Unavailable';
  honestNote: string;
  supportedWorkflow: string;
}

export interface ModerationReportItem {
  id: string;
  reporterEmail?: string;
  targetType: 'opportunity' | 'playlist' | 'curator' | 'artist_page' | 'submission' | 'collaboration' | 'collaborator';
  targetId: string;
  targetTitle?: string;
  reason: string;
  details?: string;
  status: 'open' | 'reviewed' | 'action_taken' | 'dismissed';
  resolutionNote?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface CollaborationRequestItem {
  id: string;
  senderWorkspaceId: string;
  senderArtistName: string;
  senderArtistSlug?: string;
  recipientWorkspaceId: string;
  recipientArtistName: string;
  recipientArtistSlug?: string;
  collaborationType: string;
  projectTitle?: string;
  message: string;
  releaseId?: string;
  releaseTitle?: string;
  senderSharedContact?: string;
  recipientSharedContact?: string;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'hidden_by_moderation';
  responseNote?: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
  direction?: 'incoming' | 'outgoing';
}

export type CareerJourneyStageStatus = 'completed' | 'in_progress' | 'upcoming';

export interface CareerJourneyDimension {
  id: string;
  order: number;
  title: string;
  categoryLabel: string;
  status: CareerJourneyStageStatus;
  completionRatio: number;
  evidenceSummary: string;
  whyItMatters: string;
  nextMilestoneLabel: string;
  targetSection: string;
  targetSubTab?: string;
  completedChecks: string[];
  remainingChecks: string[];
}

export interface ArtistCareerJourney {
  workspaceId: string;
  artistName: string;
  careerStage: string;
  completedDimensions: number;
  inProgressDimensions: number;
  totalDimensions: number;
  overallCompletionPct: number;
  currentFocus: {
    dimensionId: string;
    title: string;
    reason: string;
    actionLabel: string;
    targetSection: string;
    targetSubTab?: string;
  };
  honestMethodologyNote: string;
  dimensions: CareerJourneyDimension[];
  evaluatedAt: string;
}

export type ArtistFeedCategory =
  | 'opportunity'
  | 'collaborator'
  | 'playlist'
  | 'release_creative'
  | 'guide_update';

export interface ArtistFeedItem {
  id: string;
  category: ArtistFeedCategory;
  categoryLabel: string;
  title: string;
  subtitle: string;
  summary: string;
  whyRecommended: string;
  matchSignals: string[];
  relevanceScore: number;
  metaLabel?: string;
  deadline?: string;
  ctaLabel: string;
  targetSection?: string;
  targetSubTab?: string;
  externalUrl?: string;
  internalPath?: string;
  isSaved: boolean;
  isDismissed: boolean;
  pinned?: boolean;
  createdAt: string;
}

export interface ArtistFeedResponse {
  workspaceId: string;
  matchingProfile: {
    artistName: string;
    genre: string;
    location: string;
    stage: string;
    interests: string[];
    hasActiveRelease: boolean;
  };
  items: ArtistFeedItem[];
  savedCount: number;
  dismissedCount: number;
  categoryCounts: Record<'all' | ArtistFeedCategory, number>;
  evaluatedAt: string;
}

export interface FeedAnnouncementItem {
  id: string;
  title: string;
  summary: string;
  category: 'platform_update' | 'editorial_spotlight' | 'community_call' | 'career_guide';
  ctaLabel?: string;
  ctaTarget?: string;
  genres?: string[];
  stages?: string[];
  pinned?: boolean;
  status: 'draft' | 'published' | 'archived';
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface CareerMapMilestoneItem {
  id: string;
  goalId?: string;
  releaseId?: string;
  title: string;
  targetDate: string;
  status: Milestone['status'];
  completed: boolean;
  isOverdue: boolean;
  isApproaching: boolean;
  notes?: string;
}

export interface CareerGoalLinkedReleaseAttribution {
  releaseId: string;
  title: string;
  releaseType: string;
  releaseDate: string;
  status: string;
  publicEnabled: boolean;
  publicSlug?: string;
  smartLinkCount: number;
  coverReady: boolean;
  masterAudioCount: number;
  checklistDone: number;
  checklistTotal: number;
  measuredPageViews: number;
  measuredSmartLinkClicks: number;
  consentedFanSignups: number;
  contentCount: number;
  publishedContentCount: number;
  creativeCount: number;
  artistEnteredOutcomes: {
    hasOutcomes: boolean;
    streamsEntered?: number;
    preSavesEntered?: number;
    playlistAddsEntered?: number;
    sharesEntered?: number;
    actualOutcomeNotes?: string;
  };
}

export interface CareerGoalAttributionSummary {
  linkedReleasesCount: number;
  activeSmartLinksCount: number;
  measuredPageViews: number;
  measuredSmartLinkClicks: number;
  consentedFanSignups: number;
  artistEnteredStreams: number;
  artistEnteredPreSaves: number;
  artistEnteredPlaylistAdds: number;
  artistEnteredShares: number;
  releasesWithOutcomesCount: number;
  attributionBasis: string;
}

export interface CareerMapGoalView {
  goal: WorkspaceGoal;
  isOverdue: boolean;
  linkedRelease: {
    id: string;
    title: string;
    releaseType: string;
    releaseDate: string;
    status: string;
  } | null;
  linkedReleases: CareerGoalLinkedReleaseAttribution[];
  attribution: CareerGoalAttributionSummary;
  milestones: CareerMapMilestoneItem[];
  completedMilestones: number;
  totalMilestones: number;
  overdueMilestones: number;
  linkedContentCount: number;
  linkedCreativeCount: number;
  nextAction: ArtistNextAction | null;
}

export interface ArtistNextAction {
  id: string;
  title: string;
  reason: string;
  priority: 'urgent' | 'high' | 'medium';
  category:
    | 'identity'
    | 'release'
    | 'content'
    | 'creative'
    | 'goal'
    | 'milestone'
    | 'outcome'
    | 'audience'
    | 'opportunity'
    | 'editorial';
  actionLabel: string;
  targetSection: string;
  targetSubTab?: string;
  targetReleaseId?: string;
  targetGoalId?: string;
  targetMilestoneId?: string;
  ruleBasis: string;
  intendedOutcome?: string;
  relatedEntityLabel?: string;
  lifecycleStatus?: 'active' | 'snoozed' | 'dismissed' | 'completed' | 'reopened';
  snoozedUntil?: string;
  canComplete?: boolean;
  completionNote?: string;
  conditionSignature?: string;
  updatedAt?: string;
}

export interface ReleaseGrowthConnection {
  releaseId: string;
  title: string;
  releaseType: string;
  releaseDate: string;
  status: string;
  daysUntilRelease: number | null;
  isPastReleaseDate: boolean;
  linkedGoal: {
    id: string;
    title: string;
    targetOutcome?: string;
    status: WorkspaceGoalStatus;
  } | null;
  preLaunchChecklist: Array<{ key: string; label: string; done: boolean; targetSection: string }>;
  remainingPreLaunchActions: string[];
  connectedCreative: {
    coverReady: boolean;
    masterAudioCount: number;
    requestsCount: number;
    deliveredCount: number;
    inProgressCount: number;
    pendingReviewCount: number;
  };
  connectedContent: {
    total: number;
    ideaOrDraft: number;
    scheduled: number;
    published: number;
    loggedOutcomes: number;
  };
  postReleaseActions: Array<{
    id: string;
    label: string;
    reason: string;
    completed: boolean;
    targetSection: string;
  }>;
  recordedOutcomes: {
    hasArtistEnteredOutcomes: boolean;
    streamsEntered?: number;
    preSavesEntered?: number;
    playlistAddsEntered?: number;
    sharesEntered?: number;
    actualOutcomeNotes?: string;
    updatedAt?: string;
    measuredPageViews: number;
    measuredSmartLinkClicks: number;
    measuredFanSignups: number;
  };
  outcomeNextStep: {
    title: string;
    reason: string;
    actionLabel: string;
    targetSection: string;
  };
  spotlightStatus?: 'none' | 'draft' | 'published';
  spotlightSlug?: string;
  playlistPitchCount?: number;
}

export interface ArtistMeaningfulProgress {
  systemDerived: {
    goalsAchieved: number;
    goalsActive: number;
    goalsTotal: number;
    careerMilestonesCompleted: number;
    careerMilestonesTotal: number;
    overdueMilestonesCount: number;
    releasePrepMilestonesCompleted: number;
    releasePrepMilestonesTotal: number;
    creativeDeliverablesReady: number;
    creativeWorkInProgress: number;
    plannedContentPublished: number;
    plannedContentScheduled: number;
    plannedContentTotal: number;
    releasesRegistered: number;
    releasesWithPublicPage: number;
    directFansConsented: number;
    measuredPageViews30d: number;
    measuredSmartLinkClicks30d: number;
  };
  artistEntered: {
    releasesWithOutcomesLogged: number;
    releasesTotal: number;
    contentWithOutcomesLogged: number;
    contentTotal: number;
    totalStreamsEntered: number;
    totalPreSavesEntered: number;
    totalPlaylistAddsEntered: number;
    totalSharesEntered: number;
    totalPostViewsEntered: number;
    totalPostSavesEntered: number;
    latestOutcomeNote?: string;
  };
  verifiedExternal: {
    connectedProvidersCount: number;
    providers: Array<{
      id: string;
      name: string;
      status: 'Not connected';
      note: string;
    }>;
  };
  unavailable: Array<{
    metric: string;
    reason: string;
    alternative: string;
  }>;
}

export interface ArtistGrowthIntelligence {
  workspaceId: string;
  artistName: string;
  evaluatedAt: string;
  careerMap: {
    goals: CareerMapGoalView[];
    unassignedMilestones: CareerMapMilestoneItem[];
    summary: {
      totalGoals: number;
      activeGoals: number;
      achievedGoals: number;
      overdueGoals: number;
      goalsWithoutMilestones: number;
      totalMilestones: number;
      completedMilestones: number;
      overdueMilestones: number;
    };
    unassignedActivity: {
      unassignedReleasesCount: number;
      unassignedSmartLinksCount: number;
      unassignedPageViews: number;
      unassignedSmartLinkClicks: number;
      unassignedFanSignups: number;
      note: string;
    };
  };
  nextActions: ArtistNextAction[];
  managedActions: {
    snoozed: ArtistNextAction[];
    dismissed: ArtistNextAction[];
    completed: ArtistNextAction[];
  };
  releaseConnections: ReleaseGrowthConnection[];
  releaseComparisons?: ReleasePerformanceComparisonItem[];
  recentActivity?: Array<{
    id: string;
    kind: string;
    title: string;
    detail?: string;
    targetSection?: string;
    timestamp: string;
  }>;
  progress: ArtistMeaningfulProgress;
}

export interface ReleasePerformanceComparisonItem {
  releaseId: string;
  title: string;
  releaseType: string;
  releaseDate: string;
  status: string;
  distributionStatus: string;
  distributorProvider?: string;
  publicEnabled: boolean;
  publicSlug?: string;
  keedohubMeasured: {
    pageViews: number;
    smartLinkClicks: number;
    consentedFanSignups: number;
    clickThroughRatePct: number | null;
    fanConversionRatePct: number | null;
  };
  artistEntered: {
    streams?: number;
    preSaves?: number;
    playlistAdds?: number;
    shares?: number;
    hasOutcomes: boolean;
  };
  campaignExecution: {
    publishedContentCount: number;
    totalContentCount: number;
    playlistPitchCount: number;
  };
}

export interface ReleasePressKitConfig {
  enabled: boolean;
  headlineNote?: string;
  approvedContactName?: string;
  approvedContactEmail?: string;
  approvedContactRole?: string;
  approvedAssetUrls?: string[];
  showArtistBio?: boolean;
  showSongStory?: boolean;
  showTracklist?: boolean;
  showCredits?: boolean;
  showSocialLinks?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface DistributorProviderStatusView {
  id: string;
  displayName: string;
  configured: boolean;
  supportsLiveSubmission: boolean;
  connectionStatus: 'connected' | 'connection_unavailable' | 'misconfigured';
  preferredProviderId?: string;
  preferredProviderName?: string;
  partnershipRequired?: boolean;
  manualHandoffUrl?: string;
  capabilities: {
    submitRelease: boolean;
    fetchStatus: boolean;
    webhooks: boolean;
    retries: boolean;
    analytics: boolean;
  };
  requiredEnvVars: string[];
  missingEnvVars: string[];
  webhookPath: string;
  documentationPath: string;
  notes: string[];
}

export interface DistributionSubmissionView {
  id: string;
  workspaceId: string;
  releaseId: string;
  providerId: string;
  idempotencyKey: string;
  payloadHash: string;
  status: 'prepared' | 'submitted' | 'processing' | 'accepted' | 'scheduled' | 'live' | 'rejected' | 'failed';
  providerSubmissionId?: string;
  attemptCount: number;
  retryable: boolean;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  scheduledFor?: string;
  preparedAt: string;
  submittedAt?: string;
  updatedAt: string;
  preparedBy?: string;
  snapshotSummary?: {
    title: string;
    artistName: string;
    releaseType: string;
    releaseDate: string;
    trackCount: number;
    hasCover: boolean;
    upc?: string;
    explicitContent?: string;
    primaryLanguage?: string;
    destinationTargets: string[];
  };
}

export interface DistributionEventView {
  id: string;
  workspaceId: string;
  releaseId: string;
  submissionId?: string;
  providerId?: string;
  eventType: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  actorType: 'artist' | 'admin' | 'webhook' | 'system';
  actorLabel?: string;
  externalEventId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ReleasePostReleaseIntelligence {
  releaseId: string;
  releaseTitle: string;
  releaseDate: string;
  distributionStatus: string;
  readinessStage: 'missing_info' | 'validation_error' | 'ready_for_distribution' | 'submitted' | 'accepted' | 'rejected' | 'scheduled' | 'live' | 'failed';
  generatedAt: string;
  streamingMetrics: {
    availability: 'unavailable_no_verified_source' | 'available';
    source: string | null;
    lastUpdatedAt: string | null;
    reason: string;
    metrics: null | {
      streams?: number;
      listeners?: number;
      saves?: number;
      playlistAdds?: number;
    };
  };
  smartLinkEngagement: {
    dataScope: 'link_engagement_only';
    source: 'keedohub_tracking_events';
    lastUpdatedAt: string | null;
    disclosure: string;
    pageViews: number;
    smartLinkClicks: number;
    preSaveClicks: number;
    clicksByPlatform: Record<string, number>;
    utmSources: Array<{ source: string; events: number }>;
    attributedFanSignups: number;
  };
  destinationAvailability: Array<{
    key: string;
    label: string;
    category: 'dsp_destination' | 'smart_link' | 'press_kit' | 'distributor_delivery' | 'account_connection';
    status: 'verified' | 'artist_supplied' | 'enabled' | 'unavailable' | 'not_configured' | 'missing';
    url?: string;
    note: string;
  }>;
  recommendations: Array<{
    id: string;
    priority: 'high' | 'medium' | 'low';
    title: string;
    reason: string;
    actionLabel: string;
    targetTab: 'campaign' | 'readiness' | 'destinations' | 'intelligence';
  }>;
}

// =============================================================================
// PHASE 2: KH CULTURE & KH SESSIONS (ANIMATED ARTIST INTERVIEW SHOW)
// =============================================================================

export type KhSessionProductionStage =
  | 'invited'
  | 'confirmed'
  | 'scheduled'
  | 'prep_approved'
  | 'recorded'
  | 'assets_uploaded'
  | 'edited_animated'
  | 'artist_review'
  | 'editorial_approval'
  | 'published'
  | 'declined'
  | 'archived';

export type KhSessionCharacterStatus =
  | 'reference_submitted'
  | 'concept_generated'
  | 'awaiting_approval'
  | 'revision_requested'
  | 'approved'
  | 'published_usage'
  | 'rejected';

export type KhSessionAssetKind =
  | 'source_recording'
  | 'episode_video'
  | 'short_clip'
  | 'quote_graphic'
  | 'episode_cover'
  | 'social_cutdown'
  | 'captions_subtitles';

export interface KhSessionHostConfig {
  characterName: string;
  roleLabel: string;
  visualStyleNotes: string;
  wardrobeNotes: string;
  poses: string[];
  expressions: string[];
  referenceImageUrl?: string;
  approvedCharacterUrl?: string;
  approvalStatus: 'pending_reference' | 'reference_submitted' | 'approved';
  explicitApprovalNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  updatedAt: string;
}

export interface KhSessionCharacterRecord {
  id: string;
  workspaceId: string;
  artistName: string;
  artistSlug?: string;
  characterLabel: string;
  status: KhSessionCharacterStatus;
  referenceImageUrls: string[];
  referenceNotes?: string;
  conceptImageUrl?: string;
  approvedCharacterUrl?: string;
  styleNotes?: string;
  revisionNotes?: string;
  likenessPermissionGranted: boolean;
  likenessPermissionScope?: string;
  likenessPermissionGrantedAt?: string;
  likenessPermissionGrantedBy?: string;
  likenessRevokedAt?: string;
  history: Array<{
    id: string;
    action: string;
    actorRole: 'artist' | 'admin' | 'system';
    actorName: string;
    note?: string;
    at: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface KhSessionAssetItem {
  id: string;
  kind: KhSessionAssetKind;
  title: string;
  url: string;
  mimeType?: string;
  durationSec?: number;
  aspectRatio?: string;
  language?: string;
  visibility: 'private' | 'public';
  approvedForPublic: boolean;
  notes?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface KhSessionEpisodeRecord {
  id: string;
  slug: string;
  episodeNumber?: number;
  title: string;
  subtitle?: string;
  description: string;
  workspaceId: string;
  artistName: string;
  artistSlug?: string;
  releaseId?: string;
  releaseSlug?: string;
  productionStage: KhSessionProductionStage;
  status: 'draft' | 'published' | 'archived';
  featured?: boolean;
  invitationSentAt?: string;
  invitationRespondedAt?: string;
  invitationResponse?: 'accepted' | 'declined';
  invitationNote?: string;
  scheduledFor?: string;
  recordingDate?: string;
  sourceRecordingStatus: 'none' | 'uploaded_private' | 'verified';
  interviewQuestions: string[];
  transcriptNotes?: string;
  transcriptApprovedByArtist?: boolean;
  transcriptApprovedAt?: string;
  artistReviewStatus: 'not_requested' | 'pending' | 'approved' | 'revision_requested';
  artistReviewNotes?: string;
  usesHostCharacter: boolean;
  artistCharacterId?: string;
  coverImageUrl?: string;
  coverApproved?: boolean;
  publishedVideoUrl?: string;
  captionsUrl?: string;
  durationLabel?: string;
  assets: KhSessionAssetItem[];
  publishedAt?: string;
  editorialApprovedBy?: string;
  editorialApprovedAt?: string;
  stageHistory: Array<{
    id: string;
    fromStage?: KhSessionProductionStage;
    toStage: KhSessionProductionStage;
    actorRole: 'artist' | 'admin' | 'system';
    actorName: string;
    note?: string;
    at: string;
  }>;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicKhSessionEpisode {
  id: string;
  slug: string;
  episodeNumber?: number;
  title: string;
  subtitle?: string;
  description: string;
  artistName: string;
  artistSlug?: string;
  releaseId?: string;
  releaseSlug?: string;
  featured?: boolean;
  coverImageUrl?: string;
  videoUrl?: string;
  captionsUrl?: string;
  durationLabel?: string;
  approvedTranscriptExcerpt?: string;
  publicDerivatives: Array<{
    id: string;
    kind: Exclude<KhSessionAssetKind, 'source_recording'>;
    title: string;
    url: string;
    aspectRatio?: string;
    durationSec?: number;
    language?: string;
  }>;
  publishedAt: string;
  usesHostCharacter: boolean;
  artistCharacterApproved: boolean;
}

export interface KhSessionCapabilityReport {
  nativeCapabilities: string[];
  externalDependencies: Array<{
    capability: string;
    status: 'external_required' | 'human_production_required';
    detail: string;
  }>;
}

// ============================================================================
// KH / MARKETING — INTERNAL MARKETING OPERATING SYSTEM (PHASE 1)
// ============================================================================

export type MarketingEditorialFranchise =
  | 'monday_wisdom'
  | 'tuesday_artist_calling'
  | 'wednesday_inside_keedohub'
  | 'thursday_creative_file'
  | 'friday_spotlight'
  | 'weekend_special';

export type MarketingContentPillar =
  | 'artist_problems_solutions'
  | 'music_culture_industry'
  | 'inside_keedohub'
  | 'artist_community'
  | 'founder_perspective'
  | 'product_education'
  | 'creative_inspiration'
  | 'proof_progress'
  | 'conversion_invitations';

export type MarketingContentObjective =
  | 'awareness'
  | 'education'
  | 'engagement'
  | 'community'
  | 'trust'
  | 'product_discovery'
  | 'conversion';

export type MarketingDesignFamilyId =
  | 'culture_editorial'
  | 'underground_raw'
  | 'future_technology'
  | 'cinematic_human'
  | 'experimental_play';

export type MarketingCompositionArchetype =
  | 'magazine_cover'
  | 'underground_flyer'
  | 'tech_blueprint'
  | 'cinematic_frame'
  | 'experimental_diagonal'
  | 'manifesto_monograph'
  | 'product_interface_crop'
  | 'casting_call_ticket'
  | 'vinyl_editorial_split'
  | 'split_billboard_stack';

export type MarketingPlatformFormat =
  | 'ig_feed_4x5'
  | 'fb_feed_1x1'
  | 'ig_story_9x16'
  | 'whatsapp_status_9x16'
  | 'ig_carousel_4x5'
  | 'general_landscape_16x9';

export type MarketingContentStatus =
  | 'idea'
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived';

export interface MarketingCompositionSignature {
  designFamily: MarketingDesignFamilyId;
  compositionArchetype: MarketingCompositionArchetype;
  imagePlacement: 'top_bleed' | 'split_left' | 'split_right' | 'center_frame' | 'full_bleed' | 'diagram_inset' | 'none_typo_led';
  headlinePlacement: 'top_mast' | 'upper_third' | 'center_hero' | 'lower_third' | 'split_column' | 'diagonal_band';
  typographyTreatment: 'condensed_display' | 'editorial_serif' | 'mono_technical' | 'mixed_contrast' | 'heavy_billboard';
  backgroundTreatment: 'obsidian_dark' | 'signal_red' | 'warm_paper' | 'slate_glass' | 'charcoal_grain' | 'split_duotone';
  layeringApproach: 'flat_editorial' | 'torn_collage' | 'wireframe_overlay' | 'letterbox_matte' | 'diagonal_cut';
  mainFocalPoint: 'headline_type' | 'product_diagram' | 'vinyl_symbol' | 'editorial_frame' | 'callout_ticket' | 'chapter_numeral';
  accentTreatment: 'signal_red_block' | 'hairline_rule' | 'stamp_badge' | 'chrome_line' | 'ivory_highlight' | 'duotone_bar';
  aspectRatio: '4:5' | '1:1' | '9:16' | '16:9';
}

export interface MarketingSimilarityWarning {
  comparableItemId: string;
  comparableTitle: string;
  comparableDate?: string;
  similarityScore: number;
  severity: 'info' | 'warning' | 'high';
  overlappingAttributes: string[];
  suggestion: string;
}

export interface MarketingAssetReference {
  id: string;
  source: 'brand_room' | 'portfolio' | 'cms_journal' | 'uploaded_url';
  label: string;
  url: string;
  mimeType?: string;
  attachedAt: string;
}

export interface MarketingAuditEntry {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  note?: string;
  fromStatus?: MarketingContentStatus;
  toStatus?: MarketingContentStatus;
  at: string;
}

export interface MarketingPlatformAdaptation {
  format: MarketingPlatformFormat;
  label: string;
  width: number;
  height: number;
  aspectRatio: '4:5' | '1:1' | '9:16' | '16:9';
  placement: string;
  compositionNote: string;
  safeZoneNote?: string;
  captionOverride?: string;
  suggestedTime?: string;
}

export interface MarketingCampaignRecord {
  id: string;
  name: string;
  weekNumber?: number;
  theme: string;
  objective: MarketingContentObjective;
  audience: string;
  keyMessage: string;
  description: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'draft' | 'completed' | 'archived';
  accentHex?: string;
  isStarterSeed?: boolean;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingKitRecord {
  id: string;
  name: string;
  slug: string;
  category:
    | 'awareness'
    | 'education'
    | 'artist_calling'
    | 'product_campaign'
    | 'founder_journal'
    | 'culture_editorial'
    | 'custom';
  objective: MarketingContentObjective;
  audience: string;
  campaignTheme: string;
  keyMessage: string;
  visualDirection: string;
  status: 'active' | 'draft' | 'archived';
  primaryPostIds: string[];
  supportingStories: string[];
  carouselConcepts: string[];
  reelConcepts: string[];
  defaultCaptions: string[];
  defaultCta: string;
  suggestedCalendarNotes: string;
  reusableAssets: MarketingAssetReference[];
  isStarterSeed?: boolean;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingContentItemRecord {
  id: string;
  starterKey?: string;
  title: string;
  weekNumber?: number;
  dayLabel?: string;
  franchise: MarketingEditorialFranchise;
  pillar: MarketingContentPillar;
  objective: MarketingContentObjective;
  audience: string;
  mainMessage: string;
  hook: string;
  headline: string;
  supportingCopy: string;
  caption: string;
  cta: string;
  suggestedDestination: string;
  hashtags: string[];
  creativeConcept: string;
  imageDirection: string;
  typographyNotes: string;
  preferredFormat: MarketingPlatformFormat;
  platformAdaptations: MarketingPlatformAdaptation[];
  compositionSignature: MarketingCompositionSignature;
  campaignId?: string;
  kitId?: string;
  plannedDate?: string;
  suggestedPublishTime?: string;
  status: MarketingContentStatus;
  approvalNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  attachedAssets: MarketingAssetReference[];
  accentOverride?: string;
  themeOverride?: 'default' | 'obsidian' | 'paper' | 'red';
  auditHistory: MarketingAuditEntry[];
  isStarterSeed?: boolean;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingIdeaBankItem {
  id: string;
  title: string;
  franchise: MarketingEditorialFranchise;
  pillar: MarketingContentPillar;
  objective: MarketingContentObjective;
  audience: string;
  hook: string;
  mainMessage: string;
  suggestedCta: string;
  suggestedFormat: MarketingPlatformFormat;
  recommendedFamily: MarketingDesignFamilyId;
  recommendedArchetype: MarketingCompositionArchetype;
}

// ============================================================================
// ARTIST CONTENT STUDIO — PERMANENT ARTIST CONTENT COLLECTIONS
// (Replaces legacy Evergreen Content Engine; strictly separated from Releases)
// ============================================================================

export type ArtistContentStudioCollectionId =
  | 'artist_identity'
  | 'editorial_statements'
  | 'music_listening_culture'
  | 'behind_the_music'
  | 'fan_engagement'
  | 'artist_announcements'
  | 'community_culture';

export type ArtistContentStudioAspectRatio = '1:1' | '4:5' | '9:16';

export type ArtistContentStudioThemeMode = 'dna' | 'obsidian' | 'ivory';

export interface ArtistContentStudioCollectionMeta {
  id: ArtistContentStudioCollectionId;
  label: string;
  shortLabel: string;
  description: string;
  artDirectionNote: string;
  order: number;
}

export interface ArtistContentStudioTemplate {
  key: string;
  id: string;
  collectionId: ArtistContentStudioCollectionId;
  title: string;
  subtitle: string;
  creativePurpose: string;
  artDirectionLabel: string;
  compositionStyle: string;
  sourceEngine: 'migrated_promo_pack' | 'editorial_studio';
  legacyPromoPackKey?: string;
  tierAccess: 'free' | 'pro';
  defaultAspectRatio: ArtistContentStudioAspectRatio;
  supportedAspectRatios: ArtistContentStudioAspectRatio[];
  editableFields: Array<{
    key:
      | 'headline'
      | 'subline'
      | 'cta'
      | 'gigVenue'
      | 'gigCity'
      | 'gigDate'
      | 'gigDoorsTime'
      | 'ticketUrl'
      | 'clubName'
      | 'clubCity'
      | 'clubDate'
      | 'clubTime'
      | 'tourTitle'
      | 'tourDatesSummary'
      | 'tourCities'
      | 'bookingEmail'
      | 'bookingPhone'
      | 'bookingAgent'
      | 'downloadUrl'
      | 'listeningPartyVenue'
      | 'listeningPartyDate'
      | 'listeningPartyTime'
      | 'listeningPartyRsvp'
      | 'socialHandle'
      | 'recapVenueOrCity';
    label: string;
    placeholder: string;
  }>;
  captionPrompt: string;
}

export interface ArtistContentStudioSavedItem {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  templateKey: string;
  collectionId: ArtistContentStudioCollectionId;
  title: string;
  aspectRatio: ArtistContentStudioAspectRatio;
  themeMode: ArtistContentStudioThemeMode;
  accentHex?: string;
  customFields: Record<string, string>;
  caption?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// ARTIST CONTENT STUDIO 2.0 — PHASE 1 FOUNDATION TYPES
// Ongoing, non-release Artist Content Planning & Production Department.
// Strictly isolated from Release Campaign Kits (ownership: 'content_studio').
// ============================================================================

export type ContentStudioPillarId =
  | 'identity_story'
  | 'catalog_discovery'
  | 'fan_engagement'
  | 'artist_lifestyle'
  | 'behind_the_music'
  | 'music_education'
  | 'throwbacks_memories'
  | 'community_culture'
  | 'performance_career';

export type ContentStudioProductionMethod =
  | 'ADMIN_DESIGNED'
  | 'AI_ASSISTED'
  | 'SMART_TEMPLATE';

export type ContentStudioItemStatus =
  | 'idea'
  | 'in_production'
  | 'awaiting_artist_review'
  | 'revision_requested'
  | 'approved'
  | 'ready_to_publish'
  | 'published'
  | 'archived';

export type ContentStudioVisualFamily =
  | 'editorial_luxury'
  | 'cinematic_portrait'
  | 'brutalist_typography'
  | 'creative_collage'
  | 'minimalist_music'
  | 'african_music_culture'
  | 'contemporary_experimental'
  | 'typography_led_promo';

export type ContentStudioPlatform =
  | 'instagram'
  | 'facebook_page'
  | 'facebook_profile'
  | 'whatsapp_status'
  | 'tiktok'
  | 'x_twitter'
  | 'youtube_community'
  | 'other';

export type ContentStudioGoal =
  | 'stay_visible'
  | 'introduce_myself'
  | 'grow_engagement'
  | 'spotlight_catalog'
  | 'share_story'
  | 'promote_show_or_appearance'
  | 'build_community'
  | 'other';

export type ContentStudioSubmissionType =
  | 'promotional_design'
  | 'artist_story_quote'
  | 'music_song_visual'
  | 'social_media_content'
  | 'motion_concept'
  | 'special_occasion'
  | 'something_else';

export type ContentStudioRequestStatus =
  | 'submitted'
  | 'in_review'
  | 'awaiting_information'
  | 'in_production'
  | 'quality_review'
  | 'awaiting_artist_approval'
  | 'revision_requested'
  | 'approved'
  | 'completed'
  | 'cancelled'
  | 'archived';

export interface ContentStudioReferenceAttachment {
  id: string;
  fileName: string;
  kind: 'photo' | 'artwork' | 'inspiration' | 'other';
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  sha256?: string;
  storageKey?: string; // Admin/internal only — stripped from artist-facing API responses
  previewUrl?: string;
  uploadedAt: string;
}

export interface ContentStudioRequestHistoryEvent {
  status: ContentStudioRequestStatus;
  label: string;
  actorRole: 'artist' | 'creative_team' | 'system';
  note?: string;
  at: string;
}

export type ContentStudioAssetSource =
  | 'admin_upload'
  | 'ai_generated'
  | 'smart_template'
  | 'artist_upload';

export type ContentStudioApprovalDecision =
  | 'approved'
  | 'revision_requested'
  | 'rejected';

export type ContentStudioPublicationSource =
  | 'artist_manual'
  | 'verified_integration';

export interface ArtistContentStructuredBrief {
  objective: ContentStudioGoal;
  objectiveLabel: string;
  pillarId: ContentStudioPillarId;
  pillarLabel: string;
  creativeConcept: string;
  proposedHeadline: string;
  captionDraft: string;
  captionAlternatives?: string[];
  ctaText?: string;
  hashtags?: string[];
  visualDirection: string;
  visualFamily: ContentStudioVisualFamily;
  recommendedFormat: ContentStudioFormat;
  targetAspectRatio: ArtistContentStudioAspectRatio;
  platformSuitability: Array<{
    platform: ContentStudioPlatform;
    label: string;
    suitabilityNote: string;
  }>;
  requiredArtistMaterials: string[];
  missingMaterialsPrompt?: string | null;
  recommendedProductionApproach: ContentStudioProductionMethod;
  recommendedProductionApproachLabel: string;
  generatedAt: string;
}

export interface ContentStudioProductionJobRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  requestId?: string;
  contentItemId?: string;
  productionMethod: ContentStudioProductionMethod;
  visualFamily?: ContentStudioVisualFamily;
  aspectRatio: ArtistContentStudioAspectRatio;
  stage: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  attempts: number;
  generationSource: 'ai_gemini' | 'ai_openai' | 'deterministic_fallback' | 'admin_upload' | 'sharp_resvg';
  modelUsed?: string;
  estimatedCostUsd: number;
  resultAssetIds: string[];
  errorCode?: string;
  errorMessage?: string;
  idempotencyKey?: string;
  createdBy: string;
  startedAt: string;
  completedAt?: string;
  updatedAt: string;
}

export interface ArtistContentRequestRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  createdBy: string;
  title: string;
  artistPrompt: string;
  goal: ContentStudioGoal;
  pillarId?: ContentStudioPillarId;
  targetPlatforms: ContentStudioPlatform[];
  preferredAspectRatios: ArtistContentStudioAspectRatio[];
  visualFamilyPreference?: ContentStudioVisualFamily;
  desiredPublishDate?: string;
  toneNotes?: string;
  status: ContentStudioRequestStatus;
  linkedContentItemId?: string;
  structuredBrief?: ArtistContentStructuredBrief;
  likenessConsentGranted?: boolean;
  approvedPhotoAssetIds?: string[];
  artistMaterialsSummary?: string;
  idempotencyKey?: string;
  // Managed Creative Service extensions (all additive and optional for backward compatibility)
  referenceCode?: string;
  submissionType?: ContentStudioSubmissionType;
  submissionTypeLabel?: string;
  artistStatusLabel?: string;
  optionalMusicReference?: string; // Read-only label/track title — never coupled to Release Campaign Kits
  deadlineDate?: string;
  additionalInstructions?: string;
  awaitingInfoPrompt?: string;
  referenceAttachments?: ContentStudioReferenceAttachment[];
  statusHistory?: ContentStudioRequestHistoryEvent[];
  // Admin-only internal fields — MUST be stripped from artist-facing API responses
  internalAdminNotes?: string;
  internalProductionRationale?: string;
  productionMethod?: ContentStudioProductionMethod;
  assignedAdminUserId?: string;
  briefGenerationSource?: 'ai_gemini' | 'ai_openai' | 'deterministic_fallback';
  briefModelUsed?: string;
  productionJobs?: ContentStudioProductionJobRecord[];
  createdAt: string;
  updatedAt: string;
}

export type ContentStudioFormat =
  | 'photo_post'
  | 'carousel'
  | 'short_video_script'
  | 'story_or_status'
  | 'text_prompt'
  | 'graphic_card';

export interface ArtistContentPlanSlot {
  id: string;
  dayOfWeek: number; // 1 = Mon ... 7 = Sun
  recommendedDate?: string;
  pillarId: ContentStudioPillarId;
  title: string;
  conceptSummary: string;
  targetPlatforms: ContentStudioPlatform[];
  formatHint: ArtistContentStudioAspectRatio;
  linkedContentItemId?: string;
  status: 'planned' | 'requested' | 'in_production' | 'ready' | 'published' | 'skipped';
  // Phase 2 Planner fields (all additive and optional for Phase 1 record compatibility)
  objective?: ContentStudioGoal;
  contentFormat?: ContentStudioFormat;
  whyRecommended?: string;
  groundingSignals?: string[];
  missingContextPrompt?: string | null;
  decision?: 'pending' | 'accepted' | 'rejected';
  artistEditedAt?: string;
  regenerationCount?: number;
  linkedRequestId?: string;
  // Artist Presence Studio 3.0 extensions (additive)
  presenceCategory?: PresenceContentCategory;
  motionArtifactKind?: 'concept_storyboard' | 'rendered_video';
  weekNumberInProgramme?: number;
  memoryInfluenceNote?: string;
  groundedLyricTrackTitle?: string;
}

export interface ArtistContentPlanRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  weekStartDate: string; // YYYY-MM-DD (Monday)
  weekEndDate: string; // YYYY-MM-DD (Sunday)
  title: string;
  focusSummary: string;
  status: 'draft' | 'published' | 'archived';
  artistVisible: boolean;
  slots: ArtistContentPlanSlot[];
  createdBy: string;
  publishedAt?: string;
  publishedBy?: string;
  // Admin-only internal fields — MUST be stripped from artist-facing API responses
  internalAdminNotes?: string;
  generationSource?: 'admin_curated' | 'ai_assisted' | 'deterministic_starter';
  focusGoal?: ContentStudioGoal;
  variantSeed?: number;
  // Artist Presence Studio 3.0 rolling 30-day programme metadata
  horizon?: 'weekly' | 'monthly_30d';
  programmeId?: string;
  programmeWeekIndex?: number;
  proactivePrepared?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CreativeBrainIdentityState = 'approved' | 'pending_identity';

export type CreativeBrainElementCategory =
  | 'typography_system'
  | 'headline_treatment'
  | 'image_composition'
  | 'portrait_crop'
  | 'background_treatment'
  | 'geometric_shape'
  | 'graphic_texture'
  | 'frame_border'
  | 'editorial_grid'
  | 'collage_element'
  | 'sticker_badge'
  | 'music_element'
  | 'decorative_detail'
  | 'artist_accent'
  | 'cta_block'
  | 'platform_structure';

export type CreativeBrainLayoutStructureId =
  | 'split_editorial'
  | 'portrait_aperture'
  | 'kinetic_poster'
  | 'archival_collage'
  | 'listening_card'
  | 'woven_horizon'
  | 'experimental_modular'
  | 'type_column_promo';

export type CreativeBrainPaletteBalance =
  | 'dark_dominant'
  | 'light_editorial'
  | 'accent_split'
  | 'warm_earth';

export type CreativeBrainPhotoFocalPosition =
  | 'centre'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'attention';

export type CreativeBrainHeadlineScale = 'compact' | 'balanced' | 'display';

export type CreativeBrainLayerKey =
  | 'background_geometry'
  | 'graphic_texture'
  | 'frame_border'
  | 'decorative_detail'
  | 'sticker_badge'
  | 'music_motif';

export type CreativeBrainPlatformDestination =
  | 'instagram_square'
  | 'instagram_portrait'
  | 'instagram_story'
  | 'tiktok_vertical'
  | 'facebook_promo'
  | 'whatsapp_status'
  | 'youtube_community'
  | 'x_feed'
  | 'master_cover_3000';

export interface CreativeBrainElementPreset {
  id: string;
  category: CreativeBrainElementCategory;
  label: string;
  description: string;
  supportedFamilies: ContentStudioVisualFamily[];
  supportedRatios: ArtistContentStudioAspectRatio[];
  requiresPhoto?: boolean;
  incompatibleWith?: string[];
  useCase?: string;
}

export interface CreativeBrainElementSelection {
  layoutStructureId: CreativeBrainLayoutStructureId;
  typographySystemId: string;
  headlineTreatmentId: string;
  imageCompositionId: string;
  portraitCropId: string;
  backgroundTreatmentId: string;
  geometricShapeId: string;
  graphicTextureId: string;
  frameBorderId: string;
  editorialGridId: string;
  collageElementId: string;
  stickerBadgeId: string;
  musicElementId: string;
  decorativeDetailId: string;
  artistAccentId: string;
  ctaBlockId: string;
  platformStructureId: string;
  paletteBalance: CreativeBrainPaletteBalance;
  photoFocalPosition?: CreativeBrainPhotoFocalPosition;
  headlineScale?: CreativeBrainHeadlineScale;
  layerOrder?: CreativeBrainLayerKey[];
  useApprovedPhoto?: boolean;
  platformDestination?: CreativeBrainPlatformDestination;
}

export interface CreativeQualityControlCheck {
  id: string;
  category:
    | 'dimensions'
    | 'margins'
    | 'typography'
    | 'contrast'
    | 'resolution'
    | 'bounds'
    | 'identity'
    | 'crop'
    | 'hierarchy'
    | 'overflow'
    | 'content';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface CreativeQualityControlReport {
  passed: boolean;
  score: number;
  checkedAt: string;
  targetDimensions: { width: number; height: number };
  actualDimensions?: { width: number; height: number };
  contrastRatio: number;
  identityLockVerified: boolean;
  warningsCount: number;
  blockersCount: number;
  checks: CreativeQualityControlCheck[];
  summary: string;
}

export interface CreativeBrainCompositionPlan {
  id: string;
  variationIndex: number;
  title: string;
  rationale: string;
  visualFamily: ContentStudioVisualFamily;
  aspectRatio: ArtistContentStudioAspectRatio;
  identityState: CreativeBrainIdentityState;
  approvedIdentityVersionId?: string;
  approvedIdentityVersionNumber?: number;
  elements: CreativeBrainElementSelection;
  palette: {
    primaryHex: string;
    secondaryHex: string;
    accentHex: string;
    canvasHex: string;
    inkHex: string;
  };
  diversityKey: string;
  qcSummary?: CreativeQualityControlReport;
}

export interface ContentStudioAiGovernanceConfig {
  aiEnabled: boolean;
  textGenerationEnabled: boolean;
  imageGenerationEnabled: boolean;
  dailyRunLimitPerWorkspace: number;
  dailyCostCapUsd: number;
  allowedImageModel?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ArtistContentItemRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  requestId?: string;
  planId?: string;
  planSlotId?: string;
  title: string;
  conceptSummary: string;
  pillarId: ContentStudioPillarId;
  visualFamily?: ContentStudioVisualFamily;
  status: ContentStudioItemStatus;
  artistVisible: boolean;
  targetPlatforms: ContentStudioPlatform[];
  aspectRatios: ArtistContentStudioAspectRatio[];
  captionDraft?: string;
  captionAlternatives?: string[];
  ctaText?: string;
  hashtags?: string[];
  scheduledPublishDate?: string;
  legacySavedItemId?: string;
  currentAssetIds: string[];
  approvedAt?: string;
  approvedBy?: string;
  readyToPublishAt?: string;
  publishedAt?: string;
  createdBy: string;
  artistDecision?: ContentStudioApprovalDecision;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  visualDirectionNote?: string;
  missingContextNote?: string;
  likenessConsentGranted?: boolean;
  // Admin-only internal fields — MUST be stripped from artist-facing API responses
  productionMethod?: ContentStudioProductionMethod;
  internalAdminNotes?: string;
  internalProductionRationale?: string;
  estimatedCostUsd?: number;
  assignedAdminUserId?: string;
  generationSource?: 'ai_gemini' | 'ai_openai' | 'deterministic_fallback' | 'admin_upload' | 'sharp_resvg';
  productionJobs?: ContentStudioProductionJobRecord[];
  // Creative Brain metadata (stripped or safely summarized for artists)
  creativeBrainPlanId?: string;
  creativeBrainPlan?: CreativeBrainCompositionPlan;
  lastQcReport?: CreativeQualityControlReport;
  creativeIdentityStatus?: CreativeBrainIdentityState;
  creativeIdentityVersionNumber?: number;
  // Artist Presence Studio 3.0 additive lifecycle & quality fields
  presenceCategory?: PresenceContentCategory;
  motionArtifactKind?: 'concept_storyboard' | 'rendered_video';
  presenceQualityGate?: PresenceQualityGateReport;
  workDeskRequestId?: string;
  sourceMemorySignalIds?: string[];
  artistPhotoAssetIdsUsed?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ArtistContentAssetRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  contentItemId: string;
  version: number;
  source: ContentStudioAssetSource;
  aspectRatio: ArtistContentStudioAspectRatio;
  mimeType: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  sha256?: string;
  storageKey: string;
  objectKey?: string;
  storageDriver: 'local' | 'r2';
  templateKey?: string;
  artistVisible: boolean;
  uploadedBy: string;
  compositionPlanId?: string;
  qcReport?: CreativeQualityControlReport;
  // Admin-only internal fields — MUST be stripped from artist-facing API responses
  internalAdminNotes?: string;
  providerId?: string;
  modelUsed?: string;
  createdAt: string;
}

export interface ArtistContentRevisionRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  contentItemId: string;
  requestedBy: string;
  requestedByRole: 'artist' | 'admin';
  message: string;
  status: 'open' | 'addressed' | 'dismissed';
  addressedAt?: string;
  addressedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArtistContentApprovalRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  contentItemId: string;
  decision: ContentStudioApprovalDecision;
  note?: string;
  decidedBy: string;
  decidedAt: string;
}

export interface ArtistContentPublicationRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  contentItemId: string;
  platform: ContentStudioPlatform;
  source: ContentStudioPublicationSource;
  assetId?: string;
  aspectRatio?: ArtistContentStudioAspectRatio;
  postUrl?: string;
  notes?: string;
  publishedAt: string;
  recordedBy: string;
  createdAt: string;
}

export interface ArtistContentGenerationUsageRecord {
  id: string;
  workspaceId: string;
  ownership: 'content_studio';
  userId: string;
  requestId?: string;
  contentItemId?: string;
  planId?: string;
  kind: 'plan_generation' | 'brief_generation' | 'copy_generation' | 'image_generation' | 'template_render' | 'failure';
  providerId: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd: number;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
}

// Artist-safe DTOs (internal Admin notes, rationale, cost & production method excluded)
export type ArtistContentRequestPublicDTO = Omit<
  ArtistContentRequestRecord,
  | 'internalAdminNotes'
  | 'internalProductionRationale'
  | 'productionMethod'
  | 'assignedAdminUserId'
  | 'briefGenerationSource'
  | 'briefModelUsed'
  | 'productionJobs'
>;

export type ArtistContentPlanPublicDTO = Omit<
  ArtistContentPlanRecord,
  'internalAdminNotes' | 'generationSource'
>;

export type ArtistContentItemPublicDTO = Omit<
  ArtistContentItemRecord,
  | 'productionMethod'
  | 'internalAdminNotes'
  | 'internalProductionRationale'
  | 'estimatedCostUsd'
  | 'assignedAdminUserId'
  | 'generationSource'
  | 'productionJobs'
  | 'creativeBrainPlan'
  | 'creativeBrainPlanId'
  | 'lastQcReport'
  | 'workDeskRequestId'
  | 'sourceMemorySignalIds'
> & {
  qcPassed?: boolean;
  presenceStage?: PresenceLifecycleStage;
};

export type ArtistContentAssetPublicDTO = Omit<
  ArtistContentAssetRecord,
  'internalAdminNotes' | 'providerId' | 'modelUsed' | 'storageKey' | 'objectKey' | 'storageDriver' | 'qcReport' | 'compositionPlanId'
> & {
  fileUrl?: string;
};

export interface ContentStudioPillarMeta {
  id: ContentStudioPillarId;
  label: string;
  shortLabel: string;
  description: string;
  audienceValue: string;
  exampleAngles: string[];
  order: number;
}

export interface ContentStudioVisualFamilyMeta {
  id: ContentStudioVisualFamily;
  label: string;
  description: string;
  bestFor: string;
}

export interface ContentStudioPlatformMeta {
  id: ContentStudioPlatform;
  label: string;
  recommendedRatios: ArtistContentStudioAspectRatio[];
  autoPublishSupported: false;
  liveAnalyticsSupported: false;
}

export interface ContentStudioPlatformPackage {
  platform: ContentStudioPlatform;
  label: string;
  formatCategory: 'feed' | 'story_status' | 'short_video' | 'community' | 'microblog';
  preferredRatios: ArtistContentStudioAspectRatio[];
  availableRatios: ArtistContentStudioAspectRatio[];
  hasIdealFormat: boolean;
  recommendedAssetId: string | null;
  recommendedAspectRatio: ArtistContentStudioAspectRatio | null;
  missingFormatNotice: string | null;
  formatGuidance: string;
  preparedCaption: string;
  preparedCta: string;
  preparedHashtags: string[];
  fullPostText: string;
  characterCount: number;
  maxCaptionChars: number;
  withinLimit: boolean;
  adaptationSummary: string;
  manualPublishingSteps: string[];
}

export interface ContentStudioEnrichedContentItemDTO extends ArtistContentItemPublicDTO {
  sourceRequest: ArtistContentRequestPublicDTO | null;
  creativeBrief: ArtistContentStructuredBrief | null;
  objective: ContentStudioGoal;
  objectiveLabel: string;
  pillarLabel: string;
  visualFamilyLabel: string | null;
  availableRatios: ArtistContentStudioAspectRatio[];
  assets: ArtistContentAssetPublicDTO[];
  revisions: ArtistContentRevisionRecord[];
  approvals: ArtistContentApprovalRecord[];
  publications: ArtistContentPublicationRecord[];
  platformPackages: Partial<Record<ContentStudioPlatform, ContentStudioPlatformPackage>>;
}

export interface ContentStudioWorkflowInsights {
  totalContentProduced: number;
  approvedCount: number;
  publishedCount: number;
  totalPublicationsCount: number;
  outstandingApprovalsCount: number;
  revisionRequestedCount: number;
  unpublishedApprovedCount: number;
  upcomingContentCount: number;
  inPipelineHiddenCount: number;
  ideasCount: number;
  archivedCount: number;
  weeklyPostingConsistency: {
    activeWeeksLast4: number;
    publishedThisWeek: number;
    publishedLastWeek: number;
    postsLast30Days: number;
    streakWeeks: number;
    recentWeeks: Array<{
      weekStart: string;
      publishedCount: number;
      scheduledCount: number;
    }>;
  };
  pillarDistribution: Array<{
    pillarId: ContentStudioPillarId;
    label: string;
    shortLabel: string;
    producedCount: number;
    publishedCount: number;
    sharePercent: number;
  }>;
  platformDistribution: Array<{
    platform: ContentStudioPlatform;
    label: string;
    publishedCount: number;
  }>;
  upcomingItems: Array<{
    id: string;
    title: string;
    status: ContentStudioItemStatus;
    pillarLabel: string;
    scheduledPublishDate?: string;
    targetPlatforms: ContentStudioPlatform[];
  }>;
  dataTruthGuarantee: {
    internalWorkflowMetricsOnly: true;
    externalEngagementAvailable: false;
    connectedAccountsCount: number;
    note: string;
  };
}

export interface ContentStudioSocialConnectorReadiness {
  manualPublishingPermanent: true;
  autoPublishAvailable: false;
  connectedAccounts: Array<{
    id: string;
    platform: ContentStudioPlatform;
    provider: string;
    accountLabel: string;
    status: 'connected' | 'expired' | 'revoked';
    connectedAt: string;
  }>;
  connectors: Array<{
    platform: ContentStudioPlatform;
    label: string;
    providerId: string;
    connectionStatus: 'not_connected';
    autoPublishSupported: false;
    manualPublishingSupported: true;
    requiresOfficialOAuth: true;
    tokenStoragePolicy: 'encrypted_at_rest_aes_256_gcm';
    supportsTokenRefresh: boolean;
    supportsRevocation: true;
    requiredScopes: string[];
    mediaValidationRules: {
      acceptedRatios: ArtistContentStudioAspectRatio[];
      acceptedMimeTypes: string[];
      maxFileBytes: number;
      maxCaptionChars: number;
    };
  }>;
}

// ============================================================================
// ARTIST PRESENCE STUDIO — PROACTIVE PLANNING, 10-POINT QC & MEMORY ENGINE
// ============================================================================

export type PresenceContentCategory =
  | 'quote_identity_card'
  | 'storytelling'
  | 'music_led'
  | 'editorial_portrait'
  | 'motion_short_form'
  | 'fan_community'
  | 'seasonal_cultural';

export type PresenceLifecycleStage =
  | 'planned'
  | 'brief_prepared'
  | 'in_production'
  | 'quality_review'
  | 'awaiting_artist_approval'
  | 'revision_requested'
  | 'approved'
  | 'ready_for_publishing'
  | 'published'
  | 'rejected'
  | 'archived';

export type PresenceQualityCheckDimension =
  | 'identity_consistency'
  | 'visual_quality'
  | 'typography_layout'
  | 'message_authenticity'
  | 'factual_accuracy'
  | 'platform_suitability'
  | 'originality'
  | 'repetition_avoidance'
  | 'likeness_permissions'
  | 'export_technical_quality';

export interface PresenceQualityCheck10 {
  dimension: PresenceQualityCheckDimension;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  critical: boolean;
  detail: string;
}

export interface PresenceQualityGateReport {
  passed: boolean;
  overallScore: number; // 0 - 100
  blockersCount: number;
  warningsCount: number;
  criticalFailures: string[];
  checkedAt: string;
  checks: PresenceQualityCheck10[];
  summary: string;
}

export interface PresenceOnboardingReadiness {
  hasStageName: boolean;
  hasGenre: boolean;
  hasBioOrStory: boolean;
  hasApprovedCreativeIdentity: boolean;
  approvedPhotosCount: number;
  releasedTracksCount: number;
  approvedLyricsCount: number;
  verifiedOpportunitiesCount: number;
  isEligibleForProactivePlan: boolean;
  readinessTier: 'ready' | 'partial_dna' | 'needs_identity_setup';
  missingGuidance: Array<{
    key: string;
    label: string;
    actionHint: string;
  }>;
}

export interface PresenceMemoryPreference {
  id: string;
  title: string;
  content: string;
  category: CreativeMemoryCategory;
  source: CreativeMemorySource;
  evidenceCount: number;
  requiredEvidenceThreshold: number;
  activated: boolean;
  confidence: number;
  tags: string[];
  signalKind?: 'approval' | 'revision_requested' | 'rejected' | 'admin_override';
  supersededByMemoryId?: string;
  updatedAt: string;
}

export interface Rolling30DayProgrammeSummary {
  programmeId: string;
  horizonDays: 30;
  startDate: string;
  endDate: string;
  proactivePrepared: boolean;
  weekPlans: ArtistContentPlanPublicDTO[];
  totalSlots: number;
  acceptedSlots: number;
  inProductionOrReadySlots: number;
  categoryMix: Array<{
    category: PresenceContentCategory;
    label: string;
    count: number;
  }>;
}

export interface PresenceImmediateAttentionSummary {
  preparedForReviewCount: number;
  inProductionCount: number;
  awaitingApprovalCount: number;
  upcomingPlannedCount: number;
  readyToPublishCount: number;
  openRequestsCount: number;
}

export interface PresenceWorkspaceOverview {
  artistName: string;
  primaryGenre: string;
  location: string;
  onboardingReadiness: PresenceOnboardingReadiness;
  immediateAttention: PresenceImmediateAttentionSummary;
  activeWeeklyPlan: ArtistContentPlanPublicDTO | null;
  rolling30DayProgramme: Rolling30DayProgrammeSummary | null;
  creativeLabItems: ContentStudioEnrichedContentItemDTO[];
  publishingDeskItems: ContentStudioEnrichedContentItemDTO[];
  approvalRequests?: ContentStudioEnrichedContentItemDTO[];
  inProductionItems?: ContentStudioEnrichedContentItemDTO[];
  recentlyDeliveredItems?: ContentStudioEnrichedContentItemDTO[];
  recentRequests: ArtistContentRequestPublicDTO[];
  legacySavedItems: ArtistContentStudioSavedItem[];
  learnedMemory: {
    minimumEvidenceThreshold: number;
    activePreferences: PresenceMemoryPreference[];
    pendingSignalsCount: number;
  };
  readOnlyCatalogContext: {
    releasedTitles: string[];
    approvedLyricTracks: Array<{
      trackId: string;
      trackTitle: string;
      releaseTitle: string;
      excerpt: string;
    }>;
    upcomingOpportunities: Array<{
      id: string;
      title: string;
      deadline?: string;
      kind?: string;
    }>;
    note: string;
  };
  schedulerStatus: {
    proactiveWorkspaceBootstrap: boolean;
    backgroundCronActive: false;
    note: string;
  };
}

// =============================================================================
// KEEDOHUB PRODUCT INTELLIGENCE (Internal Admin-Only Strategic Intelligence)
// =============================================================================

export type ProductIntelligenceDomain =
  | 'independent_distribution'
  | 'artist_promotion_marketing'
  | 'streaming_ecosystems'
  | 'creator_economy'
  | 'music_monetisation'
  | 'ai_music_production'
  | 'artist_management'
  | 'publishing_and_rights'
  | 'fan_engagement'
  | 'music_discovery'
  | 'music_education_career'
  | 'music_technology';

export type ResearchEvidenceType =
  | 'verified_research'
  | 'observed_pattern'
  | 'hypothesis'
  | 'ai_suggestion';

export interface ProductResearchSourceRef {
  title: string;
  url?: string;
  publisher?: string;
  publishedDate?: string;
  notes?: string;
}

export interface ProductResearchRecord {
  id: string;
  domain: ProductIntelligenceDomain;
  title: string;
  summary: string;
  evidenceType: ResearchEvidenceType;
  sources: ProductResearchSourceRef[];
  regionFocus?: string;
  artistSegment?: string;
  tags: string[];
  aiAssisted: boolean;
  aiModelUsed?: string;
  externalResearchStatus: 'human_cited' | 'ai_synthesis_only' | 'live_search_unavailable';
  createdByUserId: string;
  createdByName: string;
  verifiedByUserId?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type OpportunityDecisionStatus =
  | 'under_consideration'
  | 'research_required'
  | 'approved'
  | 'rejected'
  | 'deferred'
  | 'existing_feature_improvement';

export interface OpportunityScoringRubric {
  artistValue: number; // 1-10 (higher = better)
  marketDemand: number; // 1-10
  competitiveDifferentiation: number; // 1-10
  technicalFeasibility: number; // 1-10
  implementationCost: number; // 1-10 (higher = costlier; inverted in composite score)
  operationalComplexity: number; // 1-10 (higher = more complex; inverted in composite score)
  revenuePotential: number; // 1-10
  visionFit: number; // 1-10
}

export interface ProductOpportunityDecisionEvent {
  status: OpportunityDecisionStatus;
  actorUserId: string;
  actorName: string;
  reason?: string;
  at: string;
}

export interface ProductOpportunityRecord {
  id: string;
  title: string;
  domain: ProductIntelligenceDomain;
  problemStatement: string;
  targetAudience: string;
  existingSolutions: string;
  limitationsOfExisting: string;
  evidenceSummary: string;
  evidenceType: ResearchEvidenceType;
  linkedResearchIds: string[];
  potentialDemand: 'low' | 'medium' | 'high' | 'unknown';
  proposedSolution: string;
  existingFeatureTarget?: string;
  prefersExistingImprovement: boolean;
  technicalImplications: string;
  financialImplications: string;
  scoring: OpportunityScoringRubric;
  weightedScore: number; // 0-100 deterministic score
  rankingReasoning: string;
  decisionStatus: OpportunityDecisionStatus;
  decisionReason?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  decisionHistory: ProductOpportunityDecisionEvent[];
  aiGenerated: boolean;
  aiModelUsed?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type RoadmapHorizon = 'immediate' | 'medium_term' | 'long_term';

export type RoadmapItemStatus =
  | 'planned'
  | 'in_progress'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export interface ProductRoadmapItemRecord {
  id: string;
  title: string;
  description: string;
  horizon: RoadmapHorizon; // immediate (0-6m), medium_term (6-18m), long_term (18-36m)
  status: RoadmapItemStatus;
  linkedOpportunityId?: string;
  existingAreaTargeted?: string;
  prefersExistingImprovement: boolean;
  dependencies: string[];
  resourceRequirements: string;
  risks: string[];
  ownerUserId?: string;
  ownerName?: string;
  targetQuarter?: string;
  approvedByUserId: string;
  approvedByName: string;
  approvedAt: string;
  createdAt: string;
  updatedAt: string;
}

// =============================================================================
// KEEDOHUB CHARACTER & VISUAL INTELLIGENCE
// =============================================================================

export type CharacterRepresentationType =
  | 'artist_photograph'
  | 'approved_stylized_representation'
  | 'fictional_character'
  | 'ai_visual_interpretation';

export type CharacterVisualStyle =
  | 'illustrated'
  | 'cartoon'
  | 'anime'
  | 'painterly'
  | '3d'
  | 'photorealistic';

export type CharacterTurnaroundViewKey =
  | 'front_head'
  | 'left_profile'
  | 'right_profile'
  | 'back_head'
  | 'full_body_front'
  | 'full_body_side'
  | 'full_body_rear';

export type CharacterVersionKind =
  | 'reference_source'
  | 'turnaround_sheet'
  | 'outfit_variation'
  | 'expression_sheet'
  | 'pose_reference'
  | 'scene_reference'
  | 'lighting_reference'
  | 'storyboard_concept'
  | 'animated_sequence_plan';

export type CharacterGenerationStatus =
  | 'uploaded'
  | 'queued'
  | 'generating'
  | 'succeeded'
  | 'failed'
  | 'provider_unconfigured';

export type CharacterReviewStatus =
  | 'draft'
  | 'pending_review'
  | 'needs_correction'
  | 'approved'
  | 'rejected'
  | 'superseded';

export interface CharacterVisualAttributes {
  facialStructure?: string;
  skinTone?: string;
  hair?: string;
  eyes?: string;
  distinguishingFeatures?: string;
  clothing?: string;
  accessories?: string;
  proportions?: string;
  renderingTechnique?: string;
  lightingAndMaterials?: string;
}

export interface CharacterViewProvenance {
  view: CharacterTurnaroundViewKey;
  provenance: 'source_verified' | 'interpreted_needs_approval';
  note?: string;
}

export interface CharacterHistoryEntry {
  id: string;
  action: string;
  actorRole: 'admin' | 'artist' | 'system';
  actorUserId?: string;
  actorName: string;
  note?: string;
  at: string;
}

export interface CharacterProfileRecord {
  id: string;
  workspaceId: string;
  artistName: string;
  characterName: string;
  representationType: CharacterRepresentationType;
  visualStyle: CharacterVisualStyle;
  description: string;
  storytellingUseCases: Array<
    | 'music_video_storyboard'
    | 'lyric_visualisation'
    | 'animated_biography'
    | 'promotional_storytelling'
    | 'social_animation_concept'
    | 'kh_sessions_interview'
    | 'artist_mascot'
  >;
  attributes: CharacterVisualAttributes;
  uncertainDetails: string[];
  likenessConsentRequired: boolean;
  likenessConsentGranted: boolean;
  likenessConsentScope?: string;
  likenessConsentGrantedAt?: string;
  likenessConsentGrantedBy?: string;
  likenessRevokedAt?: string;
  approvedMasterVersionId?: string;
  masterLockEnabled: boolean;
  linkedKhSessionCharacterId?: string;
  linkedReleaseContext?: string; // read-only reference label (never mutates release campaign kits)
  linkedProductionJobId?: string;
  status: 'intake' | 'analysis' | 'in_production' | 'pending_approval' | 'needs_correction' | 'approved' | 'archived';
  createdByUserId: string;
  createdByName: string;
  history: CharacterHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CharacterVersionRecord {
  id: string;
  characterId: string;
  workspaceId: string;
  versionNumber: number;
  label: string;
  kind: CharacterVersionKind;
  parentVersionId?: string;
  isMasterCandidate: boolean;
  isApprovedMaster: boolean;
  isMasterReplacementRequest: boolean;
  isRenderedVideo: boolean; // ALWAYS false for storyboard_concept / animated_sequence_plan unless real video bytes exist
  viewsIncluded: CharacterTurnaroundViewKey[];
  viewProvenance: CharacterViewProvenance[];
  whiteBackgroundGrid: boolean;
  visualStyle: CharacterVisualStyle;
  directionPrompt?: string; // Admin/internal only — stripped from artist-facing API responses
  artistVisibleNotes?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  sha256?: string;
  storageKey?: string; // Admin/internal only — stripped from artist-facing API responses
  previewUrl?: string;
  hasMediaAsset: boolean;
  idempotencyKey?: string;
  providerName?: string;
  providerModel?: string;
  generationStatus: CharacterGenerationStatus;
  attempts: number;
  errorCode?: string;
  errorMessage?: string;
  estimatedCostUsd: number;
  reviewStatus: CharacterReviewStatus;
  correctionNotes?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  linkedLibraryAssetId?: string;
  linkedApprovalRequestId?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterVersionPublicDTO
  extends Omit<CharacterVersionRecord, 'directionPrompt' | 'storageKey' | 'estimatedCostUsd'> {}

export interface CharacterProfileWithVersionsDTO extends CharacterProfileRecord {
  versions: CharacterVersionRecord[];
  approvedMasterVersion?: CharacterVersionRecord | null;
}

export interface CharacterProfilePublicDTO extends CharacterProfileRecord {
  versions: CharacterVersionPublicDTO[];
  approvedMasterVersion?: CharacterVersionPublicDTO | null;
}

// ============================================================================
// KH / MARKETING OPERATING SYSTEM UPGRADE (ADDITIVE, BACKWARD-COMPATIBLE)
// ============================================================================

export type MarketingTemplateCategory =
  | 'editorial_cover'
  | 'typography_poster'
  | 'product_spotlight'
  | 'product_screenshot_frame'
  | 'problem_solution'
  | 'multi_slide_carousel'
  | 'artist_spotlight'
  | 'founder_journal'
  | 'infographic'
  | 'verified_testimonial'
  | 'announcement_poster'
  | 'campaign_poster'
  | 'countdown_design'
  | 'community_question';

export interface MarketingBrandLogoAsset {
  id: string;
  label: string;
  variant: 'primary' | 'monogram' | 'white' | 'obsidian' | 'signal_red';
  url?: string;
  notes?: string;
}

export interface MarketingBrandGovernanceRecord {
  id: string;
  brandName: string;
  tagline: string;
  officialLogos: MarketingBrandLogoAsset[];
  brandColors: Array<{ name: string; hex: string; usage: string }>;
  typography: {
    displayFont: string;
    bodyFont: string;
    monoFont: string;
    rules: string[];
  };
  visualIdentityRules: string[];
  voiceAndTone: string[];
  approvedDescriptions: string[];
  approvedClaims: string[];
  prohibitedClaims: string[];
  approvedCtas: string[];
  productScreenshots: Array<{ id: string; label: string; url: string; route?: string }>;
  designReferences: Array<{ id: string; label: string; url: string; notes?: string }>;
  updatedBy?: string;
  updatedAt: string;
  createdAt: string;
}

export interface MarketingTemplateRecord {
  id: string;
  name: string;
  category: MarketingTemplateCategory;
  familyId: MarketingDesignFamilyId;
  compositionArchetype: MarketingCompositionArchetype;
  description: string;
  defaultHeadline: string;
  defaultHook: string;
  defaultSupportingCopy: string;
  defaultCaption: string;
  defaultCta: string;
  defaultHashtags: string[];
  defaultTheme: 'default' | 'obsidian' | 'paper' | 'red';
  defaultAccentHex: string;
  supportedFormats: MarketingPlatformFormat[];
  layoutNotes?: string;
  editableFields: string[];
  isBuiltIn?: boolean;
  usageCount: number;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingCarouselSlide {
  id: string;
  order: number;
  role: 'cover' | 'point' | 'proof' | 'summary' | 'cta';
  hook: string;
  headline: string;
  bodyCopy: string;
  cta?: string;
  themeOverride: 'default' | 'obsidian' | 'paper' | 'red';
  accentOverride?: string;
  compositionArchetype?: MarketingCompositionArchetype;
  imageUrl?: string;
  layoutNotes?: string;
}

export interface MarketingCarouselRecord {
  id: string;
  title: string;
  campaignId?: string;
  linkedItemId?: string;
  familyId: MarketingDesignFamilyId;
  format: MarketingPlatformFormat;
  sharedAccentHex: string;
  sharedTheme: 'default' | 'obsidian' | 'paper' | 'red';
  caption: string;
  hashtags: string[];
  slides: MarketingCarouselSlide[];
  status: 'draft' | 'in_review' | 'approved' | 'exported';
  exportedAt?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type MarketingMotionConceptId =
  | 'kinetic_typography'
  | 'logo_reveal'
  | 'product_walkthrough'
  | 'feature_explainer'
  | 'editorial_motion'
  | 'music_visualiser'
  | 'campaign_reel'
  | 'founder_video'
  | 'behind_the_build'
  | 'animated_infographic';

export type MarketingMotionAssetStatus =
  | 'planned'
  | 'generated'
  | 'rendered'
  | 'exported';

export interface MarketingMotionAssetRecord {
  id: string;
  title: string;
  concept: MarketingMotionConceptId;
  format: MarketingPlatformFormat;
  durationSec: number;
  campaignId?: string;
  linkedItemId?: string;
  headline: string;
  hook: string;
  bodyLines: string[];
  cta: string;
  themeOverride: 'default' | 'obsidian' | 'paper' | 'red';
  accentHex: string;
  storyboardNotes: string;
  status: MarketingMotionAssetStatus;
  hasRenderedVideo: boolean;
  storageKey?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  rendererEngine?: 'ffmpeg' | 'none';
  renderedAt?: string;
  exportedAt?: string;
  renderError?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type MarketingPublishChannel =
  | 'facebook_page'
  | 'instagram_business'
  | 'whatsapp_status'
  | 'x'
  | 'tiktok'
  | 'youtube';

export type MarketingPublishJobStatus =
  | 'draft'
  | 'ready_for_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'failed'
  | 'manual_share';

export interface MarketingPublishJobRecord {
  id: string;
  contentItemId: string;
  contentTitle: string;
  channel: MarketingPublishChannel;
  format: MarketingPlatformFormat;
  caption: string;
  hashtags: string[];
  destinationUrl: string;
  scheduledFor?: string;
  status: MarketingPublishJobStatus;
  publishMode: 'api_connected' | 'manual_handoff';
  externalPostId?: string;
  externalUrl?: string;
  confirmedAt?: string;
  errorMessage?: string;
  approvedBy?: string;
  approvedAt?: string;
  notes?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingGeneratedMediaRecord {
  id: string;
  linkedItemId?: string;
  campaignId?: string;
  label: string;
  source: 'ai_image' | 'uploaded' | 'carousel_export' | 'motion_video';
  providerName?: string;
  model?: string;
  promptSummary?: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  sha256?: string;
  isBrandVerified: boolean;
  createdBy: string;
  createdAt: string;
}

export interface MarketingQcCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'fail';
  detail: string;
}

export interface MarketingQcReport {
  itemId: string;
  checkedAt: string;
  overallStatus: 'pass' | 'needs_attention' | 'blocked';
  passedCount: number;
  totalCount: number;
  checks: MarketingQcCheckItem[];
}

export type MarketingAiAgentRole =
  | 'strategist'
  | 'content_planner'
  | 'creative_director'
  | 'copywriter'
  | 'quality_control';

export interface MarketingIntegrationStatusItem {
  id: MarketingPublishChannel | 'google_search_console' | 'gemini_text' | 'gemini_image' | 'ffmpeg_motion';
  label: string;
  category: 'publishing' | 'seo' | 'ai' | 'media';
  connected: boolean;
  mode: 'live_api' | 'manual_handoff' | 'not_configured';
  capabilityNote: string;
  requiredConfigHint: string;
}


