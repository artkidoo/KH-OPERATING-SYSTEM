# KeedoHub Integrations Inventory

Factual audit of every external service, gateway, and connector referenced in the KeedoHub codebase (`providerRegistry.ts`, `server/billing/`, `server/ai/`, `server/integrations/`, `src/integrations/`).

## Classification Key

- **Implemented & credential-gated**: Real server SDK/HTTP calls exist, activated by server environment variables.
- **UI + Metadata Registry Only (`requires external credentials`)**: Provider appears in the Integration Hub catalog with scopes/metadata storage, but no external OAuth client, token exchange, webhook handler, or upstream sync API call is wired yet.

---

## 1. Platform Core Runtime Integrations

| Provider | Classification | Server Implementation | Required Env Vars | Scope / Purpose |
|---|---|---|---|---|
| **Paystack** | Implemented & credential-gated | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `PAYSTACK_SECRET_KEY` | Membership checkout initialization, transaction verification, HMAC webhook verification (`x-paystack-signature`). |
| **Flutterwave** | Implemented & credential-gated | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `FLW_SECRET_KEY`, `FLW_SECRET_HASH` | Membership checkout initialization, transaction verification, webhook verification (`verif-hash`). |
| **Google Gemini (`@google/genai`)** | Implemented & credential-gated | `server/ai/geminiClient.ts`, `server/routes.ts` (`/api/ai/*`) | `GEMINI_API_KEY`, optional `GEMINI_TEXT_MODEL` | Creative Brain assistant, release/brand recommendations, studio brief assist; deterministic non-AI fallback when key is absent. |

---

## 2. Workspace Integrations Hub Providers (25 Catalog Entries in `src/integrations/providerRegistry.ts`)

All 25 workspace connector entries below operate strictly as **Metadata Configuration & Audit Registry (`workspaceConnectorsMode: "metadata_only"`)**. No pre-seeded fake connections are generated, and live OAuth/sync endpoints require configuring per-provider external OAuth/API credentials and upstream SDKs in a dedicated integration phase.

| Category | Provider ID | Name | Auth Model in Registry | Classification | Target Entities |
|---|---|---|---|---|---|
| Social | `youtube` | YouTube & Shorts | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `analytics` |
| Social | `instagram` | Instagram Professional | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `analytics` |
| Social | `tiktok` | TikTok for Creators & Business | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `analytics` |
| Social | `meta_facebook` | Meta / Facebook Pages & Ads | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Social | `twitter_x` | X / Twitter API v2 | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `campaign` |
| Social | `linkedin` | LinkedIn Company & Creator | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Music & DSPs | `spotify` | Spotify for Artists API | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Music & DSPs | `apple_music` | Apple Music / MusicKit | `api_key` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Music & DSPs | `audiomack` | Audiomack Creators | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Music & DSPs | `soundcloud` | SoundCloud for Artists | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Music & DSPs | `youtube_music` | YouTube Music & Content ID | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `release`, `analytics` |
| Cloud Storage | `google_drive` | Google Drive for Enterprise | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `release` |
| Cloud Storage | `dropbox` | Dropbox Studio Vault | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `content`, `release` |
| Cloud Storage | `aws_s3` | AWS S3 / Cloudflare R2 | `api_key` | UI + Metadata Registry Only (requires external credentials) | `content`, `release` |
| Email & Messaging | `resend` | Resend Modern Email API | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign` |
| Email & Messaging | `sendgrid` | Twilio SendGrid Marketing | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Email & Messaging | `postmark` | Postmark by ActiveCampaign | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign` |
| Email & Messaging | `twilio` | Twilio SMS & WhatsApp | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign` |
| Analytics | `google_analytics` | Google Analytics 4 (GA4) | `api_key` | UI + Metadata Registry Only (requires external credentials) | `analytics`, `campaign` |
| Analytics | `plausible` | Plausible Privacy Analytics | `api_key` | UI + Metadata Registry Only (requires external credentials) | `analytics` |
| Analytics | `mixpanel` | Mixpanel Product Analytics | `api_key` | UI + Metadata Registry Only (requires external credentials) | `analytics`, `campaign` |
| Analytics | `meta_pixel` | Meta Conversions API (CAPI) | `api_key` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Payments (Merch/Revenue) | `stripe` | Stripe Connect & Checkout | `oauth2` | UI + Metadata Registry Only (requires external credentials) | `campaign`, `analytics` |
| Payments (Merch/Revenue) | `paystack` | Paystack Africa Direct (workspace payouts/splits) | `api_key` | UI + Metadata Registry Only (membership checkout implemented separately in `server/billing/`) | `campaign`, `analytics` |
| Payments (Merch/Revenue) | `flutterwave` | Flutterwave Global Africa (workspace payouts/splits) | `api_key` | UI + Metadata Registry Only (membership checkout implemented separately in `server/billing/`) | `campaign`, `analytics` |
