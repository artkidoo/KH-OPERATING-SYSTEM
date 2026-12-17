import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { ensureCoverStorageDir } from "./imageInspector.js";

export interface VideoRenderResult {
  success: boolean;
  outputPath?: string;
  publicUrl?: string;
  sizeBytes?: number;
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
  const outFileName = `${params.workspaceId}_${params.releaseId}_${params.deliverableKey}_${Date.now()}.mp4`;
  const outPath = path.join(dir, outFileName);

  const args: string[] = [
    "-y",
    "-loop", "1",
    "-i", params.coverPath,
  ];

  if (params.audioPath && fs.existsSync(params.audioPath)) {
    args.push("-i", params.audioPath, "-c:a", "aac", "-b:a", "192k", "-shortest");
  } else {
    args.push("-an");
  }

  args.push(
    "-c:v", "libx264",
    "-tune", "stillimage",
    "-t", String(duration),
    "-pix_fmt", "yuv420p",
    outPath
  );

  try {
    const proc = spawnSync("ffmpeg", args, { timeout: 30_000 });
    if (proc.status === 0 && fs.existsSync(outPath)) {
      const stats = fs.statSync(outPath);
      if (stats.size > 1024) {
        const publicPath = `/uploads/covers/${outFileName}`;
        return {
          success: true,
          outputPath: outPath,
          publicUrl: publicPath,
          sizeBytes: stats.size,
          durationSeconds: duration,
        };
      }
    }
    return { success: false, error: proc.stderr?.toString() || "FFmpeg execution failed" };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unknown FFmpeg exception" };
  }
}
