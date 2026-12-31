import crypto from "crypto";
import type { Router, Response, Request } from "express";
type AuthenticatedRequest = Request & { user?: any };
import {
  buildProviderCallbackUriSafe,
  OAUTH_NONCE_COOKIE_NAME,
  parseCookies,
} from "./cryptoStore";
import {
  assertValidMusicProvider,
  musicConnectionManager,
} from "./musicConnectionManager";
import { MusicProviderError } from "./types";
import { db } from "../db";

interface MusicRouteDeps {
  requireAuth: any;
  requireWorkspaceAccess: any;
  requireWorkspaceIdentity: any;
  requireAdmin: any;
  canManageWorkspace: (user: any, workspaceId: string) => boolean;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

function sendProviderError(res: Response, err: any) {
  if (err instanceof MusicProviderError) {
    if (err.retryAfterSeconds) {
      res.setHeader("Retry-After", String(err.retryAfterSeconds));
    }
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      provider: err.provider,
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
    });
  }
  return res.status(500).json({ error: err?.message || "Connected Music operation failed" });
}

function renderOAuthCallbackHtml(payload: {
  ok: boolean;
  provider: string;
  errorCode?: string;
  message: string;
}): { html: string; scriptHash: string } {
  const safePayload = JSON.stringify({
    type: payload.ok ? "OAUTH_AUTH_SUCCESS" : "OAUTH_AUTH_ERROR",
    provider: payload.provider,
    ...(payload.errorCode ? { code: payload.errorCode } : {}),
    message: payload.message,
  });

  const scriptBody = `(function(){var data=${safePayload};try{if(window.opener){window.opener.postMessage(data,window.location.origin);}}catch(e){}try{window.close();}catch(e){}})();`;
  const digest = crypto.createHash("sha256").update(scriptBody, "utf8").digest("base64");
  const scriptHash = `'sha256-${digest}'`;

  const title = payload.ok ? "Account Connected" : "Connection Not Completed";
  const escapedMessage = payload.message
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>KeedoHub Connected Music — ${title}</title>
  <style>
    body{margin:0;background:#080808;color:#F1EEE7;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;}
    .card{max-width:420px;width:100%;background:#171717;border:1px solid #2b2b2b;border-radius:16px;padding:24px;box-sizing:border-box;}
    .badge{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:4px 10px;border-radius:6px;background:${payload.ok ? "#064e3b" : "#450a0a"};color:${payload.ok ? "#6ee7b7" : "#fca5a5"};margin-bottom:12px;}
    h1{margin:0 0 8px;font-size:18px;}
    p{margin:0;font-size:14px;line-height:1.5;color:#a1a1aa;}
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${title}</div>
    <h1>KeedoHub Connected Music</h1>
    <p>${escapedMessage}</p>
  </div>
  <script>${scriptBody}</script>
</body>
</html>`;

  return { html, scriptHash };
}

export function registerConnectedMusicRoutes(apiRouter: Router, deps: MusicRouteDeps) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    canManageWorkspace,
    canEditWorkspaceContent,
  } = deps;

  // Workspace Connected Music Dashboard
  apiRouter.get(
    "/workspaces/:workspaceId/connected-music",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = musicConnectionManager.getWorkspaceDashboard(req.params.workspaceId, req);
        return res.json({ success: true, ...data });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Start OAuth 2.0 + PKCE flow for Spotify or YouTube Music
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/:provider/oauth/start",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { workspaceId } = req.params;
        if (!canManageWorkspace(req.user!, workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Only workspace owners or admins can connect streaming platforms.",
          });
        }

        const provider = assertValidMusicProvider(req.params.provider);
        const requestedScopes = Array.isArray(req.body?.scopes)
          ? req.body.scopes.map((s: any) => String(s))
          : undefined;

        const started = await musicConnectionManager.initiateOAuthFlow({
          workspaceId,
          userId: req.user!.id,
          userEmail: req.user!.email,
          provider,
          requestedScopes,
          req,
        });

        const isHttps =
          req.secure ||
          req.headers["x-forwarded-proto"] === "https" ||
          started.redirectUri.startsWith("https://");

        res.cookie(OAUTH_NONCE_COOKIE_NAME, started.nonceCookieValue, {
          httpOnly: true,
          secure: isHttps,
          sameSite: isHttps ? "none" : "lax",
          path: "/",
          maxAge: 600 * 1000,
        });

        return res.json({
          success: true,
          provider,
          authorizeUrl: started.authorizeUrl,
          redirectUri: started.redirectUri,
          expiresAt: started.expiresAt,
        });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Apple MusicKit short-lived ES256 developer token endpoint
  apiRouter.get(
    "/workspaces/:workspaceId/connected-music/apple_music/musickit-config",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Only workspace owners or admins can configure Apple Music.",
          });
        }
        const cfg = musicConnectionManager.getAppleMusicKitConfig();
        return res.json({ success: true, ...cfg });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Apple MusicKit web completion storing Music User Token encrypted on server
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/apple_music/musickit-complete",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { workspaceId } = req.params;
        if (!canManageWorkspace(req.user!, workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Only workspace owners or admins can connect Apple Music.",
          });
        }
        const connection = await musicConnectionManager.completeAppleMusicKit({
          workspaceId,
          userId: req.user!.id,
          musicUserToken: req.body?.musicUserToken,
          storefront: req.body?.storefront,
          developerTokenExpiresAt: req.body?.developerTokenExpiresAt,
        });
        return res.json({ success: true, connection });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Disconnect & clear tokens (with provider revocation where supported)
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/:provider/disconnect",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { workspaceId } = req.params;
        if (!canManageWorkspace(req.user!, workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Only workspace owners or admins can disconnect platforms.",
          });
        }
        const provider = assertValidMusicProvider(req.params.provider);
        const connection = await musicConnectionManager.disconnectProvider(
          workspaceId,
          req.user!.id,
          provider
        );
        return res.json({ success: true, connection });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Verify / refresh token health (editors/owners only to prevent quota abuse by viewers)
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/:provider/verify",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to verify connected platform tokens.",
          });
        }
        const provider = assertValidMusicProvider(req.params.provider);
        const connection = await musicConnectionManager.verifyConnection(
          req.params.workspaceId,
          provider
        );
        return res.json({ success: true, connection });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Search catalogue on connected provider (editors/owners only to protect YouTube/DSP daily quotas)
  apiRouter.get(
    "/workspaces/:workspaceId/connected-music/:provider/search",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to run upstream catalogue searches.",
          });
        }
        const provider = assertValidMusicProvider(req.params.provider);
        const q = String(req.query.q || "").trim();
        const kindRaw = String(req.query.kind || "track").trim().toLowerCase();
        const kind = kindRaw === "album" || kindRaw === "artist" ? kindRaw : "track";
        const items = await musicConnectionManager.searchCatalog({
          workspaceId: req.params.workspaceId,
          provider,
          query: q,
          kind,
        });
        return res.json({ success: true, provider, items });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Create user-initiated playlist campaign
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/:provider/playlists",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { workspaceId } = req.params;
        if (!canEditWorkspaceContent(req.user!, workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to create connected playlists.",
          });
        }
        const provider = assertValidMusicProvider(req.params.provider);
        const rawPrivacy = String(req.body?.privacyStatus || "").trim().toLowerCase();
        const privacyStatus =
          rawPrivacy === "public" || rawPrivacy === "unlisted" || rawPrivacy === "private"
            ? rawPrivacy
            : undefined;
        const playlist = await musicConnectionManager.createPlaylist({
          workspaceId,
          userId: req.user!.id,
          provider,
          title: req.body?.title,
          description: req.body?.description,
          isPublic: req.body?.isPublic,
          privacyStatus,
          itemIds: Array.isArray(req.body?.itemIds) ? req.body.itemIds : undefined,
        });
        return res.status(201).json({ success: true, playlist });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Attach verified or artist-supplied destination URL to a release
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/releases/:releaseId/attach-destination",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { workspaceId, releaseId } = req.params;
        if (!canEditWorkspaceContent(req.user!, workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to update release destinations.",
          });
        }
        const platformRaw = String(req.body?.platform || "").trim();
        if (!["spotify", "appleMusic", "youtubeMusic"].includes(platformRaw)) {
          return res.status(400).json({
            error: "platform must be spotify, appleMusic, or youtubeMusic",
          });
        }
        const release = musicConnectionManager.attachReleaseDestination({
          workspaceId,
          userId: req.user!.id,
          releaseId,
          platform: platformRaw as "spotify" | "appleMusic" | "youtubeMusic",
          url: req.body?.url || "",
          source: req.body?.source,
          externalId: req.body?.externalId,
          titleMatched: req.body?.titleMatched,
        });
        await db.flushPersistence();
        return res.json({ success: true, release });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // Generate draft promotional campaign content pack (never auto-publishes, zero AI calls on DSP data)
  apiRouter.post(
    "/workspaces/:workspaceId/connected-music/releases/:releaseId/campaign-drafts",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { workspaceId, releaseId } = req.params;
        if (!canEditWorkspaceContent(req.user!, workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to create release promo drafts.",
          });
        }
        const drafts = musicConnectionManager.generateReleaseCampaignDraftPack({
          workspaceId,
          userId: req.user!.id,
          releaseId,
        });
        await db.flushPersistence();
        return res.status(201).json({ success: true, drafts });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );

  // OAuth Callback (Browser redirect from Spotify / Google)
  apiRouter.get(
    ["/connected-music/:provider/callback", "/connected-music/:provider/callback/"],
    async (req: Request, res: Response) => {
      let provider: string = String(req.params.provider || "");
      const isHttps =
        req.secure ||
        req.headers["x-forwarded-proto"] === "https" ||
        req.protocol === "https";
      const clearNonceCookie = () => {
        res.clearCookie(OAUTH_NONCE_COOKIE_NAME, {
          path: "/",
          httpOnly: true,
          secure: isHttps,
          sameSite: isHttps ? "none" : "lax",
        });
      };

      try {
        const validProvider = assertValidMusicProvider(provider);
        provider = validProvider;

        const oauthError = String(req.query.error || "").trim();
        if (oauthError) {
          clearNonceCookie();
          const desc = String(req.query.error_description || oauthError);
          const rendered = renderOAuthCallbackHtml({
            ok: false,
            provider: validProvider,
            errorCode: oauthError,
            message: `Authorization was declined or interrupted (${desc}). You can close this window.`,
          });
          res.setHeader(
            "Content-Security-Policy",
            `default-src 'self'; script-src ${rendered.scriptHash}; style-src 'unsafe-inline'; base-uri 'self'`
          );
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).type("html").send(rendered.html);
        }

        const code = String(req.query.code || "").trim();
        const state = String(req.query.state || "").trim();
        if (!code || !state) {
          clearNonceCookie();
          const rendered = renderOAuthCallbackHtml({
            ok: false,
            provider: validProvider,
            errorCode: "MISSING_CODE",
            message: "Missing authorization code or state from provider callback.",
          });
          res.setHeader(
            "Content-Security-Policy",
            `default-src 'self'; script-src ${rendered.scriptHash}; style-src 'unsafe-inline'; base-uri 'self'`
          );
          return res.status(400).type("html").send(rendered.html);
        }

        const cookies = parseCookies(req.headers.cookie);
        const nonceCookie = cookies[OAUTH_NONCE_COOKIE_NAME];

        const conn = await musicConnectionManager.completeOAuthCallback({
          provider: validProvider,
          code,
          state,
          nonceCookie,
        });

        // Clear nonce cookie after single-use completion
        clearNonceCookie();

        const rendered = renderOAuthCallbackHtml({
          ok: true,
          provider: validProvider,
          message: `Connected ${conn.accountDisplayName || validProvider}. Returning to KeedoHub...`,
        });
        res.setHeader(
          "Content-Security-Policy",
          `default-src 'self'; script-src ${rendered.scriptHash}; style-src 'unsafe-inline'; base-uri 'self'`
        );
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).type("html").send(rendered.html);
      } catch (err: any) {
        clearNonceCookie();
        const rendered = renderOAuthCallbackHtml({
          ok: false,
          provider,
          errorCode: err instanceof MusicProviderError ? err.code : "OAUTH_FAILED",
          message: err?.message || "Failed to verify OAuth connection.",
        });
        res.setHeader(
          "Content-Security-Policy",
          `default-src 'self'; script-src ${rendered.scriptHash}; style-src 'unsafe-inline'; base-uri 'self'`
        );
        res.setHeader("Cache-Control", "no-store");
        const rawCode = err instanceof MusicProviderError ? err.statusCode : 400;
        const safeStatus = rawCode >= 502 && rawCode <= 504 ? 500 : rawCode;
        return res.status(safeStatus).type("html").send(rendered.html);
      }
    }
  );

  // Admin Connected Music Diagnostics (never leaks user tokens or secrets)
  apiRouter.get(
    "/admin/connected-music/diagnostics",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const diagnostics = musicConnectionManager.getAdminDiagnostics(req);
        return res.json({
          success: true,
          diagnostics,
          expectedCallbacks: {
            spotify: buildProviderCallbackUriSafe("spotify", req) || null,
            youtube_music: buildProviderCallbackUriSafe("youtube_music", req) || null,
          },
        });
      } catch (err: any) {
        return sendProviderError(res, err);
      }
    }
  );
}
