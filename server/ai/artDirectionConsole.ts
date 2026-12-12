import { db, type ProductionJobRecord, type ReleaseRecord } from "../db";
import { buildAdminJobIntelligence } from "./creativeIntelligenceService";
import { getGeminiImageModel, isGeminiConfigured } from "./geminiClient";
import { resolveArtworkDirections } from "./illustratedArtworkEngine";

export interface ArtDirectionRecipe {
  id: string;
  name: string;
  familyLabel: string;
  visualLanguage: string;
  lightingAndTexture: string;
  typographyNote: string;
  avoidNotes: string;
}

export const ART_DIRECTION_RECIPES: ArtDirectionRecipe[] = [
  {
    id: "editorial-monochrome",
    name: "Editorial Monochrome Study",
    familyLabel: "Portrait & Negative Space",
    visualLanguage: "High-contrast monochrome studio portraiture with generous top/bottom architectural negative space",
    lightingAndTexture: "Sharp directional rim light, deep velvety blacks, crisp matte 120mm medium format film grain",
    typographyNote: "Minimal grotesque or serif masthead left-aligned cleanly away from the subject face",
    avoidNotes: "Avoid neon glow, stock lens flares, or cluttered collages",
  },
  {
    id: "atmospheric-35mm",
    name: "Atmospheric 35mm Nocturne",
    familyLabel: "Cinematic Narrative",
    visualLanguage: "Documentary night-street or dimly lit studio atmosphere with candid human warmth and blurred urban depth",
    lightingAndTexture: "Warm sodium-vapor and tungsten practical lights against cool midnight shadows, organic analog halation",
    typographyNote: "Subtle distressed grotesque track/release title anchored cleanly in an atmospheric margin",
    avoidNotes: "Avoid sterile 3D plastic renders or symmetrical CGI glow",
  },
  {
    id: "sculptural-afrofuturism",
    name: "Sculptural Form & Tactile Fabric",
    familyLabel: "High-Fashion Object & Symbol",
    visualLanguage: "Bold sculptural silhouette, draped raw linen/metallic fabric, terracotta and mineral earth tones against monolithic stone",
    lightingAndTexture: "Sculptural soft-box highlights revealing woven fabric weave, patinated bronze, and natural skin texture",
    typographyNote: "Clean wide-tracked architectural uppercase title without heavy drop shadows",
    avoidNotes: "Avoid generic cyber-grid backgrounds or overly literal music icons (headphones/microphones)",
  },
  {
    id: "analog-tape-linen",
    name: "Warm Analog Sleeve & Archival Print",
    familyLabel: "Printed Vinyl & Zine Craft",
    visualLanguage: "Tactile heavyweight cotton paper sleeve composition combining still-life objects, pressed botanicals, or contact-sheet framing",
    lightingAndTexture: "Soft overcast daylight, subtle halftone print tooth, embossed sleeve border texture",
    typographyNote: "Classic Swiss catalog numbering, clean black-ink imprint typography",
    avoidNotes: "Avoid glossy gradients or futuristic Chrome 3D lettering",
  },
  {
    id: "kinetic-typographic",
    name: "Brutalist Typographic Emblem",
    familyLabel: "Graphic Poster System",
    visualLanguage: "Bold graphic poster-grade cover built around custom oversized typographic rhythm and a single symbolic centerpiece",
    lightingAndTexture: "Crisp silkscreen ink density, off-white paper grain, deep studio charcoal & crimson accent plane",
    typographyNote: "Monumental display headline acting as structural architecture inside a balanced square frame",
    avoidNotes: "Avoid generic cursive brush fonts or stock grunge overlays",
  },
  {
    id: "golden-hour-portrait",
    name: "Natural Light Environmental Frame",
    familyLabel: "Warm Intimate Realism",
    visualLanguage: "Sunlit late-afternoon candid portrait surrounded by natural coastal/rooftop architecture and breathing room",
    lightingAndTexture: "Rich golden hour directional glow, honest reflections, soft optical depth of field",
    typographyNote: "Understated timeless editorial serif with clean breathing margins",
    avoidNotes: "Avoid heavy airbrushing or artificial HDR sharpening",
  },
];

export function getAllArtConsoleRecipes(): ArtDirectionRecipe[] {
  const settings = db.getPlatformSettings() as any;
  const illustrated = resolveArtworkDirections(settings?.artistArtworkDirections)
    .filter((d) => d.enabled)
    .map(
      (d): ArtDirectionRecipe => ({
        id: d.id,
        name: `${d.name} (Illustrated)`,
        familyLabel: d.familyLabel,
        visualLanguage: `${d.visualLanguage}. Palette: ${d.colorStrategy}`,
        lightingAndTexture: `${d.lineworkAndShading}. ${d.textureNotes}`,
        typographyNote: `${d.typographyPairing} — ${d.tagline}`,
        avoidNotes: d.avoidNotes,
      })
    );
  return [...ART_DIRECTION_RECIPES, ...illustrated];
}

export function buildArtDirectionPromptDraft(params: {
  job: ProductionJobRecord;
  release?: ReleaseRecord | null;
  recipeId?: string;
  customDirectionNotes?: string;
  includeTypography?: boolean;
}): {
  recipe: ArtDirectionRecipe;
  prompt: string;
  contextSummary: {
    artistName: string;
    releaseTitle?: string;
    releaseType?: string;
    genre?: string;
    visualMood?: string;
    preferredImagery?: string;
    typographyCharacter?: string;
    trackCount: number;
    avoidList: string[];
  };
} {
  const { job, release, recipeId, customDirectionNotes, includeTypography = false } = params;
  const artistDNA = db.getArtistDNA(job.workspaceId) as any;
  const prefs = artistDNA?.preferences || {};
  const cd = (prefs.creativeDirection && typeof prefs.creativeDirection === "object"
    ? prefs.creativeDirection
    : {}) as Record<string, any>;

  const allRecipes = getAllArtConsoleRecipes();
  const recipe =
    allRecipes.find((r) => r.id === recipeId) ||
    allRecipes[0];

  const artistName =
    release?.artistName ||
    prefs.stageName ||
    prefs.artistName ||
    artistDNA?.artistIdentity ||
    job.customerName ||
    "Independent Artist";

  const visualMood =
    (release as any)?.visualDirectionOverride?.visualMood ||
    cd.visualMood ||
    prefs.visualPersonality ||
    artistDNA?.visualDirection ||
    "Grounded, human, evocative editorial warmth";

  const preferredImagery =
    (release as any)?.visualDirectionOverride?.preferredImagery ||
    cd.preferredImagery ||
    "";

  const typographyCharacter =
    (release as any)?.visualDirectionOverride?.typographyCharacter ||
    cd.typographyCharacter ||
    prefs.typographyPreferences?.heading ||
    "Restrained modern editorial typography";

  const directionNotes =
    (release as any)?.visualDirectionOverride?.directionNotes ||
    cd.directionNotes ||
    prefs.preferredVisualDirection ||
    "";

  const trackCount = Array.isArray((release as any)?.tracks)
    ? (release as any).tracks.length
    : (release as any)?.masterAudioAssetId
    ? 1
    : 0;

  const avoidList: string[] = Array.isArray(artistDNA?.thingsToAvoid)
    ? artistDNA.thingsToAvoid.filter(Boolean)
    : [];

  const titleLine = release
    ? `Square 1:1 album/single cover artwork concept for "${release.title}" (${release.releaseType || "Single"}) by ${artistName}, genre ${release.genre || artistDNA?.genre || "Contemporary"}.`
    : `Square 1:1 cover artwork concept for "${job.serviceName}" by ${artistName}.`;

  const storyContext =
    release?.songStory ||
    release?.narrative ||
    job.originalBriefDetails ||
    job.clientVisibleNotes ||
    "";

  const promptParts = [
    titleLine,
    `Visual Direction Recipe (${recipe.name}): ${recipe.visualLanguage}.`,
    `Lighting & Tactile Finish: ${recipe.lightingAndTexture}.`,
    visualMood ? `Artist Visual Mood: ${visualMood}.` : "",
    preferredImagery ? `Key Visual Imagery & Motifs: ${preferredImagery}.` : "",
    directionNotes ? `Artistic Notes: ${directionNotes}.` : "",
    storyContext ? `Song / Release Story Inspiration: ${storyContext.slice(0, 320)}.` : "",
    includeTypography && release
      ? `Incorporate clean artwork typography for title "${release.title}" following ${typographyCharacter} (${recipe.typographyNote}).`
      : "Keep the frame purely photographic/illustrative with clean breathing space and zero clutter or watermark text so final master typography can be typeset crisply in post-production.",
    avoidList.length > 0 ? `Strictly avoid: ${avoidList.join(", ")}.` : "",
    `Art direction guardrails: ${recipe.avoidNotes}. Ensure clear focal point, high contrast at small streaming thumbnail scale, full-bleed 1:1 square composition with no borders or mockup frames.`,
    customDirectionNotes ? `Producer Custom Art Direction Notes: ${customDirectionNotes.trim()}.` : "",
  ].filter(Boolean);

  return {
    recipe,
    prompt: promptParts.join(" "),
    contextSummary: {
      artistName,
      releaseTitle: release?.title,
      releaseType: release?.releaseType,
      genre: release?.genre || artistDNA?.genre,
      visualMood,
      preferredImagery,
      typographyCharacter,
      trackCount,
      avoidList,
    },
  };
}

export function buildAdminArtConsoleState(jobId: string, recipeId?: string) {
  const job = db.getProductionJobById(jobId);
  if (!job) {
    throw new Error("Production job not found");
  }
  const release = job.releaseId
    ? db.getReleases(job.workspaceId, { includeArchived: true }).find((r) => r.id === job.releaseId) || null
    : null;
  const linkedReq = job.requestId ? db.getCreativeRequestById(job.requestId) : undefined;
  const intelligence = buildAdminJobIntelligence(job.id);
  const promptDraft = buildArtDirectionPromptDraft({ job, release, recipeId });

  const internalDrafts = (job.deliverables || []).flatMap((del) =>
    (del.versions || [])
      .filter((v: any) => v.artifactOrigin === "ai_generated_draft" || v.status === "internal" || v.status === "internal_review")
      .map((v: any) => ({
        deliverableId: del.id,
        deliverableTitle: del.title,
        versionId: v.id,
        versionNumber: v.versionNumber,
        fileName: v.fileName,
        fileUrl: v.fileUrl,
        previewUrl: v.previewUrl,
        status: v.status,
        artifactOrigin: v.artifactOrigin,
        recipeId: v.recipeId,
        generationModel: v.generationModel,
        notes: v.notes,
        createdAt: v.createdAt,
      }))
  );

  return {
    jobId: job.id,
    workspaceId: job.workspaceId,
    serviceName: job.serviceName,
    briefNotes:
      linkedReq?.briefDetails ||
      linkedReq?.description ||
      job.originalBriefDetails ||
      job.clientVisibleNotes ||
      "",
    geminiConfigured: isGeminiConfigured(),
    activeImageModel: getGeminiImageModel(),
    recipes: getAllArtConsoleRecipes(),
    selectedRecipeId: promptDraft.recipe.id,
    promptDraft: promptDraft.prompt,
    contextSummary: promptDraft.contextSummary,
    antiRepetitionRisk: intelligence.antiRepetition.repetitionRisk,
    internalDrafts,
    deliverables: (job.deliverables || []).map((d) => ({
      id: d.id,
      title: d.title,
      category: d.category,
      versionsCount: d.versions?.length || 0,
    })),
  };
}
