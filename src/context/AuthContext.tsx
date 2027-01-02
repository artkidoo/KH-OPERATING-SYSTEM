import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { User, Workspace, OnboardingPayload } from "../types";
import { api, getStoredToken, setStoredToken, AUTH_EXPIRED_EVENT } from "../services/api";
import {
  clearPendingPublicHandoff,
  collectLocalCulturePreferencesForHandoff,
  readPendingPublicHandoff,
} from "../utils/publicHandoff";
import { clearAuthorizedImageCache } from "../utils/smartImage";

interface OnboardingModalOptions {
  isNewAccount?: boolean;
  defaultIdentity?: "artist";
  existingWorkspaceId?: string;
}

function artistWorkspacesOnly(workspaces: Workspace[] | null | undefined): Workspace[] {
  return (workspaces || []).filter((workspace) => workspace.identityType === "artist");
}

function activeArtistWorkspace(
  candidate: Workspace | null | undefined,
  workspaces: Workspace[],
  defaultWorkspaceId?: string
): Workspace | null {
  if (candidate?.identityType === "artist") return candidate;
  return workspaces.find((workspace) => workspace.id === defaultWorkspaceId) || workspaces[0] || null;
}

interface AuthContextType {
  user: User | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isDemo: boolean;
  isOnboardingOpen: boolean;
  onboardingOptions: OnboardingModalOptions;
  openOnboarding: (options?: OnboardingModalOptions) => void;
  closeOnboarding: () => void;
  completeOnboarding: (payload: OnboardingPayload) => Promise<Workspace>;
  login: (credentials: { email: string; password: string }) => Promise<User>;
  demoLogin: () => Promise<User>;
  demoAdminLogin: () => Promise<User>;
  claimOwnerAdmin: (data: { email: string; password: string; fullName: string }) => Promise<User>;
  signup: (
    data: {
      email: string;
      password: string;
      fullName: string;
      identityType?: "artist";
      workspaceName?: string;
      bio?: string;
      genreOrNiche?: string;
    },
    options?: { skipAutoOnboarding?: boolean }
  ) => Promise<User>;
  logout: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => void;
  refreshUserData: () => Promise<void>;
  updateActiveWorkspace: (updated: Workspace) => void;
}

const AUTH_HINT_KEY = "kh_auth_hint_v1";

function tokenSignature(tok: string | null): string {
  if (!tok) return "";
  return `${tok.slice(0, 12)}:${tok.length}`;
}

interface AuthSessionHint {
  sig: string;
  user: User;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  isDemo: boolean;
  ts: number;
}

function readAuthHint(tok: string | null): AuthSessionHint | null {
  if (!tok || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(AUTH_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSessionHint;
    if (!parsed || parsed.sig !== tokenSignature(tok)) return null;
    if (Date.now() - Number(parsed.ts || 0) > 15 * 60 * 1000) return null;
    if (!parsed.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeAuthHint(
  tok: string | null,
  user: User | null,
  workspaces: Workspace[],
  activeWorkspace: Workspace | null,
  isDemo: boolean
): void {
  if (typeof window === "undefined") return;
  try {
    if (!tok || !user) {
      window.sessionStorage.removeItem(AUTH_HINT_KEY);
      return;
    }
    const payload: AuthSessionHint = {
      sig: tokenSignature(tok),
      user,
      workspaces,
      activeWorkspace,
      isDemo,
      ts: Date.now(),
    };
    window.sessionStorage.setItem(AUTH_HINT_KEY, JSON.stringify(payload));
  } catch {
    // storage unavailable
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialToken = getStoredToken();
  const initialHint = readAuthHint(initialToken);

  const [user, setUser] = useState<User | null>(initialHint?.user ?? null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialHint?.workspaces ?? []);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(
    initialHint?.activeWorkspace ?? null
  );
  const [token, setToken] = useState<string | null>(initialToken);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(initialToken && !initialHint));
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [onboardingOptions, setOnboardingOptions] = useState<OnboardingModalOptions>({});
  const [isDemo, setIsDemo] = useState<boolean>(Boolean(initialHint?.isDemo));

  const resetAuthState = useCallback(() => {
    clearAuthorizedImageCache();
    setStoredToken(null);
    writeAuthHint(null, null, [], null, false);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspace(null);
    setToken(null);
    setIsOnboardingOpen(false);
    setOnboardingOptions({});
    setIsDemo(false);
  }, []);

  const initAuth = useCallback(async () => {
    const storedToken = getStoredToken();
    setToken(storedToken);

    // If no token exists, do not auto-login or fabricate a session
    if (!storedToken) {
      writeAuthHint(null, null, [], null, false);
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspace(null);
      setIsLoading(false);
      return;
    }

    const hasHint = Boolean(readAuthHint(storedToken));
    if (!hasHint) {
      setIsLoading(true);
    }

    try {
      const res = await api.auth.me();
      const artistWorkspaces = artistWorkspacesOnly(res.workspaces);
      const activeWs = activeArtistWorkspace(
        res.activeWorkspace,
        artistWorkspaces,
        res.user.defaultWorkspaceId
      );
      const demoFlag = Boolean(res.isDemo || res.user?.email?.toLowerCase().endsWith("@keedohub.demo"));
      const freshToken = getStoredToken();
      setUser(res.user);
      setWorkspaces(artistWorkspaces);
      setActiveWorkspace(activeWs);
      setToken(freshToken);
      setIsDemo(demoFlag);
      writeAuthHint(freshToken, res.user, artistWorkspaces, activeWs, demoFlag);
    } catch {
      // Invalid or expired token: clear token and reset session immediately.
      resetAuthState();
    } finally {
      setIsLoading(false);
    }
  }, [resetAuthState]);

  useEffect(() => {
    void initAuth();
    // A 401 anywhere in the app (expired/invalid token) must immediately reset
    // the session to unauthenticated and surface the login screen — never a
    // substitute account.
    const handleExpired = () => resetAuthState();
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, [initAuth, resetAuthState]);

  const openOnboarding = (options: OnboardingModalOptions = {}) => {
    setOnboardingOptions(options);
    setIsOnboardingOpen(true);
  };

  const closeOnboarding = () => {
    setIsOnboardingOpen(false);
    setOnboardingOptions({});
  };

  const syncPendingHandoffIfAny = useCallback(async (workspaceId?: string | null, isDemoSession?: boolean) => {
    if (!workspaceId || isDemoSession) return;
    const handoff = readPendingPublicHandoff() || collectLocalCulturePreferencesForHandoff();
    if (!handoff) return;
    try {
      await api.lifecycle.applyHandoff(workspaceId, handoff);
      clearPendingPublicHandoff();
    } catch {
      // Non-blocking: leave handoff in storage only if server call failed temporarily
    }
  }, []);

  const completeOnboarding = async (payload: OnboardingPayload): Promise<Workspace> => {
    const res = await api.workspaces.initializeOnboarding(payload);
    const initializedWs = res.workspace;
    if (initializedWs.identityType !== "artist") {
      throw new Error("KeedoHub onboarding only supports Artist workspaces.");
    }

    // Refresh workspaces list and set newly configured workspace as active
    setWorkspaces((prev) => {
      const exists = prev.some((w) => w.id === initializedWs.id);
      if (exists) {
        return prev.map((w) => (w.id === initializedWs.id ? initializedWs : w));
      }
      return [...prev, initializedWs];
    });

    setActiveWorkspace(initializedWs);
    setIsOnboardingOpen(false);
    setOnboardingOptions({});
    void syncPendingHandoffIfAny(initializedWs.id, isDemo);
    return initializedWs;
  };

  const login = async (credentials: { email: string; password: string }): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await api.auth.login(credentials);
      setUser(res.user);
      const artistWorkspaces = artistWorkspacesOnly(res.workspaces);
      setWorkspaces(artistWorkspaces);
      const activeWs = activeArtistWorkspace(res.activeWorkspace, artistWorkspaces, res.user.defaultWorkspaceId);
      setActiveWorkspace(activeWs);
      const tok = getStoredToken();
      setToken(tok);
      const demoFlag = Boolean(res.isDemo);
      setIsDemo(demoFlag);
      writeAuthHint(tok, res.user, artistWorkspaces, activeWs, demoFlag);
      void syncPendingHandoffIfAny(activeWs?.id, demoFlag);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  // Demo preview mode - creates temporary session with sample data (customer identities only)
  const demoLogin = async (): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await api.auth.demo("artist");
      const artistWorkspaces = artistWorkspacesOnly([res.workspace]);
      const activeWs = activeArtistWorkspace(res.workspace, artistWorkspaces);
      const tok = getStoredToken();
      setUser(res.user);
      setWorkspaces(artistWorkspaces);
      setActiveWorkspace(activeWs);
      setToken(tok);
      setIsDemo(true);
      writeAuthHint(tok, res.user, artistWorkspaces, activeWs, true);
      return res.user;
    } catch (err: any) {
      console.error("[Auth] Demo login failed:", err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Temporary Dev Admin Sandbox session (never available in production)
  const demoAdminLogin = async (): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await api.auth.demoAdmin();
      const artistWorkspaces = artistWorkspacesOnly(res.workspaces);
      const activeWs = activeArtistWorkspace(res.activeWorkspace, artistWorkspaces, res.user?.defaultWorkspaceId);
      const tok = getStoredToken();
      setUser(res.user);
      setWorkspaces(artistWorkspaces);
      setActiveWorkspace(activeWs);
      setToken(tok);
      setIsDemo(true);
      writeAuthHint(tok, res.user, artistWorkspaces, activeWs, true);
      return res.user;
    } catch (err: any) {
      console.error("[Auth] Demo admin login failed:", err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const claimOwnerAdmin = async (data: {
    email: string;
    password: string;
    fullName: string;
  }): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await api.auth.claimInitialOwner(data);
      setUser(res.user);
      const artistWorkspaces = artistWorkspacesOnly(res.workspaces);
      setWorkspaces(artistWorkspaces);
      setActiveWorkspace(activeArtistWorkspace(res.activeWorkspace, artistWorkspaces, res.user?.defaultWorkspaceId));
      setToken(getStoredToken());
      setIsDemo(false);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (
    data: {
      email: string;
      password: string;
      fullName: string;
      identityType?: "artist";
      workspaceName?: string;
      bio?: string;
      genreOrNiche?: string;
    },
    options?: { skipAutoOnboarding?: boolean }
  ): Promise<User> => {
    setIsLoading(true);
    try {
      const pendingHandoff = readPendingPublicHandoff() || collectLocalCulturePreferencesForHandoff();
      const res = await api.auth.signup({
        ...data,
        ...(pendingHandoff
          ? {
              attributionSource: pendingHandoff.source,
              attribution: {
                channel: pendingHandoff.source,
                toolId: pendingHandoff.toolId,
                cultureSlug: pendingHandoff.cultureSlug,
                promotionId: pendingHandoff.promotionId,
              },
            }
          : {}),
      });
      setUser(res.user);
      const artistWorkspaces = artistWorkspacesOnly(res.workspaces);
      setWorkspaces(artistWorkspaces);
      const activeWs = activeArtistWorkspace(res.activeWorkspace, artistWorkspaces, res.user.defaultWorkspaceId);
      setActiveWorkspace(activeWs);
      const tok = getStoredToken();
      setToken(tok);
      setIsDemo(false);
      writeAuthHint(tok, res.user, artistWorkspaces, activeWs, false);

      if (res.activeWorkspace?.id) {
        void syncPendingHandoffIfAny(res.activeWorkspace.id, false);
      }

      if (!options?.skipAutoOnboarding) {
        // Trigger progressive setup wizard for newly registered user
        setOnboardingOptions({
          isNewAccount: true,
          defaultIdentity: "artist",
          existingWorkspaceId: res.activeWorkspace?.id,
        });
        setIsOnboardingOpen(true);
      }
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await api.auth.logout();
    } catch {
      // Local logout must still succeed cleanly even if the network request fails.
    } finally {
      resetAuthState();
      setIsLoading(false);
    }
  };

  const switchWorkspace = (workspaceId: string) => {
    const found = workspaces.find((w) => w.id === workspaceId);
    if (found) {
      setActiveWorkspace(found);
    }
  };

  const refreshUserData = async () => {
    try {
      const res = await api.auth.me();
      setUser(res.user);
      const artistWorkspaces = artistWorkspacesOnly(res.workspaces);
      setWorkspaces(artistWorkspaces);
      const activeWs = activeArtistWorkspace(res.activeWorkspace, artistWorkspaces, res.user.defaultWorkspaceId);
      setActiveWorkspace(activeWs);
      const tok = getStoredToken();
      setToken(tok);
      const demoFlag = Boolean(res.isDemo || res.user?.email?.toLowerCase().endsWith("@keedohub.demo"));
      setIsDemo(demoFlag);
      writeAuthHint(tok, res.user, artistWorkspaces, activeWs, demoFlag);
    } catch (err) {
      // Invalid/expired token: reset to unauthenticated immediately.
      console.error("[Auth] Failed to refresh user:", err);
      resetAuthState();
    }
  };

  const updateActiveWorkspace = (updated: Workspace) => {
    if (updated.identityType !== "artist") {
      throw new Error("KeedoHub only supports Artist workspaces.");
    }
    setActiveWorkspace(updated);
    setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        token,
        isLoading,
        isAuthenticated: Boolean(user),
        isDemo,
        isOnboardingOpen,
        onboardingOptions,
        openOnboarding,
        closeOnboarding,
        completeOnboarding,
        login,
        demoLogin,
        demoAdminLogin,
        claimOwnerAdmin,
        signup,
        logout,
        switchWorkspace,
        refreshUserData,
        updateActiveWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
