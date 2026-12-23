import crypto from "crypto";
import fs from "fs";
import { resolveConfinedAudioPath, toPrivateAudioObjectKey } from "./audioStorage";
import { getObjectBuffer, headObject, isObjectStorageConfigured } from "./objectStorageClient";

const MAX_REMOTE_FULL_INSPECT_BYTES = 64 * 1024 * 1024;
const REMOTE_HEADER_RANGE_BYTES = 65_536;

export type DetectedAudioFormat = "WAV" | "FLAC" | "MP3" | "M4A" | "AAC" | "UNKNOWN";

export interface AudioFileInspectionResult {
  readable: boolean;
  fileExists: boolean;
  sha256Matches?: boolean;
  sizeBytes: number;
  actualFormat: DetectedAudioFormat;
  lossless: boolean;
  codecDetail?: string;
  sampleRateHz?: number;
  bitDepth?: number;
  channels?: number;
  durationSeconds?: number;
  warnings: string[];
  errors: string[];
}

function asciiAt(buf: Buffer, offset: number, length: number): string {
  if (offset < 0 || offset + length > buf.length) return "";
  return buf.subarray(offset, offset + length).toString("ascii");
}

function inspectWavBuffer(buf: Buffer): Partial<AudioFileInspectionResult> {
  const warnings: string[] = [];
  const errors: string[] = [];
  if (buf.length < 36 || asciiAt(buf, 0, 4) !== "RIFF" || asciiAt(buf, 8, 4) !== "WAVE") {
    return {
      actualFormat: "UNKNOWN",
      lossless: false,
      errors: ["File does not contain a valid RIFF/WAVE header."],
      warnings,
    };
  }

  let offset = 12;
  let audioFormat: number | undefined;
  let channels: number | undefined;
  let sampleRateHz: number | undefined;
  let byteRate: number | undefined;
  let bitDepth: number | undefined;
  let dataSize: number | undefined;

  while (offset + 8 <= buf.length) {
    const chunkId = asciiAt(buf, offset, 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === "fmt " && bodyStart + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(bodyStart);
      channels = buf.readUInt16LE(bodyStart + 2);
      sampleRateHz = buf.readUInt32LE(bodyStart + 4);
      byteRate = buf.readUInt32LE(bodyStart + 8);
      bitDepth = buf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === "data") {
      dataSize = Math.min(chunkSize, Math.max(0, buf.length - bodyStart));
    }

    // RIFF chunks are word-aligned (padded to even byte boundary)
    const paddedSize = chunkSize + (chunkSize % 2);
    const nextOffset = bodyStart + paddedSize;
    if (nextOffset <= offset || nextOffset > buf.length + 1) break;
    offset = nextOffset;
  }

  if (!sampleRateHz || !channels || !bitDepth) {
    errors.push("WAV header is missing a readable 'fmt ' audio format chunk.");
  }

  let durationSeconds: number | undefined;
  if (dataSize !== undefined && byteRate && byteRate > 0) {
    durationSeconds = Number((dataSize / byteRate).toFixed(2));
  } else if (dataSize !== undefined && sampleRateHz && channels && bitDepth) {
    const computedByteRate = sampleRateHz * channels * (bitDepth / 8);
    if (computedByteRate > 0) {
      durationSeconds = Number((dataSize / computedByteRate).toFixed(2));
    }
  }

  // audioFormat 1 = integer PCM; 3 = IEEE float; 65534 = WAVE_FORMAT_EXTENSIBLE
  const isPcmLike = audioFormat === 1 || audioFormat === 65534;
  if (audioFormat === 3) {
    warnings.push("WAV uses 32-bit IEEE float encoding; most distributors require 16-bit or 24-bit integer PCM WAV.");
  } else if (audioFormat !== undefined && !isPcmLike) {
    errors.push(`WAV container uses unsupported internal format code (${audioFormat}) instead of uncompressed PCM.`);
  }

  const codecDetail =
    audioFormat === 1
      ? "PCM WAV"
      : audioFormat === 3
      ? "IEEE Float WAV"
      : audioFormat === 65534
      ? "PCM WAV (Extensible)"
      : "WAV";

  return {
    actualFormat: "WAV",
    lossless: isPcmLike || audioFormat === 3,
    codecDetail,
    sampleRateHz,
    bitDepth,
    channels,
    durationSeconds,
    warnings,
    errors,
  };
}

function inspectFlacBuffer(buf: Buffer): Partial<AudioFileInspectionResult> {
  const warnings: string[] = [];
  const errors: string[] = [];
  if (buf.length < 42 || asciiAt(buf, 0, 4) !== "fLaC") {
    return {
      actualFormat: "UNKNOWN",
      lossless: false,
      errors: ["File does not contain a valid fLaC signature and STREAMINFO block."],
      warnings,
    };
  }

  // First metadata block at offset 4: 1-byte header (bit7=last, bits0..6=type 0 STREAMINFO), 3-byte big-endian length
  const blockType = buf[4] & 0x7f;
  if (blockType !== 0) {
    return {
      actualFormat: "FLAC",
      lossless: true,
      codecDetail: "FLAC",
      errors: ["FLAC file is missing mandatory STREAMINFO metadata block at start of stream."],
      warnings,
    };
  }

  // STREAMINFO starts at offset 8 (34 bytes total):
  // bytes 10..17 inside STREAMINFO (file offsets 18..25) pack:
  // sampleRate (20 bits) | channels-1 (3 bits) | bitsPerSample-1 (5 bits) | totalSamples (36 bits)
  const s = 8;
  const srHigh = (buf[s + 10] << 12) | (buf[s + 11] << 4) | ((buf[s + 12] & 0xf0) >> 4);
  const channels = ((buf[s + 12] & 0x0e) >> 1) + 1;
  const bpsMinus1 = ((buf[s + 12] & 0x01) << 4) | ((buf[s + 13] & 0xf0) >> 4);
  const bitDepth = bpsMinus1 + 1;
  const totalSamplesHigh = buf[s + 13] & 0x0f;
  const totalSamplesLow = buf.readUInt32BE(s + 14);
  const totalSamples = totalSamplesHigh * 2 ** 32 + totalSamplesLow;

  const durationSeconds =
    srHigh > 0 && totalSamples > 0 ? Number((totalSamples / srHigh).toFixed(2)) : undefined;

  if (!srHigh || channels < 1 || bitDepth < 4) {
    errors.push("Unable to read valid sample rate or bit depth from FLAC STREAMINFO.");
  }

  return {
    actualFormat: "FLAC",
    lossless: true,
    codecDetail: "FLAC Lossless",
    sampleRateHz: srHigh || undefined,
    bitDepth: bitDepth || undefined,
    channels: channels || undefined,
    durationSeconds,
    warnings,
    errors,
  };
}

const MPEG1_SAMPLE_RATES = [44100, 48000, 32000];
const MPEG2_SAMPLE_RATES = [22050, 24000, 16000];
const MPEG25_SAMPLE_RATES = [11025, 12000, 8000];

function inspectMp3Buffer(buf: Buffer): Partial<AudioFileInspectionResult> {
  const warnings: string[] = [
    "MP3 is a lossy compressed format suitable for workspace listening, not for commercial DSP distribution (WAV or FLAC required).",
  ];
  let offset = 0;
  if (asciiAt(buf, 0, 3) === "ID3" && buf.length >= 10) {
    // ID3v2 synchsafe size
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    offset = 10 + tagSize;
  }

  let sampleRateHz: number | undefined;
  let channels: number | undefined;
  const scanLimit = Math.min(buf.length - 4, offset + 16384);
  for (let i = Math.max(0, offset); i <= scanLimit; i++) {
    const b0 = buf[i];
    const b1 = buf[i + 1];
    const b2 = buf[i + 2];
    const b3 = buf[i + 3];
    if (b0 === 0xff && (b1 & 0xe0) === 0xe0) {
      const versionBits = (b1 >> 3) & 0x03;
      const layerBits = (b1 >> 1) & 0x03;
      const srIdx = (b2 >> 2) & 0x03;
      const chMode = (b3 >> 6) & 0x03;
      if (versionBits !== 0x01 && layerBits !== 0x00 && srIdx !== 0x03) {
        if (versionBits === 0x03) sampleRateHz = MPEG1_SAMPLE_RATES[srIdx];
        else if (versionBits === 0x02) sampleRateHz = MPEG2_SAMPLE_RATES[srIdx];
        else sampleRateHz = MPEG25_SAMPLE_RATES[srIdx];
        channels = chMode === 0x03 ? 1 : 2;
        break;
      }
    }
  }

  return {
    actualFormat: "MP3",
    lossless: false,
    codecDetail: "MPEG Layer III (Lossy MP3)",
    sampleRateHz,
    channels,
    warnings,
    errors: [],
  };
}

export function inspectAudioBuffer(
  buf: Buffer,
  expectedSha256?: string
): AudioFileInspectionResult {
  if (!Buffer.isBuffer(buf) || buf.length < 16) {
    return {
      readable: false,
      fileExists: Buffer.isBuffer(buf),
      sizeBytes: Buffer.isBuffer(buf) ? buf.length : 0,
      actualFormat: "UNKNOWN",
      lossless: false,
      warnings: [],
      errors: ["Audio file is empty or too short to inspect header bytes."],
    };
  }

  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const sha256Matches = expectedSha256 ? sha256 === expectedSha256 : undefined;
  const integrityWarnings: string[] = [];
  const integrityErrors: string[] = [];
  if (sha256Matches === false) {
    integrityErrors.push("Stored audio checksum does not match original upload SHA-256 fingerprint.");
  }

  // Detect strictly from actual magic bytes regardless of filename
  let parsed: Partial<AudioFileInspectionResult>;
  if (asciiAt(buf, 0, 4) === "RIFF" && asciiAt(buf, 8, 4) === "WAVE") {
    parsed = inspectWavBuffer(buf);
  } else if (asciiAt(buf, 0, 4) === "fLaC") {
    parsed = inspectFlacBuffer(buf);
  } else if (asciiAt(buf, 4, 4) === "ftyp") {
    parsed = {
      actualFormat: "M4A",
      lossless: false,
      codecDetail: "ISO-BMFF / M4A Container",
      warnings: [
        "M4A/MP4 audio containers must be exported as uncompressed WAV or FLAC before distributor submission.",
      ],
      errors: [],
    };
  } else if (
    asciiAt(buf, 0, 3) === "ID3" ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && ((buf[1] >> 1) & 0x03) !== 0x00)
  ) {
    parsed = inspectMp3Buffer(buf);
  } else if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) {
    parsed = {
      actualFormat: "AAC",
      lossless: false,
      codecDetail: "ADTS AAC (Lossy)",
      warnings: [
        "AAC is a lossy delivery format; upload a 16-bit or 24-bit WAV/FLAC master before distributing.",
      ],
      errors: [],
    };
  } else {
    parsed = {
      actualFormat: "UNKNOWN",
      lossless: false,
      warnings: [],
      errors: ["Unrecognized or corrupted audio header bytes; file does not match WAV, FLAC, MP3, M4A, or AAC."],
    };
  }

  const combinedErrors = [...integrityErrors, ...(parsed.errors || [])];
  const combinedWarnings = [...integrityWarnings, ...(parsed.warnings || [])];

  return {
    readable: combinedErrors.length === 0 && parsed.actualFormat !== "UNKNOWN",
    fileExists: true,
    sha256Matches,
    sizeBytes: buf.length,
    actualFormat: parsed.actualFormat || "UNKNOWN",
    lossless: Boolean(parsed.lossless),
    codecDetail: parsed.codecDetail,
    sampleRateHz: parsed.sampleRateHz,
    bitDepth: parsed.bitDepth,
    channels: parsed.channels,
    durationSeconds: parsed.durationSeconds,
    warnings: combinedWarnings,
    errors: combinedErrors,
  };
}

export function inspectStoredPrivateAudioFile(
  storageKey?: string | null,
  expectedSha256?: string
): AudioFileInspectionResult {
  const fullPath = resolveConfinedAudioPath(storageKey);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return {
      readable: false,
      fileExists: false,
      sizeBytes: 0,
      actualFormat: "UNKNOWN",
      lossless: false,
      warnings: [],
      errors: ["Master audio file is missing from private workspace storage."],
    };
  }

  try {
    const buf = fs.readFileSync(fullPath);
    return inspectAudioBuffer(buf, expectedSha256);
  } catch (err: any) {
    return {
      readable: false,
      fileExists: true,
      sizeBytes: 0,
      actualFormat: "UNKNOWN",
      lossless: false,
      warnings: [],
      errors: [err?.message || "Unable to read stored master audio file."],
    };
  }
}

/**
 * Inspects a private master audio file from Cloudflare R2 / S3-compatible storage
 * (or local POSIX disk in dev/test) without requiring a permanent local file copy.
 * - Up to 64 MB: downloads and runs full inspection + SHA-256 verification.
 * - Over 64 MB: performs HEAD + 64 KB Range header read to validate format, sample rate,
 *   bit depth, and channels while honestly skipping full-file checksum verification.
 */
export async function inspectStoredPrivateAudioFileDurable(
  storageKey?: string | null,
  expectedSha256?: string
): Promise<AudioFileInspectionResult> {
  if (!storageKey || typeof storageKey !== "string") {
    return {
      readable: false,
      fileExists: false,
      sizeBytes: 0,
      actualFormat: "UNKNOWN",
      lossless: false,
      warnings: [],
      errors: ["Master audio file is missing from private workspace storage."],
    };
  }

  if (isObjectStorageConfigured()) {
    let objectKey: string;
    try {
      objectKey = toPrivateAudioObjectKey(storageKey);
    } catch {
      return {
        readable: false,
        fileExists: false,
        sizeBytes: 0,
        actualFormat: "UNKNOWN",
        lossless: false,
        warnings: [],
        errors: ["Master audio storage reference is invalid."],
      };
    }

    try {
      const head = await headObject({ key: objectKey });
      if (head.ok && head.exists) {
        const sizeBytes = head.sizeBytes ?? 0;
        if (sizeBytes > MAX_REMOTE_FULL_INSPECT_BYTES) {
          const headerRes = await getObjectBuffer({
            key: objectKey,
            range: `bytes=0-${REMOTE_HEADER_RANGE_BYTES - 1}`,
          });
          if (!headerRes.ok || headerRes.buffer.length === 0) {
            return {
              readable: false,
              fileExists: true,
              sizeBytes,
              actualFormat: "UNKNOWN",
              lossless: false,
              warnings: [],
              errors: ["Unable to read master audio header range from object storage."],
            };
          }
          const inspected = inspectAudioBuffer(headerRes.buffer);
          inspected.sizeBytes = sizeBytes;
          inspected.sha256Matches = undefined;
          inspected.warnings = [
            ...inspected.warnings,
            ...(expectedSha256
              ? ["Full-file SHA-256 verification skipped for remote master exceeding 64 MB; header format metadata was verified."]
              : []),
          ];
          return inspected;
        }

        const fullRes = await getObjectBuffer({ key: objectKey });
        if (!fullRes.ok || fullRes.buffer.length === 0) {
          return {
            readable: false,
            fileExists: true,
            sizeBytes,
            actualFormat: "UNKNOWN",
            lossless: false,
            warnings: [],
            errors: [`Unable to download master audio from object storage (HTTP ${fullRes.status}).`],
          };
        }
        return inspectAudioBuffer(fullRes.buffer, expectedSha256);
      }
      if (!head.ok && head.status !== 404) {
        return {
          readable: false,
          fileExists: false,
          sizeBytes: 0,
          actualFormat: "UNKNOWN",
          lossless: false,
          warnings: [],
          errors: [`Object storage HEAD check failed (HTTP ${head.status}).`],
        };
      }
    } catch (err: any) {
      return {
        readable: false,
        fileExists: false,
        sizeBytes: 0,
        actualFormat: "UNKNOWN",
        lossless: false,
        warnings: [],
        errors: [err?.message || "Unable to inspect master audio from object storage."],
      };
    }
  }

  return inspectStoredPrivateAudioFile(storageKey, expectedSha256);
}
