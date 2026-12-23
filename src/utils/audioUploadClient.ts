import type { Asset, Release } from "../types";

export const ALLOWED_AUDIO_EXTENSIONS = [".mp3", ".wav", ".flac", ".m4a", ".aac"] as const;
export const MAX_SINGLE_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024;
/**
 * Vercel serverless functions enforce a hard 4.5 MB request body cap.
 * Any binary audio file above 4 MB routes through direct-to-R2 presigned PUT + /audio/complete.
 */
export const DIRECT_AUDIO_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;
/**
 * Base64 JSON encoding adds ~34% overhead alongside cover artwork + release metadata.
 * Release creation payloads exceeding 3.25 MB route audio tracks through direct-to-R2 uploads.
 */
export const CREATE_RELEASE_DIRECT_JSON_THRESHOLD_BYTES = Math.floor(3.25 * 1024 * 1024);

export type AudioUploadStage =
  | "validating"
  | "presigning"
  | "uploading"
  | "completing"
  | "completed"
  | "failed";

export interface AudioPresignRequest {
  fileName: string;
  contentType?: string;
  fileSizeBytes: number;
  trackId?: string;
  trackTitle?: string;
  trackNumber?: number;
  mode?: "master" | "track";
}

export interface AudioPresignResponse {
  uploadId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
  maxBytes: number;
  canonicalMime: string;
}

export interface AudioCompleteResponse {
  asset: Asset;
  release: Release;
  track?: NonNullable<Release["tracks"]>[number];
  supersededAssetId?: string;
  verifiedSizeBytes?: number;
  sha256Computed?: boolean;
  storageCleanupPending?: boolean;
}

export interface DirectAudioUploadError extends Error {
  code?: string;
  status?: number;
  retryable?: boolean;
}

export function createUploadError(
  message: string,
  opts: { code?: string; status?: number; retryable?: boolean } = {}
): DirectAudioUploadError {
  const err = new Error(message) as DirectAudioUploadError;
  if (opts.code) err.code = opts.code;
  if (typeof opts.status === "number") err.status = opts.status;
  if (typeof opts.retryable === "boolean") err.retryable = opts.retryable;
  return err;
}

export function validateAudioFileForUpload(
  file: Pick<File, "name" | "size" | "type">,
  maxBytes: number = MAX_SINGLE_AUDIO_UPLOAD_BYTES
): string | null {
  const name = String(file?.name || "").trim();
  const lower = name.toLowerCase();
  if (!name || !ALLOWED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return "Unsupported format. Please upload .mp3, .wav, .flac, .m4a, or .aac audio.";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "Selected audio file is empty.";
  }
  if (file.size > maxBytes) {
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return `"${name}" exceeds the ${limitMb} MB single-file upload limit.`;
  }
  return null;
}

export function shouldUseDirectR2AudioUpload(
  fileSizeBytes: number,
  thresholdBytes: number = DIRECT_AUDIO_UPLOAD_THRESHOLD_BYTES
): boolean {
  return Number.isFinite(fileSizeBytes) && fileSizeBytes > thresholdBytes;
}

export function shouldUseDirectR2ForCreateRelease(params: {
  audioFiles: Array<Pick<File, "size">>;
  coverSizeBytes?: number;
  binaryThresholdBytes?: number;
  jsonThresholdBytes?: number;
}): boolean {
  const binaryThreshold = params.binaryThresholdBytes ?? DIRECT_AUDIO_UPLOAD_THRESHOLD_BYTES;
  const jsonThreshold = params.jsonThresholdBytes ?? CREATE_RELEASE_DIRECT_JSON_THRESHOLD_BYTES;
  if (params.audioFiles.some((f) => f.size > binaryThreshold)) {
    return true;
  }
  const totalAudioBytes = params.audioFiles.reduce((sum, f) => sum + Math.max(0, Number(f.size || 0)), 0);
  const coverBytes = Math.max(0, Number(params.coverSizeBytes || 0));
  // Base64 expands payloads by 4/3 plus JSON envelope overhead
  const estimatedJsonBytes = Math.ceil((totalAudioBytes + coverBytes) * 1.38) + 16 * 1024;
  return estimatedJsonBytes > jsonThreshold;
}

export function isPresignExpired(expiresAt: string, safetyBufferMs: number = 1500): boolean {
  const ts = Date.parse(expiresAt);
  if (!Number.isFinite(ts)) return false;
  return Date.now() >= ts - safetyBufferMs;
}

export function parseR2PutFailure(status: number, responseText?: string): DirectAudioUploadError {
  const body = String(responseText || "");
  const expiredMatch = /ExpiredToken|Request has expired|expired/i.test(body);
  if (status === 403 && expiredMatch) {
    return createUploadError("Upload link expired before transfer completed. Please retry your upload.", {
      code: "UPLOAD_EXPIRED",
      status: 410,
      retryable: true,
    });
  }
  if (status === 403) {
    return createUploadError("Direct storage upload was rejected or expired. Please retry your upload.", {
      code: "R2_UPLOAD_FORBIDDEN",
      status,
      retryable: true,
    });
  }
  if (status === 413) {
    return createUploadError("Audio file exceeds storage upload size limit.", {
      code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
      status,
      retryable: false,
    });
  }
  return createUploadError(`Direct storage upload failed (HTTP ${status || "network"}).`, {
    code: "R2_UPLOAD_FAILED",
    status,
    retryable: status >= 500 || status === 0 || status === 408 || status === 429,
  });
}

export function uploadBinaryViaXhrPut(params: {
  url: string;
  headers: Record<string, string>;
  file: Blob;
  expiresAt?: string;
  onProgress?: (percent: number) => void;
  timeoutMs?: number;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (params.expiresAt && isPresignExpired(params.expiresAt)) {
      reject(
        createUploadError("Upload link expired before upload began. Please retry.", {
          code: "UPLOAD_EXPIRED",
          status: 410,
          retryable: true,
        })
      );
      return;
    }

    if (typeof XMLHttpRequest === "undefined") {
      reject(
        createUploadError("XMLHttpRequest is unavailable for direct binary upload.", {
          code: "XHR_UNAVAILABLE",
          retryable: false,
        })
      );
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", params.url, true);
    xhr.timeout = params.timeoutMs ?? 15 * 60 * 1000;

    // Attach ONLY the backend-signed headers (never KeedoHub Bearer auth tokens)
    for (const [headerName, headerValue] of Object.entries(params.headers || {})) {
      if (!headerName || headerName.toLowerCase() === "host" || headerName.toLowerCase() === "authorization") {
        continue;
      }
      xhr.setRequestHeader(headerName, headerValue);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0 && params.onProgress) {
        const pct = Math.max(0, Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress?.(100);
        resolve();
        return;
      }
      reject(parseR2PutFailure(xhr.status, xhr.responseText));
    };

    xhr.onerror = () => {
      reject(
        createUploadError("Network error while uploading audio directly to storage. Check your connection and retry.", {
          code: "R2_NETWORK_ERROR",
          status: 0,
          retryable: true,
        })
      );
    };

    xhr.onabort = () => {
      reject(
        createUploadError("Audio upload was interrupted before completing.", {
          code: "R2_UPLOAD_ABORTED",
          status: 0,
          retryable: true,
        })
      );
    };

    xhr.ontimeout = () => {
      reject(
        createUploadError("Direct storage upload timed out. Please retry.", {
          code: "R2_UPLOAD_TIMEOUT",
          status: 408,
          retryable: true,
        })
      );
    };

    xhr.send(params.file);
  });
}

// Tracks in-flight / completed /audio/complete calls by uploadId to avoid duplicate completions for the same intent.
const completionByUploadId = new Map<string, Promise<AudioCompleteResponse>>();

export function resetDirectUploadCompletionCache() {
  completionByUploadId.clear();
}

export async function runDirectR2AudioUpload(params: {
  workspaceId: string;
  releaseId: string;
  file: File;
  trackId?: string;
  trackTitle?: string;
  trackNumber?: number;
  mode?: "master" | "track";
  finalizeReleaseCreation?: boolean;
  onProgress?: (percent: number) => void;
  onStageChange?: (stage: AudioUploadStage) => void;
  presign: (
    workspaceId: string,
    releaseId: string,
    payload: AudioPresignRequest
  ) => Promise<AudioPresignResponse>;
  complete: (
    workspaceId: string,
    releaseId: string,
    payload: { uploadId: string; finalizeReleaseCreation?: boolean }
  ) => Promise<AudioCompleteResponse>;
  putBinary?: typeof uploadBinaryViaXhrPut;
}): Promise<AudioCompleteResponse> {
  params.onStageChange?.("validating");
  const validationErr = validateAudioFileForUpload(params.file);
  if (validationErr) {
    params.onStageChange?.("failed");
    throw createUploadError(validationErr, { code: "INVALID_AUDIO_FILE", status: 400, retryable: false });
  }

  params.onStageChange?.("presigning");
  params.onProgress?.(5);

  const presignRes = await params.presign(params.workspaceId, params.releaseId, {
    fileName: params.file.name,
    contentType: params.file.type || undefined,
    fileSizeBytes: params.file.size,
    ...(params.trackId ? { trackId: params.trackId } : {}),
    ...(params.trackTitle ? { trackTitle: params.trackTitle } : {}),
    ...(params.trackNumber ? { trackNumber: params.trackNumber } : {}),
    ...(params.mode ? { mode: params.mode } : {}),
  });

  if (!presignRes?.uploadId || !presignRes?.uploadUrl) {
    params.onStageChange?.("failed");
    throw createUploadError("Server returned an incomplete direct upload authorization.", {
      code: "INVALID_PRESIGN_RESPONSE",
      status: 502,
      retryable: true,
    });
  }

  if (typeof presignRes.maxBytes === "number" && presignRes.maxBytes > 0 && params.file.size > presignRes.maxBytes) {
    params.onStageChange?.("failed");
    const maxMb = Math.round((presignRes.maxBytes / (1024 * 1024)) * 10) / 10;
    throw createUploadError(`"${params.file.name}" exceeds the ${maxMb} MB workspace upload limit.`, {
      code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
      status: 413,
      retryable: false,
    });
  }

  if (isPresignExpired(presignRes.expiresAt)) {
    params.onStageChange?.("failed");
    throw createUploadError("Upload authorization expired before upload could start. Please retry.", {
      code: "UPLOAD_EXPIRED",
      status: 410,
      retryable: true,
    });
  }

  params.onStageChange?.("uploading");
  const uploader = params.putBinary || uploadBinaryViaXhrPut;
  const uploadHeaders: Record<string, string> = {
    ...(presignRes.headers || {}),
  };
  if (!Object.keys(uploadHeaders).some((k) => k.toLowerCase() === "content-type") && presignRes.canonicalMime) {
    uploadHeaders["Content-Type"] = presignRes.canonicalMime;
  }

  try {
    await uploader({
      url: presignRes.uploadUrl,
      headers: uploadHeaders,
      file: params.file,
      expiresAt: presignRes.expiresAt,
      onProgress: (rawPct) => {
        // Reserve 90%..100% strictly for /audio/complete verification & DB persistence
        const mapped = Math.max(8, Math.min(90, Math.round(8 + (rawPct / 100) * 82)));
        params.onProgress?.(mapped);
      },
    });
  } catch (err) {
    params.onStageChange?.("failed");
    throw err;
  }

  params.onStageChange?.("completing");
  params.onProgress?.(94);

  const existingCompletion = completionByUploadId.get(presignRes.uploadId);
  const completionPromise =
    existingCompletion ||
    params.complete(params.workspaceId, params.releaseId, {
      uploadId: presignRes.uploadId,
      ...(params.finalizeReleaseCreation ? { finalizeReleaseCreation: true } : {}),
    });

  if (!existingCompletion) {
    completionByUploadId.set(presignRes.uploadId, completionPromise);
  }

  try {
    const completed = await completionPromise;
    params.onStageChange?.("completed");
    params.onProgress?.(100);
    return completed;
  } catch (err) {
    // Allow retries on a new uploadId; drop cached promise if /complete failed so nothing stale lingers
    completionByUploadId.delete(presignRes.uploadId);
    params.onStageChange?.("failed");
    throw err;
  }
}
