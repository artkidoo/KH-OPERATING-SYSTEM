/**
 * KeedoHub Transactional Email Templates
 *
 * Brand system:
 * - Obsidian foundation (#09090B / #111114)
 * - Signal Red (#FF1E1E) restrained accent
 * - Mobile-responsive single-column table layout
 * - Plain-text alternatives for every HTML message
 * - Strict HTML escaping on all dynamic fields and URL scheme validation
 *
 * Note: Never invent postal addresses, phone numbers, registration numbers,
 * or unverified sender domains in email copy.
 */

export interface RenderedEmailContent {
  subject: string;
  text: string;
  html: string;
}

export interface EmailTestBannerOptions {
  originalRecipient: string;
  deliveredTo: string;
}

/**
 * Escapes all HTML-sensitive characters to prevent markup injection.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Strips CR/LF characters from email headers/subjects to prevent header injection.
 */
export function sanitizeSubjectLine(value: string): string {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 180);
}

/**
 * Permits only absolute http/https URLs in email CTA buttons.
 */
export function sanitizeEmailUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function formatMessageParagraphsHtml(message: string): string {
  const blocks = String(message ?? "")
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) return "";
  return blocks
    .map(
      (block) =>
        `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.65;color:#D4D4D8;">${escapeHtml(block).replace(/\n/g, "<br />")}</p>`
    )
    .join("");
}

function renderDetailRowsHtml(rows: Array<{ label: string; value: string }>): string {
  const valid = rows.filter((r) => r.label && r.value);
  if (valid.length === 0) return "";
  const trs = valid
    .map(
      (r, idx) => `
      <tr>
        <td style="padding:10px 14px;font-size:12px;color:#71717A;text-transform:uppercase;letter-spacing:0.06em;border-bottom:${
          idx === valid.length - 1 ? "0" : "1px solid #27272A"
        };white-space:nowrap;vertical-align:top;">${escapeHtml(r.label)}</td>
        <td style="padding:10px 14px;font-size:13px;color:#F4F4F5;font-weight:600;text-align:right;border-bottom:${
          idx === valid.length - 1 ? "0" : "1px solid #27272A"
        };word-break:break-word;vertical-align:top;">${escapeHtml(r.value)}</td>
      </tr>`
    )
    .join("");
  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0 20px 0;background-color:#09090B;border:1px solid #27272A;border-radius:10px;border-collapse:separate;">
      ${trs}
    </table>`;
}

function renderShell(params: {
  preheader: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
  footnote?: string;
  testBanner?: EmailTestBannerOptions;
}): string {
  const safeUrl = sanitizeEmailUrl(params.ctaUrl);
  const safeCtaLabel = params.ctaLabel ? escapeHtml(params.ctaLabel) : "";

  const testBannerHtml = params.testBanner
    ? `
      <tr>
        <td style="padding:14px 28px;background-color:#1F1212;border-bottom:1px solid #7F1D1D;">
          <p style="margin:0;font-size:11px;line-height:1.5;color:#FCA5A5;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
            Test Mode Redirect — Not Sent To Live Recipient
          </p>
          <p style="margin:4px 0 0 0;font-size:12px;line-height:1.5;color:#FECACA;">
            Intended recipient: <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#FFFFFF;">${escapeHtml(
              params.testBanner.originalRecipient
            )}</span><br />
            Delivered to test inbox: <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#FFFFFF;">${escapeHtml(
              params.testBanner.deliveredTo
            )}</span>
          </p>
        </td>
      </tr>`
    : "";

  const ctaHtml =
    safeUrl && safeCtaLabel
      ? `
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 18px 0;">
          <tr>
            <td align="center" style="border-radius:8px;background-color:#FF1E1E;">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;font-weight:700;letter-spacing:0.02em;color:#FFFFFF;text-decoration:none;border-radius:8px;">
                ${safeCtaLabel}
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 8px 0;font-size:11px;line-height:1.5;color:#71717A;word-break:break-all;">
          Or paste this link into your browser:<br />
          <a href="${escapeHtml(safeUrl)}" style="color:#A1A1AA;text-decoration:underline;">${escapeHtml(safeUrl)}</a>
        </p>`
      : "";

  const footnoteHtml = params.footnote
    ? `<p style="margin:18px 0 0 0;padding-top:16px;border-top:1px solid #27272A;font-size:12px;line-height:1.55;color:#71717A;">${escapeHtml(
        params.footnote
      )}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="dark" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#09090B;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#111114;border:1px solid #27272A;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="height:3px;background-color:#FF1E1E;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          ${testBannerHtml}
          <tr>
            <td style="padding:24px 28px 18px 28px;border-bottom:1px solid #1F1F23;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:99px;background-color:#FF1E1E;margin-right:8px;vertical-align:middle;"></span>
                    <span style="font-size:13px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#FFFFFF;vertical-align:middle;">KEEDOHUB</span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#71717A;">${escapeHtml(
                      params.eyebrow
                    )}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 14px 0;font-size:21px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:#FAFAFA;">
                ${escapeHtml(params.heading)}
              </h1>
              ${params.bodyHtml}
              ${ctaHtml}
              ${footnoteHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0D0D10;border-top:1px solid #1F1F23;">
              <p style="margin:0;font-size:11px;line-height:1.5;color:#71717A;">
                KeedoHub — Artist Career Operating Platform. This is a transactional notification regarding your KeedoHub account or workspace activity.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function applyTestModeBanner(
  rendered: RenderedEmailContent,
  banner: EmailTestBannerOptions
): RenderedEmailContent {
  const safeSubject = sanitizeSubjectLine(`[TEST MODE] ${rendered.subject}`);
  const textHeader = [
    "================================================================",
    "TEST MODE REDIRECT — NOT SENT TO LIVE RECIPIENT",
    `Intended recipient: ${banner.originalRecipient}`,
    `Delivered to test inbox: ${banner.deliveredTo}`,
    "================================================================",
    "",
  ].join("\n");

  const bannerBlock = `
          <tr>
            <td style="padding:14px 28px;background-color:#1F1212;border-bottom:1px solid #7F1D1D;">
              <p style="margin:0;font-size:11px;line-height:1.5;color:#FCA5A5;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                Test Mode Redirect — Not Sent To Live Recipient
              </p>
              <p style="margin:4px 0 0 0;font-size:12px;line-height:1.5;color:#FECACA;">
                Intended recipient: <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#FFFFFF;">${escapeHtml(
                  banner.originalRecipient
                )}</span><br />
                Delivered to test inbox: <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#FFFFFF;">${escapeHtml(
                  banner.deliveredTo
                )}</span>
              </p>
            </td>
          </tr>`;

  const updatedHtml = rendered.html.includes('height:3px;background-color:#FF1E1E;')
    ? rendered.html.replace(
        /(<td style="height:3px;background-color:#FF1E1E;[^"]*">&nbsp;<\/td>\s*<\/tr>)/i,
        `$1${bannerBlock}`
      )
    : rendered.html;

  return {
    subject: safeSubject,
    text: `${textHeader}${rendered.text}`,
    html: updatedHtml,
  };
}

export function buildVerificationEmail(params: {
  recipientName?: string;
  verifyUrl: string;
  expiresHours?: number;
}): RenderedEmailContent {
  const safeUrl = sanitizeEmailUrl(params.verifyUrl) || "";
  const greetingName = params.recipientName?.trim() || "Artist";
  const expiresHours = params.expiresHours || 24;
  const subject = sanitizeSubjectLine("Verify your KeedoHub email address");
  const message = [
    `Hello ${greetingName},`,
    `Confirm your email address to complete your KeedoHub account setup and secure access to your Artist OS workspace. This link expires in ${expiresHours} hours and can only be used once.`,
  ].join("\n\n");

  const text = [
    `Hello ${greetingName},`,
    "",
    `Confirm your email address to secure your KeedoHub Artist OS account.`,
    `This verification link expires in ${expiresHours} hours and can only be used once:`,
    "",
    safeUrl,
    "",
    "If you did not create a KeedoHub account, you can safely ignore this email.",
  ].join("\n");

  return {
    subject,
    text,
    html: renderShell({
      preheader: "Confirm your email address to secure your KeedoHub account.",
      eyebrow: "Account Verification",
      heading: "Verify your email address",
      bodyHtml:
        formatMessageParagraphsHtml(message) +
        renderDetailRowsHtml([{ label: "Link expires", value: `${expiresHours} hours` }]),
      ctaLabel: "Verify Email Address",
      ctaUrl: safeUrl,
      footnote: "If you did not create a KeedoHub account, no action is required and you can safely ignore this message.",
    }),
  };
}

export function buildPasswordResetEmail(params: {
  recipientName?: string;
  resetUrl: string;
  expiresMinutes?: number;
}): RenderedEmailContent {
  const safeUrl = sanitizeEmailUrl(params.resetUrl) || "";
  const greetingName = params.recipientName?.trim() || "there";
  const expiresMinutes = params.expiresMinutes || 30;
  const subject = sanitizeSubjectLine("Reset your KeedoHub password");

  const message = [
    `Hello ${greetingName},`,
    `A password reset was requested for your KeedoHub account. Use the button below to choose a new password. Once updated, all prior signed-in sessions will be revoked automatically.`,
  ].join("\n\n");

  const text = [
    `Hello ${greetingName},`,
    "",
    "A password reset was requested for your KeedoHub account.",
    `This single-use link expires in ${expiresMinutes} minutes:`,
    "",
    safeUrl,
    "",
    "Updating your password automatically signs out all previous sessions.",
    "If you did not request this reset, you can safely ignore this email.",
  ].join("\n");

  return {
    subject,
    text,
    html: renderShell({
      preheader: "Use this single-use link to reset your KeedoHub password.",
      eyebrow: "Account Security",
      heading: "Reset your password",
      bodyHtml:
        formatMessageParagraphsHtml(message) +
        renderDetailRowsHtml([
          { label: "Link expires", value: `${expiresMinutes} minutes` },
          { label: "Usage", value: "Single-use only" },
        ]),
      ctaLabel: "Reset Password",
      ctaUrl: safeUrl,
      footnote: "If you did not request a password reset, your password has not been changed and you can ignore this message.",
    }),
  };
}

export function buildInvitationEmail(params: {
  recipientName?: string;
  inviterName?: string;
  workspaceName: string;
  role: string;
  actionUrl: string;
}): RenderedEmailContent {
  const safeUrl = sanitizeEmailUrl(params.actionUrl) || "";
  const greetingName = params.recipientName?.trim() || "there";
  const roleLabel = params.role.replace(/_/g, " ").toUpperCase();
  const subject = sanitizeSubjectLine(`Invitation to ${params.workspaceName} on KeedoHub`);
  const intro = params.inviterName?.trim()
    ? `${params.inviterName.trim()} invited you to collaborate inside the "${params.workspaceName}" workspace on KeedoHub.`
    : `You have been invited to collaborate inside the "${params.workspaceName}" workspace on KeedoHub.`;

  const text = [
    `Hello ${greetingName},`,
    "",
    intro,
    `Role: ${roleLabel}`,
    "",
    safeUrl ? `Open KeedoHub: ${safeUrl}` : "Sign in to KeedoHub to access the workspace.",
  ].join("\n");

  return {
    subject,
    text,
    html: renderShell({
      preheader: `You've been invited to ${params.workspaceName} on KeedoHub.`,
      eyebrow: "Workspace Invitation",
      heading: `You're invited to ${params.workspaceName}`,
      bodyHtml:
        formatMessageParagraphsHtml(`Hello ${greetingName},\n\n${intro}`) +
        renderDetailRowsHtml([
          { label: "Workspace", value: params.workspaceName },
          { label: "Assigned Role", value: roleLabel },
        ]),
      ctaLabel: "Open KeedoHub",
      ctaUrl: safeUrl,
      footnote: "If you were not expecting this invitation, you can disregard this email.",
    }),
  };
}

export function buildBillingEmail(params: {
  title: string;
  message: string;
  recipientName?: string;
  planLabel?: string;
  amountLabel?: string;
  reference?: string;
  periodEnd?: string;
  paymentMode?: string;
  isTestTransaction?: boolean;
  actionUrl?: string | null;
  actionLabel?: string;
}): RenderedEmailContent {
  const safeUrl = sanitizeEmailUrl(params.actionUrl);
  const subject = sanitizeSubjectLine(
    params.isTestTransaction ? `[Test Payment] ${params.title}` : params.title
  );
  const details: Array<{ label: string; value: string }> = [];
  if (params.planLabel) details.push({ label: "Item / Plan", value: params.planLabel });
  if (params.amountLabel) details.push({ label: "Amount", value: params.amountLabel });
  if (params.reference) details.push({ label: "Reference", value: params.reference });
  if (params.periodEnd) details.push({ label: "Active Through", value: params.periodEnd });
  if (params.isTestTransaction || params.paymentMode === "test") {
    details.push({ label: "Mode", value: "Paystack Test Mode" });
  }

  const textLines = [
    params.recipientName?.trim() ? `Hello ${params.recipientName.trim()},` : "",
    "",
    params.title,
    "",
    params.message,
    "",
    ...details.map((d) => `${d.label}: ${d.value}`),
    ...(safeUrl ? ["", `${params.actionLabel || "View Billing"}: ${safeUrl}`] : []),
  ].filter((line, idx, arr) => !(line === "" && (idx === 0 || arr[idx - 1] === "")));

  return {
    subject,
    text: textLines.join("\n"),
    html: renderShell({
      preheader: params.message.slice(0, 140),
      eyebrow: params.isTestTransaction ? "Billing (Test Mode)" : "Billing & Membership",
      heading: params.title,
      bodyHtml:
        (params.recipientName?.trim()
          ? formatMessageParagraphsHtml(`Hello ${params.recipientName.trim()},`)
          : "") +
        formatMessageParagraphsHtml(params.message) +
        renderDetailRowsHtml(details),
      ctaLabel: params.actionLabel || "View Billing",
      ctaUrl: safeUrl,
      footnote: "All billing receipts and subscription statuses are verified server-side via Paystack.",
    }),
  };
}

export function buildTransactionalEmail(params: {
  eventType?: string;
  title: string;
  message: string;
  recipientName?: string;
  actionUrl?: string | null;
  actionLabel?: string;
  details?: Array<{ label: string; value: string }>;
  footnote?: string;
}): RenderedEmailContent {
  const event = String(params.eventType || "").toLowerCase();
  const eyebrow = event.startsWith("billing.")
    ? "Billing & Membership"
    : event.startsWith("security.")
    ? "Account Security"
    : event.startsWith("production.")
    ? "Creative Dept"
    : event.startsWith("release.")
    ? "Release Update"
    : event.startsWith("documents.")
    ? "Documents"
    : event.startsWith("support.")
    ? "Support"
    : event === "fan_release_alert"
    ? "Release Alert"
    : "Workspace Update";

  const safeUrl = sanitizeEmailUrl(params.actionUrl);
  const subject = sanitizeSubjectLine(params.title);
  const greeting =
    params.recipientName?.trim() && event !== "fan_release_alert"
      ? `Hello ${params.recipientName.trim()},`
      : "";

  const textLines = [
    greeting,
    greeting ? "" : "",
    params.message,
    ...(params.details || []).filter((d) => d.label && d.value).map((d) => `${d.label}: ${d.value}`),
    ...(safeUrl ? ["", `${params.actionLabel || "Open KeedoHub"}: ${safeUrl}`] : []),
    ...(params.footnote ? ["", params.footnote] : []),
  ].filter((line, idx, arr) => !(line === "" && (idx === 0 || arr[idx - 1] === "")));

  return {
    subject,
    text: textLines.join("\n"),
    html: renderShell({
      preheader: params.message.slice(0, 140),
      eyebrow,
      heading: params.title,
      bodyHtml:
        (greeting ? formatMessageParagraphsHtml(greeting) : "") +
        formatMessageParagraphsHtml(params.message) +
        renderDetailRowsHtml(params.details || []),
      ctaLabel: params.actionLabel || "Open KeedoHub",
      ctaUrl: safeUrl,
      footnote: params.footnote,
    }),
  };
}
