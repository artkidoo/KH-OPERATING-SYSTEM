# KeedoHub — Connected Music Architecture & Setup Guide

KeedoHub is an **Artist Career Operating Platform** centered on:

`RELEASE → CREATE → PROMOTE → DISCOVER → GROW`

The member-facing **Connected Music** workspace focuses exclusively on the three core music destinations artists use to release and promote tracks:

1. **Spotify** (OAuth 2.0 + PKCE)
2. **Apple Music** (Server-signed ES256 MusicKit Developer Token + Browser MusicKit JS Music User Token)
3. **YouTube Music** (Google OAuth 2.0 + PKCE + Official YouTube Data API v3)

All KeedoHub release workflows — including Cover Artwork Milestone 1, Private Master Audio Vault, Public Release Hub (`/r/:slug`), Content Engine, Growth Hub, and Direct-to-Fan CRM — operate cleanly even with **0 connected streaming accounts**.

---

## 1. Security & Privacy Architecture

- **Server-Only Credentials & Tokens:** OAuth client secrets, Apple `.p8` signing keys, and user access/refresh/Music User tokens never leave the server and are never exposed to the client or Admin UI.
- **AES-256-GCM Encrypted Token Vault (`server/music/cryptoStore.ts`):** Connected tokens are encrypted at rest with AES-256-GCM using `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` (32+ chars required in production).
- **CSRF & PKCE Binding:** Spotify and YouTube Music OAuth flows issue a single-use server `state` coupled with PKCE (`S256` `code_challenge`) and a SHA-256-bound `HttpOnly; SameSite=None; Secure` (on HTTPS) `kh_music_oauth_nonce` cookie.
- **Strict AI Isolation:** Spotify, Apple Music, and YouTube Music API data is **never** passed to Gemini or KeedoHub Creative Brain. Campaign promo draft packs (`POST /api/workspaces/:workspaceId/connected-music/releases/:releaseId/campaign-drafts`) are generated strictly from KeedoHub release metadata and verified destination links.
- **Preserved Core Services:** Paystack/Flutterwave billing, Resend/SendGrid outbox delivery, Gemini Creative Intelligence, Private Master Audio Vault, and Studio Production jobs remain 100% intact.

---

## 2. Registered OAuth Redirect URIs (Configure Both Dev & Shared Origins)

Set `APP_URL` (or `APP_BASE_URL`) to your active origin so redirect URIs resolve deterministically without host spoofing.

### Development Environment (`https://ais-dev-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app`)
- **Spotify Callback:**
  `https://ais-dev-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app/api/connected-music/spotify/callback`
- **YouTube Music Callback:**
  `https://ais-dev-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app/api/connected-music/youtube_music/callback`

### Shared Environment (`https://ais-pre-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app`)
- **Spotify Callback:**
  `https://ais-pre-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app/api/connected-music/spotify/callback`
- **YouTube Music Callback:**
  `https://ais-pre-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app/api/connected-music/youtube_music/callback`

---

## 3. Platform-Specific Rules & Honest Capabilities

### Spotify (`server/music/spotifyProvider.ts`)
- **Env Vars:** `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_APP_TIER` (`personal` | `business`), `SPOTIFY_PERSONAL_ALLOWLIST_EMAILS`.
- **Personal vs Business Isolation:**
  - `personal` (Development Mode): Restricted strictly to explicitly allowlisted artist/team emails (`SPOTIFY_PERSONAL_ALLOWLIST_EMAILS`); public rollout (`publicProductionAllowed`) is blocked.
  - `business`: Unlocks public artist rollout once approved for Spotify Extended Quota Mode.
- **Honest Boundary:** Official Web API grants catalogue search, profile check, and user-initiated playlist management — **not** private Spotify for Artists stream analytics.

### Apple Music (`server/music/appleMusicProvider.ts`)
- **Env Vars:** `APPLE_MUSIC_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, `APPLE_MUSIC_PRIVATE_KEY` (EC P-256 `.p8` PEM or escaped `\n`), optional `APPLE_MUSIC_STOREFRONT` (default `us`), optional `APPLE_MUSIC_APP_NAME`.
- **Signing:** Node native `crypto.sign("sha256", ..., { key, dsaEncoding: "ieee-p1363" })` signs short-lived `ES256` Developer Tokens server-side.
- **Browser Auth:** Loads Apple MusicKit JS v3 on demand, requests a Music User Token (`authorize()`), and persists it server-side encrypted via `POST /api/workspaces/:workspaceId/connected-music/apple_music/musickit-complete`.

### YouTube Music (`server/music/youtubeMusicProvider.ts`)
- **Env Vars:** `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` (falls back cleanly to `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` if configured).
- **Honest Boundary:** Uses **only** official Google OAuth 2.0 + **YouTube Data API v3** (`youtube.readonly`, `youtube`) for channel verification, video/release search returning paired `youtube.com` and `music.youtube.com` URLs, and user-initiated playlists.
- **Disconnect Revocation:** Revokes tokens upstream via `https://oauth2.googleapis.com/revoke`.
- **No Unofficial Scraping:** Never scrapes YouTube Music private listening history or fabricates stream metrics.

---

## 4. KH Distribution Readiness Blueprint
- See [`docs/KH_DISTRIBUTION_READINESS.md`](KH_DISTRIBUTION_READINESS.md) for the white-label/API distribution partner evaluation, DDEX ERN/DSR architecture, KeedoHub single-`Release` reuse map, and explicit Rights & Earnings capability boundaries (assessment only; no live distribution active).

