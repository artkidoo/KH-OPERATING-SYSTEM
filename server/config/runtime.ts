import os from "node:os";
import path from "node:path";

/**
 * Returns true when executing inside a serverless runtime (e.g., Vercel Functions
 * or AWS Lambda) where background timers, long-lived listeners, and writes under
 * process.cwd() are unsupported.
 */
export function isServerlessRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = (env.SERVERLESS || "").toLowerCase().trim();
  if (flag === "true" || flag === "1") return true;
  if (env.VERCEL || env.VERCEL_ENV || env.VERCEL_URL) return true;
  if (env.AWS_LAMBDA_FUNCTION_NAME || env.LAMBDA_TASK_ROOT) return true;
  return false;
}

/**
 * Resolves a writable local scratch/cache directory for media or fallback files.
 * - Uses explicit env override if supplied.
 * - Uses os.tmpdir()/keedohub/<subDir> in serverless runtimes where process.cwd() is read-only.
 * - Preserves ./storage/<subDir> for local development and standalone deployments.
 */
export function resolveWritableStorageDir(
  envVarName: string,
  defaultRelativeSegments: string[],
  env: NodeJS.ProcessEnv = process.env
): string {
  const custom = (env[envVarName] || "").trim();
  if (custom) {
    return path.resolve(custom);
  }
  if (isServerlessRuntime(env)) {
    return path.join(os.tmpdir(), "keedohub", ...defaultRelativeSegments);
  }
  return path.resolve(process.cwd(), ...defaultRelativeSegments);
}
