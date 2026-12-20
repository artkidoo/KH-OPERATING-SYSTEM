import type { BrainExecutionMode } from "../db.js";
import type { CompositionAspect } from "./creativeIntelligence.js";

export const CAMPAIGN_TEMPLATE_LIBRARY_VERSION = "2.0.0";

export type CampaignStage =
  | "foundation"
  | "pre_release"
  | "release_day"
  | "post_release";

export type CampaignDeliveryNature =
  | "visual_png_and_copy"
  | "editorial_copy_pack"
  | "storyboard_and_visual_frame";

export interface CampaignPlatformVariantSpec {
  id: string;
  platform: "Instagram" | "TikTok" | "Spotify" | "Apple Music" | "YouTube" | "X" | "Press";
  placement: string;
  aspectRatio: CompositionAspect;
  width: number;
  height: number;
  notes: string;
}

export interface CampaignDeliverableTemplate {
  id: string;
  key: string;
  version: string;
  title: string;
  stage: CampaignStage;
  stageLabel: string;
  dayOffset: number;
  category: string;
  deliverableKind: "graphic" | "storyboard" | "editorial_pack" | "thumbnail" | "carousel";
  purpose: string;
  compositionFamilyId: string;
  layoutComposition: {
    grid: string;
    focalPoint: string;
    hierarchy: string[];
    safeMargins: string;
    antiCrowdingRule: string;
  };
  primaryDimensions: {
    width: number;
    height: number;
    aspectRatio: CompositionAspect;
    label: string;
  };
  platformVariants: CampaignPlatformVariantSpec[];
  requiredInputs: string[];
  optionalInputs: string[];
  copyStructure: {
    headlineTemplate: string;
    sublineTemplate: string;
    hookPrompt: string;
    ctaLabel: string;
    maxCaptionChars: number;
    hashtagFocus: string[];
  };
  exportSpecs: {
    formats: Array<"png" | "txt" | "json">;
    colorSpace: "sRGB";
    minWidth: number;
    minHeight: number;
  };
  qcChecklist: string[];
  executionMode: BrainExecutionMode;
  deliveryNature: CampaignDeliveryNature;
  storyboardTemplate?: {
    durationSeconds: number;
    hookWindow: string;
    shots: Array<{ timecode: string; visualAction: string; textOverlay: string; audioCue: string }>;
  };
}

export const CAMPAIGN_STAGE_META: Record<
  CampaignStage,
  { label: string; windowLabel: string; summary: string }
> = {
  foundation: {
    label: "1. Foundation",
    windowLabel: "T-14 to T-8 Days",
    summary: "Establish visual art direction, press dossier, pre-save anchor, and song story before public rollout.",
  },
  pre_release: {
    label: "2. Pre-release",
    windowLabel: "T-7 to T-1 Days",
    summary: "Drive pre-saves, playlist curator pitches, short-form teaser hooks, and final countdown urgency.",
  },
  release_day: {
    label: "3. Release Day",
    windowLabel: "Release Day (T-0)",
    summary: "Deploy launch-day hero posters, DSP profile banners, Spotify Canvas direction, and YouTube thumbnails.",
  },
  post_release: {
    label: "4. Post-release",
    windowLabel: "T+2 to T+21 Days",
    summary: "Sustain discovery across 3 weeks post-drop with thank-you cards, lyric spotlights, performance reels, and recaps.",
  },
};

export const CAMPAIGN_TEMPLATES: CampaignDeliverableTemplate[] = [
  // ======================== 1. FOUNDATION ========================
  {
    id: "tpl_foundation_cover_direction",
    key: "cover_art_direction",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Cover Art Direction & Concept Master",
    stage: "foundation",
    stageLabel: CAMPAIGN_STAGE_META.foundation.label,
    dayOffset: -14,
    category: "Visual Anchor",
    deliverableKind: "graphic",
    purpose: "Defines the release visual world, palette tokens, and DSP 1:1 thumbnail anchor card for the entire rollout.",
    compositionFamilyId: "subject_centered_hero",
    layoutComposition: {
      grid: "Square centered optical frame with 14% breathing perimeter",
      focalPoint: "Center emblem or cover motif anchored by Artist DNA palette rim light",
      hierarchy: ["Title lockup", "Artist signature", "Genre & release type micro-seal"],
      safeMargins: "14% safe gutter on all sides for DSP badges and mobile crops",
      antiCrowdingRule: "Max 3 text groups; no unprompted parental stickers or discount badges",
    },
    primaryDimensions: { width: 1200, height: 1200, aspectRatio: "1:1", label: "1200×1200 Preview (3000×3000 Master Spec)" },
    platformVariants: [
      { id: "v_dsp_sq", platform: "Spotify", placement: "DSP Cover Master Reference", aspectRatio: "1:1", width: 1200, height: 1200, notes: "Clean center focus readable at 64px" },
      { id: "v_ig_port", platform: "Instagram", placement: "Feed Reveal Card", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Extra top/bottom space for release caption lockup" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseType"],
    optionalInputs: ["artistDNA.visualDirection", "artistDNA.preferredColours", "release.coverUrl"],
    copyStructure: {
      headlineTemplate: "{{releaseTitle}} — Visual World",
      sublineTemplate: "{{artistName}} · {{releaseType}} Concept Sheet",
      hookPrompt: "Introduce the aesthetic story behind the artwork and sonic palette.",
      ctaLabel: "Save the date & turn on release alerts",
      maxCaptionChars: 420,
      hashtagFocus: ["#NewMusic", "#AlbumArt", "#VisualWorld"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: [
      "Artist name and release title legible at mobile thumbnail scale",
      "Color palette aligned with Artist DNA without excluded tones",
      "Provenance honestly distinguishes concept board from final studio master",
    ],
    executionMode: "ai_image_or_copy",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_foundation_press_onesheet",
    key: "press_onesheet_bio",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Press One-Sheet & Editorial Bio Pack",
    stage: "foundation",
    stageLabel: CAMPAIGN_STAGE_META.foundation.label,
    dayOffset: -12,
    category: "Editorial & Press",
    deliverableKind: "editorial_pack",
    purpose: "Structured press dossier giving blogs, radio DJs, and booking contacts a crisp story, credits, and drop facts.",
    compositionFamilyId: "typography_led_editorial",
    layoutComposition: {
      grid: "Swiss 6-column editorial sheet with top masthead bar and bottom credits ledger",
      focalPoint: "Release title headline + artist narrative summary",
      hierarchy: ["Press Header", "Release Title & Artist", "Tracklist / Credits & Release Date"],
      safeMargins: "10% left/right reading columns",
      antiCrowdingRule: "Keep copy scannable under 140 words per card",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Editorial One-Sheet Card" },
    platformVariants: [
      { id: "v_press_sheet", platform: "Press", placement: "EPK Visual Sheet", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Pair with TXT/JSON press pack download" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseDate"],
    optionalInputs: ["release.songStory", "release.producer", "artistDNA.bio"],
    copyStructure: {
      headlineTemplate: "FOR IMMEDIATE RELEASE · {{releaseTitle}}",
      sublineTemplate: "{{artistName}} announces {{releaseType}} arriving {{releaseDate}}",
      hookPrompt: "Clear factual press lead summarizing genre, story, and release credits.",
      ctaLabel: "Listen via official artist smart link",
      maxCaptionChars: 550,
      hashtagFocus: ["#PressKit", "#IndependentArtist", "#MusicRelease"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1350 },
    qcChecklist: [
      "Only real credits and release metadata appear (no invented quotes or metrics)",
      "Dates match releaseDate cleanly",
    ],
    executionMode: "deterministic_render",
    deliveryNature: "editorial_copy_pack",
  },
  {
    id: "tpl_foundation_presave_hero",
    key: "presave_smartlink_hero",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Pre-Save & Smart-Link Hero Card",
    stage: "foundation",
    stageLabel: CAMPAIGN_STAGE_META.foundation.label,
    dayOffset: -10,
    category: "Conversion",
    deliverableKind: "graphic",
    purpose: "Dedicated conversion graphic routing fans to the release pre-save / smart link across bio and story links.",
    compositionFamilyId: "asymmetric_editorial",
    layoutComposition: {
      grid: "Split 7/5 focus zone with high-contrast action ribbon",
      focalPoint: "Pre-save CTA pill & release title lockup",
      hierarchy: ["PRE-SAVE NOW tag", "Release Title", "Release Date & Platform list"],
      safeMargins: "12% top/bottom clear for IG/TikTok UI overlays",
      antiCrowdingRule: "Single unmistakable CTA action",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Feed + 1080×1920 Story" },
    platformVariants: [
      { id: "v_ig_feed", platform: "Instagram", placement: "4:5 Pre-Save Post", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Pin above feed grid" },
      { id: "v_ig_story", platform: "Instagram", placement: "9:16 Link Sticker Frame", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Bottom 22% reserved for interactive Link Sticker" },
      { id: "v_web_og", platform: "X", placement: "16:9 Smart-Link Share Card", aspectRatio: "16:9", width: 1280, height: 720, notes: "Landscape social embed proportions" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseDate"],
    optionalInputs: ["release.preSaveLink", "release.smartLinks", "release.targetPlatforms"],
    copyStructure: {
      headlineTemplate: "PRE-SAVE · {{releaseTitle}}",
      sublineTemplate: "Drops {{releaseDate}} · Lock it in your library",
      hookPrompt: "Short urgency prompt explaining why pre-saving supports first-day discovery.",
      ctaLabel: "Pre-save via smart link",
      maxCaptionChars: 340,
      hashtagFocus: ["#PreSave", "#ComingSoon", "#NewDrop"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: [
      "CTA matches actual smart/pre-save link when configured or clearly marks link placeholder",
      "Story safe zone leaves room for Link Sticker",
    ],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_foundation_sound_dna_carousel",
    key: "sound_dna_story_carousel",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Sound DNA & Track Story 3-Slide Carousel",
    stage: "foundation",
    stageLabel: CAMPAIGN_STAGE_META.foundation.label,
    dayOffset: -8,
    category: "Storytelling",
    deliverableKind: "carousel",
    purpose: "3-part visual breakdown introducing the influences, sonic mood, and inspiration behind the release.",
    compositionFamilyId: "modular_grid_system",
    layoutComposition: {
      grid: "Editorial split grid with numbered chapter markers (01 / 02 / 03)",
      focalPoint: "Track story quote and genre/mood index",
      hierarchy: ["Slide indicator", "Story headline", "Genre & Sonic DNA note"],
      safeMargins: "11% horizontal padding",
      antiCrowdingRule: "One concise idea per slide",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Carousel Cover & Slide Guide" },
    platformVariants: [
      { id: "v_ig_car", platform: "Instagram", placement: "4:5 Swipe Carousel", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Slide 1 hook, Slide 2 studio note, Slide 3 pre-save prompt" },
      { id: "v_tt_photo", platform: "TikTok", placement: "Photo Mode Swipe Carousel", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Pair with 15s instrumental bridge" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.songStory", "release.genre", "artistDNA.soundDescription"],
    copyStructure: {
      headlineTemplate: "INSIDE THE SOUND · {{releaseTitle}}",
      sublineTemplate: "3 chapters behind {{artistName}}'s new {{releaseType}}",
      hookPrompt: "Share what sparked the song in the studio and how it fits your sonic journey.",
      ctaLabel: "Save this story & pre-save the drop",
      maxCaptionChars: 480,
      hashtagFocus: ["#BehindTheMusic", "#Songwriting", "#ArtistStory"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1350 },
    qcChecklist: ["Grounded in Artist DNA sonic descriptors without fabricated studio anecdotes"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },

  // ======================== 2. PRE-RELEASE ========================
  {
    id: "tpl_pre_release_announcement",
    key: "release_date_announcement",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Official Release Date Announcement",
    stage: "pre_release",
    stageLabel: CAMPAIGN_STAGE_META.pre_release.label,
    dayOffset: -7,
    category: "Launch Momentum",
    deliverableKind: "graphic",
    purpose: "High-clarity official release date reveal card built to maximize shares, saves, and calendar bookmarks.",
    compositionFamilyId: "typography_led_editorial",
    layoutComposition: {
      grid: "Bold top-to-bottom date hierarchy over tonal DNA field",
      focalPoint: "Official release date & track title lockup",
      hierarchy: ["OFFICIAL ANNOUNCEMENT", "Release Title", "Date · Platforms"],
      safeMargins: "12% outer border",
      antiCrowdingRule: "Highlight date and title first; move credits to caption",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Announcement Poster" },
    platformVariants: [
      { id: "v_ann_45", platform: "Instagram", placement: "4:5 Feed Reveal", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Pin to profile during release week" },
      { id: "v_ann_11", platform: "X", placement: "1:1 Timeline Card", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Clean square timeline crop" },
      { id: "v_ann_916", platform: "TikTok", placement: "9:16 Story / Reel Cover", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Vertical story launch card" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseDate"],
    optionalInputs: ["release.featuredArtists", "release.targetPlatforms"],
    copyStructure: {
      headlineTemplate: "{{releaseTitle}} · {{releaseDate}}",
      sublineTemplate: "Official {{releaseType}} by {{artistName}}",
      hookPrompt: "Make an exciting, authentic official date reveal post inviting fans to share.",
      ctaLabel: "Drop a bookmark & pre-save today",
      maxCaptionChars: 380,
      hashtagFocus: ["#OutSoon", "#ReleaseDate", "#NewMusicAlert"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: ["Exact ISO releaseDate displayed accurately", "Zero unapproved third-party logos"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_pre_curator_pitch_dossier",
    key: "dsp_curator_pitch_pack",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "DSP & Playlist Curator Pitch Dossier",
    stage: "pre_release",
    stageLabel: CAMPAIGN_STAGE_META.pre_release.label,
    dayOffset: -6,
    category: "Curator & Editorial Pitch",
    deliverableKind: "editorial_pack",
    purpose: "Pitch-ready genre, mood, instrumentation, and editorial angle summary for Spotify for Artists and independent curators.",
    compositionFamilyId: "typography_led_editorial",
    layoutComposition: {
      grid: "Clean metadata index card with pitch angle callout block",
      focalPoint: "1-sentence curator pitch hook + mood/genre tags",
      hierarchy: ["Curator Pitch Header", "Release + Genre/Mood", "Timing & Key Track Note"],
      safeMargins: "10% print/digital margin",
      antiCrowdingRule: "Concise under 500 characters for Spotify for Artists pitch limit",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Curator Pitch Card + Copy Brief" },
    platformVariants: [
      { id: "v_dsp_pitch", platform: "Instagram", placement: "4:5 Editorial Pitch Sheet", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Includes 500-char curator pitch text ready to paste" },
      { id: "v_dsp_pitch_11", platform: "X", placement: "1:1 Timeline Press Card", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Square curator pitch summary" },
      { id: "v_dsp_pitch_916", platform: "TikTok", placement: "9:16 Vertical Story Dossier", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Vertical pitch breakdown story" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.genre"],
    optionalInputs: ["release.tracks", "artistDNA.soundDescription", "release.dspPitch"],
    copyStructure: {
      headlineTemplate: "CURATOR PITCH · {{releaseTitle}}",
      sublineTemplate: "{{genre}} · Lead Focus for Editorial & Indie Playlists",
      hookPrompt: "Lead with sonic texture, tempo/mood, vocal character, and release campaign plan.",
      ctaLabel: "Submit pitch at least 7 days before release",
      maxCaptionChars: 500,
      hashtagFocus: ["#PlaylistPitch", "#SpotifyForArtists", "#IndieCurators"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: [
      "Pitch copy fits 500-char DSP pitch window",
      "No guaranteed playlist placement claims",
    ],
    executionMode: "ai_image_or_copy",
    deliveryNature: "editorial_copy_pack",
  },
  {
    id: "tpl_pre_teaser_reel_storyboard",
    key: "teaser_reel_storyboard_1",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Teaser Snippet Reel & Hook Storyboard #1",
    stage: "pre_release",
    stageLabel: CAMPAIGN_STAGE_META.pre_release.label,
    dayOffset: -4,
    category: "Short-Form Video Blueprint",
    deliverableKind: "storyboard",
    purpose: "15-second vertical video storyboard pack + cover thumbnail frame so the artist or human editor cuts a clean chorus teaser (never mislabeled as rendered MP4 video).",
    compositionFamilyId: "kinetic_typo",
    layoutComposition: {
      grid: "9:16 vertical safe zones isolating top/center lyric hook from bottom TikTok UI",
      focalPoint: "15s audio chorus cue + opening hook frame",
      hierarchy: ["0-2s Visual Hook", "On-screen lyric/headline", "T-4d Countdown tag"],
      safeMargins: "Top 14% / Bottom 24% UI safe clearance",
      antiCrowdingRule: "Max 7 words per on-screen caption cut",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 Storyboard Keyframe + Shot Script" },
    platformVariants: [
      { id: "v_tt_reel_45", platform: "Instagram", placement: "4:5 Hook Teaser Card", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Keep profile grid 4:5 crop centered" },
      { id: "v_tt_reel_11", platform: "X", placement: "1:1 Timeline Hook Tile", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Clean square timeline teaser" },
      { id: "v_tt_reel", platform: "TikTok", placement: "9:16 Vertical Sound Hook", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Lead directly on vocal or beat drop within 1.5s" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.lyrics", "release.releaseDate"],
    copyStructure: {
      headlineTemplate: "TEASER HOOK · {{releaseTitle}}",
      sublineTemplate: "15s Vertical Storyboard · Dropping {{releaseDate}}",
      hookPrompt: "Open with a relatable mood line and tease the main drop without over-explaining.",
      ctaLabel: "Comment if you want the full drop",
      maxCaptionChars: 240,
      hashtagFocus: ["#MusicTeaser", "#Reels", "#TikTokMusic"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: [
      "Explicitly labeled as Storyboard & Visual Frame Pack (no false rendered-video claims)",
      "Safe-zone clearance preserves TikTok/Reels overlays",
    ],
    executionMode: "human_production",
    deliveryNature: "storyboard_and_visual_frame",
    storyboardTemplate: {
      durationSeconds: 15,
      hookWindow: "00:00–00:03 Immediate chorus or atmospheric drop",
      shots: [
        { timecode: "00:00–00:03", visualAction: "Close studio mood / dusk atmosphere slow push-in", textOverlay: "Wait until the chorus hits...", audioCue: "Pre-chorus build (4 bars)" },
        { timecode: "00:03–00:10", visualAction: "Artist performance lip-sync or visual silhouette cut on snare", textOverlay: "{{releaseTitle}} · {{releaseDate}}", audioCue: "Main chorus hook drop" },
        { timecode: "00:10–00:15", visualAction: "Clean lockup holding cover tone + pre-save prompt", textOverlay: "Pre-save via link in bio", audioCue: "Outro reverb tail" },
      ],
    },
  },
  {
    id: "tpl_pre_countdown_graphic",
    key: "countdown_7day_story",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Launch Countdown Graphic Pack",
    stage: "pre_release",
    stageLabel: CAMPAIGN_STAGE_META.pre_release.label,
    dayOffset: -2,
    category: "Countdown",
    deliverableKind: "graphic",
    purpose: "48-hour launch countdown graphic energizing core followers ahead of midnight streaming drop.",
    compositionFamilyId: "negative_space_minimal",
    layoutComposition: {
      grid: "Minimalist bold numeral anchor + top/bottom release lockup",
      focalPoint: "T-2 DAYS numeral focal mark",
      hierarchy: ["2 DAYS LEFT", "Release Title", "Artist · Pre-save reminder"],
      safeMargins: "14% perimeter",
      antiCrowdingRule: "Large clean negative space around numeral",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 Countdown Story" },
    platformVariants: [
      { id: "v_cd_45", platform: "Instagram", placement: "4:5 Feed Reminder", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Carousel final slide option" },
      { id: "v_cd_11", platform: "X", placement: "1:1 Timeline Card", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Square timeline countdown tile" },
      { id: "v_cd_916", platform: "TikTok", placement: "9:16 Story Countdown", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Place countdown sticker below center lockup" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseDate"],
    optionalInputs: ["release.preSaveLink"],
    copyStructure: {
      headlineTemplate: "2 DAYS TO GO · {{releaseTitle}}",
      sublineTemplate: "{{artistName}} arrives {{releaseDate}}",
      hookPrompt: "Build 48-hour excitement and prompt followers to turn on release notifications.",
      ctaLabel: "Tap the countdown & lock your pre-save",
      maxCaptionChars: 260,
      hashtagFocus: ["#Countdown", "#2DaysLeft", "#NewMusic"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: ["Correct T-2 day count aligned with releaseDate"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_pre_24h_reminder",
    key: "pre_save_24h_reminder",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "24-Hour Final Pre-Save Reminder",
    stage: "pre_release",
    stageLabel: CAMPAIGN_STAGE_META.pre_release.label,
    dayOffset: -1,
    category: "Countdown",
    deliverableKind: "graphic",
    purpose: "Release-eve story reminder driving final pre-saves before midnight DSP ingestion.",
    compositionFamilyId: "subject_centered_hero",
    layoutComposition: {
      grid: "High-contrast centered alert band on dark atmospheric backdrop",
      focalPoint: "TOMORROW / TONIGHT badge + Release Title",
      hierarchy: ["OUT TOMORROW", "Release Title", "Pre-save Link Cue"],
      safeMargins: "14% safe padding for Story UI",
      antiCrowdingRule: "Immediate glance comprehension in under 2 seconds",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 Release-Eve Story" },
    platformVariants: [
      { id: "v_eve_45", platform: "Instagram", placement: "4:5 Release-Eve Feed Card", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Release-eve feed alert for Instagram" },
      { id: "v_eve_11", platform: "X", placement: "1:1 Timeline Card", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Square release-eve timeline card" },
      { id: "v_eve_916", platform: "TikTok", placement: "9:16 Story / Countdown Clip", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Pair with 8s audio preview" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseDate"],
    optionalInputs: ["release.smartLinks"],
    copyStructure: {
      headlineTemplate: "TONIGHT / TOMORROW · {{releaseTitle}}",
      sublineTemplate: "Final hours to pre-save {{artistName}}'s {{releaseType}}",
      hookPrompt: "Final call before drop night with direct link sticker encouragement.",
      ctaLabel: "Last chance to pre-save before midnight",
      maxCaptionChars: 240,
      hashtagFocus: ["#OutTomorrow", "#MidnightDrop", "#PreSaveNow"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1920 },
    qcChecklist: ["Includes clear midnight/tomorrow launch framing"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },

  // ======================== 3. RELEASE DAY ========================
  {
    id: "tpl_release_day_out_now",
    key: "out_now_hero_poster",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "\"OUT NOW\" Hero Poster & Story Pack",
    stage: "release_day",
    stageLabel: CAMPAIGN_STAGE_META.release_day.label,
    dayOffset: 0,
    category: "Launch Flagship",
    deliverableKind: "graphic",
    purpose: "Flagship Release Day announcement poster & story frame announcing live streaming availability across all DSPs.",
    compositionFamilyId: "subject_centered_hero",
    layoutComposition: {
      grid: "Commanding editorial poster with OUT NOW badge above primary release title",
      focalPoint: "OUT NOW seal + Release Title & Artist signature",
      hierarchy: ["OUT NOW EVERYWHERE", "Release Title", "Artist · Available Platforms"],
      safeMargins: "12% outer guard",
      antiCrowdingRule: "Bold display typography unobstructed by secondary widgets",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Feed + 9:16 Story + 1:1 Post" },
    platformVariants: [
      { id: "v_out_45", platform: "Instagram", placement: "4:5 Launch Feed Poster", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Pin to Instagram grid on drop day" },
      { id: "v_out_916", platform: "Instagram", placement: "9:16 Launch Story Frame", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Attach direct streaming link sticker" },
      { id: "v_out_11", platform: "X", placement: "1:1 Launch Timeline Post", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Clean square launch asset" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.releaseDate"],
    optionalInputs: ["release.streamingLink", "release.smartLinks", "release.coverUrl"],
    copyStructure: {
      headlineTemplate: "{{releaseTitle}} IS OUT NOW",
      sublineTemplate: "Stream {{artistName}}'s new {{releaseType}} on all platforms",
      hookPrompt: "Celebrate launch day, thank collaborators/listeners, and invite fans to add the song to playlists.",
      ctaLabel: "Stream now via the official smart link",
      maxCaptionChars: 420,
      hashtagFocus: ["#OutNow", "#NewMusicFriday", "#StreamNow"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: [
      "Primary OUT NOW headline unmistakably clear",
      "Multi-platform framing covers Feed + Story + Square",
    ],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_release_day_canvas_banners",
    key: "streaming_canvas_banners",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Spotify Canvas Direction & Streaming Banners",
    stage: "release_day",
    stageLabel: CAMPAIGN_STAGE_META.release_day.label,
    dayOffset: 0,
    category: "DSP & Motion Brief",
    deliverableKind: "storyboard",
    purpose: "Widescreen DSP artist header banner plus 8-second Spotify Canvas loop direction storyboard for motion editing.",
    compositionFamilyId: "asymmetric_editorial",
    layoutComposition: {
      grid: "16:9 widescreen artist header focal band aligned left/center to clear Spotify avatar crop",
      focalPoint: "Era branding lockup + Spotify Canvas 8s loop specification",
      hierarchy: ["Era Banner Title", "Artist Name · New Release", "Canvas Loop Cue"],
      safeMargins: "Left 28% safe zone clear of circular DSP artist avatar",
      antiCrowdingRule: "No text inside Spotify Canvas 9:16 playback frames",
    },
    primaryDimensions: { width: 1280, height: 720, aspectRatio: "16:9", label: "1280×720 DSP Banner + 9:16 Canvas Loop Spec" },
    platformVariants: [
      { id: "v_sp_hdr", platform: "Spotify", placement: "Spotify Artist Profile Header", aspectRatio: "16:9", width: 1280, height: 720, notes: "Widescreen profile refresh on launch morning" },
      { id: "v_sp_canv", platform: "Spotify", placement: "8s Vertical Canvas Loop Spec", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Seamless 3–8s visual loop; avoid hard cuts or lyrics" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["artistDNA.visualDirection", "release.coverUrl"],
    copyStructure: {
      headlineTemplate: "{{artistName}} · {{releaseTitle}} Era Header",
      sublineTemplate: "DSP Storefront Banner & 8s Spotify Canvas Direction",
      hookPrompt: "Notes for updating Spotify for Artists, Apple Music, and YouTube headers on launch day.",
      ctaLabel: "Listen on Spotify & follow artist profile",
      maxCaptionChars: 300,
      hashtagFocus: ["#SpotifyCanvas", "#ArtistProfile", "#StreamingNow"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1280, minHeight: 720 },
    qcChecklist: [
      "Clearly marked as DSP Banner + Canvas Motion Direction (no fake animated MP4 claim)",
      "Respects Spotify Canvas zero-text loop best practices",
    ],
    executionMode: "human_production",
    deliveryNature: "storyboard_and_visual_frame",
    storyboardTemplate: {
      durationSeconds: 8,
      hookWindow: "00:00–00:08 Seamless ambient motion loop",
      shots: [
        { timecode: "00:00–00:04", visualAction: "Slow atmospheric light sweep or camera float across cover motif", textOverlay: "(None — keep Spotify Canvas clean of text overlays)", audioCue: "Sync subtle lighting pulse to track tempo" },
        { timecode: "00:04–00:08", visualAction: "Reverse-match seamless return to frame 00:00 lighting state", textOverlay: "(None — clean visual loop)", audioCue: "Seamless crossfade loop" },
      ],
    },
  },
  {
    id: "tpl_release_day_youtube_thumb",
    key: "youtube_visualizer_thumb",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "YouTube Visualizer Thumbnail & Description Pack",
    stage: "release_day",
    stageLabel: CAMPAIGN_STAGE_META.release_day.label,
    dayOffset: 0,
    category: "Video Packaging",
    deliverableKind: "thumbnail",
    purpose: "High-contrast 16:9 YouTube official audio/visualizer thumbnail paired with SEO description & timestamps.",
    compositionFamilyId: "typography_led_editorial",
    layoutComposition: {
      grid: "16:9 thumbnail layout keeping bottom-right corner unobstructed for YouTube duration badge",
      focalPoint: "High-contrast title + Artist lockup readable at 168×94 sidebar scale",
      hierarchy: ["OFFICIAL AUDIO / VISUALIZER tag", "Release Title", "Artist Name"],
      safeMargins: "Keep bottom-right 18% clear for timestamp pill",
      antiCrowdingRule: "Max 4 words visible inside thumbnail frame",
    },
    primaryDimensions: { width: 1280, height: 720, aspectRatio: "16:9", label: "1280×720 HD YouTube Thumbnail" },
    platformVariants: [
      { id: "v_yt_hd", platform: "YouTube", placement: "16:9 Official Audio / Visualizer Cover", aspectRatio: "16:9", width: 1280, height: 720, notes: "Avoid bottom-right corner text" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.producer", "release.songwriter", "release.smartLinks"],
    copyStructure: {
      headlineTemplate: "{{artistName}} - {{releaseTitle}} (Official Audio)",
      sublineTemplate: "16:9 Thumbnail + Video Description & Credits Template",
      hookPrompt: "Structured YouTube description with credits, smart link, and official artist links.",
      ctaLabel: "Subscribe & listen on all DSPs",
      maxCaptionChars: 650,
      hashtagFocus: ["#OfficialAudio", "#YouTubeMusic", "#Visualizer"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1280, minHeight: 720 },
    qcChecklist: [
      "16:9 1280×720 dimensions valid for YouTube Studio upload",
      "Bottom-right corner clear for video duration timestamp",
    ],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_release_day_spotify_canvas_loop",
    key: "spotify_canvas_vertical_loop",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Spotify Canvas 9:16 Loop",
    stage: "release_day",
    stageLabel: CAMPAIGN_STAGE_META.release_day.label,
    dayOffset: 0,
    category: "Streaming & Motion Pack",
    deliverableKind: "storyboard",
    purpose: "Dedicated 8-second 9:16 vertical Spotify Canvas visual loop engineered cleanly from the cover focal area.",
    compositionFamilyId: "kinetic_typo",
    layoutComposition: {
      grid: "9:16 vertical Spotify Canvas frame with clean motion safe area",
      focalPoint: "Continuous cover focal pulse & subtle atmospheric drift",
      hierarchy: ["Clean 9:16 Loop Frame", "Center Safe Subject Zone"],
      safeMargins: "Bottom 22% clear for Spotify track HUD controls",
      antiCrowdingRule: "Zero text or promotional badges inside Canvas video loop",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 8s Spotify Canvas Loop" },
    platformVariants: [
      { id: "v_sc_916", platform: "Spotify", placement: "8s Vertical Canvas Loop", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Seamless 8s loop; keep bottom track HUD zone clean" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.coverUrl", "artistDNA.visualDirection"],
    copyStructure: {
      headlineTemplate: "{{releaseTitle}} · Spotify Canvas",
      sublineTemplate: "8-Second 9:16 Vertical Seamless Loop",
      hookPrompt: "Notes for uploading the 9:16 loop inside Spotify for Artists Canvas tab.",
      ctaLabel: "Save & replay on Spotify",
      maxCaptionChars: 240,
      hashtagFocus: ["#SpotifyCanvas", "#NowPlaying", "#NewMusic"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1920 },
    qcChecklist: ["9:16 vertical framing without bottom HUD overlap", "Seamless loop cue notes included"],
    executionMode: "deterministic_render",
    deliveryNature: "storyboard_and_visual_frame",
    storyboardTemplate: {
      durationSeconds: 8,
      hookWindow: "00:00–00:08 Seamless Spotify Canvas Loop",
      shots: [
        { timecode: "00:00–00:04", visualAction: "Gentle ambient light drift across center cover motif", textOverlay: "(Clean Canvas — zero text)", audioCue: "Sync to opening groove" },
        { timecode: "00:04–00:08", visualAction: "Smooth return-to-origin motion matching frame 00:00", textOverlay: "(Clean Canvas — zero text)", audioCue: "Loop crossfade" },
      ],
    },
  },
  {
    id: "tpl_release_day_apple_motion_art",
    key: "apple_music_motion_artwork",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Apple Music Motion Artwork Loop",
    stage: "release_day",
    stageLabel: CAMPAIGN_STAGE_META.release_day.label,
    dayOffset: 0,
    category: "Streaming & Motion Pack",
    deliverableKind: "storyboard",
    purpose: "1:1 + 3:4 Apple Music Motion Artwork packaging aligned to Apple animated album cover guidelines.",
    compositionFamilyId: "asymmetric_editorial",
    layoutComposition: {
      grid: "Square 1:1 album motion frame paired with 3:4 tall showcase crop",
      focalPoint: "Subtle depth parallax & luminous atmospheric texture over cover anchor",
      hierarchy: ["Clean Animated Cover Frame", "3:4 Tall Storefront Safe Crop"],
      safeMargins: "Keep artist/title lockup strictly inside center 70% zone",
      antiCrowdingRule: "No promotional URLs, badges, or extra release date stamps",
    },
    primaryDimensions: { width: 1080, height: 1080, aspectRatio: "1:1", label: "1080×1080 & 3:4 Apple Motion Artwork" },
    platformVariants: [
      { id: "v_am_11", platform: "Apple Music", placement: "1:1 Square Motion Cover", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Clean animated cover without text clutter" },
      { id: "v_am_34", platform: "Apple Music", placement: "4:5 Tall Storefront Motion", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Center lockup inside vertical safe band" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.coverUrl", "artistDNA.visualDirection"],
    copyStructure: {
      headlineTemplate: "{{releaseTitle}} · Motion Cover",
      sublineTemplate: "Apple Music 1:1 & 3:4 Animated Cover Specification",
      hookPrompt: "Preparation notes for Apple Music animated album cover delivery through your distributor.",
      ctaLabel: "Listen in Spatial / Lossless on Apple Music",
      maxCaptionChars: 240,
      hashtagFocus: ["#AppleMusic", "#MotionCover", "#NewRelease"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: ["Zero promotional badges or streaming logos inside artwork", "1:1 and 3:4 safe framing checked"],
    executionMode: "deterministic_render",
    deliveryNature: "storyboard_and_visual_frame",
    storyboardTemplate: {
      durationSeconds: 10,
      hookWindow: "00:00–00:10 Living Album Cover Motion",
      shots: [
        { timecode: "00:00–00:05", visualAction: "Slow foreground lighting shimmer across cover artwork texture", textOverlay: "(Cover title only)", audioCue: "Ambient intro swell" },
        { timecode: "00:05–00:10", visualAction: "Seamless reverse drift holding atmospheric depth", textOverlay: "(Cover title only)", audioCue: "Return loop point" },
      ],
    },
  },
  {
    id: "tpl_release_day_visualizer_short_loop",
    key: "visualizer_short_loop",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Visualizer & Waveform Short Loop",
    stage: "release_day",
    stageLabel: CAMPAIGN_STAGE_META.release_day.label,
    dayOffset: 1,
    category: "Streaming & Motion Pack",
    deliverableKind: "storyboard",
    purpose: "Looping 9:16 + 1:1 vertical visualizer loop ready for YouTube Shorts, Reels audio previews, and link-in-bio embeds.",
    compositionFamilyId: "negative_space_minimal",
    layoutComposition: {
      grid: "Minimal vertical visualizer stack framing cover center and waveform cue band",
      focalPoint: "Audio waveform pulse + Hook lyric anchor",
      hierarchy: ["LISTEN TO HOOK tag", "Release Title", "Waveform Cue Band"],
      safeMargins: "10% outer guard for Shorts/Reels UI overlays",
      antiCrowdingRule: "One focal hook line below center cover artwork",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 Looping Visualizer Short" },
    platformVariants: [
      { id: "v_vis_916", platform: "YouTube", placement: "YouTube Shorts 9:16 Looping Visualizer Clip", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Loop seamlessly over chorus snippet" },
      { id: "v_vis_11", platform: "Instagram", placement: "1:1 Audio Snippet Visualizer", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Square preview feed format" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.genre"],
    optionalInputs: ["release.audioHookAngle", "release.smartLinks"],
    copyStructure: {
      headlineTemplate: "{{releaseTitle}} · Visualizer Loop",
      sublineTemplate: "Short-Form Audio Snippet & Waveform Loop",
      hookPrompt: "Share a 15-second chorus visualizer loop directing new ears to your Smart Link.",
      ctaLabel: "Save the sound & stream the full track",
      maxCaptionChars: 280,
      hashtagFocus: ["#MusicVisualizer", "#Shorts", "#NewDrop"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1920 },
    qcChecklist: ["High-contrast waveform zone clear of social UI buttons"],
    executionMode: "deterministic_render",
    deliveryNature: "storyboard_and_visual_frame",
    storyboardTemplate: {
      durationSeconds: 15,
      hookWindow: "00:00–00:15 Chorus Hook Visualizer Loop",
      shots: [
        { timecode: "00:00–00:05", visualAction: "Cover art breathe + rhythmic waveform bar entrance", textOverlay: "{{releaseTitle}} — Hook Preview", audioCue: "Lead vocal/hook entrance" },
        { timecode: "00:05–00:15", visualAction: "Steady pulse with streaming CTA pill at lower safe band", textOverlay: "Out now · Link in bio", audioCue: "Chorus peak sustain" },
      ],
    },
  },

  // ======================== 4. POST-RELEASE ========================
  {
    id: "tpl_post_fan_thank_you",
    key: "fan_thank_you_card",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Fan Thank-You & Early Listener Card",
    stage: "post_release",
    stageLabel: CAMPAIGN_STAGE_META.post_release.label,
    dayOffset: 2,
    category: "Community",
    deliverableKind: "graphic",
    purpose: "Warm post-weekend appreciation graphic celebrating listeners and inviting playlist adds & saves.",
    compositionFamilyId: "negative_space_minimal",
    layoutComposition: {
      grid: "Calm editorial gratitude frame with clean breathing margins",
      focalPoint: "Thank-you statement + release signature",
      hierarchy: ["THANK YOU FOR LISTENING", "Release Title", "Artist Signature"],
      safeMargins: "14% border",
      antiCrowdingRule: "Honest gratitude — zero invented stream count milestones",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Community Appreciation Card" },
    platformVariants: [
      { id: "v_ty_45", platform: "Instagram", placement: "4:5 Post", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Tag collaborators in caption" },
      { id: "v_ty_916", platform: "Instagram", placement: "9:16 Story Reply Card", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Add Question sticker asking favorite lyric" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.featuredArtists", "release.producer"],
    copyStructure: {
      headlineTemplate: "THANK YOU · {{releaseTitle}}",
      sublineTemplate: "Grateful to everyone spinning the new {{releaseType}}",
      hookPrompt: "Share sincere weekend gratitude and ask listeners which line or moment stands out most.",
      ctaLabel: "Tell me your favorite line & add it to your rotation",
      maxCaptionChars: 340,
      hashtagFocus: ["#ThankYou", "#NowPlaying", "#MusicCommunity"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1350 },
    qcChecklist: ["Never fabricates fake stream numbers or chart rankings"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_post_lyric_spotlight",
    key: "lyric_spotlight_quote",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Lyric Spotlight & Quote Card",
    stage: "post_release",
    stageLabel: CAMPAIGN_STAGE_META.post_release.label,
    dayOffset: 5,
    category: "Lyric Storytelling",
    deliverableKind: "graphic",
    purpose: "Shareable typographic quote graphic spotlighting standout lyric bars from the track to trigger saves & shares.",
    compositionFamilyId: "typography_led_editorial",
    layoutComposition: {
      grid: "Large-scale pull-quote card anchored by minimal hairline footer",
      focalPoint: "Standout lyric quote or thematic song line",
      hierarchy: ["Pull-quote excerpt", "Track title attribution", "Artist signature"],
      safeMargins: "15% generous quote frame",
      antiCrowdingRule: "Max 2–3 lines inside the pull-quote frame",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Quote Card + 1:1 Square" },
    platformVariants: [
      { id: "v_lyr_45", platform: "Instagram", placement: "4:5 Shareable Quote", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Strong story-reshare format" },
      { id: "v_lyr_11", platform: "X", placement: "1:1 Lyric Graphic", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Clean square quote post" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.lyrics", "release.songStory"],
    copyStructure: {
      headlineTemplate: "\"{{lyricExcerpt}}\"",
      sublineTemplate: "From {{releaseTitle}} · {{artistName}}",
      hookPrompt: "Explain what inspired that lyric and invite fans to share what it means to them.",
      ctaLabel: "Share this line to your story",
      maxCaptionChars: 340,
      hashtagFocus: ["#Lyrics", "#Songwriting", "#MusicQuotes"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: ["Uses real release lyrics when provided, or clearly frames song story theme without inventing lyrics"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_post_performance_storyboard",
    key: "performance_session_storyboard",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Acoustic / Performance Reel Storyboard",
    stage: "post_release",
    stageLabel: CAMPAIGN_STAGE_META.post_release.label,
    dayOffset: 9,
    category: "Live Performance Blueprint",
    deliverableKind: "storyboard",
    purpose: "20-second acoustic/studio performance reel blueprint + vertical cover frame extending week-two engagement.",
    compositionFamilyId: "kinetic_typo",
    layoutComposition: {
      grid: "9:16 single-camera tripod composition frame with subtle title footer",
      focalPoint: "Raw vocal performance center-third framing",
      hierarchy: ["LIVE / ACOUSTIC SESSION badge", "Song Title", "Artist Name"],
      safeMargins: "14% top/bottom clear for caption & Reels title",
      antiCrowdingRule: "Keep performance frame authentic and minimally treated",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 Reel Cover + Performance Shot Guide" },
    platformVariants: [
      { id: "v_perf_ig", platform: "Instagram", placement: "9:16 Reels Cover & Performance Guide", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Record raw live vocal over instrumental/acoustic mic" },
      { id: "v_perf_tt", platform: "TikTok", placement: "9:16 Live Clip", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Use clean natural room lighting" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.lyrics"],
    copyStructure: {
      headlineTemplate: "LIVE / STUDIO CUT · {{releaseTitle}}",
      sublineTemplate: "20s Performance Storyboard · {{artistName}}",
      hookPrompt: "Raw acoustic or studio vocal take bringing listeners closer to the record.",
      ctaLabel: "Full studio version streaming now",
      maxCaptionChars: 280,
      hashtagFocus: ["#AcousticSession", "#LivePerformance", "#StudioCut"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1920 },
    qcChecklist: [
      "Honest Storyboard & Cover Frame Pack — artist records live vocal take",
    ],
    executionMode: "human_production",
    deliveryNature: "storyboard_and_visual_frame",
    storyboardTemplate: {
      durationSeconds: 20,
      hookWindow: "00:00–00:03 Immediate vocal pickup with minimal intro dead air",
      shots: [
        { timecode: "00:00–00:04", visualAction: "Medium waist-up mic frame, natural lighting", textOverlay: "{{releaseTitle}} (stripped back)", audioCue: "Direct vocal pickup on bar 1" },
        { timecode: "00:04–00:16", visualAction: "Unbroken live vocal delivery into chorus emotional peak", textOverlay: "Out now everywhere", audioCue: "Chorus peak" },
        { timecode: "00:16–00:20", visualAction: "Hold final chord fade + link reminder", textOverlay: "Stream full version via link in bio", audioCue: "Vocal tail fade" },
      ],
    },
  },
  {
    id: "tpl_post_storytelling_track_breakdown",
    key: "storytelling_track_breakdown",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Track Breakdown & Behind-the-Mix Card",
    stage: "post_release",
    stageLabel: CAMPAIGN_STAGE_META.post_release.label,
    dayOffset: 12,
    category: "Post-Release Momentum",
    deliverableKind: "graphic",
    purpose: "Mid-month storytelling card unpacking studio choices, collaborators, and recording inspiration behind the track.",
    compositionFamilyId: "high_impact_typographic",
    layoutComposition: {
      grid: "4:5 editorial breakdown layout pairing song cover inset with production notes",
      focalPoint: "BEHIND THE TRACK headline + Release Title",
      hierarchy: ["BEHIND THE TRACK", "Release Title", "Genre · Production & Story Notes"],
      safeMargins: "12% perimeter guard",
      antiCrowdingRule: "Grounded strictly in artist story notes & verified collaborator credits",
    },
    primaryDimensions: { width: 1080, height: 1350, aspectRatio: "4:5", label: "1080×1350 Storytelling Breakdown Card" },
    platformVariants: [
      { id: "v_tb_45", platform: "Instagram", placement: "4:5 Storytelling Carousel Cover", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Follow with DAW/session clips or collaborator tags" },
      { id: "v_tb_916", platform: "TikTok", placement: "9:16 Story Overlay Frame", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Use over instrumental stems explanation" },
    ],
    requiredInputs: ["release.title", "release.artistName", "release.genre"],
    optionalInputs: ["release.songStory", "release.producer", "release.collaboratorCredits"],
    copyStructure: {
      headlineTemplate: "INSIDE {{releaseTitle}}",
      sublineTemplate: "How {{artistName}} shaped the {{genre}} sound",
      hookPrompt: "Walk listeners through one key studio moment, lyric turn, or collaborator credit.",
      ctaLabel: "Tag the producers & writers who helped bring this track to life",
      maxCaptionChars: 420,
      hashtagFocus: ["#BehindTheMusic", "#TrackBreakdown", "#StudioStory"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1350 },
    qcChecklist: ["Never fabricates collaborator names or studio credits"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_post_listener_reaction",
    key: "listener_milestone_reaction",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Playlist & Listener Reaction Card",
    stage: "post_release",
    stageLabel: CAMPAIGN_STAGE_META.post_release.label,
    dayOffset: 14,
    category: "Social Proof & Rotation",
    deliverableKind: "graphic",
    purpose: "Two-week social spotlight frame designed for shouting out playlist adds, DJ spins, and fan reactions.",
    compositionFamilyId: "asymmetric_editorial",
    layoutComposition: {
      grid: "Split spotlight frame highlighting quote slot + release card",
      focalPoint: "ON ROTATION / FEATURED header + reaction slot",
      hierarchy: ["IN ROTATION", "Release Title", "Playlist / Fan Note Slot"],
      safeMargins: "12% outer guard",
      antiCrowdingRule: "Leaves space for artist to drop a real playlist or fan screenshot",
    },
    primaryDimensions: { width: 1080, height: 1920, aspectRatio: "9:16", label: "1080×1920 Story Spotlight + 4:5 Feed" },
    platformVariants: [
      { id: "v_rot_916", platform: "Instagram", placement: "9:16 Reshare Story Frame", aspectRatio: "9:16", width: 1080, height: 1920, notes: "Drop real fan tags or playlist mentions" },
      { id: "v_rot_45", platform: "Instagram", placement: "4:5 Rotation Feature", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Week-2 community highlight" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.smartLinks"],
    copyStructure: {
      headlineTemplate: "STILL IN ROTATION · {{releaseTitle}}",
      sublineTemplate: "Two weeks out · Keep sharing your favorite playlists",
      hookPrompt: "Celebrate curators, DJs, and fans adding the track to everyday playlists.",
      ctaLabel: "Tag me in your playlist or weekend drive",
      maxCaptionChars: 320,
      hashtagFocus: ["#InRotation", "#PlaylistAdd", "#IndieMusic"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1350 },
    qcChecklist: ["Never fabricates fake playlist names or listener totals"],
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
  },
  {
    id: "tpl_post_month_one_recap",
    key: "month_one_recap_bridge",
    version: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    title: "Month-One Recap & Next-Chapter Card",
    stage: "post_release",
    stageLabel: CAMPAIGN_STAGE_META.post_release.label,
    dayOffset: 21,
    category: "Catalog Longevity",
    deliverableKind: "graphic",
    purpose: "Three-week post-release bridge card closing the launch month and inviting followers into the artist's next chapter.",
    compositionFamilyId: "modular_grid_system",
    layoutComposition: {
      grid: "Square recap index card framing era highlights and next-step invitation",
      focalPoint: "CHAPTER SUMMARY + Release Title lockup",
      hierarchy: ["FIRST CHAPTER COMPLETE", "Release Title", "Artist · Keep Listening / Follow"],
      safeMargins: "12% outer guard",
      antiCrowdingRule: "Bridges current release cleanly toward upcoming catalog",
    },
    primaryDimensions: { width: 1080, height: 1080, aspectRatio: "1:1", label: "1080×1080 Recap Card + 4:5 Feed" },
    platformVariants: [
      { id: "v_rec_11", platform: "Instagram", placement: "1:1 Carousel Opener", aspectRatio: "1:1", width: 1080, height: 1080, notes: "Open Week-3 recap carousel with real studio/live photos" },
      { id: "v_rec_45", platform: "Instagram", placement: "4:5 Editorial Wrap", aspectRatio: "4:5", width: 1080, height: 1350, notes: "Directs fans to newsletter/profile follow" },
    ],
    requiredInputs: ["release.title", "release.artistName"],
    optionalInputs: ["release.smartLinks", "artistDNA.careerStage"],
    copyStructure: {
      headlineTemplate: "CHAPTER ONE · {{releaseTitle}}",
      sublineTemplate: "3 weeks out with {{artistName}} · More on the way",
      hookPrompt: "Reflect honestly on the past 3 weeks since drop day and invite listeners to follow for what comes next.",
      ctaLabel: "Follow & join the next release journey",
      maxCaptionChars: 380,
      hashtagFocus: ["#NewEra", "#ArtistJourney", "#NowStreaming"],
    },
    exportSpecs: { formats: ["png", "txt", "json"], colorSpace: "sRGB", minWidth: 1080, minHeight: 1080 },
    qcChecklist: ["Zero fabricated growth claims", "Honest catalog transition framing"],
    executionMode: "ai_image_or_copy",
    deliveryNature: "visual_png_and_copy",
  },
];

export function ensureStandardPlatformVariants(
  keyPrefix: string,
  existing: CampaignPlatformVariantSpec[] = []
): CampaignPlatformVariantSpec[] {
  const safePrefix = String(keyPrefix || "asset").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 24);
  const byRatio = new Map<string, CampaignPlatformVariantSpec>();
  for (const v of existing) {
    if (!byRatio.has(v.aspectRatio)) {
      byRatio.set(v.aspectRatio, v);
    }
  }
  const ig45 = byRatio.get("4:5");
  const x11 = byRatio.get("1:1");
  const tt916 = byRatio.get("9:16");

  return [
    {
      id: ig45?.id || `std_${safePrefix}_45`,
      platform: "Instagram",
      placement: ig45?.placement || "4:5 Feed Portrait Post",
      aspectRatio: "4:5",
      width: 1080,
      height: 1350,
      notes: ig45?.notes || "Standard Instagram feed & carousel portrait (1080×1350)",
    },
    {
      id: x11?.id || `std_${safePrefix}_11`,
      platform: "X",
      placement: x11?.placement || "1:1 Square Timeline Card",
      aspectRatio: "1:1",
      width: 1080,
      height: 1080,
      notes: x11?.notes || "Standard square feed & timeline format (1080×1080)",
    },
    {
      id: tt916?.id || `std_${safePrefix}_916`,
      platform: "TikTok",
      placement: tt916?.placement || "9:16 Vertical Story / Reel Cover",
      aspectRatio: "9:16",
      width: 1080,
      height: 1920,
      notes: tt916?.notes || "Standard vertical full-screen Reel/TikTok/Story (1080×1920)",
    },
  ];
}

// Standardize every campaign template to support 4:5 (1080×1350), 1:1 (1080×1080), and 9:16 (1080×1920)
for (const tpl of CAMPAIGN_TEMPLATES) {
  tpl.platformVariants = ensureStandardPlatformVariants(tpl.key, tpl.platformVariants);
  tpl.exportSpecs.minWidth = Math.min(tpl.exportSpecs.minWidth, 1080);
  tpl.exportSpecs.minHeight = Math.min(tpl.exportSpecs.minHeight, 1080);
}

export function getCampaignTemplateByKey(key: string): CampaignDeliverableTemplate | undefined {
  const direct = CAMPAIGN_TEMPLATES.find((t) => t.key === key || t.id === key);
  if (direct) return direct;
  const baseKey = key.replace(/_slide_\d+$/, "");
  return CAMPAIGN_TEMPLATES.find((t) => t.key === baseKey || t.id === baseKey);
}

// ============================================================================
// 10-POST PREMIUM ARTIST PROMO PACK (1080×1080) TEMPLATES
// ============================================================================

export const PROMO_PACK_LIBRARY_VERSION = "2.1.0";

export type PromoPackPostKey =
  | "promo_01_next_gig"
  | "promo_02_night_club"
  | "promo_03_weekend_tour"
  | "promo_04_artist_poster"
  | "promo_05_out_now"
  | "promo_06_booking_promo"
  | "promo_07_mixtape_download"
  | "promo_08_listening_party"
  | "promo_09_social_media"
  | "promo_10_event_recap";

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

export interface PromoPackPostTemplate {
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
  aspectRatio: "1:1";
  requiredRealOrPlaceholderFields: Array<keyof PromoPackDetails>;
  defaultVisualTreatment: string;
}

export const PROMO_PACK_DETAILS_FIELD_LABELS: Record<keyof PromoPackDetails, { label: string; placeholderToken: string }> = {
  gigTitle: { label: "Show / Headline Title", placeholderToken: "[ADD SHOW TITLE]" },
  gigVenue: { label: "Gig Venue Name", placeholderToken: "[ADD VENUE NAME]" },
  gigCity: { label: "Gig City", placeholderToken: "[ADD CITY]" },
  gigDate: { label: "Gig Date", placeholderToken: "[DATE TBD]" },
  gigDoorsTime: { label: "Doors / Set Time", placeholderToken: "[DOORS / SET TIME]" },
  ticketUrl: { label: "Ticket Link", placeholderToken: "[TICKET LINK]" },
  clubName: { label: "Nightclub / Venue Name", placeholderToken: "[ADD CLUB / VENUE]" },
  clubCity: { label: "Club City", placeholderToken: "[ADD CITY]" },
  clubDate: { label: "Club Night Date", placeholderToken: "[DATE TBD]" },
  clubTime: { label: "Club Set Time", placeholderToken: "[SET TIME]" },
  tourTitle: { label: "Weekend Tour Title", placeholderToken: "[ADD WEEKEND TOUR NAME]" },
  tourDatesSummary: { label: "Tour Weekend Dates", placeholderToken: "[ADD TOUR DATES]" },
  tourCities: { label: "Tour Cities / Stops", placeholderToken: "[ADD CITIES / STOPS]" },
  bookingEmail: { label: "Booking Email", placeholderToken: "[ADD BOOKING EMAIL]" },
  bookingPhone: { label: "Booking Phone / WhatsApp", placeholderToken: "[BOOKING CONTACT]" },
  bookingAgent: { label: "Booking Agent / Management", placeholderToken: "[MANAGEMENT / AGENT]" },
  downloadUrl: { label: "Mixtape / Download URL", placeholderToken: "[ADD STREAM / DOWNLOAD LINK]" },
  listeningPartyVenue: { label: "Listening Party Venue / Stream", placeholderToken: "[ADD VENUE OR STREAM LINK]" },
  listeningPartyDate: { label: "Listening Party Date", placeholderToken: "[DATE TBD]" },
  listeningPartyTime: { label: "Listening Party Time", placeholderToken: "[TIME TBD]" },
  listeningPartyRsvp: { label: "Listening Party RSVP Note", placeholderToken: "[RSVP DETAILS]" },
  socialHandle: { label: "Official Social Handle", placeholderToken: "[ADD @HANDLE]" },
  recapHeadline: { label: "Recap Headline", placeholderToken: "[ADD RECAP MOMENT]" },
  recapSubline: { label: "Recap Note", placeholderToken: "[ADD REAL CAMPAIGN NOTE]" },
  recapVenueOrCity: { label: "Recap City / Venue", placeholderToken: "[CITY / VENUE TBD]" },
};

export const PROMO_PACK_TEMPLATES: PromoPackPostTemplate[] = [
  {
    index: 1,
    id: "promo_tpl_01_next_gig",
    key: "promo_01_next_gig",
    title: "Next Gig Announcement",
    creativePurpose: "High-urgency live show flyer driving ticket awareness and local attendance with unmistakable date/venue slots.",
    compositionFamilyId: "layered_collage_texture",
    compositionDirection: "Split Diagonal Torn-Flyer + Monolith Condensed Stack",
    artDirectionNotes: [
      "Dark obsidian weathered wheatpaste backdrop with halftone corner screen",
      "Right-tilted artist cutout framed by torn bone-white deckle paper edge & frosted packing tape",
      "Stacked solid + hollow-outlined condensed LIVE/NEXT GIG typography with chrome grommets",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["gigVenue", "gigCity", "gigDate", "gigDoorsTime", "ticketUrl"],
    defaultVisualTreatment: "High-contrast monochrome portrait plate + torn paper tear-line + chrome fasteners",
  },
  {
    index: 2,
    id: "promo_tpl_02_night_club",
    key: "promo_02_night_club",
    title: "Night Club Performance",
    creativePurpose: "Nocturnal late-night club appearance card built for DJ/club promoters, VIP tables, and midnight energy.",
    compositionFamilyId: "geometric_framing",
    compositionDirection: "Nocturnal Dual-Aperture Diamond & Neon Strokes",
    artDirectionNotes: [
      "Deep club obsidian with duotone high-contrast spotlight frame",
      "Outlined NIGHT / CLUB display lockup crossing diagonal metallic chain drape",
      "Translucent frosted acrylic pass badge at lower left for real club/date/time details",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["clubName", "clubCity", "clubDate", "clubTime"],
    defaultVisualTreatment: "Duotone club contrast with metallic bevel card & chrome chain suspension",
  },
  {
    index: 3,
    id: "promo_tpl_03_weekend_tour",
    key: "promo_03_weekend_tour",
    title: "Weekend Tour Announcement",
    creativePurpose: "Structured multi-stop weekend run poster balancing bold tour titling with clean 3-stop routing ledger.",
    compositionFamilyId: "modular_grid_system",
    compositionDirection: "Asymmetric Brutalist Itinerary Ledger + Torn Photo Strip",
    artDirectionNotes: [
      "Dark concrete archival paper base with vertical metallic spine bar",
      "Left-column oversized rotated WEEKEND TOUR outlined echo typography",
      "Right-column stacked tour-stop ledger cards + polywrap-sheen portrait inset",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["tourTitle", "tourDatesSummary", "tourCities"],
    defaultVisualTreatment: "Swiss tour-table hierarchy over distressed ink ground with taped portrait frame",
  },
  {
    index: 4,
    id: "promo_tpl_04_artist_poster",
    key: "promo_04_artist_poster",
    title: "Artist Promotional Poster",
    creativePurpose: "Signature editorial brand poster elevating Artist DNA identity, genre positioning, and iconic visual silhouette.",
    compositionFamilyId: "subject_centered_hero",
    compositionDirection: "Centered Monolith Portrait inside Transparent Polywrap Sleeve",
    artDirectionNotes: [
      "Gallery-grade obsidian frame with large shadowed background artist name repeat",
      "Center high-contrast portrait/cover inside translucent glossy poly-sleeve wrap & tape corners",
      "Four-point chrome starburst rivets and crisp condensed bottom identity bar",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: [],
    defaultVisualTreatment: "Polywrap specular streaks over full-bleed center plate & outlined oversized watermark",
  },
  {
    index: 5,
    id: "promo_tpl_05_out_now",
    key: "promo_05_out_now",
    title: "Out Now / Music Release",
    creativePurpose: "Flagship single/EP drop poster spotlighting verified release cover art and driving immediate streaming saves.",
    compositionFamilyId: "product_spotlight_macro",
    compositionDirection: "Floating Beveled Release Sleeve + Chrome Chain Drop Lockup",
    artDirectionNotes: [
      "Layered dark vinyl-rack shadow backdrop with diagonal accent slash",
      "Angled verified release cover sleeve cast with soft key shadow & holographic sticker seal",
      "Heavy condensed OUT NOW display + solid/outline stacked release title lockup",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: [],
    defaultVisualTreatment: "Physical vinyl/jewel-case shadow box framing real cover art + chrome links",
  },
  {
    index: 6,
    id: "promo_tpl_06_booking_promo",
    key: "promo_06_booking_promo",
    title: "Booking Promotion",
    creativePurpose: "B2B festival/promoter/venue outreach card presenting artist identity, genre, and real booking contact routing.",
    compositionFamilyId: "typography_led_editorial",
    compositionDirection: "Editorial Executive Dossier Card + Monochrome Portrait Bleed",
    artDirectionNotes: [
      "Sharp 7/5 editorial split with full-height monochrome artist visual on left",
      "Right-hand distressed charcoal contact ledger enclosed in metallic border",
      "Oversized outlined BOOKINGS display banner with zero invented email or agent names",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["bookingEmail", "bookingPhone", "bookingAgent"],
    defaultVisualTreatment: "Editorial booking spec card paired with high-contrast monochrome portrait",
  },
  {
    index: 7,
    id: "promo_tpl_07_mixtape_download",
    key: "promo_07_mixtape_download",
    title: "Mixtape / Music Download",
    creativePurpose: "Raw street-zine mixtape & direct download drop graphic built around archival bootleg packaging craft.",
    compositionFamilyId: "layered_collage_texture",
    compositionDirection: "Torn Bootleg Jewel-Sleeve Collage + Street Stamp Spec",
    artDirectionNotes: [
      "Distressed xerox paper ground with bold diagonal accent hazard stripe",
      "Torn-paper top/bottom horizontal strip framing tilted release cover/portrait plate",
      "Track count / release type barcode block + translucent tape fasteners",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["downloadUrl"],
    defaultVisualTreatment: "Bootleg CD/mixtape collage with bone torn edges, halftone plate & mono stamps",
  },
  {
    index: 8,
    id: "promo_tpl_08_listening_party",
    key: "promo_08_listening_party",
    title: "Listening Party",
    creativePurpose: "Intimate fan/media premiere invitation spotlighting the release aesthetic and honest RSVP/date/venue fields.",
    compositionFamilyId: "asymmetric_editorial",
    compositionDirection: "Off-Grid Editorial Pass + Circular Metallic Aperture",
    artDirectionNotes: [
      "Warm smoky noir field intersected by sweeping vertical edge lockup",
      "Circular beveled frame featuring cover art + torn paper lower caption strip",
      "VIP pass perforation ticks & outlined LISTENING PARTY masthead",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["listeningPartyVenue", "listeningPartyDate", "listeningPartyTime", "listeningPartyRsvp"],
    defaultVisualTreatment: "Editorial invitation layout with circular vignette, perforated pass edge & chrome chain accent",
  },
  {
    index: 9,
    id: "promo_tpl_09_social_media",
    key: "promo_09_social_media",
    title: "Social Media Promotion",
    creativePurpose: "Algorithm-ready shareable hook card pairing standout song story/lyric excerpt with crisp artist follow prompt.",
    compositionFamilyId: "high_impact_typographic",
    compositionDirection: "Kinetic Quoted Zine Card + Overlaid Polywrap Polaroid",
    artDirectionNotes: [
      "High-voltage asymmetrical typography with alternating filled & hollow-outlined headline rows",
      "Rotated taped polaroid inset displaying artist photo or release artwork",
      "Bottom social handle strip and clean shareable song-story pull quote",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["socialHandle"],
    defaultVisualTreatment: "Taped polaroid overlay over repeating outlined backdrop typography",
  },
  {
    index: 10,
    id: "promo_tpl_10_event_recap",
    key: "promo_10_event_recap",
    title: "Event / Campaign Recap",
    creativePurpose: "Post-event & campaign chapter closing visual honoring real release/event notes without fabricated numbers.",
    compositionFamilyId: "narrative_photographic",
    compositionDirection: "Archival Contact-Frame Triptych + Stamped Recap Banner",
    artDirectionNotes: [
      "Film-strip perforated border with 3-zone layered photographic/artwork framing",
      "Bold condensed RECAP display block with metallic corner screws & torn memo footer",
      "Honest story/city/date slots — zero fabricated attendance or stream counts",
    ],
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    requiredRealOrPlaceholderFields: ["recapVenueOrCity"],
    defaultVisualTreatment: "Triptych archival film frame + metallic corner bolts + distressed texture overlay",
  },
];

export function getPromoPackTemplateByKey(key: string): PromoPackPostTemplate | undefined {
  return PROMO_PACK_TEMPLATES.find((t) => t.key === key || t.id === key);
}

