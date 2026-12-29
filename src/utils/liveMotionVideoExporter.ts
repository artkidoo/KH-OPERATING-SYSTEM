import { DspPlatformId, DSP_PLATFORM_CATALOG } from "../components/workspace/DspPlatformLogos";
import { MotionStageTheme } from "../components/workspace/MotionVectorLoopPreview";

export interface RecordLiveMotionParams {
  coverUrl?: string | null;
  releaseTitle: string;
  artistName: string;
  ctaLabel?: string;
  stageTheme: MotionStageTheme;
  dspPlatforms: DspPlatformId[];
  showDspLockup?: boolean;
  aspectRatio?: string;
  durationSeconds?: number;
  accentColor?: string;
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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawDspIconOnCanvas(
  ctx: CanvasRenderingContext2D,
  platform: DspPlatformId,
  cx: number,
  cy: number,
  size: number
) {
  const r = size * 0.45;
  const meta = DSP_PLATFORM_CATALOG[platform];
  ctx.save();
  ctx.fillStyle = meta.brandColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = platform === "tidal" ? "#08080A" : "#FFFFFF";
  ctx.strokeStyle = "#08080A";
  ctx.lineWidth = Math.max(1.4, size * 0.1);
  ctx.lineCap = "round";
  if (platform === "spotify") {
    [-0.22, 0.04, 0.3].forEach((offset, i) => {
      const w = r * (0.95 - i * 0.16);
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.55, cy + r * offset);
      ctx.quadraticCurveTo(cx, cy + r * (offset - 0.18), cx + w * 0.55, cy + r * offset);
      ctx.stroke();
    });
  } else if (platform === "youtube_music" || platform === "youtube_shorts") {
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.28, cy - r * 0.36);
    ctx.lineTo(cx + r * 0.42, cy);
    ctx.lineTo(cx - r * 0.28, cy + r * 0.36);
    ctx.closePath();
    ctx.fill();
  } else if (platform === "apple_music") {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 ${Math.round(size * 0.54)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♪", cx, cy + 1);
  }
  ctx.restore();
}

export async function recordLiveMotionClipBlob(
  params: RecordLiveMotionParams
): Promise<{ blob: Blob; extension: "webm"; width: number; height: number }> {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    throw new Error("Live canvas video recording is unavailable in this browser.");
  }

  const ratio = String(params.aspectRatio || "9:16").trim();
  const width = ratio === "16:9" ? 1280 : ratio === "1:1" ? 1080 : 720;
  const height =
    ratio === "16:9" ? 720 : ratio === "1:1" ? 1080 : ratio === "4:5" ? 900 : 1280;
  const durationSec = Math.max(4, Math.min(12, Number(params.durationSeconds || 8)));
  const fps = 30;
  const totalFrames = Math.round(durationSec * fps);
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(params.accentColor || "").trim())
    ? String(params.accentColor).trim()
    : "#FF1E1E";

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  const coverImg = await loadCorsSafeImage(params.coverUrl);

  const mimeCandidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const selectedMime =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 4_800_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime }));
    };
    recorder.onerror = () => reject(new Error("Video recording failed."));
  });

  const renderFrame = (frameIndex: number) => {
    const t = frameIndex / fps;
    const progress = frameIndex / Math.max(1, totalFrames);
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2.4);

    // 1. Background cover blur / dark atmospheric glow
    ctx.fillStyle = "#07070A";
    ctx.fillRect(0, 0, width, height);

    if (coverImg) {
      ctx.save();
      ctx.filter = "blur(28px) brightness(0.45) saturate(1.25)";
      const scale = Math.max(width / coverImg.width, height / coverImg.height) * (1.12 + 0.04 * Math.sin(progress * Math.PI * 2));
      const bw = coverImg.width * scale;
      const bh = coverImg.height * scale;
      ctx.drawImage(coverImg, (width - bw) / 2, (height - bh) / 2, bw, bh);
      ctx.restore();
    } else {
      const grad = ctx.createRadialGradient(width / 2, height * 0.36, 20, width / 2, height * 0.4, Math.max(width, height) * 0.7);
      grad.addColorStop(0, `${accent}55`);
      grad.addColorStop(1, "#060608");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Scrim overlay
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, "rgba(6,6,9,0.58)");
    scrim.addColorStop(0.45, "rgba(6,6,9,0.22)");
    scrim.addColorStop(1, "rgba(6,6,9,0.92)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);

    // Floating kinetic motes
    for (let m = 0; m < 10; m++) {
      const mx = ((m * 173 + t * 24) % width);
      const my = ((height - ((m * 197 + t * 48) % height)) + height) % height;
      ctx.fillStyle = m % 2 === 0 ? `${accent}88` : "rgba(241,238,231,0.45)";
      ctx.beginPath();
      ctx.arc(mx, my, 2 + (m % 2), 0, Math.PI * 2);
      ctx.fill();
    }

    const minDim = Math.min(width, height);
    const sleeveSize = Math.round(minDim * (ratio === "16:9" ? 0.44 : 0.48));
    const centerY = Math.round(height * (params.stageTheme === "frequency_neon" ? 0.4 : 0.44));

    // Helper: Spinning Vinyl Disc
    const drawVinyl = (vx: number, vy: number, vr: number) => {
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(t * 1.15);

      ctx.fillStyle = "#09090D";
      ctx.beginPath();
      ctx.arc(0, 0, vr, 0, Math.PI * 2);
      ctx.fill();

      for (let r = vr * 0.42; r < vr * 0.94; r += 6) {
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, vr * 0.84, 0, Math.PI * 2);
      ctx.stroke();

      const labelR = vr * 0.36;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, labelR, 0, Math.PI * 2);
      ctx.clip();
      if (coverImg) {
        ctx.drawImage(coverImg, -labelR, -labelR, labelR * 2, labelR * 2);
      } else {
        ctx.fillStyle = accent;
        ctx.fillRect(-labelR, -labelR, labelR * 2, labelR * 2);
      }
      ctx.restore();

      ctx.fillStyle = "#08080A";
      ctx.beginPath();
      ctx.arc(0, 0, vr * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Helper: Sleeve Cover Plate + Polywrap Sheen
    const drawSleeve = (sx: number, sy: number, sw: number) => {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      drawRoundedRectPath(ctx, sx, sy, sw, sw, 18);
      ctx.fillStyle = "#121216";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, sx, sy, sw, sw, 18);
      ctx.clip();
      if (coverImg) {
        ctx.drawImage(coverImg, sx, sy, sw, sw);
      } else {
        ctx.fillStyle = "#18181D";
        ctx.fillRect(sx, sy, sw, sw);
      }
      // Animated diagonal light sweep
      const sweepX = sx - sw + ((t * 0.45) % 1.4) * sw * 2.2;
      const sheen = ctx.createLinearGradient(sweepX, sy, sweepX + sw * 0.4, sy + sw);
      sheen.addColorStop(0, "rgba(255,255,255,0)");
      sheen.addColorStop(0.5, "rgba(255,255,255,0.28)");
      sheen.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(sx, sy, sw, sw);
      ctx.restore();

      drawRoundedRectPath(ctx, sx, sy, sw, sw, 18);
      ctx.strokeStyle = "rgba(255,255,255,0.34)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    };

    // 2. Stage-Specific Motion Composition
    if (params.stageTheme === "vector_hud") {
      // Subtle drafting blueprint grid
      ctx.save();
      ctx.strokeStyle = "rgba(226,232,240,0.09)";
      ctx.lineWidth = 1;
      const gStep = 48;
      for (let gx = 0; gx <= width; gx += gStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy <= height; gy += gStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
      // Corner registration brackets
      const bp = 36;
      const bl = 34;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      const corners = [
        [bp, bp, 1, 1],
        [width - bp, bp, -1, 1],
        [bp, height - bp, 1, -1],
        [width - bp, height - bp, -1, -1],
      ];
      for (const [cx0, cy0, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx0, cy0 + dy * bl);
        ctx.lineTo(cx0, cy0);
        ctx.lineTo(cx0 + dx * bl, cy0);
        ctx.stroke();
      }
      // Radar sweep wedge
      const rOuter = sleeveSize * 0.72;
      ctx.translate(width / 2, centerY);
      ctx.save();
      ctx.rotate(t * 1.15);
      const wedge = ctx.createRadialGradient(0, 0, rOuter * 0.1, 0, 0, rOuter);
      wedge.addColorStop(0, `${accent}44`);
      wedge.addColorStop(1, `${accent}08`);
      ctx.fillStyle = wedge;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rOuter, 0, Math.PI * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // Outer rotating dashed ring
      ctx.save();
      ctx.rotate(t * 0.4);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([28, 16, 6, 16]);
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // Inner counter-rotating accent ring
      ctx.save();
      ctx.rotate(-t * 0.65);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([58, 34, 18, 34]);
      ctx.beginPath();
      ctx.arc(0, 0, rOuter * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      // Animated scanline beam
      const scanY = ((t * 0.35) % 1) * height;
      const scanGrad = ctx.createLinearGradient(0, scanY - 80, 0, scanY + 12);
      scanGrad.addColorStop(0, "rgba(255,255,255,0)");
      scanGrad.addColorStop(0.92, `${accent}66`);
      scanGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = scanGrad;
      ctx.fillRect(0, scanY - 80, width, 92);
      // Center pulsing artwork
      const vScale = sleeveSize * (0.94 + 0.03 * pulse);
      drawSleeve(Math.round((width - vScale) / 2), Math.round(centerY - vScale / 2), vScale);
      // Oscilloscope bar strip below artwork
      const eqCount = 26;
      const eqW = Math.min(width - 120, sleeveSize * 1.15);
      const eqX = (width - eqW) / 2;
      const eqStep = eqW / eqCount;
      const eqY = Math.round(centerY + sleeveSize * 0.62);
      for (let i = 0; i < eqCount; i++) {
        const bh = 6 + Math.abs(Math.sin(t * 6.5 + i * 0.52)) * 28;
        ctx.fillStyle = i % 4 === 0 ? "#FFFFFF" : accent;
        drawRoundedRectPath(ctx, eqX + i * eqStep, eqY - bh / 2, Math.max(4, eqStep * 0.54), bh, 2);
        ctx.fill();
      }
    } else if (params.stageTheme === "vinyl_sleeve") {
      // Top spectrum equalizer
      const eqCount = 24;
      const eqW = Math.min(width - 120, 440);
      const eqStartX = (width - eqW) / 2;
      const eqStep = eqW / eqCount;
      for (let i = 0; i < eqCount; i++) {
        const bh = 12 + Math.abs(Math.sin(t * 5.2 + i * 0.52)) * 42;
        ctx.fillStyle = i % 4 === 1 ? accent : "rgba(241,238,231,0.85)";
        drawRoundedRectPath(ctx, eqStartX + i * eqStep, height * 0.12 - bh, Math.max(4, eqStep * 0.52), bh, 3);
        ctx.fill();
      }

      const sx = Math.round(width * 0.5 - sleeveSize * 0.62);
      const sy = Math.round(centerY - sleeveSize / 2);
      const vinylPeekOffset = Math.round(Math.sin(t * 1.4) * 10);
      drawVinyl(sx + sleeveSize * 0.94 + vinylPeekOffset, centerY, sleeveSize * 0.45);
      drawSleeve(sx, sy, sleeveSize);
    } else if (params.stageTheme === "turntable_dark") {
      const sx = Math.round(width * 0.5 - sleeveSize * 0.34);
      const sy = Math.round(centerY - sleeveSize / 2);
      drawVinyl(width * 0.5 - sleeveSize * 0.36, centerY, sleeveSize * 0.46);
      drawSleeve(sx, sy, sleeveSize * 0.9);
    } else if (params.stageTheme === "frequency_neon") {
      const sx = Math.round((width - sleeveSize) / 2);
      const sy = Math.round(centerY - sleeveSize / 2);
      // Left & Right radiating spectrum bars
      const bars = 11;
      const barGap = sleeveSize / bars;
      for (let i = 0; i < bars; i++) {
        const bw = 20 + Math.abs(Math.sin(t * 6.0 + i * 0.65)) * 74;
        const by = sy + i * barGap + barGap * 0.32;
        ctx.fillStyle = i % 3 === 0 ? "#F1EEE7" : accent;
        drawRoundedRectPath(ctx, sx - 16 - bw, by, bw, 5, 2.5);
        ctx.fill();
        drawRoundedRectPath(ctx, sx + sleeveSize + 16, by, bw, 5, 2.5);
        ctx.fill();
      }
      drawSleeve(sx, sy, sleeveSize);
    } else {
      // Spatial Prism Orbit
      ctx.save();
      ctx.translate(width / 2, centerY);
      ctx.rotate(t * 0.35);
      ctx.strokeStyle = `${accent}AA`;
      ctx.lineWidth = 3;
      ctx.setLineDash([24, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, sleeveSize * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const sScale = sleeveSize * (1 + 0.025 * pulse);
      drawSleeve(Math.round((width - sScale) / 2), Math.round(centerY - sScale / 2), sScale);
    }

    // 3. Typography & Playback Scrubber
    const textBaseY = Math.round(centerY + sleeveSize / 2 + (ratio === "16:9" ? 42 : 76));
    ctx.textAlign = "center";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 ${ratio === "16:9" ? 38 : 48}px sans-serif`;
    ctx.fillText(params.releaseTitle.slice(0, 32), width / 2, Math.min(height - 150, textBaseY));

    ctx.fillStyle = "rgba(241,238,231,0.82)";
    ctx.font = `600 ${ratio === "16:9" ? 22 : 26}px sans-serif`;
    ctx.fillText(params.artistName.slice(0, 36), width / 2, Math.min(height - 112, textBaseY + 40));

    // Scrubber bar
    const scrubW = Math.min(width - 140, 420);
    const scrubX = (width - scrubW) / 2;
    const scrubY = Math.min(height - 84, textBaseY + 68);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    drawRoundedRectPath(ctx, scrubX, scrubY, scrubW, 6, 3);
    ctx.fill();
    ctx.fillStyle = accent;
    drawRoundedRectPath(ctx, scrubX, scrubY, Math.max(12, scrubW * progress), 6, 3);
    ctx.fill();

    // 4. Bottom DSP Platform Icons
    if (params.showDspLockup !== false && params.dspPlatforms.length > 0) {
      const dsps = params.dspPlatforms.slice(0, 4);
      const spacing = Math.min(130, (width - 80) / dsps.length);
      const startX = width / 2 - ((dsps.length - 1) * spacing) / 2;
      const dspY = height - 42;
      dsps.forEach((p, idx) => {
        const px = startX + idx * spacing;
        drawDspIconOnCanvas(ctx, p, px - 34, dspY, 22);
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.textAlign = "left";
        ctx.font = "600 15px sans-serif";
        ctx.fillText(DSP_PLATFORM_CATALOG[p].shortLabel, px - 16, dspY + 5);
      });
    }
  };

  recorder.start(250);
  const frameIntervalMs = Math.round(1000 / fps);
  for (let i = 0; i < totalFrames; i++) {
    renderFrame(i);
    params.onProgress?.(Math.round(((i + 1) / totalFrames) * 100));
    await new Promise((r) => window.setTimeout(r, frameIntervalMs));
  }

  recorder.stop();
  const blob = await recordingDone;
  stream.getTracks().forEach((tr) => tr.stop());
  return { blob, extension: "webm", width, height };
}
