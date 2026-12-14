# KeedoHub Integrations Inventory

Factual audit of every external service, gateway, and connector referenced in the KeedoHub codebase (`providerRegistry.ts`, `server/billing/`, `server/ai/`, `server/integrations/`, `src/integrations/`).

## Classification Key

- **Implemented in code; credential-gated and not live-verified here**: Server SDK/HTTP calls exist, but this repository task did not validate credentials or a real provider response.
- **UI + Metadata Registry Only**: Provider appears in the Integration Hub catalog, but no external OAuth client, token exchange, webhook handler, or upstream sync API call is wired. A saved record is not an authenticated or operational connection.

---

## 1. Platform Core Runtime Integrations

| Provider | Classification | Server Implementation | Required Env Vars | Scope / Purpose |
|---|---|---|---|---|
| **Paystack** | Implemented in code; credential-gated and not live-verified here | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `PAYSTACK_SECRET_KEY` | Membership checkout initialization, transaction verification, HMAC webhook verification (`x-paystack-signature`). |
| **Flutterwave** | Implemented in code; credential-gated and not live-verified here | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `FLW_SECRET_KEY`, `FLW_SECRET_HASH` | Membership checkout initialization, transaction verification, webhook verification (`verif-hash`). |
| **Google Gemini (`@google/genai`)** | Implemented in code; credential-gated and not live-verified here | `server/ai/geminiClient.ts`, `server/ai/aiRoutes.ts`, `server/ai/artistArtworkRoutes.ts`, `server/routes.ts` | `GEMINI_API_KEY`, optional `GEMINI_TEXT_MODEL` | Creative Brain, Growth Overview enhancement, and Artist Artwork Studio concept/image generation; deterministic non-AI fallback when key is absent. |
| **Resend / SendGrid (Transactional Email)** | Implemented in code; credential-gated and not live-verified here | `server/notifications/emailDeliveryService.ts`, `server/notifications/notificationService.ts` | `RESEND_API_KEY` or `SENDGRID_API_KEY`, optional `EMAIL_FROM`, `EMAIL_DELIVERY_MODE` | Notification outbox transactional email delivery (verification, billing, production/release alerts) with honest `disabled`/`sandbox` modes when unconfigured. |

---

## 2. Workspace Integrations Hub Providers (25 Catalog Entries in `src/integrations/providerRegistry.ts`)

All 25 workspace connector entries below operate strictly as **Metadata Configuration & Audit Registry (`workspaceConnectorsMode: "metadata_only"`)**. They do not authenticate, upload, publish, send messages, or synchronize with providers. Provider scope lists are empty and auto-sync is disabled. Credentials alone do not enable them; each requires an implemented and validated provider flow. The `Auth Model in Registry` column is historical/planned metadata, not an available connection method, and `campaign` entries in `Target Entities` reflect historical registry labels (campaign write routes are retired in favor of Projects). UI actions save or remove references only; no test-connection or sync controls are exposed.

| Category | Provider ID | Name | Auth Model in Registry | Classification | Target Entities |
|---|---|---|---|---|---|
| Social | `youtube` | YouTube Channel & Video References | `oauth2` | UI + Metadata Registry Only (not an active connection) | `content`, `analytics` |
| Social | `instagram` | Instagram Professional | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `analytics` |
| Social | `tiktok` | TikTok for Artists & Creators | `oauth2` (planned) | UI + Metadata Registry Only | `content`, `analytics` |
| Social | `meta_facebook` | Meta / Facebook Pages & Ads | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Social | `twitter_x` | X / Twitter API v2 | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `campaign` |
| Social | `linkedin` | LinkedIn Artist & Creator | `oauth2` (planned) | UI + Metadata Registry Only | `campaign`, `analytics` |
| Music & DSPs | `spotify` | Spotify Catalog References | `oauth2` | UI + Metadata Registry Only (not an active connection) | `release`, `analytics` |
| Music & DSPs | `apple_music` | Apple Music Catalog References | `api_key` | UI + Metadata Registry Only (not an active connection) | `release`, `analytics` |
| Music & DSPs | `audiomack` | Audiomack Creators | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Music & DSPs | `soundcloud` | SoundCloud for Artists | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Music & DSPs | `youtube_music` | YouTube Music Link References | `oauth2` | UI + Metadata Registry Only (not an active connection) | `release`, `analytics` |
| Cloud Storage | `google_drive` | Google Drive References | `oauth2` (planned) | UI + Metadata Registry Only | `content`, `release` |
| Cloud Storage | `dropbox` | Dropbox References | `oauth2` (planned) | UI + Metadata Registry Only | `content`, `release` |
| Cloud Storage | `aws_s3` | AWS S3 / Cloudflare R2 | `api_key` | UI + Metadata Registry Only (requires external credentials) | `content`, `release` |
| Email & Messaging | `resend` | Resend Reference | `api_key` (planned) | UI + Metadata Registry Only | `campaign` |
| Email & Messaging | `sendgrid` | Twilio SendGrid Marketing | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Email & Messaging | `postmark` | Postmark by ActiveCampaign | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign` |
| Email & Messaging | `twilio` | Twilio SMS & WhatsApp | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign` |
| Analytics | `google_analytics` | Google Analytics 4 (GA4) | `api_key` | UI + Metadata Registry Only (requires external credentials) | `analytics`, `campaign` |
| Analytics | `plausible` | Plausible Privacy Analytics | `api_key` | UI + Metadata Registry Only (requires external credentials) | `analytics` |
| Analytics | `mixpanel` | Mixpanel Product Analytics | `api_key` | UI + Metadata Registry Only (requires external credentials) | `analytics`, `campaign` |
| Analytics | `meta_pixel` | Meta Conversions API (CAPI) | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Payments (Merch/Revenue) | `stripe` | Stripe Connect & Checkout | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Payments (Merch/Revenue) | `paystack` | Paystack Reference | `api_key` (planned) | UI + Metadata Registry Only; separate membership billing code is not live-verified | `campaign`, `analytics` |
| Payments (Merch/Revenue) | `flutterwave` | Flutterwave Reference | `api_key` (planned) | UI + Metadata Registry Only; separate membership billing code is not live-verified | `campaign`, `analytics` |

### Verification boundary

The presence of server credential checks, an SDK call, or webhook-verification code does not establish a successful production connection. No live Paystack, Flutterwave, Resend, SendGrid, or Gemini provider response was verified in this repository sandbox. No R2/S3 object-storage adapter, Sentry, PostHog, Spotify/Apple Music catalog API, or YouTube OAuth integration is implemented (note that Resend/SendGrid in Section 1 covers transactional outbox email only, whereas the Workspace Hub marketing email entries in Section 2 remain metadata-only). See [ARTIST_ONLY_RETIREMENT.md](./ARTIST_ONLY_RETIREMENT.md) for the active truth table and external blockers.
