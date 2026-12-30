/**
 * KeedoHub Transactional Email Template Catalog & Safe Rendering Engine
 *
 * Single source of truth for Email Studio templates across all 6 canonical categories:
 * - account
 * - membership
 * - release
 * - creative_production
 * - documents
 * - security
 *
 * Security invariants:
 * - Every interpolated variable value is HTML-escaped (escapeHtml).
 * - Subject lines strip CR/LF characters to prevent header injection (sanitizeSubjectLine).
 * - Action URLs are strictly validated to http:/https: only (sanitizeEmailUrl).
 * - Protected auth/security tokens (e.g. verificationUrl, resetUrl, inviteUrl) cannot be
 *   removed or broken by admin template edits.
 * - Deleting or rolling back an override always falls back safely to the built-in template.
 */

import {
  applyTestModeBanner,
  buildBillingEmail,
  buildInvitationEmail,
  buildPasswordResetEmail,
  buildTransactionalEmail,
  buildVerificationEmail,
  escapeHtml,
  sanitizeEmailUrl,
  sanitizeSubjectLine,
  type RenderedEmailContent as RenderedEmail,
} from "./emailTemplates";

export type EmailTemplateCategory =
  | "account"
  | "membership"
  | "release"
  | "creative_production"
  | "documents"
  | "security";

export interface EmailTemplateVariableSpec {
  key: string;
  label: string;
  type: "string" | "url" | "date" | "currency";
  required?: boolean;
  protected?: boolean;
  sampleValue: string;
  description: string;
}

export interface EmailTemplateEditableContent {
  subject: string;
  preheader?: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  footerNote?: string;
}

export interface EmailTemplateDefinition {
  id: string;
  name: string;
  category: EmailTemplateCategory;
  description: string;
  mappedEvents: string[];
  hasCta: boolean;
  ctaUrlVariable?: string;
  protectedVariables: string[];
  variables: EmailTemplateVariableSpec[];
  defaults: EmailTemplateEditableContent;
}

export interface EmailTemplateOverrideLike {
  templateId: string;
  subject: string;
  preheader?: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  footerNote?: string;
  versionNumber: number;
  status: "published" | "draft";
  updatedAt?: string;
  updatedByEmail?: string;
}

export const EMAIL_TEMPLATE_CATEGORIES: ReadonlyArray<{
  id: EmailTemplateCategory;
  label: string;
  description: string;
}> = [
  { id: "account", label: "Account", description: "Onboarding, email verification, password reset, and workspace invites." },
  { id: "membership", label: "Membership", description: "Artist Pro & Premier subscription billing, renewals, failures, and plan changes." },
  { id: "release", label: "Release", description: "Campaign kit activations, receipts, refunds, readiness updates, and fan alerts." },
  { id: "creative_production", label: "Creative Production", description: "Studio requests, clarifications, revisions, reviews, and deliveries." },
  { id: "documents", label: "Documents", description: "EPK, press kit, and standing document request lifecycle notifications." },
  { id: "security", label: "Security", description: "Account security alerts, role changes, and administrative notices." },
];

export const EMAIL_TEMPLATE_CATALOG: ReadonlyArray<EmailTemplateDefinition> = [
  // ==================== ACCOUNT ====================
  {
    id: "account.welcome",
    name: "Welcome to KeedoHub",
    category: "account",
    description: "Sent when a new artist account completes signup and enters their workspace.",
    mappedEvents: ["account.welcome"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Display name of the artist." },
      { key: "workspaceName", label: "Workspace Name", type: "string", sampleValue: "Ziko Lomoyen Studio", description: "Primary artist workspace name." },
      { key: "actionUrl", label: "Workspace URL", type: "url", sampleValue: "https://keedohub.com.ng/workspace", description: "Link to Artist Home." },
    ],
    defaults: {
      subject: "Welcome to KeedoHub, {{recipientName}}",
      preheader: "Your Artist Career Operating Platform is ready.",
      headline: "Welcome to KeedoHub",
      body: "Hi {{recipientName}},\n\nYour artist workspace ({{workspaceName}}) is ready. Start by completing your Artist DNA, adding your upcoming release, and reviewing your next career steps inside Artist Home.",
      ctaLabel: "Open Artist Home",
      footerNote: "You received this email because you created a KeedoHub artist account.",
    },
  },
  {
    id: "security.email_verification",
    name: "Email Verification",
    category: "account",
    description: "Verifies ownership of an artist's email address. Verification URL is protected.",
    mappedEvents: ["security.email_verification"],
    hasCta: true,
    ctaUrlVariable: "verificationUrl",
    protectedVariables: ["verificationUrl"],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient display name." },
      { key: "verificationUrl", label: "Verification URL", type: "url", required: true, protected: true, sampleValue: "https://keedohub.com.ng/verify-email?token=sample_preview_token", description: "Protected one-time verification link." },
      { key: "expiresHours", label: "Expiry Hours", type: "string", sampleValue: "24", description: "Token validity window." },
    ],
    defaults: {
      subject: "Verify your KeedoHub email address",
      preheader: "Confirm your email to secure your KeedoHub workspace.",
      headline: "Verify your email",
      body: "Hi {{recipientName}},\n\nPlease confirm your email address using the button below to activate full access to your KeedoHub account. This link expires in {{expiresHours}} hours.\n\nIf the button does not work, open: {{verificationUrl}}",
      ctaLabel: "Verify Email Address",
      footerNote: "If you did not create a KeedoHub account, you can safely ignore this email.",
    },
  },
  {
    id: "security.password_reset",
    name: "Password Reset",
    category: "account",
    description: "Sends a time-limited password reset link. Reset URL is protected.",
    mappedEvents: ["security.password_reset"],
    hasCta: true,
    ctaUrlVariable: "resetUrl",
    protectedVariables: ["resetUrl"],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient display name." },
      { key: "resetUrl", label: "Reset URL", type: "url", required: true, protected: true, sampleValue: "https://keedohub.com.ng/reset-password?token=sample_preview_token", description: "Protected password reset link." },
      { key: "expiresMinutes", label: "Expiry Minutes", type: "string", sampleValue: "60", description: "Token validity window in minutes." },
    ],
    defaults: {
      subject: "Reset your KeedoHub password",
      preheader: "Secure link to choose a new password.",
      headline: "Reset your password",
      body: "Hi {{recipientName}},\n\nWe received a request to reset your KeedoHub password. This link expires in {{expiresMinutes}} minutes.\n\nReset link: {{resetUrl}}",
      ctaLabel: "Reset Password",
      footerNote: "If you did not request a password reset, no changes were made to your account.",
    },
  },
  {
    id: "security.workspace_invitation",
    name: "Workspace Invitation",
    category: "account",
    description: "Invites a manager, collaborator, or team member to an artist workspace.",
    mappedEvents: ["security.workspace_invitation"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: ["actionUrl"],
    variables: [
      { key: "recipientName", label: "Invitee Name", type: "string", sampleValue: "Adaeze Okafor", description: "Name of invited collaborator." },
      { key: "inviterName", label: "Inviter Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Person sending the invite." },
      { key: "workspaceName", label: "Workspace Name", type: "string", sampleValue: "Ziko Lomoyen Studio", description: "Target artist workspace." },
      { key: "role", label: "Assigned Role", type: "string", sampleValue: "collaborator", description: "Role inside the workspace." },
      { key: "actionUrl", label: "Invitation URL", type: "url", required: true, protected: true, sampleValue: "https://keedohub.com.ng/login", description: "Protected link to accept the invite." },
    ],
    defaults: {
      subject: "Invitation to join {{workspaceName}} on KeedoHub",
      preheader: "{{inviterName}} invited you to collaborate.",
      headline: "You are invited to collaborate",
      body: "Hi {{recipientName}},\n\n{{inviterName}} invited you to join {{workspaceName}} as a {{role}} on KeedoHub.\n\nAccept here: {{actionUrl}}",
      ctaLabel: "Accept Invitation",
      footerNote: "If you were not expecting this invitation, you can ignore this message.",
    },
  },

  // ==================== MEMBERSHIP ====================
  {
    id: "billing.payment_confirmed",
    name: "Membership Payment Confirmation",
    category: "membership",
    description: "Confirms a verified Artist Pro or Artist Premier recurring membership payment.",
    mappedEvents: ["billing.payment_confirmed"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Account holder name." },
      { key: "planLabel", label: "Plan Name", type: "string", sampleValue: "Artist Pro (Monthly)", description: "Purchased membership plan." },
      { key: "amountLabel", label: "Amount Paid", type: "currency", sampleValue: "$14.99", description: "Formatted amount & currency." },
      { key: "reference", label: "Paystack Reference", type: "string", sampleValue: "ref_kdh_m9x8a1_demo", description: "Verified transaction reference." },
      { key: "periodEnd", label: "Next Renewal Date", type: "date", sampleValue: "2027-01-29", description: "End of current billing period." },
      { key: "actionUrl", label: "Membership URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Link to Membership & receipts." },
    ],
    defaults: {
      subject: "Payment confirmed: {{planLabel}}",
      preheader: "Your KeedoHub membership payment of {{amountLabel}} is confirmed.",
      headline: "Membership payment confirmed",
      body: "Hi {{recipientName}},\n\nThank you — your payment of {{amountLabel}} for {{planLabel}} has been verified via Paystack.\n\nReference: {{reference}}\nCurrent period through: {{periodEnd}}\n\nNote: Artist Pro and Premier include discounts on separately purchased Release Campaign Kits (not free kits).",
      ctaLabel: "View Membership & Receipt",
      footerNote: "Manage billing or download receipts anytime inside Membership.",
    },
  },
  {
    id: "billing.subscription_renewed",
    name: "Membership Renewal Confirmation",
    category: "membership",
    description: "Sent when a recurring Artist Pro or Premier subscription renews cleanly.",
    mappedEvents: ["billing.subscription_renewed"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Account holder name." },
      { key: "planLabel", label: "Plan Name", type: "string", sampleValue: "Artist Pro (Monthly)", description: "Active plan." },
      { key: "amountLabel", label: "Amount Renewed", type: "currency", sampleValue: "$14.99", description: "Renewal charge." },
      { key: "reference", label: "Transaction Reference", type: "string", sampleValue: "ref_kdh_renew_demo", description: "Paystack reference." },
      { key: "periodEnd", label: "Next Renewal Date", type: "date", sampleValue: "2027-02-28", description: "Next cycle date." },
      { key: "actionUrl", label: "Membership URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Link to billing settings." },
    ],
    defaults: {
      subject: "Your {{planLabel}} membership renewed",
      preheader: "Renewal confirmed for {{amountLabel}}.",
      headline: "Membership renewed",
      body: "Hi {{recipientName}},\n\nYour recurring {{planLabel}} membership renewed for {{amountLabel}} via Paystack.\n\nReference: {{reference}}\nNext period ends: {{periodEnd}}",
      ctaLabel: "View Billing History",
      footerNote: "You can switch intervals or cancel renewal inside Membership.",
    },
  },
  {
    id: "billing.payment_failed",
    name: "Membership Payment Failure",
    category: "membership",
    description: "Alerts an artist when a membership charge or renewal fails.",
    mappedEvents: ["billing.payment_failed", "billing.subscription_grace_period"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Account holder name." },
      { key: "planLabel", label: "Plan Name", type: "string", sampleValue: "Artist Pro (Monthly)", description: "Affected membership." },
      { key: "amountLabel", label: "Amount Due", type: "currency", sampleValue: "$14.99", description: "Failed charge amount." },
      { key: "reference", label: "Reference", type: "string", sampleValue: "ref_kdh_fail_demo", description: "Attempt reference." },
      { key: "actionUrl", label: "Membership URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Link to retry payment." },
    ],
    defaults: {
      subject: "Action needed: Payment failed for {{planLabel}}",
      preheader: "Please update or retry your payment to keep your membership active.",
      headline: "Membership payment could not be completed",
      body: "Hi {{recipientName}},\n\nWe could not verify your {{amountLabel}} payment for {{planLabel}} (ref: {{reference}}). Your access remains in grace protection temporarily so you can retry safely inside Membership.",
      ctaLabel: "Review Payment Status",
      footerNote: "No duplicate charge is created when verifying an existing reference.",
    },
  },
  {
    id: "billing.subscription_cancelled",
    name: "Membership Cancellation",
    category: "membership",
    description: "Confirms a recurring membership cancellation and period-end access window.",
    mappedEvents: ["billing.subscription_cancelled", "billing.subscription_expiring"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Account holder name." },
      { key: "planLabel", label: "Plan Name", type: "string", sampleValue: "Artist Pro (Monthly)", description: "Cancelled plan." },
      { key: "periodEnd", label: "Access Ends", type: "date", sampleValue: "2027-01-29", description: "Date paid access expires." },
      { key: "actionUrl", label: "Membership URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Link to reactivate." },
    ],
    defaults: {
      subject: "Membership cancellation confirmed: {{planLabel}}",
      preheader: "Your paid access remains active through {{periodEnd}}.",
      headline: "Cancellation confirmed",
      body: "Hi {{recipientName}},\n\nYour recurring {{planLabel}} membership will not renew. Your paid workspace features remain active through {{periodEnd}}, and any Release Campaign Kits you already activated remain unlocked for those releases.",
      ctaLabel: "Manage Membership",
      footerNote: "You can reactivate Artist Pro or Premier at any time.",
    },
  },
  {
    id: "billing.membership_changed",
    name: "Membership Plan Changed",
    category: "membership",
    description: "Notifies an artist about upgrades, downgrades, or admin membership overrides.",
    mappedEvents: ["billing.membership_changed", "billing.membership_override", "billing.checkout_initiated"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Account holder name." },
      { key: "planLabel", label: "Updated Plan", type: "string", sampleValue: "Artist Premier", description: "New plan or status." },
      { key: "message", label: "Change Summary", type: "string", sampleValue: "Your workspace membership tier has been updated to Artist Premier.", description: "Server-provided summary." },
      { key: "actionUrl", label: "Membership URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Link to Membership." },
    ],
    defaults: {
      subject: "Membership update: {{planLabel}}",
      preheader: "Changes to your KeedoHub membership access.",
      headline: "Your membership was updated",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nCurrent plan: {{planLabel}}",
      ctaLabel: "View Membership",
      footerNote: "Release Campaign Kits remain purchased separately per release.",
    },
  },

  // ==================== RELEASE ====================
  {
    id: "billing.release_activation_confirmed",
    name: "Campaign Kit Activation Confirmation",
    category: "release",
    description: "Confirms a one-time Release Campaign Kit purchase unlocked deliverables for a specific release.",
    mappedEvents: ["billing.release_activation_confirmed"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Artist name." },
      { key: "releaseTitle", label: "Release Title", type: "string", sampleValue: "ENU WIRE", description: "Activated release." },
      { key: "planLabel", label: "Kit Package", type: "string", sampleValue: "Single Release Kit", description: "Package key/label." },
      { key: "amountLabel", label: "Amount Paid", type: "currency", sampleValue: "$7.50", description: "Final discounted or list amount." },
      { key: "reference", label: "Paystack Reference", type: "string", sampleValue: "ref_kdh_rel_demo", description: "Verified payment reference." },
      { key: "actionUrl", label: "Release URL", type: "url", sampleValue: "https://keedohub.com.ng/creative-department", description: "Link to Releases." },
    ],
    defaults: {
      subject: "Campaign Kit activated for {{releaseTitle}}",
      preheader: "Your one-time {{planLabel}} purchase is verified.",
      headline: "Campaign Kit unlocked",
      body: "Hi {{recipientName}},\n\nYour one-time payment of {{amountLabel}} for {{planLabel}} ({{releaseTitle}}) is confirmed.\n\nReference: {{reference}}\nThis is a one-time purchase tied strictly to {{releaseTitle}} — it does not renew automatically. DSP audio distribution is separate and not included.",
      ctaLabel: "Open Release Kit",
      footerNote: "Need a receipt? View or download it anytime inside Membership billing history.",
    },
  },
  {
    id: "billing.release_purchase_receipt",
    name: "Release Purchase Receipt",
    category: "release",
    description: "Dedicated receipt summary template for one-time Release Campaign Kit orders.",
    mappedEvents: ["billing.release_purchase_receipt"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Customer name." },
      { key: "releaseTitle", label: "Release Title", type: "string", sampleValue: "ENU WIRE", description: "Release name." },
      { key: "planLabel", label: "Package", type: "string", sampleValue: "Single Release Kit", description: "Kit package purchased." },
      { key: "amountLabel", label: "Final Amount Paid", type: "currency", sampleValue: "$7.50", description: "Server-verified payable total." },
      { key: "reference", label: "Reference", type: "string", sampleValue: "ref_kdh_rel_rcpt", description: "Transaction reference." },
      { key: "actionUrl", label: "Receipt URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Billing history URL." },
    ],
    defaults: {
      subject: "Receipt: {{planLabel}} — {{releaseTitle}}",
      preheader: "One-time purchase receipt ({{amountLabel}}).",
      headline: "Your release kit receipt",
      body: "Hi {{recipientName}},\n\nHere is your verified one-time purchase summary:\n\nRelease: {{releaseTitle}}\nPackage: {{planLabel}}\nTotal paid: {{amountLabel}}\nReference: {{reference}}\nPayment type: One-time release purchase (non-recurring)\n\nDSP distribution is not included.",
      ctaLabel: "Download Official Receipt",
      footerNote: "Keep this confirmation for your accounting records.",
    },
  },
  {
    id: "billing.refund_processed",
    name: "Refund Notification",
    category: "release",
    description: "Notifies an artist when a payment refund is processed and entitlement updated.",
    mappedEvents: ["billing.refund_processed"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Account holder." },
      { key: "amountLabel", label: "Refund Amount", type: "currency", sampleValue: "$10.00", description: "Refunded amount." },
      { key: "reference", label: "Reference", type: "string", sampleValue: "ref_kdh_rfnd_demo", description: "Original payment reference." },
      { key: "message", label: "Details", type: "string", sampleValue: "Your refund has been recorded and Paystack settlement follows standard bank timelines.", description: "Refund note." },
      { key: "actionUrl", label: "Billing URL", type: "url", sampleValue: "https://keedohub.com.ng/membership", description: "Link to billing history." },
    ],
    defaults: {
      subject: "Refund processed ({{amountLabel}})",
      preheader: "Confirmation for reference {{reference}}.",
      headline: "Refund processed",
      body: "Hi {{recipientName}},\n\nA refund of {{amountLabel}} has been processed for reference {{reference}}.\n\n{{message}}",
      ctaLabel: "View Billing History",
      footerNote: "Bank settlement timing depends on your card issuer or Paystack.",
    },
  },
  {
    id: "release.readiness_changed",
    name: "Release Readiness & Milestones",
    category: "release",
    description: "Alerts artists about release readiness changes, cover approvals, schedules, and audio status.",
    mappedEvents: [
      "release.created",
      "release.updated",
      "release.cover_approved",
      "release.readiness_changed",
      "release.scheduled",
      "release.milestone",
      "release.audio_uploaded",
      "release.audio_upload_failed",
    ],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Artist name." },
      { key: "entityTitle", label: "Release Title", type: "string", sampleValue: "ENU WIRE", description: "Release name." },
      { key: "title", label: "Update Title", type: "string", sampleValue: "Release readiness updated", description: "Event headline." },
      { key: "message", label: "Update Message", type: "string", sampleValue: "Cover artwork is approved and your rollout campaign kit is ready for review.", description: "Event details." },
      { key: "actionUrl", label: "Release URL", type: "url", sampleValue: "https://keedohub.com.ng/creative-department", description: "Link to Creative Dept." },
    ],
    defaults: {
      subject: "{{title}} — {{entityTitle}}",
      preheader: "Update on your release inside KeedoHub.",
      headline: "{{title}}",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nRelease: {{entityTitle}}",
      ctaLabel: "Open Release",
      footerNote: "Manage release notifications anytime from your workspace preferences.",
    },
  },
  {
    id: "fan.release_alert",
    name: "Fan Release Alert",
    category: "release",
    description: "Consent-based release announcement sent to opted-in fans. Unsubscribe link is protected.",
    mappedEvents: ["fan.release_alert", "FAN_RELEASE_ALERT"],
    hasCta: true,
    ctaUrlVariable: "releaseUrl",
    protectedVariables: ["unsubscribeUrl"],
    variables: [
      { key: "title", label: "Alert Headline", type: "string", sampleValue: "ENU WIRE is out now", description: "Release alert subject." },
      { key: "message", label: "Artist Message", type: "string", sampleValue: "My new single ENU WIRE is live everywhere. Tap below to listen and share.", description: "Message from artist." },
      { key: "releaseUrl", label: "Smartlink URL", type: "url", sampleValue: "https://keedohub.com.ng/r/enu-wire", description: "Public release link." },
      { key: "unsubscribeUrl", label: "Unsubscribe URL", type: "url", required: true, protected: true, sampleValue: "https://keedohub.com.ng/api/public/fans/unsubscribe/sample", description: "Protected fan opt-out URL." },
    ],
    defaults: {
      subject: "{{title}}",
      preheader: "New music alert from an artist you follow.",
      headline: "{{title}}",
      body: "{{message}}",
      ctaLabel: "Listen on KeedoHub",
      footerNote: "You received this alert because you opted in. Unsubscribe anytime: {{unsubscribeUrl}}",
    },
  },

  // ==================== CREATIVE PRODUCTION ====================
  {
    id: "production.request_submitted",
    name: "Production Request Received",
    category: "creative_production",
    description: "Confirms a new creative request has been logged into production.",
    mappedEvents: ["production.request_submitted"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Request Title", type: "string", sampleValue: "ENU WIRE Cover Artwork", description: "Creative request title." },
      { key: "message", label: "Summary", type: "string", sampleValue: "We received your creative brief and queued it for producer intake.", description: "Status detail." },
      { key: "actionUrl", label: "My Work URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to My Work." },
    ],
    defaults: {
      subject: "Request received: {{entityTitle}}",
      preheader: "Your brief is now in KeedoHub's production queue.",
      headline: "Creative request received",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nItem: {{entityTitle}}",
      ctaLabel: "Track in My Work",
      footerNote: "You will receive updates as production moves through review and delivery.",
    },
  },
  {
    id: "production.clarification_requested",
    name: "Clarification Requested",
    category: "creative_production",
    description: "Prompts the artist when a producer needs extra brief details before continuing.",
    mappedEvents: ["production.clarification_requested", "production.clarification_received"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Project Title", type: "string", sampleValue: "ENU WIRE Cover Artwork", description: "Affected item." },
      { key: "message", label: "Question / Update", type: "string", sampleValue: "Could you confirm your preferred color contrast direction before we render final concepts?", description: "Clarification note." },
      { key: "actionUrl", label: "My Work URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to respond." },
    ],
    defaults: {
      subject: "Action needed: Clarification for {{entityTitle}}",
      preheader: "Our production team requested a quick detail on your brief.",
      headline: "Clarification requested",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nProject: {{entityTitle}}",
      ctaLabel: "Reply in My Work",
      footerNote: "Replying quickly keeps your release timeline on track.",
    },
  },
  {
    id: "production.started",
    name: "Production Started",
    category: "creative_production",
    description: "Confirms a producer has started active execution on a brief.",
    mappedEvents: ["production.started", "production.assigned", "production.blocked"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Project Title", type: "string", sampleValue: "ENU WIRE Visual Kit", description: "Project title." },
      { key: "message", label: "Status Note", type: "string", sampleValue: "Production has begun using your approved Artist DNA and release brief.", description: "Progress update." },
      { key: "actionUrl", label: "My Work URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to track status." },
    ],
    defaults: {
      subject: "Production update: {{entityTitle}}",
      preheader: "Your creative deliverable is moving through production.",
      headline: "Production started",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nProject: {{entityTitle}}",
      ctaLabel: "View Progress",
      footerNote: "We will notify you when a draft is ready for approval.",
    },
  },
  {
    id: "production.revision_requested",
    name: "Revision Requested",
    category: "creative_production",
    description: "Confirms a revision round was logged or reached its tier limit.",
    mappedEvents: ["production.revision_requested", "production.revision_limit_reached"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Project Title", type: "string", sampleValue: "ENU WIRE Teaser Motion", description: "Item under revision." },
      { key: "message", label: "Revision Summary", type: "string", sampleValue: "Your revision notes have been logged for the next studio pass.", description: "Revision notes." },
      { key: "actionUrl", label: "My Work URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to review thread." },
    ],
    defaults: {
      subject: "Revision logged: {{entityTitle}}",
      preheader: "Updated feedback received for your deliverable.",
      headline: "Revision requested",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nItem: {{entityTitle}}",
      ctaLabel: "View Review Thread",
      footerNote: "Track remaining revisions inside your My Work detail panel.",
    },
  },
  {
    id: "production.review_requested",
    name: "Approval Requested",
    category: "creative_production",
    description: "Invites the artist to inspect and approve a deliverable in the Review Room.",
    mappedEvents: ["production.review_requested", "production.approval_received"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Deliverable Title", type: "string", sampleValue: "ENU WIRE Cover Art v2", description: "Item awaiting review." },
      { key: "message", label: "Reviewer Note", type: "string", sampleValue: "A new version has passed internal QC and is ready for your approval.", description: "Review instructions." },
      { key: "actionUrl", label: "Review Room URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to Review Room." },
    ],
    defaults: {
      subject: "Ready for your approval: {{entityTitle}}",
      preheader: "Review and approve or request revisions inside My Work.",
      headline: "Approval requested",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nDeliverable: {{entityTitle}}",
      ctaLabel: "Open Review Room",
      footerNote: "Final delivery files unlock as soon as you approve.",
    },
  },
  {
    id: "production.delivery_completed",
    name: "Deliverable Ready & Completed",
    category: "creative_production",
    description: "Confirms final assets have been delivered to the workspace Library.",
    mappedEvents: ["production.delivery_completed", "lifecycle.deliverable_available"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Deliverable Title", type: "string", sampleValue: "ENU WIRE Launch Assets", description: "Delivered package." },
      { key: "message", label: "Delivery Note", type: "string", sampleValue: "Your approved final assets are now available for download in your Library.", description: "Delivery summary." },
      { key: "actionUrl", label: "Library URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to Library." },
    ],
    defaults: {
      subject: "Delivered: {{entityTitle}}",
      preheader: "Your finished deliverables are ready in your Library.",
      headline: "Your deliverables are ready",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nDeliverable: {{entityTitle}}",
      ctaLabel: "Open Library",
      footerNote: "Final masters stay stored in your KeedoHub workspace Library.",
    },
  },
  {
    id: "production.delivery_failed",
    name: "Delivery Failed Notice",
    category: "creative_production",
    description: "Alerts an operator or artist if a delivery packaging job requires recovery.",
    mappedEvents: ["production.delivery_failed"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Recipient Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Deliverable Title", type: "string", sampleValue: "ENU WIRE Campaign Pack", description: "Affected delivery." },
      { key: "message", label: "Error Summary", type: "string", sampleValue: "A packaging step failed during final delivery. Our team has been alerted to retry safely.", description: "Honest status message." },
      { key: "actionUrl", label: "My Work URL", type: "url", sampleValue: "https://keedohub.com.ng/my-work", description: "Link to status." },
    ],
    defaults: {
      subject: "Delivery issue on {{entityTitle}}",
      preheader: "We hit a packaging issue and are retrying your delivery.",
      headline: "Delivery needs attention",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nItem: {{entityTitle}}",
      ctaLabel: "Check Status",
      footerNote: "Contact Support inside KeedoHub if this persists.",
    },
  },

  // ==================== DOCUMENTS ====================
  {
    id: "documents.request_submitted",
    name: "Document Request Received",
    category: "documents",
    description: "Confirms receipt of an EPK, press kit, or standing artist document request.",
    mappedEvents: ["documents.request_submitted"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Document Title", type: "string", sampleValue: "Official Artist EPK 2027", description: "Requested document." },
      { key: "message", label: "Details", type: "string", sampleValue: "Your document request has been logged and prepared from your Artist DNA.", description: "Status update." },
      { key: "actionUrl", label: "Documents URL", type: "url", sampleValue: "https://keedohub.com.ng/documents", description: "Link to Documents." },
    ],
    defaults: {
      subject: "Document request received: {{entityTitle}}",
      preheader: "We are preparing your requested document.",
      headline: "Document request received",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nDocument: {{entityTitle}}",
      ctaLabel: "View Documents",
      footerNote: "Track document requests inside the Documents hub.",
    },
  },
  {
    id: "documents.ready",
    name: "Document Ready",
    category: "documents",
    description: "Alerts an artist when a generated EPK or press kit is ready to inspect and export.",
    mappedEvents: ["documents.ready"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Document Title", type: "string", sampleValue: "ENU WIRE Press Kit", description: "Ready document." },
      { key: "message", label: "Summary", type: "string", sampleValue: "Your document is complete and ready for preview, sharing, or PDF export.", description: "Ready note." },
      { key: "actionUrl", label: "Documents URL", type: "url", sampleValue: "https://keedohub.com.ng/documents", description: "Link to open document." },
    ],
    defaults: {
      subject: "Document ready: {{entityTitle}}",
      preheader: "Your generated press kit is ready inside Documents.",
      headline: "Your document is ready",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nDocument: {{entityTitle}}",
      ctaLabel: "Open Documents",
      footerNote: "Refresh your document anytime after updating Artist DNA.",
    },
  },
  {
    id: "documents.request_updated",
    name: "Document Status Update",
    category: "documents",
    description: "Notifies an artist when a document request changes status or receives feedback.",
    mappedEvents: ["documents.request_updated"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Artist Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "entityTitle", label: "Document Title", type: "string", sampleValue: "Artist Biography One-Sheet", description: "Document name." },
      { key: "message", label: "Status Update", type: "string", sampleValue: "Your document request status has been updated by the editorial team.", description: "Updated status detail." },
      { key: "actionUrl", label: "Documents URL", type: "url", sampleValue: "https://keedohub.com.ng/documents", description: "Link to Documents." },
    ],
    defaults: {
      subject: "Document status updated: {{entityTitle}}",
      preheader: "There is an update on your document request.",
      headline: "Document status update",
      body: "Hi {{recipientName}},\n\n{{message}}\n\nDocument: {{entityTitle}}",
      ctaLabel: "Open Documents",
      footerNote: "All versions remain archived in your Documents workspace.",
    },
  },

  // ==================== SECURITY ====================
  {
    id: "security.account_alert",
    name: "Account Security Alert",
    category: "security",
    description: "Important security alerts such as password changes, profile updates, or suspicious activity.",
    mappedEvents: ["security.account_alert", "security.profile_updated"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Account Holder", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "title", label: "Alert Title", type: "string", sampleValue: "Important account security update", description: "Alert headline." },
      { key: "message", label: "Alert Details", type: "string", sampleValue: "A security-relevant change was made to your KeedoHub account. If this was not you, contact Support immediately.", description: "Detail message." },
      { key: "actionUrl", label: "Workspace URL", type: "url", sampleValue: "https://keedohub.com.ng/profile", description: "Link to Account Settings." },
    ],
    defaults: {
      subject: "Security alert: {{title}}",
      preheader: "Please review this important update to your KeedoHub account.",
      headline: "{{title}}",
      body: "Hi {{recipientName}},\n\n{{message}}",
      ctaLabel: "Review Account Security",
      footerNote: "KeedoHub will never ask for your password by email.",
    },
  },
  {
    id: "security.role_updated",
    name: "Role & Access Changed",
    category: "security",
    description: "Sent when a user's workspace or system role permissions are updated.",
    mappedEvents: ["security.role_updated"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "User Name", type: "string", sampleValue: "Adaeze Okafor", description: "Affected user." },
      { key: "message", label: "Change Summary", type: "string", sampleValue: "Your access permissions have been updated. Active sessions may require signing back in.", description: "Role change summary." },
      { key: "actionUrl", label: "Account URL", type: "url", sampleValue: "https://keedohub.com.ng/workspace", description: "Workspace link." },
    ],
    defaults: {
      subject: "Your KeedoHub role permissions changed",
      preheader: "Access level update on your KeedoHub account.",
      headline: "Role permissions updated",
      body: "Hi {{recipientName}},\n\n{{message}}",
      ctaLabel: "Open KeedoHub",
      footerNote: "If you did not expect this change, contact your workspace owner or Support.",
    },
  },
  {
    id: "security.admin_action",
    name: "Important Account Notification",
    category: "security",
    description: "Administrative notices, support ticket updates, and lifecycle notices.",
    mappedEvents: ["security.admin_action", "support.ticket_updated", "lifecycle.dormant", "lifecycle.returning"],
    hasCta: true,
    ctaUrlVariable: "actionUrl",
    protectedVariables: [],
    variables: [
      { key: "recipientName", label: "Recipient Name", type: "string", sampleValue: "Ziko Lomoyen", description: "Recipient name." },
      { key: "title", label: "Notice Title", type: "string", sampleValue: "Important notice from KeedoHub", description: "Subject/heading." },
      { key: "message", label: "Notice Body", type: "string", sampleValue: "There is an important update regarding your KeedoHub account or support ticket.", description: "Body details." },
      { key: "actionUrl", label: "Action URL", type: "url", sampleValue: "https://keedohub.com.ng/workspace", description: "Link inside app." },
    ],
    defaults: {
      subject: "{{title}}",
      preheader: "Account notice from KeedoHub.",
      headline: "{{title}}",
      body: "Hi {{recipientName}},\n\n{{message}}",
      ctaLabel: "Open KeedoHub",
      footerNote: "Sent by KeedoHub Operations.",
    },
  },
];

export function listEmailTemplateCatalog(): EmailTemplateDefinition[] {
  return [...EMAIL_TEMPLATE_CATALOG];
}

export function getEmailTemplateById(templateId: string): EmailTemplateDefinition | undefined {
  return EMAIL_TEMPLATE_CATALOG.find((t) => t.id === templateId);
}

export function resolveEmailTemplateForEvent(eventType: string): EmailTemplateDefinition | undefined {
  const clean = String(eventType || "").trim();
  const lower = clean.toLowerCase();
  return EMAIL_TEMPLATE_CATALOG.find(
    (t) => t.id === clean || t.mappedEvents.some((ev) => ev === clean || ev.toLowerCase() === lower)
  );
}

export function buildSampleVariablesForTemplate(def: EmailTemplateDefinition): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of def.variables) {
    out[v.key] = v.sampleValue;
  }
  return out;
}

export function interpolateTemplateText(
  template: string,
  variables: Record<string, string | undefined | null>
): string {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    return val === undefined || val === null ? "" : String(val);
  });
}

/**
 * Validates admin-edited template content before saving or publishing.
 * Enforces length bounds, CR/LF safety, and protected URL tokens.
 */
export function validateEmailTemplateContent(
  def: EmailTemplateDefinition,
  input: Partial<EmailTemplateEditableContent>
): { ok: true; value: EmailTemplateEditableContent } | { ok: false; error: string } {
  const subject = sanitizeSubjectLine(String(input.subject ?? "").trim());
  const preheader = String(input.preheader ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 180);
  const headline = String(input.headline ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  const body = String(input.body ?? "").trim().slice(0, 4000);
  const ctaLabel = def.hasCta ? String(input.ctaLabel ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 60) : undefined;
  const footerNote = String(input.footerNote ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 320);

  if (!subject || subject.length < 3) {
    return { ok: false, error: "Subject line must be at least 3 characters." };
  }
  if (subject.length > 180) {
    return { ok: false, error: "Subject line cannot exceed 180 characters." };
  }
  if (!headline) {
    return { ok: false, error: "Headline cannot be empty." };
  }
  if (!body || body.length < 10) {
    return { ok: false, error: "Email body must be at least 10 characters." };
  }

  // Enforce protected variables so security/auth/unsubscribe links can never be stripped.
  const combined = `${body}\n${footerNote}`;
  for (const protectedVar of def.protectedVariables) {
    const tokenPattern = new RegExp(`\\{\\{\\s*${protectedVar}\\s*\\}\\}`);
    const isCtaBound = def.hasCta && def.ctaUrlVariable === protectedVar && Boolean(ctaLabel);
    if (!isCtaBound && !tokenPattern.test(combined)) {
      return {
        ok: false,
        error: `Protected variable {{${protectedVar}}} is required in this template (keep it in the body, footer, or CTA).`,
      };
    }
  }

  // Reject raw HTML tags in editable copy fields — rendering always wraps escaped text safely.
  const rawHtmlPattern = /<\s*(script|iframe|object|embed|style|svg|img|a)\b/i;
  if (rawHtmlPattern.test(body) || rawHtmlPattern.test(headline) || rawHtmlPattern.test(subject)) {
    return {
      ok: false,
      error: "Raw HTML/script tags are not permitted in Email Studio copy fields. Use plain text and {{variables}}.",
    };
  }

  return {
    ok: true,
    value: {
      subject,
      preheader: preheader || undefined,
      headline,
      body,
      ctaLabel: ctaLabel || undefined,
      footerNote: footerNote || undefined,
    },
  };
}

/**
 * Renders a transactional email from a catalog template + optional published override.
 * Every variable value is HTML-escaped and URLs are sanitized to http:/https: only.
 */
export function renderEmailFromCatalog(params: {
  templateId: string;
  variables: Record<string, string | undefined | null>;
  override?: EmailTemplateOverrideLike | null;
  draftOverride?: Partial<EmailTemplateEditableContent> | null;
  testModeBanner?: { originalRecipient?: string; deliveredTo?: string } | null;
}): RenderedEmail & {
  templateId: string;
  usedOverride: boolean;
  versionNumber: number;
} {
  const def = getEmailTemplateById(params.templateId) || resolveEmailTemplateForEvent(params.templateId);
  if (!def) {
    const fallback = buildTransactionalEmail({
      eventType: params.templateId,
      title: String(params.variables.title || "KeedoHub Notification"),
      message: String(params.variables.message || ""),
      recipientName: params.variables.recipientName ? String(params.variables.recipientName) : undefined,
      actionUrl: params.variables.actionUrl ? String(params.variables.actionUrl) : null,
      actionLabel: params.variables.ctaLabel ? String(params.variables.ctaLabel) : "Open KeedoHub",
    });
    return { ...fallback, templateId: params.templateId, usedOverride: false, versionNumber: 0 };
  }

  const activeContent: EmailTemplateEditableContent = params.draftOverride
    ? {
        subject: params.draftOverride.subject || def.defaults.subject,
        preheader: params.draftOverride.preheader ?? def.defaults.preheader,
        headline: params.draftOverride.headline || def.defaults.headline,
        body: params.draftOverride.body || def.defaults.body,
        ctaLabel: params.draftOverride.ctaLabel ?? def.defaults.ctaLabel,
        footerNote: params.draftOverride.footerNote ?? def.defaults.footerNote,
      }
    : params.override && params.override.status === "published"
    ? {
        subject: params.override.subject,
        preheader: params.override.preheader,
        headline: params.override.headline,
        body: params.override.body,
        ctaLabel: params.override.ctaLabel,
        footerNote: params.override.footerNote,
      }
    : def.defaults;

  const usedOverride = Boolean(!params.draftOverride && params.override && params.override.status === "published");
  const versionNumber = usedOverride ? params.override!.versionNumber : 0;

  const rawActionUrl = def.ctaUrlVariable ? params.variables[def.ctaUrlVariable] : params.variables.actionUrl;
  const safeActionUrl = sanitizeEmailUrl(rawActionUrl ? String(rawActionUrl) : null);

  // Sanitize all URL-typed variables before interpolation so unsafe schemes (e.g. javascript:)
  // never appear in either HTML href attributes or plain-text body/footer copy.
  const urlVarKeys = new Set(def.variables.filter((v) => v.type === "url").map((v) => v.key));
  const safeVariables: Record<string, string | undefined | null> = { ...params.variables };
  for (const key of urlVarKeys) {
    if (safeVariables[key]) {
      safeVariables[key] = sanitizeEmailUrl(String(safeVariables[key])) || "";
    }
  }

  // Use sanitized values for HTML interpolation (strict escaping on all variable values).
  const safeSubject = sanitizeSubjectLine(interpolateTemplateText(activeContent.subject, safeVariables));
  const safePreheader = interpolateTemplateText(activeContent.preheader || "", safeVariables).trim();
  const safeHeadline = interpolateTemplateText(activeContent.headline, safeVariables).trim();
  const safeBodyText = interpolateTemplateText(activeContent.body, safeVariables).trim();
  const safeCtaLabel = activeContent.ctaLabel ? interpolateTemplateText(activeContent.ctaLabel, safeVariables).trim() : "";
  const safeFooter = interpolateTemplateText(activeContent.footerNote || "", safeVariables).trim();

  // Build HTML paragraphs safely (every character escaped before inserting <br>/<p>).
  const paragraphsHtml = safeBodyText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#27272a;">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`
    )
    .join("");

  const ctaHtml =
    def.hasCta && safeActionUrl && safeCtaLabel
      ? `<div style="margin:24px 0;">
           <a href="${escapeHtml(safeActionUrl)}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;background:#FF1E1E;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">
             ${escapeHtml(safeCtaLabel)}
           </a>
         </div>`
      : "";

  const categoryLabel =
    EMAIL_TEMPLATE_CATEGORIES.find((c) => c.id === def.category)?.label || "Notification";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(safeSubject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
  ${safePreheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(safePreheader)}</div>` : ""}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;border-bottom:1px solid #e4e4e7;background:#0b0b0e;">
        <span style="font-size:18px;font-weight:900;letter-spacing:-0.02em;color:#ffffff;">KEEDO<span style="color:#FF1E1E;">HUB</span></span>
        <span style="float:right;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1aa;margin-top:4px;">${escapeHtml(categoryLabel)}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;font-weight:800;color:#09090b;">${escapeHtml(safeHeadline)}</h1>
        ${paragraphsHtml}
        ${ctaHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px;background:#fafafa;border-top:1px solid #e4e4e7;">
        <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">${escapeHtml(safeFooter || "KeedoHub — Artist Career Operating Platform.")}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts = [
    safeHeadline,
    "",
    safeBodyText,
    def.hasCta && safeActionUrl && safeCtaLabel ? `\n${safeCtaLabel}: ${safeActionUrl}` : "",
    safeFooter ? `\n---\n${safeFooter}` : "",
  ].filter((part) => part !== undefined);

  let rendered: RenderedEmail = {
    subject: safeSubject,
    text: textParts.join("\n").trim(),
    html,
  };

  if (params.testModeBanner) {
    rendered = applyTestModeBanner(rendered, {
      originalRecipient: params.testModeBanner.originalRecipient || String(params.variables.recipientEmail || "sample@example.com"),
      deliveredTo: params.testModeBanner.deliveredTo || "configured test inbox",
    });
  }

  return {
    ...rendered,
    templateId: def.id,
    usedOverride,
    versionNumber,
  };
}

/**
 * Re-exports built-in renderer fallback check so tests and diagnostics can audit
 * coverage against real canonical notification events.
 */
export function auditEmailTemplateMappings(knownEvents: string[]): {
  totalTemplates: number;
  mappedTemplates: number;
  unmappedEvents: string[];
  legacyEvents: string[];
  categories: Array<{ id: EmailTemplateCategory; label: string; count: number }>;
} {
  const mappedSet = new Set<string>();
  for (const t of EMAIL_TEMPLATE_CATALOG) {
    for (const ev of t.mappedEvents) mappedSet.add(ev.toLowerCase());
  }
  const legacyEvents: string[] = [];
  const unmappedEvents: string[] = [];
  for (const ev of knownEvents) {
    const lower = ev.toLowerCase();
    if (lower.startsWith("brand.")) {
      legacyEvents.push(ev);
      continue;
    }
    if (!mappedSet.has(lower)) {
      unmappedEvents.push(ev);
    }
  }
  return {
    totalTemplates: EMAIL_TEMPLATE_CATALOG.length,
    mappedTemplates: EMAIL_TEMPLATE_CATALOG.filter((t) => t.mappedEvents.length > 0).length,
    unmappedEvents,
    legacyEvents,
    categories: EMAIL_TEMPLATE_CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      count: EMAIL_TEMPLATE_CATALOG.filter((t) => t.category === c.id).length,
    })),
  };
}

// Keep built-in builders referenced cleanly for parity audits
export const BUILT_IN_EMAIL_BUILDERS = {
  buildVerificationEmail,
  buildPasswordResetEmail,
  buildInvitationEmail,
  buildBillingEmail,
  buildTransactionalEmail,
} as const;
