# KeedoHub Integrations Inventory

Factual audit of every external service, gateway, and connector referenced in the KeedoHub codebase (`providerRegistry.ts`, `server/billing/`, `server/ai/`, `server/music/`, `server/integrations/`, `src/integrations/`). See [`INTEGRATIONS.md`](./INTEGRATIONS.md) for setup details and OAuth callback URIs.

---

## 1. Platform Core Runtime Services

| Provider | Classification | Server Implementation | Required Env Vars | Scope / Purpose |
|---|---|---|---|---|
| **Paystack** | Implemented in code; credential-gated (unverified against live gateway in sandbox) | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `PAYSTACK_SECRET_KEY` | Membership checkout initialization, transaction verification, HMAC webhook verification (`x-paystack-signature`). |
| **Flutterwave** | Implemented in code; credential-gated (unverified against live gateway in sandbox) | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `FLW_SECRET_KEY`, `FLW_SECRET_HASH` | Membership checkout initialization, transaction verification, webhook verification (`verif-hash`). |
| **Google Gemini (`@google/genai`)** | Implemented in code; credential-gated (deterministic fallback active when unset) | `server/ai/geminiClient.ts`, `server/ai/aiRoutes.ts`, `server/ai/artistArtworkRoutes.ts`, `server/routes.ts` | `GEMINI_API_KEY`, optional `GEMINI_TEXT_MODEL` | Creative Brain, Growth Overview enhancement, and Artist Artwork Studio concept/image generation. Never receives streaming provider data. |
| **Resend / SendGrid (Transactional Email)** | Implemented in code; credential-gated (`disabled`/`sandbox` fallback when unset) | `server/notifications/emailDeliveryService.ts`, `server/notifications/notificationService.ts` | `RESEND_API_KEY` or `SENDGRID_API_KEY`, optional `EMAIL_FROM`, `EMAIL_DELIVERY_MODE` | Notification outbox transactional email delivery (verification, billing, production/release alerts). |

---

## 2. Connected Music Integrations (3 Canonical Music Platforms in `src/integrations/providerRegistry.ts`)

| Provider ID | Name | Auth Protocol | Server Implementation | Required Env Vars | Capabilities & Boundaries |
|---|---|---|---|---|---|
| `spotify` | **Spotify** | OAuth 2.0 Authorization Code + PKCE | `server/music/spotifyProvider.ts`, `server/music/musicConnectionManager.ts`, `server/music/musicRoutes.ts` | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_APP_TIER`, `SPOTIFY_PERSONAL_ALLOWLIST_EMAILS`, `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Official profile verification, catalogue lookup, release destination attachment, playlist creation/adds. Personal tier enforces allowlist isolation; Business tier unlocks public rollout. Does not access private Spotify for Artists stream analytics. |
| `apple_music` | **Apple Music** | Server-signed `ES256` JWT Developer Token + Apple MusicKit JS User Token | `server/music/appleMusicProvider.ts`, `server/music/musicConnectionManager.ts`, `server/music/musicRoutes.ts` | `APPLE_MUSIC_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, `APPLE_MUSIC_PRIVATE_KEY`, optional `APPLE_MUSIC_STOREFRONT`, `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Storefront-aware catalogue search, verified release link attachment, and Music User Token library playlist creation. Does not access private Apple Music for Artists payout reports. |
| `youtube_music` | **YouTube Music** | Google OAuth 2.0 + PKCE + YouTube Data API v3 | `server/music/youtubeMusicProvider.ts`, `server/music/musicConnectionManager.ts`, `server/music/musicRoutes.ts` | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` (or `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`), `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Official YouTube channel verification, track/video discovery returning both `youtube.com` and `music.youtube.com` URLs, user-initiated playlists, upstream revocation on disconnect. Subject to Google API daily quota; manual fallback always supported. |
