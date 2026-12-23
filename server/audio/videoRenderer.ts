import fs from "fs";
import path from "path";
import { execFile, spawnSync } from "child_process";
import { promisify } from "util";
import { ensureCoverStorageDir } from "./imageInspector.js";
import { storeCampaignMediaDurable, storeCampaignMediaSync } from "./campaignObjectStorage.js";

const execFileAsync = promisify(execFile);

export type AudioSectionPreset =
  | "intro"
  | "verse"
  | "pre_chorus"
  | "chorus"
  | "drop"
  | "bridge"
  | "outro"
  | "custom";

export type MotionPreset =
  | "slow_push"
  | "detail_macro_pan"
  | "vinyl_spin_split"
  | "beat_pulse_cut"
  | "widescreen_glide";

export type ImageCropMode =
  | "full_frame"
  | "detail_upper"
  | "detail_center"
  | "detail_lower"
  | "split_diptych";

export const VALID_AUDIO_SECTIONS = new Set<AudioSectionPreset>([
  "intro",
  "verse",
  "pre_chorus",
  "chorus",
  "drop",
  "bridge",
  "outro",
  "custom",
]);

export const VALID_MOTION_PRESETS = new Set<MotionPreset>([
  "slow_push",
  "detail_macro_pan",
  "vinyl_spin_split",
  "beat_pulse_cut",
  "widescreen_glide",
]);

export const VALID_IMAGE_CROP_MODES = new Set<ImageCropMode>([
  "full_frame",
  "detail_upper",
  "detail_center",
  "detail_lower",
  "split_diptych",
]);

export interface VideoRenderResult {
  success: boolean;
  outputPath?: string;
  publicUrl?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  audioStartSeconds?: number;
  audioSection?: AudioSectionPreset;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  error?: string;
}

export interface VideoProbeResult {
  valid: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  durationSeconds?: number;
  width?: number;
  height?: number;
  error?: string;
}

export interface RenderMotionVideoParams {
  workspaceId: string;
  releaseId: string;
  deliverableKey: string;
  coverPath: string;
  posterPath?: string | null;
  audioPath?: string | null;
  durationSeconds?: number;
  audioSection?: AudioSectionPreset;
  audioStartSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  width?: number;
  height?: number;
  accentColor?: string;
  showWaveform?: boolean;
}

let cachedFfmpegAvailable: boolean | null = null;

export function isFfmpegAvailable(): boolean {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    const res = spawnSync("ffmpeg", ["-version"], { timeout: 3000 });
    cachedFfmpegAvailable = res.status === 0;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

export function sanitizeHexForFfmpeg(hex?: string | null, fallback = "FF1E1E"): string {
  if (typeof hex !== "string") return fallback;
  const clean = hex.trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(clean) ? clean.toUpperCase() : fallback;
}

export function normalizeAudioSection(raw?: unknown, fallback: AudioSectionPreset = "chorus"): AudioSectionPreset {
  if (typeof raw === "string" && VALID_AUDIO_SECTIONS.has(raw as AudioSectionPreset)) {
    return raw as AudioSectionPreset;
  }
  return fallback;
}

export function normalizeMotionPreset(raw?: unknown, fallback: MotionPreset = "slow_push"): MotionPreset {
  if (typeof raw === "string" && VALID_MOTION_PRESETS.has(raw as MotionPreset)) {
    return raw as MotionPreset;
  }
  return fallback;
}

export function normalizeImageCropMode(raw?: unknown, fallback: ImageCropMode = "full_frame"): ImageCropMode {
  if (typeof raw === "string" && VALID_IMAGE_CROP_MODES.has(raw as ImageCropMode)) {
    return raw as ImageCropMode;
  }
  return fallback;
}

export function probeAudioDurationSync(audioPath?: string | null): number | undefined {
  if (!audioPath || !fs.existsSync(audioPath)) return undefined;
  try {
    const res = spawnSync(
      "ffprobe",
      [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "json",
        audioPath,
      ],
      { timeout: 6000 }
    );
    if (res.status !== 0) return undefined;
    const parsed = JSON.parse(String(res.stdout || "{}"));
    const dur = Number(parsed?.format?.duration);
    return Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : undefined;
  } catch {
    return undefined;
  }
}

export async function probeAudioDurationAsync(audioPath?: string | null): Promise<number | undefined> {
  if (!audioPath || !fs.existsSync(audioPath)) return undefined;
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "json",
        audioPath,
      ],
      { timeout: 6000 }
    );
    const parsed = JSON.parse(String(stdout || "{}"));
    const dur = Number(parsed?.format?.duration);
    return Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Computes the real audio slice start timestamp & fade window from track duration
 * so short-form reels/visualizers/promo reels land directly on Chorus, Drop, Verse, Bridge, etc.
 */
export function resolveAudioSliceWindow(params: {
  trackDurationSec?: number;
  sliceDurationSec: number;
  audioSection?: AudioSectionPreset;
  requestedStartSec?: number;
}): {
  startSeconds: number;
  durationSeconds: number;
  section: AudioSectionPreset;
  needsLoop: boolean;
} {
  const sliceDuration = Math.max(3, Math.min(18, Math.round(params.sliceDurationSec || 8)));
  const section = normalizeAudioSection(params.audioSection, "chorus");
  const trackDur =
    typeof params.trackDurationSec === "number" &&
    Number.isFinite(params.trackDurationSec) &&
    params.trackDurationSec > 0
      ? params.trackDurationSec
      : undefined;

  if (!trackDur) {
    const customStart =
      typeof params.requestedStartSec === "number" &&
      Number.isFinite(params.requestedStartSec) &&
      params.requestedStartSec >= 0
        ? Math.min(3600, Math.round(params.requestedStartSec * 10) / 10)
        : 0;
    return {
      startSeconds: section === "custom" ? customStart : 0,
      durationSeconds: sliceDuration,
      section,
      needsLoop: false,
    };
  }

  if (trackDur <= sliceDuration + 0.5) {
    return {
      startSeconds: 0,
      durationSeconds: sliceDuration,
      section,
      needsLoop: trackDur < sliceDuration,
    };
  }

  const maxStart = Math.max(0, trackDur - sliceDuration);

  if (
    section === "custom" &&
    typeof params.requestedStartSec === "number" &&
    Number.isFinite(params.requestedStartSec)
  ) {
    const clamped = Math.max(0, Math.min(maxStart, params.requestedStartSec));
    return {
      startSeconds: Math.round(clamped * 10) / 10,
      durationSeconds: sliceDuration,
      section: "custom",
      needsLoop: false,
    };
  }

  const ratioMap: Record<AudioSectionPreset, number> = {
    intro: 0.0,
    verse: 0.16,
    pre_chorus: 0.28,
    chorus: 0.36,
    drop: 0.48,
    bridge: 0.66,
    outro: 0.82,
    custom: 0.36,
  };

  const targetStart = Math.min(maxStart, Math.max(0, trackDur * (ratioMap[section] ?? 0.36)));
  return {
    startSeconds: Math.round(targetStart * 10) / 10,
    durationSeconds: sliceDuration,
    section,
    needsLoop: false,
  };
}

export async function probeMp4Video(filePath: string): Promise<VideoProbeResult> {
  if (!filePath || !fs.existsSync(filePath)) {
    return { valid: false, hasVideo: false, hasAudio: false, error: "MP4 file not found on disk" };
  }
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v", "error",
        "-show_entries", "stream=codec_type,duration,width,height",
        "-show_entries", "format=duration",
        "-of", "json",
        filePath,
      ],
      { timeout: 10_000 }
    );
    const parsed = JSON.parse(String(stdout || "{}"));
    const streams: Array<{ codec_type?: string; duration?: string | number; width?: number; height?: number }> =
      Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find((s) => s.codec_type === "video");
    const hasVideo = Boolean(videoStream);
    const hasAudio = streams.some((s) => s.codec_type === "audio");
    const formatDuration = Number(parsed.format?.duration);
    const streamDuration = Number(streams.find((s) => s.duration)?.duration);
    const durationSeconds = Number.isFinite(formatDuration)
      ? formatDuration
      : Number.isFinite(streamDuration)
        ? streamDuration
        : undefined;
    return {
      valid: hasVideo,
      hasVideo,
      hasAudio,
      durationSeconds,
      width: typeof videoStream?.width === "number" ? videoStream.width : undefined,
      height: typeof videoStream?.height === "number" ? videoStream.height : undefined,
    };
  } catch (err: any) {
    return {
      valid: false,
      hasVideo: false,
      hasAudio: false,
      error: err?.message || "ffprobe execution failed",
    };
  }
}

function resolveMotionRenderDimensions(width?: number, height?: number): { outW: number; outH: number } {
  const rawW = Number.isFinite(Number(width)) && Number(width) > 0 ? Number(width) : 720;
  const rawH = Number.isFinite(Number(height)) && Number(height) > 0 ? Number(height) : 1280;
  const ratio = rawW / rawH;

  let targetW = 720;
  if (ratio > 1.25) {
    targetW = 1280; // 16:9 widescreen
  } else if (ratio < 0.72) {
    targetW = 720; // 9:16 vertical fast 720p HD
  } else {
    targetW = 720; // 1:1 / 4:5 square & portrait fast HD
  }
  const evenW = Math.max(360, Math.min(1280, Math.floor(targetW / 2) * 2));
  const evenH = Math.max(360, Math.min(1280, Math.floor((evenW / ratio) / 2) * 2));
  return { outW: evenW, outH: evenH };
}

function buildCropExpression(cropMode: ImageCropMode): string {
  switch (cropMode) {
    case "detail_upper":
      return "crop='trunc(iw*0.68/2)*2':'trunc(ih*0.68/2)*2':'trunc((iw-iw*0.68)/2)':'trunc(ih*0.04)'";
    case "detail_center":
      return "crop='trunc(iw*0.62/2)*2':'trunc(ih*0.62/2)*2':'trunc((iw-iw*0.62)/2)':'trunc((ih-ih*0.62)/2)'";
    case "detail_lower":
      return "crop='trunc(iw*0.68/2)*2':'trunc(ih*0.68/2)*2':'trunc((iw-iw*0.68)/2)':'trunc(ih*0.28)'";
    case "split_diptych":
    case "full_frame":
    default:
      return "null";
  }
}

function buildMotionFilterArgs(params: {
  coverPath: string;
  posterPath?: string | null;
  audioPath?: string | null;
  durationSeconds: number;
  audioStartSeconds: number;
  audioNeedsLoop: boolean;
  motionPreset: MotionPreset;
  imageCropMode: ImageCropMode;
  outW: number;
  outH: number;
  accentHex: string;
  showWaveform: boolean;
  tmpOutPath: string;
}): string[] {
  const fps = 24;
  const totalFrames = Math.max(fps * 3, Math.round(params.durationSeconds * fps));
  const { outW, outH } = params;
  const hasAudio = Boolean(params.audioPath && fs.existsSync(params.audioPath));
  const hasPoster = Boolean(params.posterPath && fs.existsSync(params.posterPath) && params.posterPath !== params.coverPath);

  // Oversample plate for crisp zoompan motion without pixelation
  const plateW = Math.min(1920, Math.round(outW * 1.5 / 2) * 2);
  const plateH = Math.min(1920, Math.round(outH * 1.5 / 2) * 2);

  const args: string[] = ["-y"];

  // Input 0: Single visual frame (cover or poster) — zoompan / loop generates frames fast
  const primaryVisual =
    hasPoster && params.motionPreset !== "vinyl_spin_split" && params.imageCropMode === "full_frame"
      ? params.posterPath!
      : params.coverPath;

  args.push("-i", primaryVisual);

  // Input 1: Master audio (sliced to exact startSeconds & duration)
  let audioInputIndex = -1;
  if (hasAudio) {
    audioInputIndex = 1;
    if (params.audioNeedsLoop) {
      args.push("-stream_loop", "-1", "-i", params.audioPath!);
    } else {
      args.push(
        "-ss",
        String(params.audioStartSeconds),
        "-t",
        String(params.durationSeconds),
        "-i",
        params.audioPath!
      );
    }
  }

  // Optional Input 2: Poster plate when combining cropped cover motion + editorial backdrop
  let posterInputIndex = -1;
  if (hasPoster && params.motionPreset === "vinyl_spin_split") {
    posterInputIndex = hasAudio ? 2 : 1;
    args.push("-i", params.posterPath!);
  }

  const filterParts: string[] = [];
  const cropFilter = buildCropExpression(params.imageCropMode);
  const cropChain = cropFilter === "null" ? "" : `${cropFilter},`;

  if (params.motionPreset === "vinyl_spin_split") {
    const discSize = Math.floor((Math.min(outW, outH) * 0.62) / 2) * 2;
    const revPerSec = (2 * Math.PI) / Math.max(4, params.durationSeconds);
    if (posterInputIndex >= 0) {
      filterParts.push(
        `[${posterInputIndex}:v]scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},gblur=sigma=24,eq=brightness=-0.22:saturation=0.88,loop=loop=${totalFrames}:size=1:start=0,setpts=N/(${fps}*TB)[v_bg]`,
        `[0:v]${cropChain}scale=${discSize}:${discSize}:force_original_aspect_ratio=increase,crop=${discSize}:${discSize},format=rgba,geq=r='if(between(hypot(X-W/2,Y-H/2),min(W,H)/2-5,min(W,H)/2-3),min(255,r(X,Y)+48),if(lte(hypot(X-W/2,Y-H/2),min(W,H)*0.075),18,r(X,Y)))':g='if(between(hypot(X-W/2,Y-H/2),min(W,H)/2-5,min(W,H)/2-3),min(255,g(X,Y)+48),if(lte(hypot(X-W/2,Y-H/2),min(W,H)*0.075),18,g(X,Y)))':b='if(between(hypot(X-W/2,Y-H/2),min(W,H)/2-5,min(W,H)/2-3),min(255,b(X,Y)+48),if(lte(hypot(X-W/2,Y-H/2),min(W,H)*0.075),20,b(X,Y)))':a='if(lte(hypot(X-W/2,Y-H/2),min(W,H)/2-2),255,0)',loop=loop=${totalFrames}:size=1:start=0,setpts=N/(${fps}*TB),rotate='t*${revPerSec.toFixed(4)}':c=none:ow=${discSize}:oh=${discSize}[v_disc]`
      );
    } else {
      filterParts.push(
        `[0:v]split=2[v_raw_bg][v_raw_fg]`,
        `[v_raw_bg]scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},gblur=sigma=24,eq=brightness=-0.22:saturation=0.88,loop=loop=${totalFrames}:size=1:start=0,setpts=N/(${fps}*TB)[v_bg]`,
        `[v_raw_fg]${cropChain}scale=${discSize}:${discSize}:force_original_aspect_ratio=increase,crop=${discSize}:${discSize},format=rgba,geq=r='if(between(hypot(X-W/2,Y-H/2),min(W,H)/2-5,min(W,H)/2-3),min(255,r(X,Y)+48),if(lte(hypot(X-W/2,Y-H/2),min(W,H)*0.075),18,r(X,Y)))':g='if(between(hypot(X-W/2,Y-H/2),min(W,H)/2-5,min(W,H)/2-3),min(255,g(X,Y)+48),if(lte(hypot(X-W/2,Y-H/2),min(W,H)*0.075),18,g(X,Y)))':b='if(between(hypot(X-W/2,Y-H/2),min(W,H)/2-5,min(W,H)/2-3),min(255,b(X,Y)+48),if(lte(hypot(X-W/2,Y-H/2),min(W,H)*0.075),20,b(X,Y)))':a='if(lte(hypot(X-W/2,Y-H/2),min(W,H)/2-2),255,0)',loop=loop=${totalFrames}:size=1:start=0,setpts=N/(${fps}*TB),rotate='t*${revPerSec.toFixed(4)}':c=none:ow=${discSize}:oh=${discSize}[v_disc]`
      );
    }
    filterParts.push(
      `[v_bg][v_disc]overlay=(W-w)/2:(H-h)*0.42:shortest=1[v_base]`
    );
  } else if (params.imageCropMode === "split_diptych") {
    // Layered atmospheric backdrop + crisp framed zoomed/panned macro inset returning smoothly to origin
    const insetW = Math.floor((outW * 0.76) / 2) * 2;
    const insetH = Math.floor((Math.min(outW, outH) * 0.76) / 2) * 2;
    const insetPlateW = Math.round(insetW * 1.38);
    const insetPlateH = Math.round(insetH * 1.38);
    filterParts.push(
      `[0:v]split=2[v_raw_bg][v_raw_fg]`,
      `[v_raw_bg]scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},gblur=sigma=24,eq=brightness=-0.24:contrast=1.08,loop=loop=${totalFrames}:size=1:start=0,setpts=N/(${fps}*TB)[v_bg]`,
      `[v_raw_fg]crop='trunc(iw*0.66/2)*2':'trunc(ih*0.66/2)*2':'trunc((iw-iw*0.66)/2)':'trunc(ih*0.08)',scale=${insetPlateW}:${insetPlateH}:force_original_aspect_ratio=increase,crop=${insetPlateW}:${insetPlateH},zoompan=z='1.05+0.11*(0.5-0.5*cos(2*PI*in/${totalFrames}))':d=${totalFrames}:x='iw/2-(iw/zoom/2)+sin(2*PI*in/${totalFrames})*24':y='ih/2-(ih/zoom/2)':s=${insetW}x${insetH}:fps=${fps},format=rgba,pad=iw+12:ih+12:6:6:color=0x${params.accentHex}@0.88,pad=iw+16:ih+16:8:8:color=black@0.48[v_inset]`,
      `[v_bg][v_inset]overlay=(W-w)/2:(H-h)*0.42:shortest=1[v_base]`
    );
  } else {
    // Seamless cosine-eased loop curves so Spotify Canvas / Apple Motion loops return smoothly without hard cuts
    let zpExpr = `z='1.02+0.11*(0.5-0.5*cos(2*PI*in/${totalFrames}))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    if (params.motionPreset === "detail_macro_pan") {
      zpExpr = `z='1.22':x='(iw-iw/zoom)*(0.5+0.42*sin(2*PI*in/${totalFrames}))':y='(ih-ih/zoom)*(0.5-0.36*cos(2*PI*in/${totalFrames}))'`;
    } else if (params.motionPreset === "beat_pulse_cut") {
      // Rhythmic 120 BPM-style breathing zoom pulse synced to musical quarter notes
      zpExpr = `z='1.04+0.048*pow(abs(sin(in*PI/12)),1.6)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    } else if (params.motionPreset === "widescreen_glide") {
      zpExpr = `z='1.16':x='(iw-iw/zoom)*(0.5-0.5*cos(2*PI*in/${totalFrames}))':y='ih/2-(ih/zoom/2)'`;
    }

    filterParts.push(
      `[0:v]${cropChain}scale=${plateW}:${plateH}:force_original_aspect_ratio=increase,crop=${plateW}:${plateH},zoompan=${zpExpr}:d=${totalFrames}:s=${outW}x${outH}:fps=${fps},vignette=PI/5[v_base]`
    );
  }

  // Audio processing + live reactive showwaves visualizer overlay (with ambient wave pulse preview when audio-less)
  const waveW = Math.floor((outW * 0.84) / 2) * 2;
  const waveH = Math.max(54, Math.floor((outH * 0.085) / 2) * 2);
  const waveX = Math.round((outW - waveW) / 2);
  const waveY = Math.round(outH * 0.84);

  if (hasAudio && audioInputIndex >= 0) {
    const fadeOutStart = Math.max(0.5, params.durationSeconds - 0.55).toFixed(2);
    const audioChain = `[${audioInputIndex}:a]atrim=duration=${params.durationSeconds},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutStart}:d=0.55`;

    if (params.showWaveform) {
      filterParts.push(
        `${audioChain},asplit=2[a_out][a_vis]`,
        `[a_vis]showwaves=s=${waveW}x${waveH}:mode=cline:rate=${fps}:colors=0x${params.accentHex}@0.92|0xFFFFFF@0.58[v_waves]`,
        `[v_base][v_waves]overlay=${waveX}:${waveY}:shortest=1[v_final]`
      );
    } else {
      filterParts.push(`${audioChain}[a_out]`);
      filterParts.push(`[v_base]null[v_final]`);
    }
  } else if (params.showWaveform) {
    filterParts.push(
      `aevalsrc='0.42*abs(sin(2*PI*2*t))*sin(2*PI*110*t)+0.24*abs(cos(2*PI*3*t))*sin(2*PI*220*t)':s=22050:d=${params.durationSeconds}[a_vis_synth]`,
      `[a_vis_synth]showwaves=s=${waveW}x${waveH}:mode=cline:rate=${fps}:colors=0x${params.accentHex}@0.75|0xFFFFFF@0.42[v_waves]`,
      `[v_base][v_waves]overlay=${waveX}:${waveY}:shortest=1[v_final]`
    );
  } else {
    filterParts.push(`[v_base]null[v_final]`);
  }

  args.push(
    "-filter_complex",
    filterParts.join("; "),
    "-map",
    "[v_final]"
  );

  if (hasAudio) {
    args.push("-map", "[a_out]", "-c:a", "aac", "-b:a", "192k", "-shortest");
  } else {
    args.push("-an");
  }

  args.push(
    "-c:v", "libx264",
    "-preset", "superfast",
    "-crf", "23",
    "-t", String(params.durationSeconds),
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    params.tmpOutPath
  );

  return args;
}

export function renderVideoDeliverableMp4(params: RenderMotionVideoParams): VideoRenderResult {
  if (!isFfmpegAvailable()) {
    return { success: false, error: "FFmpeg binary not available on system PATH" };
  }
  if (!params.coverPath || !fs.existsSync(params.coverPath)) {
    return { success: false, error: "Cover image path does not exist for video rendering" };
  }

  const audioAvailable = Boolean(params.audioPath && fs.existsSync(params.audioPath));
  const trackDur = audioAvailable ? probeAudioDurationSync(params.audioPath) : undefined;
  const slice = resolveAudioSliceWindow({
    trackDurationSec: trackDur,
    sliceDurationSec: params.durationSeconds || 8,
    audioSection: params.audioSection,
    requestedStartSec: params.audioStartSeconds,
  });

  const motionPreset = normalizeMotionPreset(params.motionPreset, "slow_push");
  const imageCropMode = normalizeImageCropMode(params.imageCropMode, "full_frame");
  const { outW, outH } = resolveMotionRenderDimensions(params.width, params.height);
  const accentHex = sanitizeHexForFfmpeg(params.accentColor, "FF1E1E");
  const showWaveform = params.showWaveform ?? true;

  const dir = ensureCoverStorageDir();
  const safeKey = String(params.deliverableKey || "video").replace(/[^a-zA-Z0-9_-]/g, "_");
  const outFileName = `${params.workspaceId}_${params.releaseId}_${safeKey}_${Date.now()}.mp4`;
  const tmpOutPath = path.join(dir, `.tmp_${outFileName}`);

  const args = buildMotionFilterArgs({
    coverPath: params.coverPath,
    posterPath: params.posterPath,
    audioPath: params.audioPath,
    durationSeconds: slice.durationSeconds,
    audioStartSeconds: slice.startSeconds,
    audioNeedsLoop: slice.needsLoop,
    motionPreset,
    imageCropMode,
    outW,
    outH,
    accentHex,
    showWaveform,
    tmpOutPath,
  });

  try {
    const proc = spawnSync("ffmpeg", args, { timeout: 45_000, maxBuffer: 12 * 1024 * 1024 });
    if (proc.status === 0 && fs.existsSync(tmpOutPath)) {
      const buf = fs.readFileSync(tmpOutPath);
      try {
        fs.unlinkSync(tmpOutPath);
      } catch {
        /* ignore */
      }
      if (buf.length > 1024) {
        const stored = storeCampaignMediaSync({
          fileName: outFileName,
          buffer: buf,
          contentType: "video/mp4",
          category: "deliverable",
          workspaceId: params.workspaceId,
          releaseId: params.releaseId,
        });
        return {
          success: true,
          outputPath: stored.localPath,
          publicUrl: stored.publicUrl,
          sizeBytes: stored.sizeBytes,
          durationSeconds: slice.durationSeconds,
          audioStartSeconds: slice.startSeconds,
          audioSection: slice.section,
          motionPreset,
          imageCropMode,
          width: outW,
          height: outH,
          hasAudio: audioAvailable,
        };
      }
    }
    try {
      if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
    } catch {
      /* ignore */
    }
    return { success: false, error: proc.stderr?.toString() || "FFmpeg execution failed" };
  } catch (err: any) {
    try {
      if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
    } catch {
      /* ignore */
    }
    return { success: false, error: err?.message || "Unknown FFmpeg exception" };
  }
}

export async function renderVideoDeliverableMp4Async(
  params: RenderMotionVideoParams
): Promise<VideoRenderResult> {
  if (!isFfmpegAvailable()) {
    return { success: false, error: "FFmpeg binary not available on system PATH" };
  }
  if (!params.coverPath || !fs.existsSync(params.coverPath)) {
    return { success: false, error: "Cover image path does not exist for video rendering" };
  }

  const audioAvailable = Boolean(params.audioPath && fs.existsSync(params.audioPath));
  const trackDur = audioAvailable ? await probeAudioDurationAsync(params.audioPath) : undefined;
  const slice = resolveAudioSliceWindow({
    trackDurationSec: trackDur,
    sliceDurationSec: params.durationSeconds || 8,
    audioSection: params.audioSection,
    requestedStartSec: params.audioStartSeconds,
  });

  const motionPreset = normalizeMotionPreset(params.motionPreset, "slow_push");
  const imageCropMode = normalizeImageCropMode(params.imageCropMode, "full_frame");
  const { outW, outH } = resolveMotionRenderDimensions(params.width, params.height);
  const accentHex = sanitizeHexForFfmpeg(params.accentColor, "FF1E1E");
  const showWaveform = params.showWaveform ?? true;

  const dir = ensureCoverStorageDir();
  const safeKey = String(params.deliverableKey || "video").replace(/[^a-zA-Z0-9_-]/g, "_");
  const outFileName = `${params.workspaceId}_${params.releaseId}_${safeKey}_${Date.now()}.mp4`;
  const tmpOutPath = path.join(dir, `.tmp_${outFileName}`);

  const args = buildMotionFilterArgs({
    coverPath: params.coverPath,
    posterPath: params.posterPath,
    audioPath: params.audioPath,
    durationSeconds: slice.durationSeconds,
    audioStartSeconds: slice.startSeconds,
    audioNeedsLoop: slice.needsLoop,
    motionPreset,
    imageCropMode,
    outW,
    outH,
    accentHex,
    showWaveform,
    tmpOutPath,
  });

  try {
    await execFileAsync("ffmpeg", args, { timeout: 45_000, maxBuffer: 12 * 1024 * 1024 });
    if (fs.existsSync(tmpOutPath)) {
      const buf = fs.readFileSync(tmpOutPath);
      try {
        fs.unlinkSync(tmpOutPath);
      } catch {
        /* ignore */
      }
      if (buf.length > 1024) {
        const stored = await storeCampaignMediaDurable({
          fileName: outFileName,
          buffer: buf,
          contentType: "video/mp4",
          category: "deliverable",
          workspaceId: params.workspaceId,
          releaseId: params.releaseId,
        });
        return {
          success: true,
          outputPath: stored.localPath,
          publicUrl: stored.publicUrl,
          sizeBytes: stored.sizeBytes,
          durationSeconds: slice.durationSeconds,
          audioStartSeconds: slice.startSeconds,
          audioSection: slice.section,
          motionPreset,
          imageCropMode,
          width: outW,
          height: outH,
          hasAudio: audioAvailable,
        };
      }
    }
    try {
      if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
    } catch {
      /* ignore */
    }
    return { success: false, error: "FFmpeg did not produce a valid MP4 output" };
  } catch (err: any) {
    try {
      if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
    } catch {
      /* ignore */
    }
    return { success: false, error: err?.message || "FFmpeg async execution failed" };
  }
}
