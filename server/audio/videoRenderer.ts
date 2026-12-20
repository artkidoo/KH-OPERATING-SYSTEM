import fs from "fs";
import path from "path";
import { execFile, spawnSync } from "child_process";
import { promisify } from "util";
import { ensureCoverStorageDir } from "./imageInspector.js";
import { storeCampaignMediaSync } from "../storage/campaignObjectStorage.js";

const execFileAsync = promisify(execFile);

export interface VideoRenderResult {
  success: boolean;
  outputPath?: string;
  publicUrl?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  error?: string;
}

export interface VideoProbeResult {
  valid: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  durationSeconds?: number;
  error?: string;
}

export function isFfmpegAvailable(): boolean {
  try {
    const res = spawnSync("ffmpeg", ["-version"], { timeout: 3000 });
    return res.status === 0;
  } catch {
    return false;
  }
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
        "-show_entries", "stream=codec_type,duration",
        "-show_entries", "format=duration",
        "-of", "json",
        filePath,
      ],
      { timeout: 10_000 }
    );
    const parsed = JSON.parse(String(stdout || "{}"));
    const streams: Array<{ codec_type?: string; duration?: string | number }> = Array.isArray(parsed.streams)
      ? parsed.streams
      : [];
    const hasVideo = streams.some((s) => s.codec_type === "video");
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

export function renderVideoDeliverableMp4(params: {
  workspaceId: string;
  releaseId: string;
  deliverableKey: string;
  coverPath: string;
  audioPath?: string | null;
  durationSeconds?: number;
}): VideoRenderResult {
  if (!isFfmpegAvailable()) {
    return { success: false, error: "FFmpeg binary not available on system PATH" };
  }
  if (!params.coverPath || !fs.existsSync(params.coverPath)) {
    return { success: false, error: "Cover image path does not exist for video rendering" };
  }

  const duration = params.durationSeconds || 15;
  const dir = ensureCoverStorageDir();
  const safeKey = String(params.deliverableKey || "video").replace(/[^a-zA-Z0-9_-]/g, "_");
  const outFileName = `${params.workspaceId}_${params.releaseId}_${safeKey}_${Date.now()}.mp4`;
  const tmpOutPath = path.join(dir, `.tmp_${outFileName}`);

  const args: string[] = [
    "-y",
    "-loop", "1",
    "-i", params.coverPath,
  ];

  if (params.audioPath && fs.existsSync(params.audioPath)) {
    args.push("-stream_loop", "-1", "-i", params.audioPath, "-c:a", "aac", "-b:a", "192k");
  } else {
    args.push("-an");
  }

  args.push(
    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    "-c:v", "libx264",
    "-tune", "stillimage",
    "-t", String(duration),
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    tmpOutPath
  );

  try {
    const proc = spawnSync("ffmpeg", args, { timeout: 30_000 });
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
          durationSeconds: duration,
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

export async function renderVideoDeliverableMp4Async(params: {
  workspaceId: string;
  releaseId: string;
  deliverableKey: string;
  coverPath: string;
  audioPath?: string | null;
  durationSeconds?: number;
}): Promise<VideoRenderResult> {
  if (!isFfmpegAvailable()) {
    return { success: false, error: "FFmpeg binary not available on system PATH" };
  }
  if (!params.coverPath || !fs.existsSync(params.coverPath)) {
    return { success: false, error: "Cover image path does not exist for video rendering" };
  }

  const duration = params.durationSeconds || 15;
  const dir = ensureCoverStorageDir();
  const safeKey = String(params.deliverableKey || "video").replace(/[^a-zA-Z0-9_-]/g, "_");
  const outFileName = `${params.workspaceId}_${params.releaseId}_${safeKey}_${Date.now()}.mp4`;
  const tmpOutPath = path.join(dir, `.tmp_${outFileName}`);

  const args: string[] = ["-y", "-loop", "1", "-i", params.coverPath];
  if (params.audioPath && fs.existsSync(params.audioPath)) {
    args.push("-stream_loop", "-1", "-i", params.audioPath, "-c:a", "aac", "-b:a", "192k");
  } else {
    args.push("-an");
  }

  args.push(
    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    "-c:v", "libx264",
    "-tune", "stillimage",
    "-t", String(duration),
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    tmpOutPath
  );

  try {
    await execFileAsync("ffmpeg", args, { timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
    if (fs.existsSync(tmpOutPath)) {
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
          durationSeconds: duration,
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
