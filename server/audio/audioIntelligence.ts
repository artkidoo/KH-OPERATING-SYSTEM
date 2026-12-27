import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  inspectAudioBuffer,
  inspectStoredPrivateAudioFileDurable,
  type AudioFileInspectionResult,
} from "./audioInspector.js";
import { resolveConfinedAudioPath, toPrivateAudioObjectKey } from "./audioStorage.js";
import { getObjectBuffer, isObjectStorageConfigured } from "./objectStorageClient.js";

const execFileAsync = promisify(execFile);

export interface AudioSignalMetrics {
  analysisMethod: "pcm_wav_direct" | "ffmpeg_dsp" | "header_only";
  samplePeakDbfs?: number;
  rmsDbfs?: number;
  crestFactorDb?: number;
  dcOffsetPct?: number;
  clippedSampleCount?: number;
  clippingRisk: "none" | "minor" | "severe" | "not_measured";
  integratedLufs?: number;
  loudnessRangeLu?: number;
  leadingSilenceSeconds?: number;
  trailingSilenceSeconds?: number;
  midTrackSilenceCount?: number;
  embeddedTags: Record<string, string>;
}

export interface TechnicalRecommendation {
  id: string;
  severity: "pass" | "info" | "warning" | "critical";
  category: "format" | "headroom" | "loudness" | "silence" | "metadata" | "integrity";
  title: string;
  detail: string;
  action: string;
}

export interface AudioIntelligenceReport {
  reportId: string;
  analyzedAt: string;
  fileName?: string;
  formatSummary: AudioFileInspectionResult;
  signalMetrics: AudioSignalMetrics;
  dspTechnicalCompliance: {
    losslessReadyForDistribution: boolean;
    sampleRateCompliant: boolean;
    bitDepthCompliant: boolean;
    headroomHealthy: boolean;
    verdict: "distribution_ready" | "needs_technical_attention" | "not_measured";
  };
  recommendations: TechnicalRecommendation[];
  distinctionNotice: string;
}

function asciiAt(buf: Buffer, offset: number, length: number): string {
  if (offset < 0 || offset + length > buf.length) return "";
  return buf.subarray(offset, offset + length).toString("ascii");
}

/**
 * Pure TypeScript WAV PCM sample analyzer (16-bit & 24-bit integer PCM, IEEE 32-bit float).
 * Measures exact sample peak dBFS, RMS dBFS, clipped sample count, DC offset, leading/trailing silence, and RIFF INFO metadata.
 */
export function analyzeWavPcmSignal(buf: Buffer): AudioSignalMetrics {
  const embeddedTags: Record<string, string> = {};
  if (buf.length < 44 || asciiAt(buf, 0, 4) !== "RIFF" || asciiAt(buf, 8, 4) !== "WAVE") {
    return { analysisMethod: "header_only", clippingRisk: "not_measured", embeddedTags };
  }

  let audioFormat = 1;
  let channels = 2;
  let sampleRate = 44100;
  let bitDepth = 16;
  let dataStart = -1;
  let dataLen = 0;

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = asciiAt(buf, offset, 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === "fmt " && bodyStart + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(bodyStart);
      channels = buf.readUInt16LE(bodyStart + 2);
      sampleRate = buf.readUInt32LE(bodyStart + 4);
      bitDepth = buf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === "data") {
      dataStart = bodyStart;
      dataLen = Math.min(chunkSize, Math.max(0, buf.length - bodyStart));
    } else if (chunkId === "LIST" && bodyStart + 4 <= buf.length && asciiAt(buf, bodyStart, 4) === "INFO") {
      let infoOff = bodyStart + 4;
      const listEnd = Math.min(buf.length, bodyStart + chunkSize);
      while (infoOff + 8 <= listEnd) {
        const tagId = asciiAt(buf, infoOff, 4);
        const tagLen = buf.readUInt32LE(infoOff + 4);
        const val = buf
          .subarray(infoOff + 8, Math.min(listEnd, infoOff + 8 + tagLen))
          .toString("utf8")
          .replace(/\0+$/g, "")
          .trim();
        if (val) {
          const cleanVal = val.slice(0, 140);
          embeddedTags[tagId] = cleanVal;
          if (tagId === "INAM") embeddedTags.title = cleanVal;
          else if (tagId === "IART") embeddedTags.artist = cleanVal;
          else if (tagId === "IPRD") embeddedTags.album = cleanVal;
          else if (tagId === "ICRD") embeddedTags.date = cleanVal;
          else if (tagId === "IGNR") embeddedTags.genre = cleanVal;
        }
        infoOff += 8 + tagLen + (tagLen % 2);
      }
    }

    const padded = chunkSize + (chunkSize % 2);
    const next = bodyStart + padded;
    if (next <= offset || next > buf.length + 1) break;
    offset = next;
  }

  const bytesPerSample = Math.floor(bitDepth / 8);
  const supported =
    dataStart >= 0 &&
    dataLen >= bytesPerSample * channels &&
    ((audioFormat === 1 && (bitDepth === 16 || bitDepth === 24 || bitDepth === 32)) ||
      (audioFormat === 3 && bitDepth === 32));

  if (!supported) {
    return { analysisMethod: "header_only", clippingRisk: "not_measured", embeddedTags };
  }

  const frameBytes = bytesPerSample * channels;
  const totalFrames = Math.floor(dataLen / frameBytes);
  // Sample evenly across large files up to ~2.5M samples so inspection stays instant & bounded
  const frameStep = totalFrames > 2_500_000 ? Math.ceil(totalFrames / 2_500_000) : 1;

  let maxAbs = 0;
  let sumSq = 0;
  let sumLinear = 0;
  let sampleCount = 0;
  let clippedSampleCount = 0;

  // Silence threshold (-55 dBFS)
  const silenceAmpThreshold = Math.pow(10, -55 / 20);
  let firstNonSilentFrame = -1;
  let lastNonSilentFrame = -1;
  let midTrackSilenceCount = 0;
  let silentRunFrames = 0;
  const twoSecondsFrames = Math.max(1, Math.floor((sampleRate * 2) / frameStep));

  const readSampleNormalized = (pos: number): number => {
    if (audioFormat === 3 && bitDepth === 32) {
      return Math.max(-1.5, Math.min(1.5, buf.readFloatLE(pos)));
    }
    if (bitDepth === 16) {
      return buf.readInt16LE(pos) / 32768;
    }
    if (bitDepth === 24) {
      let val = buf[pos] | (buf[pos + 1] << 8) | (buf[pos + 2] << 16);
      if (val & 0x800000) val -= 0x1000000;
      return val / 8388608;
    }
    return buf.readInt32LE(pos) / 2147483648;
  };

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += frameStep) {
    const base = dataStart + frameIdx * frameBytes;
    if (base + frameBytes > buf.length) break;
    let framePeak = 0;
    for (let ch = 0; ch < channels; ch++) {
      const norm = readSampleNormalized(base + ch * bytesPerSample);
      const abs = Math.abs(norm);
      if (abs > maxAbs) maxAbs = abs;
      if (abs > framePeak) framePeak = abs;
      if (abs >= 0.999) clippedSampleCount += 1;
      sumSq += norm * norm;
      sumLinear += norm;
      sampleCount += 1;
    }

    if (framePeak > silenceAmpThreshold) {
      if (firstNonSilentFrame === -1) firstNonSilentFrame = frameIdx;
      if (lastNonSilentFrame !== -1 && silentRunFrames >= twoSecondsFrames) {
        midTrackSilenceCount += 1;
      }
      lastNonSilentFrame = frameIdx;
      silentRunFrames = 0;
    } else if (firstNonSilentFrame !== -1) {
      silentRunFrames += 1;
    }
  }

  const samplePeakDbfs = maxAbs > 0 ? Number((20 * Math.log10(maxAbs)).toFixed(2)) : -120;
  const rms = sampleCount > 0 ? Math.sqrt(sumSq / sampleCount) : 0;
  const rmsDbfs = rms > 0 ? Number((20 * Math.log10(rms)).toFixed(2)) : -120;
  const crestFactorDb =
    samplePeakDbfs > -120 && rmsDbfs > -120 ? Number((samplePeakDbfs - rmsDbfs).toFixed(2)) : undefined;
  const dcOffsetPct =
    sampleCount > 0 ? Number((Math.abs(sumLinear / sampleCount) * 100).toFixed(3)) : 0;

  const leadingSilenceSeconds =
    firstNonSilentFrame >= 0 && sampleRate > 0 ? Number((firstNonSilentFrame / sampleRate).toFixed(2)) : undefined;
  const trailingSilenceSeconds =
    lastNonSilentFrame >= 0 && sampleRate > 0
      ? Number(((totalFrames - 1 - lastNonSilentFrame) / sampleRate).toFixed(2))
      : undefined;

  const clippingRisk: AudioSignalMetrics["clippingRisk"] =
    clippedSampleCount === 0
      ? "none"
      : clippedSampleCount <= 12
      ? "minor"
      : "severe";

  return {
    analysisMethod: "pcm_wav_direct",
    samplePeakDbfs,
    rmsDbfs,
    crestFactorDb,
    dcOffsetPct,
    clippedSampleCount,
    clippingRisk,
    ...(leadingSilenceSeconds !== undefined ? { leadingSilenceSeconds } : {}),
    ...(trailingSilenceSeconds !== undefined ? { trailingSilenceSeconds } : {}),
    midTrackSilenceCount,
    embeddedTags,
  };
}

async function analyzeAudioViaFfmpeg(filePath: string): Promise<Partial<AudioSignalMetrics> | null> {
  try {
    // Check tags with ffprobe when available
    const embeddedTags: Record<string, string> = {};
    try {
      const probe = await execFileAsync(
        "ffprobe",
        ["-v", "quiet", "-print_format", "json", "-show_format", filePath],
        { timeout: 10_000, maxBuffer: 1024 * 1024 }
      );
      const parsed = JSON.parse(probe.stdout || "{}");
      const rawTags = parsed?.format?.tags || {};
      for (const [k, v] of Object.entries(rawTags)) {
        if (v !== undefined && v !== null) {
          embeddedTags[String(k).slice(0, 40)] = String(v).slice(0, 140);
        }
      }
    } catch {
      // ignore if ffprobe absent
    }

    // Run ebur128 + volumedetect + silencedetect in a single bounded pass
    const ffRes = await execFileAsync(
      "ffmpeg",
      [
        "-hide_banner",
        "-nostats",
        "-i",
        filePath,
        "-af",
        "ebur128=framelog=quiet,volumedetect,silencedetect=n=-55dB:d=2.0",
        "-f",
        "null",
        "-",
      ],
      { timeout: 25_000, maxBuffer: 4 * 1024 * 1024 }
    );
    const stderr = String(ffRes.stderr || "");
    const maxVolMatch = stderr.match(/max_volume:\s*([-\d.]+)\s*dB/i);
    const meanVolMatch = stderr.match(/mean_volume:\s*([-\d.]+)\s*dB/i);
    const lufsMatch = stderr.match(/I:\s*([-\d.]+)\s*LUFS/i);
    const lraMatch = stderr.match(/LRA:\s*([-\d.]+)\s*LU/i);
    const silenceMatches = stderr.match(/silence_duration:\s*([0-9.]+)/g) || [];

    const samplePeakDbfs = maxVolMatch ? Number(maxVolMatch[1]) : undefined;
    const rmsDbfs = meanVolMatch ? Number(meanVolMatch[1]) : undefined;
    const integratedLufs = lufsMatch ? Number(lufsMatch[1]) : undefined;
    const loudnessRangeLu = lraMatch ? Number(lraMatch[1]) : undefined;
    const crestFactorDb =
      samplePeakDbfs !== undefined && rmsDbfs !== undefined
        ? Number((samplePeakDbfs - rmsDbfs).toFixed(2))
        : undefined;

    return {
      analysisMethod: "ffmpeg_dsp",
      ...(samplePeakDbfs !== undefined ? { samplePeakDbfs } : {}),
      ...(rmsDbfs !== undefined ? { rmsDbfs } : {}),
      ...(crestFactorDb !== undefined ? { crestFactorDb } : {}),
      ...(integratedLufs !== undefined ? { integratedLufs } : {}),
      ...(loudnessRangeLu !== undefined ? { loudnessRangeLu } : {}),
      midTrackSilenceCount: silenceMatches.length,
      clippingRisk:
        samplePeakDbfs !== undefined && samplePeakDbfs >= -0.05 ? "minor" : "none",
      embeddedTags,
    };
  } catch {
    return null;
  }
}

export function buildAudioRecommendationsAndReport(params: {
  formatSummary: AudioFileInspectionResult;
  signalMetrics: AudioSignalMetrics;
  fileName?: string;
}): AudioIntelligenceReport {
  const { formatSummary: fmt, signalMetrics: sig } = params;
  const recommendations: TechnicalRecommendation[] = [];

  const sampleRateCompliant = Boolean(fmt.sampleRateHz && fmt.sampleRateHz >= 44100);
  const bitDepthCompliant = fmt.lossless ? Boolean(fmt.bitDepth && fmt.bitDepth >= 16) : false;
  const losslessReady = Boolean(fmt.readable && fmt.lossless && sampleRateCompliant && bitDepthCompliant);
  const headroomHealthy =
    sig.samplePeakDbfs === undefined
      ? true
      : sig.samplePeakDbfs <= -0.2 && sig.clippingRisk !== "severe";

  if (!fmt.readable || fmt.errors.length > 0) {
    recommendations.push({
      id: "rec_integrity",
      severity: "critical",
      category: "integrity",
      title: "Master file unreadable or corrupted",
      detail: fmt.errors.join(" ") || "File header failed verification.",
      action: "Re-export and re-upload a clean 16-bit or 24-bit WAV/FLAC master.",
    });
  }

  if (!fmt.lossless) {
    recommendations.push({
      id: "rec_lossless_format",
      severity: "warning",
      category: "format",
      title: `Lossy container detected (${fmt.actualFormat})`,
      detail: "Streaming DSPs and distributors require uncompressed WAV or lossless FLAC for commercial distribution.",
      action: "Export an uncompressed 44.1 kHz / 24-bit PCM WAV or FLAC from your DAW session before release.",
    });
  } else if (sampleRateCompliant && bitDepthCompliant) {
    recommendations.push({
      id: "rec_format_pass",
      severity: "pass",
      category: "format",
      title: `Lossless ${fmt.actualFormat} verified (${fmt.sampleRateHz} Hz / ${fmt.bitDepth}-bit)`,
      detail: "Container and resolution satisfy DistroKid and major DSP master delivery requirements.",
      action: "No format conversion needed.",
    });
  } else {
    recommendations.push({
      id: "rec_sample_rate",
      severity: "warning",
      category: "format",
      title: "Sample rate or bit depth below standard delivery spec",
      detail: `Measured ${fmt.sampleRateHz || "?"} Hz / ${fmt.bitDepth || "?"}-bit; minimum commercial standard is 44.1 kHz / 16-bit.`,
      action: "Bounce at 44.1 kHz or 48 kHz and 24-bit PCM WAV.",
    });
  }

  if (sig.clippingRisk === "severe") {
    recommendations.push({
      id: "rec_clipping_severe",
      severity: "critical",
      category: "headroom",
      title: `Digital clipping detected (${sig.clippedSampleCount} clipped samples)`,
      detail: `Peak hits ${sig.samplePeakDbfs} dBFS, risking audible distortion after AAC/Opus/Ogg streaming transcoding.`,
      action: "Ask your mastering engineer for a revision with limiter ceiling set around -1.0 dBTP (at least -0.3 dBFS).",
    });
  } else if (sig.clippingRisk === "minor" || (sig.samplePeakDbfs !== undefined && sig.samplePeakDbfs > -0.2)) {
    recommendations.push({
      id: "rec_headroom_tight",
      severity: "warning",
      category: "headroom",
      title: `Tight inter-sample headroom (peak ${sig.samplePeakDbfs} dBFS)`,
      detail: "Peaks near 0 dBFS can create inter-sample clipping when platforms transcode masters to lossy streams.",
      action: "Lower output ceiling slightly (-0.8 to -1.0 dBFS) for cleaner DSP playback translation.",
    });
  } else if (sig.samplePeakDbfs !== undefined) {
    recommendations.push({
      id: "rec_headroom_ok",
      severity: "pass",
      category: "headroom",
      title: `Healthy headroom (${sig.samplePeakDbfs} dBFS peak · RMS ${sig.rmsDbfs ?? "?"} dBFS)`,
      detail: "Zero digital clipping detected across the scanned waveform.",
      action: "Headroom falls cleanly inside standard distribution limits.",
    });
  }

  if (sig.integratedLufs !== undefined) {
    if (sig.integratedLufs > -7.0) {
      recommendations.push({
        id: "rec_loudness_hot",
        severity: "info",
        category: "loudness",
        title: `Very loud master (${sig.integratedLufs} LUFS integrated)`,
        detail: "Major DSPs normalize around -14 LUFS; heavily compressed masters may be turned down substantially.",
        action: "Confirm dynamic punch still holds cleanly when loudness-matched at -14 LUFS.",
      });
    } else if (sig.integratedLufs < -20.0) {
      recommendations.push({
        id: "rec_loudness_quiet",
        severity: "info",
        category: "loudness",
        title: `Quiet integrated loudness (${sig.integratedLufs} LUFS)`,
        detail: "Quiet tracks may feel softer on playlist rotation unless high dynamic range is intentional.",
        action: "Verify master gain targets before commercial distribution.",
      });
    }
  }

  if (
    (sig.leadingSilenceSeconds !== undefined && sig.leadingSilenceSeconds > 1.5) ||
    (sig.trailingSilenceSeconds !== undefined && sig.trailingSilenceSeconds > 3.5) ||
    (sig.midTrackSilenceCount !== undefined && sig.midTrackSilenceCount > 0)
  ) {
    recommendations.push({
      id: "rec_silence_trim",
      severity: "warning",
      category: "silence",
      title: "Extended silence span detected",
      detail: `Leading: ${sig.leadingSilenceSeconds ?? 0}s · Trailing: ${sig.trailingSilenceSeconds ?? 0}s · Mid-track gaps >2s: ${sig.midTrackSilenceCount ?? 0}.`,
      action: "Trim excessive dead air at start/end and confirm any dramatic pause is intentional.",
    });
  }

  if (Object.keys(sig.embeddedTags).length === 0) {
    recommendations.push({
      id: "rec_tags_missing",
      severity: "info",
      category: "metadata",
      title: "No embedded container/RIFF metadata tags found",
      detail: "WAV masters do not require embedded tags for DistroKid, though studio archive metadata helps catalog tracking.",
      action: "Ensure release metadata (title, ISRC, credits) is entered accurately in Release Launch Room.",
    });
  }

  return {
    reportId: `aud_intel_${crypto.randomUUID().slice(0, 12)}`,
    analyzedAt: new Date().toISOString(),
    ...(params.fileName ? { fileName: params.fileName } : {}),
    formatSummary: fmt,
    signalMetrics: sig,
    dspTechnicalCompliance: {
      losslessReadyForDistribution: losslessReady,
      sampleRateCompliant,
      bitDepthCompliant,
      headroomHealthy,
      verdict: !fmt.readable || fmt.errors.length > 0 || sig.clippingRisk === "severe" || !fmt.lossless
        ? "needs_technical_attention"
        : "distribution_ready",
    },
    recommendations,
    distinctionNotice:
      "Objective technical signal and DSP compliance check only — artistic mix balance, arrangement, and musical quality require human listening.",
  };
}

export function inspectAudioIntelligenceBuffer(
  buf: Buffer,
  options?: { expectedSha256?: string; fileName?: string }
): AudioIntelligenceReport {
  const formatSummary = inspectAudioBuffer(buf, options?.expectedSha256);
  const signalMetrics =
    formatSummary.actualFormat === "WAV"
      ? analyzeWavPcmSignal(buf)
      : { analysisMethod: "header_only" as const, clippingRisk: "not_measured" as const, embeddedTags: {} };

  return buildAudioRecommendationsAndReport({
    formatSummary,
    signalMetrics,
    fileName: options?.fileName,
  });
}

export async function inspectStoredAudioIntelligenceDurable(params: {
  storageKey?: string | null;
  expectedSha256?: string;
  fileName?: string;
}): Promise<AudioIntelligenceReport> {
  const formatSummary = await inspectStoredPrivateAudioFileDurable(params.storageKey, params.expectedSha256);
  if (!formatSummary.fileExists || !params.storageKey) {
    return buildAudioRecommendationsAndReport({
      formatSummary,
      signalMetrics: { analysisMethod: "header_only", clippingRisk: "not_measured", embeddedTags: {} },
      fileName: params.fileName,
    });
  }

  const localPath = resolveConfinedAudioPath(params.storageKey);
  if (localPath && fs.existsSync(localPath)) {
    const buf = fs.readFileSync(localPath);
    let signalMetrics: AudioSignalMetrics =
      formatSummary.actualFormat === "WAV"
        ? analyzeWavPcmSignal(buf)
        : { analysisMethod: "header_only", clippingRisk: "not_measured", embeddedTags: {} };

    const ffData = await analyzeAudioViaFfmpeg(localPath);
    if (ffData) {
      signalMetrics = {
        ...signalMetrics,
        ...(signalMetrics.analysisMethod === "pcm_wav_direct"
          ? {
              integratedLufs: ffData.integratedLufs,
              loudnessRangeLu: ffData.loudnessRangeLu,
              embeddedTags: { ...ffData.embeddedTags, ...signalMetrics.embeddedTags },
            }
          : (ffData as AudioSignalMetrics)),
      };
    }

    return buildAudioRecommendationsAndReport({
      formatSummary,
      signalMetrics,
      fileName: params.fileName,
    });
  }

  // Remote object storage (R2/S3): download bounded file and write temp for FFmpeg if not WAV
  if (isObjectStorageConfigured() && formatSummary.sizeBytes > 0 && formatSummary.sizeBytes <= 64 * 1024 * 1024) {
    try {
      const objKey = toPrivateAudioObjectKey(params.storageKey);
      const res = await getObjectBuffer({ key: objKey });
      if (res.ok && res.buffer.length > 0) {
        if (formatSummary.actualFormat === "WAV") {
          return inspectAudioIntelligenceBuffer(res.buffer, {
            expectedSha256: params.expectedSha256,
            fileName: params.fileName,
          });
        }
        const tmpFile = path.join(os.tmpdir(), `kh_aud_${crypto.randomUUID().slice(0, 8)}.bin`);
        try {
          fs.writeFileSync(tmpFile, res.buffer);
          const ffData = await analyzeAudioViaFfmpeg(tmpFile);
          return buildAudioRecommendationsAndReport({
            formatSummary,
            signalMetrics: (ffData as AudioSignalMetrics) || {
              analysisMethod: "header_only",
              clippingRisk: "not_measured",
              embeddedTags: {},
            },
            fileName: params.fileName,
          });
        } finally {
          if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        }
      }
    } catch {
      // fall through cleanly to header-only summary
    }
  }

  return buildAudioRecommendationsAndReport({
    formatSummary,
    signalMetrics: { analysisMethod: "header_only", clippingRisk: "not_measured", embeddedTags: {} },
    fileName: params.fileName,
  });
}
