import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { IdentityType, User } from "../types";
import {
  X,
  Sparkles,
  LogIn,
  Music,
  Building2,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  ArrowLeft,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (user?: User) => void;
  initialMode?: "login" | "signup";
  initialIdentity?: "artist" | "brand";
  adminContext?: boolean;
}

type ModalMode = "login" | "signup" | "forgot" | "claim_owner";

export function AuthModal({
  isOpen,
  onClose,
  onSuccess,
  initialMode = "login",
  initialIdentity = "artist",
  adminContext = false,
}: AuthModalProps) {
  const { login, demoLogin, demoAdminLogin, signup, claimOwnerAdmin, isLoading } = useAuth();
  const [mode, setMode] = useState<ModalMode>(initialMode);

  // Auth form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [identityType, setIdentityType] = useState<IdentityType>(initialIdentity);
  const [showHelpNote, setShowHelpNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // First-run / demo setup status from server
  const [setupStatus, setSetupStatus] = useState<{
    ownerAdminClaimed: boolean;
    envBootstrapConfigured: boolean;
    allowFirstRunClaim: boolean;
    demoEnabled: boolean;
    adminDemoEnabled?: boolean;
  } | null>(null);

  // Password recovery state
  const [resetRequested, setResetRequested] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setIdentityType(initialIdentity);
    setError(null);
    setSuccessNotice(null);
    setShowHelpNote(false);
    setResetRequested(false);
    setResetToken("");
    setResetNewPassword("");
    setResetPreviewCode(null);

    let cancelled = false;
    api.auth
      .setupStatus()
      .then((res) => {
        if (!cancelled) setSetupStatus(res);
      })
      .catch(() => {
        if (!cancelled) setSetupStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [initialIdentity, initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstField = dialogRef.current?.querySelector<HTMLElement>(
      "input:not([type='hidden'])"
    );
    firstField?.focus();
    return () => previousFocusRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isLoading && !recoverySubmitting) {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]"
        )
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLoading, recoverySubmitting, isOpen, onClose]);

  if (!isOpen) return null;

  const trimmedEmail = email.trim();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const isSignupPasswordValid = password.length >= 8;
  const isOwnerPasswordValid = password.length >= 12;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessNotice(null);

    if (!isEmailValid) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "forgot") {
      setRecoverySubmitting(true);
      try {
        if (!resetRequested) {
          const res = await api.auth.requestPasswordReset(trimmedEmail);
          setResetRequested(true);
          if (res.resetTokenPreview) {
            setResetPreviewCode(res.resetTokenPreview);
            setResetToken(res.resetTokenPreview);
          }
          setSuccessNotice(
            res.message || "If an account matches that email, a reset token has been issued."
          );
        } else {
          if (!resetToken.trim() || resetToken.trim().length < 8) {
            setError("Enter the valid recovery code.");
            return;
          }
          if (resetNewPassword.length < 8) {
            setError("New password must be at least 8 characters (12+ for admin accounts).");
            return;
          }
          const res = await api.auth.confirmPasswordReset({
            token: resetToken.trim(),
            newPassword: resetNewPassword,
          });
          setMode("login");
          setPassword("");
          setResetRequested(false);
          setResetToken("");
          setResetNewPassword("");
          setResetPreviewCode(null);
          setSuccessNotice(res.message || "Password updated. Sign in with your new password.");
        }
      } catch (err: any) {
        setError(err.message || "Password recovery failed.");
      } finally {
        setRecoverySubmitting(false);
      }
      return;
    }

    if (mode === "claim_owner") {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setError("Please enter your full name for the owner account.");
        return;
      }
      if (!isOwnerPasswordValid) {
        setError("Owner administrator password must be at least 12 characters long.");
        return;
      }
      try {
        const ownerUser = await claimOwnerAdmin({
          email: trimmedEmail,
          password,
          fullName: fullName.trim(),
        });
        onSuccess?.(ownerUser);
        onClose();
      } catch (err: any) {
        setError(err.message || "Initial owner setup failed.");
      }
      return;
    }

    if (mode === "signup") {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setError("Please enter your full name or artist name.");
        return;
      }
      if (!isSignupPasswordValid) {
        setError("Password must be at least 8 characters long.");
        return;
      }
    }

    try {
      let authedUser: User;
      if (mode === "login") {
        authedUser = await login({ email: trimmedEmail, password });
      } else {
        authedUser = await signup({
          email: trimmedEmail,
          password,
          fullName: fullName.trim(),
          identityType,
        });
      }
      onSuccess?.(authedUser);
      onClose();
    } catch (err: any) {
      setError(err.message || "Authentication failed. Please check your credentials.");
    }
  };

  const handleDemoLogin = async (type: "artist" | "brand" | "admin") => {
    setError(null);
    setSuccessNotice(null);
    try {
      const demoUser = type === "admin" ? await demoAdminLogin() : await demoLogin(type);
      onSuccess?.(demoUser);
      onClose();
    } catch (err: any) {
      setError(err.message || "Demo session failed. Please try again.");
    }
  };

  const identities: { id: IdentityType; label: string; icon: any; desc: string }[] = [
    {
      id: "artist",
      label: "Music Artist",
      icon: Music,
      desc: "Releases, cover direction, audio & press kits",
    },
    {
      id: "brand",
      label: "Brand & Business",
      icon: Building2,
      desc: "Brand DNA, offers, documents & marketing kits",
    },
  ];

  const headerTitle =
    mode === "claim_owner"
      ? "Initial Owner Setup"
      : mode === "forgot"
      ? "Recover Account Access"
      : mode === "signup"
      ? "Create Your Account"
      : adminContext
      ? "Sign In to Admin HQ"
      : "Sign In to KeedoHub";

  const headerSubtitle =
    mode === "claim_owner"
      ? "Provision the platform's primary Super Admin account"
      : mode === "forgot"
      ? "Verify your email and issue a fresh password"
      : mode === "signup"
      ? "4 quick details — set up your workspace next"
      : adminContext
      ? "Authorized KeedoHub operations access"
      : "Access your Artist, Brand, or Admin HQ session";

  const showCustomerDemo = setupStatus ? setupStatus.demoEnabled : false;
  const showAdminDemo = setupStatus ? Boolean(setupStatus.adminDemoEnabled) : false;
  const showDemoCards =
    mode === "login" &&
    !isLoading &&
    (showCustomerDemo || showAdminDemo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-md bg-zinc-950 border border-zinc-800/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/60 bg-zinc-900/40 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-rose-700 flex items-center justify-center text-white font-bold text-sm shadow-md">
              K
            </div>
            <div>
              <h3 id="auth-modal-title" className="text-base font-bold text-white tracking-tight">
                {headerTitle}
              </h3>
              <p className="text-xs text-zinc-400">{headerSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unified Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Customer Mode Switcher */}
          {!adminContext && (mode === "login" || mode === "signup") && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setSuccessNotice(null);
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  mode === "login" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                  setSuccessNotice(null);
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  mode === "signup" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* First-Run Owner Setup Banner when no Super Admin exists yet */}
          {setupStatus?.allowFirstRunClaim && mode !== "claim_owner" && mode !== "forgot" && (
            <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-950/25 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-red-200">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                <span>No Owner Super Admin provisioned yet</span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-relaxed">
                Claim the platform&apos;s initial Owner account once to access Admin HQ and Brand Room Studio. This option permanently locks after setup.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode("claim_owner");
                  setError(null);
                  setSuccessNotice(null);
                }}
                className="w-full py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Set Up Owner Admin Account
              </button>
            </div>
          )}

          {/* Sub-navigation back link for Recovery or Claim Owner */}
          {(mode === "forgot" || mode === "claim_owner") && (
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
                setSuccessNotice(null);
                setResetRequested(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 bg-red-950/40 border border-red-500/40 rounded-xl text-red-200 text-xs flex items-start gap-2"
              >
                <span className="font-bold shrink-0">Error:</span>
                <span>{error}</span>
              </div>
            )}

            {successNotice && (
              <div
                role="status"
                className="p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{successNotice}</span>
              </div>
            )}

            {(mode === "signup" || mode === "claim_owner") && (
              <div>
                <label
                  htmlFor="auth-full-name"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  {mode === "claim_owner" ? "Owner Full Name" : "Full Name or Artist Name"}
                </label>
                <input
                  id="auth-full-name"
                  type="text"
                  required
                  autoFocus
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={mode === "claim_owner" ? "e.g. Platform Owner" : "e.g. Luna Vance or Kinetix Labs"}
                  className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-red-500 transition-colors"
                />
              </div>
            )}

            {mode === "signup" && (
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Workspace Type
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {identities.map((item) => {
                    const Icon = item.icon;
                    const isSelected = identityType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setIdentityType(item.id)}
                        className={`flex items-start gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? "bg-red-950/30 border-red-500/60 text-white shadow-sm"
                            : "bg-zinc-900/40 border-zinc-800/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                        }`}
                      >
                        <div
                          className={`p-1.5 rounded-lg shrink-0 ${
                            isSelected ? "bg-red-500 text-white" : "bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-white flex items-center justify-between gap-1">
                            <span className="truncate">{item.label}</span>
                            {isSelected && <CheckCircle2 className="w-3 h-3 text-red-400 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-zinc-400 leading-tight mt-0.5 line-clamp-2">
                            {item.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoFocus={mode === "login" || mode === "forgot"}
                disabled={mode === "forgot" && resetRequested}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-red-500 transition-colors disabled:opacity-70"
              />
            </div>

            {mode !== "forgot" ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-zinc-300"
                  >
                    Password
                  </label>
                  {mode === "signup" && (
                    <span
                      className={`text-[11px] font-mono ${
                        password.length === 0
                          ? "text-zinc-500"
                          : isSignupPasswordValid
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      8+ characters
                    </span>
                  )}
                  {mode === "claim_owner" && (
                    <span
                      className={`text-[11px] font-mono ${
                        password.length === 0
                          ? "text-zinc-500"
                          : isOwnerPasswordValid
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      12+ characters
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-red-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              resetRequested && (
                <div className="space-y-3 pt-1">
                  {resetPreviewCode && (
                    <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-950/30 text-[11px] text-amber-200 space-y-1">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-amber-400">
                        Development Recovery Code Preview
                      </div>
                      <div className="font-mono text-xs text-white select-all">{resetPreviewCode}</div>
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="auth-reset-token"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      Recovery Code
                    </label>
                    <input
                      id="auth-reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste recovery token"
                      className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-reset-new-password"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      New Password
                    </label>
                    <input
                      id="auth-reset-new-password"
                      type="password"
                      required
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Min 8 chars (12+ for staff)"
                      className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>
              )
            )}

            {mode === "login" && (
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setSuccessNotice(null);
                  }}
                  className="text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer font-medium"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Forgot password?</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHelpNote((v) => !v)}
                  className="text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Sign-in help</span>
                </button>
              </div>
            )}

            {mode === "login" && showHelpNote && (
              <div className="p-3 rounded-xl border border-zinc-800 bg-zinc-900/70 text-[11px] text-zinc-300 leading-relaxed space-y-1.5">
                <p>
                  All staff (<code>super_admin</code>, <code>admin</code>, <code>support</code>) and regular Artist/Brand accounts authenticate directly through this sign-in form.
                </p>
                {setupStatus?.allowFirstRunClaim ? (
                  <p className="text-red-300">
                    No owner administrator exists yet — click <strong>Set Up Owner Admin Account</strong> above to claim first-run admin control.
                  </p>
                ) : (
                  <p className="text-zinc-400">
                    Owner/admin accounts are already provisioned. Use <strong>Forgot password?</strong> or contact a Super Admin if you need role access.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || recoverySubmitting}
              className="w-full py-3 px-4 text-white font-bold text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 bg-red-600 hover:bg-red-500 active:scale-[0.99] shadow-red-950/60"
            >
              {isLoading || recoverySubmitting ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : mode === "claim_owner" ? (
                <>
                  <ShieldAlert className="w-4 h-4" />
                  <span>Claim Owner Admin &amp; Enter HQ</span>
                </>
              ) : mode === "forgot" ? (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>{resetRequested ? "Confirm New Password" : "Request Recovery Code"}</span>
                </>
              ) : mode === "login" ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{adminContext ? "Sign In to Admin HQ" : "Sign In"}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Create Account</span>
                </>
              )}
            </button>
          </form>

          {/* Temporary Dev Sandbox Demo Access (disabled in production) */}
          {showDemoCards && (
            <div className="space-y-3 pt-1">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-zinc-800" />
                </div>
                <div className="relative flex justify-center text-[10px] uppercase tracking-widest">
                  <span className="bg-zinc-950 px-2.5 text-zinc-500 font-semibold">
                    Temporary Dev Demo Access
                  </span>
                </div>
              </div>

              {showAdminDemo && (
                <button
                  type="button"
                  onClick={() => handleDemoLogin("admin")}
                  className="w-full group flex items-center justify-between gap-3 p-3 rounded-xl border border-red-500/40 bg-red-950/20 hover:bg-red-950/35 hover:border-red-500/70 transition-all cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center shrink-0 shadow-sm">
                      <ShieldCheck className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-white">Enter Admin Demo</div>
                      <p className="text-[10px] text-zinc-400 truncate">
                        Admin HQ + Brand Room Studio (sandboxed dev session)
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-red-400 shrink-0">
                    HQ Demo
                  </span>
                </button>
              )}

              {showCustomerDemo && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDemoLogin("artist")}
                    className="group flex items-center gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800/60 hover:border-red-500/50 transition-all cursor-pointer text-left"
                  >
                    <div className="w-9 h-9 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 group-hover:border-red-500/50">
                      <Music className="w-4 h-4 text-red-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-white">Enter Artist Demo</div>
                      <p className="text-[10px] text-zinc-400 truncate">Release &amp; cover kit</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDemoLogin("brand")}
                    className="group flex items-center gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800/60 hover:border-sky-500/50 transition-all cursor-pointer text-left"
                  >
                    <div className="w-9 h-9 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 group-hover:border-sky-500/50">
                      <Building2 className="w-4 h-4 text-sky-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-white">Enter Brand Demo</div>
                      <p className="text-[10px] text-zinc-400 truncate">Brand DNA &amp; docs</p>
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-800/60 bg-zinc-900/30 flex items-center justify-between text-xs text-zinc-400 shrink-0">
          <div className="flex items-center gap-1.5 text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Isolated workspace security</span>
          </div>
          {!adminContext && (mode === "login" || mode === "signup") && (
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError(null);
                setSuccessNotice(null);
              }}
              className="text-red-400 hover:text-red-300 font-semibold cursor-pointer underline underline-offset-4"
            >
              {mode === "login" ? "Create account" : "Sign in instead"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
