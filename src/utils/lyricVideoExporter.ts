export interface LyricVideoLine {
  text: string;
  timeMs: number;
}

export interface ExportVerticalLyricVideoParams {
  lines: LyricVideoLine[];
  songTitle: string;
  artistName: string;
  bgHex: string;
  textHex: string;
  mutedHex: string;
  accentHex: string;
  coverUrl?: string | null;
  useCoverBackdrop?: boolean;
  bpm?: number;
  audioElement?: HTMLAudioElement | null;
  maxDurationSeconds?: number;
  onProgress?: (pct: number) => void;
}

function loadCorsSafeImage(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && cur) {
      out.push(cur);
      cur = w;
      if (out.length >= maxLines) break;
    } else {
      cur = next;
    }
  }
  if (cur && out.length < maxLines) out.push(cur);
  return out;
}

/**
 * Records a crisp 720×1280 (9:16) vertical kinetic lyric video directly in-browser
 * suitable for Instagram Reels, TikTok, and YouTube Shorts.
 * Gracefully muxes release audio when available and CORS permits.
 */
export async function exportVerticalLyricVideo(
  params: ExportVerticalLyricVideoParams
): Promise<{ blob: Blob; mimeType: string; extension: "webm" | "mp4"; hasAudio: boolean; durationSec: number }> {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    throw new Error("Video export is not supported in this browser.");
  }
  const cleanLines = params.lines.filter((l) => l.text.trim().length > 0);
  if (cleanLines.length === 0) {
    throw new Error("Add at least one lyric line before exporting a lyric video.");
  }

  const width = 720;
  const height = 1280;
  const fps = 30;
  const maxDurMs = Math.max(8_000, Math.min(30_000, (params.maxDurationSeconds || 16) * 1000));

  // Normalize start times so the clip starts smoothly at 0s
  const hasRealStamps = cleanLines.some((l) => l.timeMs > 0);
  const normalizedLines: LyricVideoLine[] = hasRealStamps
    ? cleanLines.map((l) => ({ text: l.text.trim(), timeMs: Math.max(0, l.timeMs) }))
    : cleanLines.map((l, idx) => ({
        text: l.text.trim(),
        timeMs: idx * 2800,
      }));

  const firstOffset = normalizedLines[0].timeMs;
  const shiftedLines = normalizedLines
    .map((l) => ({ ...l, timeMs: Math.max(0, l.timeMs - firstOffset) }))
    .filter((l) => l.timeMs < maxDurMs + 1000);

  const naturalEnd =
    shiftedLines.length > 0
      ? shiftedLines[shiftedLines.length - 1].timeMs + 3000
      : 10_000;
  const totalDurationMs = Math.max(8_000, Math.min(maxDurMs, naturalEnd));
  const totalDurationSec = totalDurationMs / 1000;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  const coverImg = params.useCoverBackdrop ? await loadCorsSafeImage(params.coverUrl) : null;

  const mimeCandidates = [
    "video/mp4;codecs=avc1",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm",
  ];
  const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
  const extension: "webm" | "mp4" = selectedMime.includes("mp4") ? "mp4" : "webm";

  const canvasStream = canvas.captureStream(fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  let hasAudio = false;

  // Attempt safe optional audio track capture from linked HTMLAudioElement
  if (params.audioElement && !params.audioElement.paused) {
    try {
      const cap = (params.audioElement as any).captureStream?.() || (params.audioElement as any).mozCaptureStream?.();
      if (cap && typeof cap.getAudioTracks === "function") {
        const aTracks = cap.getAudioTracks();
        if (aTracks.length > 0) {
          combinedTracks.push(...aTracks);
          hasAudio = true;
        }
      }
    } catch {
      hasAudio = false;
    }
  }

  const stream = new MediaStream(combinedTracks);
  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 4_200_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: selectedMime }));
    recorder.onerror = () => reject(new Error("Could not encode lyric video."));
  });

  const bpmHz = Math.max(1.2, Math.min(3.5, (params.bpm || 96) / 60));

  const renderFrame = (elapsedMs: number) => {
    const t = elapsedMs / 1000;
    const progress = Math.min(1, Math.max(0, elapsedMs / totalDurationMs));

    // Background fill
    ctx.fillStyle = params.bgHex || "#0B0B0E";
    ctx.fillRect(0, 0, width, height);

    // Subtle zoomed cover art backdrop
    if (coverImg) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.filter = "blur(18px) saturate(1.15)";
      const scale = Math.max(width / coverImg.width, height / coverImg.height) * (1.08 + 0.05 * progress);
      const cw = coverImg.width * scale;
      const ch = coverImg.height * scale;
      ctx.drawImage(coverImg, (width - cw) / 2, (height - ch) / 2, cw, ch);
      ctx.restore();
    }

    // Editorial vignette scrim
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, "rgba(6,6,8,0.68)");
    scrim.addColorStop(0.5, "rgba(6,6,8,0.34)");
    scrim.addColorStop(1, "rgba(6,6,8,0.88)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);

    // Perimeter hairline border
    ctx.strokeStyle = params.mutedHex || "rgba(255,255,255,0.22)";
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, width - 72, height - 72);
    ctx.globalAlpha = 1;

    // Top metadata line
    ctx.fillStyle = params.accentHex || "#FF1E1E";
    ctx.font = "700 20px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const metaHeader = `${(params.artistName || "ARTIST").toUpperCase()}  ·  ${(params.songTitle || "OFFICIAL LYRICS").toUpperCase()}`;
    ctx.fillText(metaHeader.slice(0, 40), 62, 86, width - 190);

    const mins = Math.floor(t / 60);
    const secs = Math.floor(t % 60);
    ctx.fillStyle = params.mutedHex || "#A1A1AA";
    ctx.textAlign = "right";
    ctx.fillText(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`, width - 62, 86);

    // Small cover sleeve badge if available
    if (coverImg) {
      const box = 112;
      const bx = width / 2 - box / 2;
      const by = 152;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 24;
      ctx.drawImage(coverImg, bx, by, box, box);
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, box, box);
    }

    // Active line lookup
    let activeIdx = 0;
    for (let i = 0; i < shiftedLines.length; i++) {
      if (elapsedMs >= shiftedLines[i].timeMs) activeIdx = i;
    }
    const prevLine = shiftedLines[activeIdx - 1];
    const activeLine = shiftedLines[activeIdx];
    const nextLine = shiftedLines[activeIdx + 1];

    const centerY = coverImg ? 640 : 590;
    const maxW = width - 124;

    // Previous line (faded)
    if (prevLine) {
      ctx.font = "600 30px Georgia, serif";
      ctx.fillStyle = params.mutedHex || "#A1A1AA";
      ctx.globalAlpha = 0.42;
      ctx.textAlign = "center";
      const pLines = wrapTextLines(ctx, prevLine.text, maxW, 2);
      pLines.forEach((ln, idx) => {
        ctx.fillText(ln, width / 2, centerY - 160 + idx * 38, maxW);
      });
      ctx.globalAlpha = 1;
    }

    // Active kinetic line (bold + subtle entrance lift)
    if (activeLine) {
      const ageMs = Math.max(0, elapsedMs - activeLine.timeMs);
      const lift = Math.max(0, 1 - ageMs / 280) * 16;
      ctx.font = "700 48px Georgia, serif";
      ctx.fillStyle = params.textHex || "#FFFFFF";
      ctx.textAlign = "center";
      const aLines = wrapTextLines(ctx, activeLine.text, maxW, 3);
      const lh = 62;
      const startY = centerY - ((aLines.length - 1) * lh) / 2 + lift;
      aLines.forEach((ln, idx) => {
        ctx.fillText(ln, width / 2, startY + idx * lh, maxW);
      });

      // Accent underline indicator
      ctx.fillStyle = params.accentHex || "#FF1E1E";
      ctx.fillRect(width / 2 - 42, startY + aLines.length * lh - 12, 84, 4);
    }

    // Next line preview
    if (nextLine) {
      ctx.font = "600 30px Georgia, serif";
      ctx.fillStyle = params.mutedHex || "#A1A1AA";
      ctx.globalAlpha = 0.5;
      ctx.textAlign = "center";
      const nLines = wrapTextLines(ctx, nextLine.text, maxW, 2);
      nLines.forEach((ln, idx) => {
        ctx.fillText(ln, width / 2, centerY + 170 + idx * 38, maxW);
      });
      ctx.globalAlpha = 1;
    }

    // Subtle animated waveform pulse bars
    const barCount = 24;
    const waveW = 360;
    const waveX = (width - waveW) / 2;
    const waveY = height - 178;
    const gap = 5;
    const bw = Math.floor((waveW - gap * (barCount - 1)) / barCount);
    for (let i = 0; i < barCount; i++) {
      const env = 0.25 + 0.75 * Math.abs(Math.sin(t * Math.PI * bpmHz + i * 0.48) * Math.cos(i * 0.22 + t));
      const bh = Math.round(8 + 38 * env);
      const played = i / barCount <= progress;
      ctx.fillStyle = played ? (params.accentHex || "#FF1E1E") : "rgba(255,255,255,0.2)";
      ctx.fillRect(waveX + i * (bw + gap), waveY - bh / 2, bw, bh);
    }

    // Bottom progress rail + Reels-ready label
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(62, height - 110, width - 124, 5);
    ctx.fillStyle = params.accentHex || "#FF1E1E";
    ctx.fillRect(62, height - 110, Math.round((width - 124) * progress), 5);

    ctx.fillStyle = params.mutedHex || "#A1A1AA";
    ctx.font = "600 18px monospace";
    ctx.textAlign = "center";
    ctx.fillText("OUT NOW · STREAM EVERYWHERE", width / 2, height - 74);
  };

  recorder.start(250);
  const startWall = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = performance.now() - startWall;
      renderFrame(Math.min(elapsed, totalDurationMs));
      params.onProgress?.(Math.min(100, Math.round((elapsed / totalDurationMs) * 100)));
      if (elapsed >= totalDurationMs) {
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });

  if (recorder.state !== "inactive") recorder.stop();
  const blob = await done;
  canvasStream.getTracks().forEach((tr) => tr.stop());

  return {
    blob,
    mimeType: selectedMime,
    extension,
    hasAudio,
    durationSec: Math.round(totalDurationSec),
  };
}
