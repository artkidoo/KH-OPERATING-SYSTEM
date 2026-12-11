import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { User, Workspace, IdentityType, OnboardingPayload } from "../types";
import { api, getStoredToken, setStoredToken, AUTH_EXPIRED_EVENT } from "../services/api";
import {
  clearPendingPublicHandoff,
  collectLocalCulturePreferencesForHandoff,
  readPendingPublicHandoff,
} from "../utils/publicHandoff";

interface OnboardingModalOptions {
  isNewAccount?: boolean;
  defaultIdentity?: IdentityType;
  existingWorkspaceId?: string;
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
  demoLogin: (demoType: "artist" | "brand") => Promise<User>;
  demoAdminLogin: () => Promise<User>;
  claimOwnerAdmin: (data: { email: string; password: string; fullName: string }) => Promise<User>;
  signup: (data: {
    email: string;
    password: string;
    fullName: string;
    identityType?: IdentityType;
    workspaceName?: string;
    bio?: string;
    genreOrNiche?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => void;
  refreshUserData: () => Promise<void>;
  updateActiveWorkspace: (updated: Workspace) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [onboardingOptions, setOnboardingOptions] = useState<OnboardingModalOptions>({});
  const [isDemo, setIsDemo] = useState<boolean>(false);

  const initAuth = async () => {
    setIsLoading(true);
    const storedToken = getStoredToken();
    setToken(storedToken);

    // If no token exists, do not auto-login or fabricate a session
    if (!storedToken) {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspace(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await api.auth.me();
      setUser(res.user);
      setWorkspaces(res.workspaces);
      setActiveWorkspace(res.activeWorkspace);
      setToken(getStoredToken());
      setIsDemo(Boolean(res.isDemo || res.user?.email?.toLowerCase().endsWith("@keedohub.demo")));
    } catch (err) {
      // Invalid or expired token: clear token and reset session. A missing or
      // invalid token always means unauthenticated — never a fallback account.
      resetAuthState();
    } finally {
      setIsLoading(false);
    }
  };

  const resetAuthState = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspace(null);
    setToken(null);
    setIsOnboardingOpen(false);
    setOnboardingOptions({});
    setIsDemo(false);
  }, []);

  useEffect(() => {
    initAuth();
    // A 401 anywhere in the app (expired/invalid token) must immediately reset
    // the session to unauthenticated and surface the login screen — never a
    // substitute account.
    const handleExpired = () => resetAuthState();
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, [resetAuthState]);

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
      setWorkspaces(res.workspaces);
      setActiveWorkspace(res.activeWorkspace);
      setToken(getStoredToken());
      const demoFlag = Boolean(res.isDemo);
      setIsDemo(demoFlag);
      void syncPendingHandoffIfAny(res.activeWorkspace?.id, demoFlag);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  // Demo preview mode - creates temporary session with sample data (customer identities only)
  const demoLogin = async (demoType: "artist" | "brand"): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await api.auth.demo(demoType);
      setUser(res.user);
      setWorkspaces([res.workspace]);
      setActiveWorkspace(res.workspace);
      setToken(getStoredToken());
      // Mark as demo in state for UI labeling
      setIsDemo(true);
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
      setUser(res.user);
      setWorkspaces(res.workspaces || []);
      setActiveWorkspace(res.activeWorkspace || null);
      setToken(getStoredToken());
      setIsDemo(true);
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
      setWorkspaces(res.workspaces || []);
      setActiveWorkspace(res.activeWorkspace || null);
      setToken(getStoredToken());
      setIsDemo(false);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (data: {
    email: string;
    password: string;
    fullName: string;
    identityType?: IdentityType;
    workspaceName?: string;
    bio?: string;
    genreOrNiche?: string;
  }): Promise<User> => {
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
      setWorkspaces(res.workspaces);
      setActiveWorkspace(res.activeWorkspace);
      setToken(getStoredToken());
      setIsDemo(false);

      if (res.activeWorkspace?.id) {
        void syncPendingHandoffIfAny(res.activeWorkspace.id, false);
      }

      // Trigger progressive setup wizard for newly registered user
      setOnboardingOptions({
        isNewAccount: true,
        defaultIdentity: data.identityType || pendingHandoff?.track || "artist",
        existingWorkspaceId: res.activeWorkspace?.id,
      });
      setIsOnboardingOpen(true);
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
      setWorkspaces(res.workspaces);
      if (res.activeWorkspace) {
        setActiveWorkspace(res.activeWorkspace);
      }
      setToken(getStoredToken());
      setIsDemo(Boolean(res.isDemo || res.user?.email?.toLowerCase().endsWith("@keedohub.demo")));
    } catch (err) {
      // Invalid/expired token: reset to unauthenticated immediately.
      console.error("[Auth] Failed to refresh user:", err);
      resetAuthState();
    }
  };

  const updateActiveWorkspace = (updated: Workspace) => {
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
