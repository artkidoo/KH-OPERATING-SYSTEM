import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { promisify } from "node:util";
import crypto from "node:crypto";
import JSZip from "jszip";
import type {
  MarketingCarouselRecord,
  MarketingCarouselSlide,
  MarketingContentItemRecord,
  MarketingMotionAssetRecord,
  MarketingPlatformFormat,
} from "../../src/types";
import { PLATFORM_FORMAT_SPECS } from "./khMarketingEngine";
import { renderMarketingItemPng } from "./khMarketingRenderer";
import { isFfmpegAvailable } from "./khMarketingOS";

const execFileAsync = promisify(execFile);

export const MARKETING_MEDIA_ROOT = path.resolve(process.cwd(), "uploads", "kh-marketing");

function ensureMediaDir() {
  if (!fs.existsSync(MARKETING_MEDIA_ROOT)) {
    fs.mkdirSync(MARKETING_MEDIA_ROOT, { recursive: true });
  }
}

export function storeMarketingMediaBuffer(params: {
  buffer: Buffer;
  ext: "png" | "jpg" | "webp" | "mp4" | "zip";
  prefix: string;
}): { storageKey: string; sizeBytes: number; sha256: string } {
  ensureMediaDir();
  const safePrefix = params.prefix.replace(/[^a-z0-9_-]/gi, "").slice(0, 28) || "media";
  const fileName = `${safePrefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${params.ext}`;
  const fullPath = path.resolve(MARKETING_MEDIA_ROOT, fileName);
  if (!fullPath.startsWith(MARKETING_MEDIA_ROOT + path.sep)) {
    throw new Error("Invalid media storage path.");
  }
  fs.writeFileSync(fullPath, params.buffer);
  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");
  return {
    storageKey: fileName,
    sizeBytes: params.buffer.length,
    sha256,
  };
}

export function resolveMarketingMediaPath(storageKey: string): string | null {
  if (!storageKey || storageKey.includes("..") || storageKey.includes("/") || storageKey.includes("\\")) {
    return null;
  }
  ensureMediaDir();
  const fullPath = path.resolve(MARKETING_MEDIA_ROOT, storageKey);
  if (!fullPath.startsWith(MARKETING_MEDIA_ROOT + path.sep)) return null;
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

/**
 * Adapts a carousel slide into a renderable MarketingContentItemRecord shape
 * so every slide renders through the exact official vector brand renderer
 * (guaranteed accurate KeedoHub monogram, typography, and safe zones).
 */
export function buildCarouselSlideRenderItem(
  carousel: MarketingCarouselRecord,
  slide: MarketingCarouselSlide,
  slideIdx: number
): MarketingContentItemRecord {
  const total = carousel.slides.length;
  const now = new Date().toISOString();
  const isCover = slideIdx === 0;
  const slideLabel = `${String(slideIdx + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  return {
    id: `${carousel.id}_slide_${slideIdx}`,
    title: carousel.title,
    status: "draft",
    dayLabel: `SLIDE ${slideLabel}`,
    franchise: isCover ? "wednesday_inside_keedohub" : "thursday_creative_file",
    pillar: "inside_keedohub",
    objective: "education",
    audience: "Independent music artists",
    mainMessage: slide.bodyCopy,
    hook: slide.hook || `${slide.role.toUpperCase()} · ${slideLabel}`,
    headline: slide.headline,
    supportingCopy: slide.bodyCopy,
    caption: carousel.caption,
    cta: slide.cta || (slideIdx === total - 1 ? "Explore KeedoHub" : "Swipe Next ->"),
    suggestedDestination: "/",
    hashtags: carousel.hashtags || [],
    creativeConcept: slide.layoutNotes || `Slide ${slideLabel} of ${carousel.title}`,
    imageDirection: "",
    typographyNotes: "",
    preferredFormat: carousel.format || "ig_carousel_4x5",
    platformAdaptations: [],
    compositionSignature: {
      designFamily: carousel.familyId || "culture_editorial",
      compositionArchetype:
        slide.compositionArchetype ||
        (isCover ? "magazine_cover" : slideIdx === total - 1 ? "split_billboard_stack" : "manifesto_monograph"),
      imagePlacement: slide.imageUrl ? "center_frame" : "none_typo_led",
      headlinePlacement: isCover ? "center_hero" : "top_mast",
      typographyTreatment: isCover ? "editorial_serif" : "mixed_contrast",
      backgroundTreatment:
        (slide.themeOverride || carousel.sharedTheme) === "paper"
          ? "warm_paper"
          : (slide.themeOverride || carousel.sharedTheme) === "red"
          ? "signal_red"
          : "obsidian_dark",
      layeringApproach: "flat_editorial",
      mainFocalPoint: "headline_type",
      accentTreatment: "signal_red_block",
      aspectRatio: PLATFORM_FORMAT_SPECS[carousel.format || "ig_carousel_4x5"]?.aspectRatio || "4:5",
    },
    attachedAssets: slide.imageUrl
      ? [
          {
            id: `slide_img_${slide.id}`,
            source: "uploaded_url",
            label: `Slide ${slideIdx + 1} visual`,
            url: slide.imageUrl,
            attachedAt: now,
          },
        ]
      : [],
    accentOverride: slide.accentOverride || carousel.sharedAccentHex || "#FF1E1E",
    themeOverride: slide.themeOverride || carousel.sharedTheme || "default",
    auditHistory: [],
    createdBy: carousel.createdBy,
    createdAt: carousel.createdAt,
    updatedAt: carousel.updatedAt,
  };
}

export async function renderCarouselSlidePng(
  carousel: MarketingCarouselRecord,
  slideIndex: number,
  showSafeZones = false
): Promise<{ buffer: Buffer; width: number; height: number; format: MarketingPlatformFormat }> {
  const ordered = [...(carousel.slides || [])].sort((a, b) => a.order - b.order);
  const slide = ordered[slideIndex];
  if (!slide) throw new Error("Slide not found.");
  const item = buildCarouselSlideRenderItem(carousel, slide, slideIndex);
  return renderMarketingItemPng({
    item,
    format: carousel.format || "ig_carousel_4x5",
    showSafeZones,
  });
}

export async function exportCarouselAsZip(
  carousel: MarketingCarouselRecord
): Promise<{ buffer: Buffer; slideCount: number; fileName: string }> {
  const ordered = [...(carousel.slides || [])].sort((a, b) => a.order - b.order);
  if (ordered.length === 0) {
    throw new Error("Carousel has no slides to export.");
  }
  const zip = new JSZip();
  for (let i = 0; i < ordered.length; i++) {
    const rendered = await renderCarouselSlidePng(carousel, i, false);
    const num = String(i + 1).padStart(2, "0");
    zip.file(`slide_${num}_${carousel.format}.png`, rendered.buffer);
  }
  const captionText = [
    carousel.title,
    "",
    carousel.caption,
    "",
    (carousel.hashtags || []).join(" "),
  ]
    .filter(Boolean)
    .join("\n");
  zip.file("caption_and_hashtags.txt", captionText);
  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const slug =
    carousel.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "keedohub-carousel";
  return {
    buffer,
    slideCount: ordered.length,
    fileName: `${slug}_${ordered.length}_slides.zip`,
  };
}

/**
 * Renders a real H.264 MP4 motion asset via FFmpeg from distinct branded PNG frames.
 * Explicitly returns unavailable if ffmpeg is not installed — never fabricates a video.
 */
export async function renderMotionAssetMp4(
  asset: MarketingMotionAssetRecord
): Promise<
  | {
      ok: true;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
      sha256: string;
      rendererEngine: "ffmpeg";
    }
  | {
      ok: false;
      code: string;
      error: string;
    }
> {
  if (!isFfmpegAvailable()) {
    return {
      ok: false,
      code: "FFMPEG_UNAVAILABLE",
      error: "FFmpeg is not installed on this server; asset remains saved as a storyboard plan.",
    };
  }

  const format = asset.format || "ig_story_9x16";
  const spec = PLATFORM_FORMAT_SPECS[format] || PLATFORM_FORMAT_SPECS.ig_story_9x16;
  const targetW = spec.width % 2 === 0 ? spec.width : spec.width - 1;
  const targetH = spec.height % 2 === 0 ? spec.height : spec.height - 1;

  // Build 3–4 real kinetic story beats from the motion concept
  const beats: Array<{ hook: string; headline: string; support: string; cta: string; theme: "default" | "obsidian" | "paper" | "red" }> = [
    {
      hook: asset.hook || "KEEDOHUB",
      headline: asset.headline || asset.title,
      support: "",
      cta: asset.concept.replace(/_/g, " "),
      theme: asset.themeOverride === "default" ? "obsidian" : asset.themeOverride,
    },
    ...(asset.bodyLines || []).slice(0, 2).map((line, i) => ({
      hook: `0${i + 2} · ${asset.title.slice(0, 32)}`,
      headline: line,
      support: "Real artist infrastructure — built without hype.",
      cta: "KeedoHub",
      theme: (i % 2 === 0 ? "paper" : "obsidian") as "paper" | "obsidian",
    })),
    {
      hook: "YOUR MUSIC CAREER, IN MOTION",
      headline: asset.cta || "Explore KeedoHub",
      support: "keedohub.com.ng",
      cta: asset.cta || "Explore KeedoHub",
      theme: "red" as const,
    },
  ];

  const durationSec = Math.max(4, Math.min(24, Number(asset.durationSec) || 8));
  const perSlideSec = Math.max(1.5, Number((durationSec / beats.length).toFixed(2)));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh_motion_"));

  try {
    const framePaths: string[] = [];
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      const syntheticItem: MarketingContentItemRecord = {
        id: `${asset.id}_beat_${i}`,
        title: asset.title,
        status: "draft",
        dayLabel: `SCENE ${i + 1}/${beats.length}`,
        franchise: "friday_spotlight",
        pillar: "inside_keedohub",
        objective: "product_discovery",
        audience: "Independent music artists",
        mainMessage: b.support,
        hook: b.hook,
        headline: b.headline,
        supportingCopy: b.support,
        caption: "",
        cta: b.cta,
        suggestedDestination: "/",
        hashtags: [],
        creativeConcept: asset.concept,
        imageDirection: "",
        typographyNotes: "",
        preferredFormat: format,
        platformAdaptations: [],
        compositionSignature: {
          designFamily: b.theme === "paper" ? "culture_editorial" : b.theme === "red" ? "experimental_play" : "future_technology",
          compositionArchetype: i === 0 ? "cinematic_frame" : i === beats.length - 1 ? "split_billboard_stack" : "manifesto_monograph",
          imagePlacement: "none_typo_led",
          headlinePlacement: "center_hero",
          typographyTreatment: "heavy_billboard",
          backgroundTreatment: b.theme === "paper" ? "warm_paper" : b.theme === "red" ? "signal_red" : "obsidian_dark",
          layeringApproach: "flat_editorial",
          mainFocalPoint: "headline_type",
          accentTreatment: "signal_red_block",
          aspectRatio: spec.aspectRatio,
        },
        attachedAssets: [],
        accentOverride: asset.accentHex || "#FF1E1E",
        themeOverride: b.theme,
        auditHistory: [],
        createdBy: asset.createdBy,
        createdAt: asset.createdAt,
        updatedAt: asset.updatedAt,
      };
      const rendered = await renderMarketingItemPng({ item: syntheticItem, format, showSafeZones: false });
      const fPath = path.join(tmpDir, `scene_${String(i).padStart(2, "0")}.png`);
      fs.writeFileSync(fPath, rendered.buffer);
      framePaths.push(fPath);
    }

    // Build concat demuxer file safely (no shell injection — uses execFile)
    const concatPath = path.join(tmpDir, "frames.txt");
    const concatContent =
      framePaths
        .map((p) => `file '${p.replace(/'/g, "'\\''")}'\nduration ${perSlideSec}`)
        .join("\n") + `\nfile '${framePaths[framePaths.length - 1].replace(/'/g, "'\\''")}'\n`;
    fs.writeFileSync(concatPath, concatContent, "utf8");

    const outTmpPath = path.join(tmpDir, "output.mp4");
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        concatPath,
        "-vf",
        `scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
        "-r",
        "30",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "24",
        "-movflags",
        "+faststart",
        outTmpPath,
      ],
      { timeout: 60_000 }
    );

    const mp4Buffer = fs.readFileSync(outTmpPath);
    const stored = storeMarketingMediaBuffer({
      buffer: mp4Buffer,
      ext: "mp4",
      prefix: `motion_${asset.concept}`,
    });
    return {
      ok: true,
      storageKey: stored.storageKey,
      mimeType: "video/mp4",
      sizeBytes: stored.sizeBytes,
      width: targetW,
      height: targetH,
      sha256: stored.sha256,
      rendererEngine: "ffmpeg",
    };
  } catch (err: any) {
    return {
      ok: false,
      code: "FFMPEG_RENDER_FAILED",
      error: err?.message || "Failed to render MP4 motion asset.",
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}
