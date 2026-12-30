# KeedoHub Integrations Inventory

Factual audit of every external service, gateway, and connector referenced in the KeedoHub codebase (`providerRegistry.ts`, `server/billing/`, `server/ai/`, `server/music/`, `server/integrations/`, `src/integrations/`). See [`INTEGRATIONS.md`](./INTEGRATIONS.md) for setup details and OAuth callback URIs.

---

## 1. Platform Core Runtime Services

| Provider | Classification | Server Implementation | Required Env Vars | Scope / Purpose |
|---|---|---|---|---|
| **Paystack** | Active platform gateway; credential-gated (sole supported payment provider) | `server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts` | `PAYSTACK_SECRET_KEY` | Membership checkout initialization, transaction verification, HMAC webhook verification (`x-paystack-signature`). |
| **Flutterwave** | Retired; historical records preserved in ledger | None (routes retired) | None (removed from active requirements) | Former payment gateway; retired in billing consolidation. Historical transactions retained for record-keeping. |
| **Google Gemini (`@google/genai`)** | Implemented in code; credential-gated (deterministic fallback active when unset) | `server/ai/geminiClient.ts`, `server/ai/aiRoutes.ts`, `server/ai/artistArtworkRoutes.ts`, `server/routes.ts` | `GEMINI_API_KEY`, optional `GEMINI_TEXT_MODEL` | Creative Brain, Growth Overview enhancement, and Artist Artwork Studio concept/image generation. Never receives streaming provider data. |
| **Resend (Transactional Email)** | Implemented in code; credential-gated (`disabled`/`sandbox` fallback when unset). **SendGrid is not implemented.** | `server/notifications/emailDeliveryService.ts`, `server/notifications/emailTemplateCatalog.ts`, `server/notifications/notificationService.ts`, `server/routes/emailStudioRoutes.ts` | `RESEND_API_KEY`, optional `EMAIL_FROM`, `EMAIL_DELIVERY_MODE`, `EMAIL_TEST_RECIPIENT` | Outbox transactional email delivery & Admin HQ Email Studio across 6 categories (Account, Membership, Release, Creative Production, Documents, Security). Test sends are locked server-side to `EMAIL_TEST_RECIPIENT`. |

---

## 2. Connected Music Integrations (3 Canonical Music Platforms in `src/integrations/providerRegistry.ts`)

| Provider ID | Name | Auth Protocol | Server Implementation | Required Env Vars | Capabilities & Boundaries |
|---|---|---|---|---|---|
| `spotify` | **Spotify** | OAuth 2.0 Authorization Code + PKCE | `server/music/spotifyProvider.ts`, `server/music/musicConnectionManager.ts`, `server/music/musicRoutes.ts` | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_APP_TIER`, `SPOTIFY_PERSONAL_ALLOWLIST_EMAILS`, `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Official profile verification, catalogue lookup, release destination attachment, playlist creation/adds. Personal tier enforces allowlist isolation; Business tier unlocks public rollout. Does not access private Spotify for Artists stream analytics. |
| `apple_music` | **Apple Music** | Server-signed `ES256` JWT Developer Token + Apple MusicKit JS User Token | `server/music/appleMusicProvider.ts`, `server/music/musicConnectionManager.ts`, `server/music/musicRoutes.ts` | `APPLE_MUSIC_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, `APPLE_MUSIC_PRIVATE_KEY`, optional `APPLE_MUSIC_STOREFRONT`, `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Storefront-aware catalogue search, verified release link attachment, and Music User Token library playlist creation. Does not access private Apple Music for Artists payout reports. |
| `youtube_music` | **YouTube Music** | Google OAuth 2.0 + PKCE + YouTube Data API v3 | `server/music/youtubeMusicProvider.ts`, `server/music/musicConnectionManager.ts`, `server/music/musicRoutes.ts` | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` (or `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`), `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Official YouTube channel verification, track/video discovery returning both `youtube.com` and `music.youtube.com` URLs, user-initiated playlists, upstream revocation on disconnect. Subject to Google API daily quota; manual fallback always supported. |
