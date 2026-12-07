/**
 * Non-production temporary Sandbox Demo configuration.
 * Never activates in NODE_ENV=production.
 */

export function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.NODE_ENV || "").toLowerCase().trim() === "production";
}

export function isDevTempDemoEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isProductionEnv(env)) {
    return false;
  }
  if ((env.DISABLE_DEV_DEMO || "").toLowerCase().trim() === "true") {
    return false;
  }
  if ((env.STRICT_ALLOW_DEMO_MODE || "").toLowerCase().trim() === "true") {
    return (env.ALLOW_DEMO_MODE || "true").toLowerCase().trim() !== "false";
  }
  return true;
}

export function isAdminDemoEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return isDevTempDemoEnabled(env);
}

export function isDemoEmail(email: unknown): boolean {
  return typeof email === "string" && email.trim().toLowerCase().endsWith("@keedohub.demo");
}
