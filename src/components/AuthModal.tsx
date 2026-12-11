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

  const osPath =
    mode === "claim_owner"
      ? "keedohub.os / auth · owner-claim"
      : mode === "forgot"
      ? "keedohub.os / auth · recovery"
      : mode === "signup"
      ? "keedohub.os / auth · join"
      : "keedohub.os / auth · session";

  const showCustomerDemo = setupStatus ? setupStatus.demoEnabled : false;
  const showAdminDemo = setupStatus ? Boolean(setupStatus.adminDemoEnabled) : false;
  const showDemoCards =
    mode === "login" &&
    !isLoading &&
    (showCustomerDemo || showAdminDemo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xl animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-md rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/82 backdrop-blur-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-left"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-25" />

        {/* OS Window Chrome Bar */}
        <div className="relative z-10 px-5 pt-3.5 pb-2 border-b border-[var(--bento-border)] flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--bento-muted)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-color)] shrink-0" />
            <span className="truncate font-bold text-[var(--bento-text)]">{osPath}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] rounded-lg hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Header with Transparent Vector Identity Mark */}
        <div className="relative z-10 px-5 py-4 border-b border-[var(--bento-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6" aria-hidden="true">
                <g className="kh-vec-orbit">
                  <circle
                    cx="18"
                    cy="18"
                    r="12"
                    stroke="var(--bento-border)"
                    strokeWidth="1.2"
                    strokeDasharray="10 4"
                  />
                  <circle cx="30" cy="18" r="2" fill="var(--accent-color)" />
                </g>
                <circle cx="18" cy="18" r="4" fill="var(--accent-color)" />
              </svg>
            </div>
            <div className="min-w-0">
              <h3
                id="auth-modal-title"
                className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)] tracking-tight truncate"
              >
                {headerTitle}
              </h3>
              <p className="text-xs text-[var(--bento-muted)] truncate">{headerSubtitle}</p>
            </div>
          </div>
        </div>

        {/* Unified Scrollable Body */}
        <div className="relative z-10 p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Customer Mode Switcher */}
          {!adminContext && (mode === "login" || mode === "signup") && (
            <div className="workspace-os-panel grid grid-cols-2 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setSuccessNotice(null);
                }}
                className={`py-2 rounded-xl transition-colors cursor-pointer font-mono uppercase tracking-wider text-[11px] ${
                  mode === "login"
                    ? "bg-theme-accent font-bold shadow-xs"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] workspace-os-row"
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
                className={`py-2 rounded-xl transition-colors cursor-pointer font-mono uppercase tracking-wider text-[11px] ${
                  mode === "signup"
                    ? "bg-theme-accent font-bold shadow-xs"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] workspace-os-row"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* First-Run Owner Setup Banner when no Super Admin exists yet */}
          {setupStatus?.allowFirstRunClaim && mode !== "claim_owner" && mode !== "forgot" && (
            <div className="workspace-os-panel p-3.5 border-[var(--accent-border)] bg-[var(--accent-light)] space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--bento-text)]">
                <ShieldAlert className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span>No Owner Super Admin provisioned yet</span>
              </div>
              <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">
                Claim the platform&apos;s initial Owner account once to access Admin HQ and Brand Room Studio. This option permanently locks after setup.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode("claim_owner");
                  setError(null);
                  setSuccessNotice(null);
                }}
                className="w-full py-2 px-3 rounded-xl bg-theme-accent text-xs font-bold cursor-pointer transition-opacity hover:opacity-95"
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
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="workspace-os-panel p-3 border-red-500/40 bg-red-500/10 text-red-500 dark:text-red-300 text-xs flex items-start gap-2"
              >
                <span className="font-bold shrink-0">Error:</span>
                <span>{error}</span>
              </div>
            )}

            {successNotice && (
              <div
                role="status"
                className="workspace-os-panel p-3 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-xs flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{successNotice}</span>
              </div>
            )}

            {(mode === "signup" || mode === "claim_owner") && (
              <div>
                <label
                  htmlFor="auth-full-name"
                  className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5"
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
                  className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm focus:outline-none focus:border-[var(--accent-color)] transition-colors"
                />
              </div>
            )}

            {mode === "signup" && (
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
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
                            ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--bento-text)] shadow-xs"
                            : "workspace-os-panel text-[var(--bento-muted)] hover:border-[var(--accent-border)]"
                        }`}
                      >
                        <div
                          className={`p-1.5 rounded-lg shrink-0 ${
                            isSelected
                              ? "bg-theme-accent"
                              : "border border-[var(--bento-border)] text-[var(--bento-muted)]"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-[var(--bento-text)] flex items-center justify-between gap-1">
                            <span className="truncate">{item.label}</span>
                            {isSelected && (
                              <CheckCircle2 className="w-3 h-3 text-[var(--accent-pill-text)] shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] text-[var(--bento-muted)] leading-tight mt-0.5 line-clamp-2">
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
                className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5"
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
                className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm focus:outline-none focus:border-[var(--accent-color)] transition-colors disabled:opacity-70"
              />
            </div>

            {mode !== "forgot" ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]"
                  >
                    Password
                  </label>
                  {mode === "signup" && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        password.length === 0
                          ? "text-[var(--bento-subtle)]"
                          : isSignupPasswordValid
                          ? "text-emerald-500"
                          : "text-amber-500"
                      }`}
                    >
                      8+ characters
                    </span>
                  )}
                  {mode === "claim_owner" && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        password.length === 0
                          ? "text-[var(--bento-subtle)]"
                          : isOwnerPasswordValid
                          ? "text-emerald-500"
                          : "text-amber-500"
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
                    className="w-full pl-3.5 pr-10 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm focus:outline-none focus:border-[var(--accent-color)] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              resetRequested && (
                <div className="space-y-3 pt-1">
                  {resetPreviewCode && (
                    <div className="workspace-os-panel p-3 border-amber-500/35 bg-amber-500/10 text-[11px] text-[var(--bento-text)] space-y-1">
                      <div className="font-mono font-bold uppercase tracking-wider text-[10px] text-amber-500">
                        Development Recovery Code Preview
                      </div>
                      <div className="font-mono text-xs select-all">{resetPreviewCode}</div>
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="auth-reset-token"
                      className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5"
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
                      className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm font-mono focus:outline-none focus:border-[var(--accent-color)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-reset-new-password"
                      className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5"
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
                      className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm focus:outline-none focus:border-[var(--accent-color)]"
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
                  className="text-[var(--accent-pill-text)] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Forgot password?</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHelpNote((v) => !v)}
                  className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Sign-in help</span>
                </button>
              </div>
            )}

            {mode === "login" && showHelpNote && (
              <div className="workspace-os-panel p-3 text-[11px] text-[var(--bento-muted)] leading-relaxed space-y-1.5">
                <p>
                  All staff (<code>super_admin</code>, <code>admin</code>, <code>support</code>) and regular Artist/Brand accounts authenticate directly through this sign-in window.
                </p>
                {setupStatus?.allowFirstRunClaim ? (
                  <p className="text-[var(--accent-pill-text)]">
                    No owner administrator exists yet — click <strong>Set Up Owner Admin Account</strong> above to claim first-run admin control.
                  </p>
                ) : (
                  <p>
                    Owner/admin accounts are already provisioned. Use <strong>Forgot password?</strong> or contact a Super Admin if you need role access.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || recoverySubmitting}
              className="w-full py-3 px-4 font-['Space_Grotesk'] font-bold text-sm rounded-xl shadow-md transition-opacity flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 bg-theme-accent hover:opacity-95"
            >
              {isLoading || recoverySubmitting ? (
                <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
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
                  <div className="w-full border-t border-[var(--bento-border)]" />
                </div>
                <div className="relative flex justify-center font-mono text-[10px] uppercase tracking-widest">
                  <span className="bg-[var(--bento-bg)] px-2.5 text-[var(--bento-subtle)] font-bold">
                    Temporary Dev Demo Access
                  </span>
                </div>
              </div>

              {showAdminDemo && (
                <button
                  type="button"
                  onClick={() => handleDemoLogin("admin")}
                  className="workspace-os-panel w-full group flex items-center justify-between gap-3 p-3 border-[var(--accent-border)] bg-[var(--accent-light)] hover:opacity-95 transition-all cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-theme-accent flex items-center justify-center shrink-0 shadow-sm">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[var(--bento-text)]">
                        Enter Admin Demo
                      </div>
                      <p className="text-[10px] text-[var(--bento-muted)] truncate">
                        Admin HQ + Brand Room Studio (sandboxed dev session)
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent-pill-text)] font-bold shrink-0">
                    HQ Demo
                  </span>
                </button>
              )}

              {showCustomerDemo && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDemoLogin("artist")}
                    className="workspace-os-panel group flex items-center gap-2.5 p-2.5 sm:p-3 hover:border-[var(--accent-border)] transition-all cursor-pointer text-left"
                  >
                    <div className="w-8 h-8 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4 text-[var(--accent-pill-text)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[var(--bento-text)] truncate">
                        Artist Demo
                      </div>
                      <p className="text-[10px] text-[var(--bento-muted)] truncate">
                        Release &amp; cover kit
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDemoLogin("brand")}
                    className="workspace-os-panel group flex items-center gap-2.5 p-2.5 sm:p-3 hover:border-sky-500/40 transition-all cursor-pointer text-left"
                  >
                    <div className="w-8 h-8 rounded-lg border border-sky-500/25 bg-sky-500/10 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4 text-sky-500" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[var(--bento-text)] truncate">
                        Brand Demo
                      </div>
                      <p className="text-[10px] text-[var(--bento-muted)] truncate">
                        Brand DNA &amp; docs
                      </p>
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="relative z-10 px-5 py-3.5 border-t border-[var(--bento-border)] flex items-center justify-between text-xs text-[var(--bento-muted)] shrink-0">
          <div className="flex items-center gap-1.5">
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
              className="text-[var(--accent-pill-text)] hover:underline font-semibold cursor-pointer underline-offset-4 whitespace-nowrap"
            >
              {mode === "login" ? "Create account" : "Sign in instead"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
