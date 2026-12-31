import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { User } from "../types";
import { KeedohubLogo } from "./KeedohubLogo";
import {
  X,
  ArrowRight,
  Music,
  CheckCircle2,
  Check,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  KeyRound,
  ArrowLeft,
  Circle,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (user?: User) => void;
  initialMode?: "login" | "signup" | "forgot";
  initialResetToken?: string | null;
  initialIdentity?: "artist";
  adminContext?: boolean;
  skipOnboardingOnSignup?: boolean;
  contextNotice?: string | null;
}

type ModalMode = "login" | "signup" | "forgot" | "claim_owner";

function evaluatePasswordStrength(password: string, minLength: number) {
  const hasMin = password.length >= minLength;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumberOrSymbol = /[0-9]|[^a-zA-Z0-9]/.test(password);
  const checksMet = [hasMin, hasLower && hasUpper, hasNumberOrSymbol].filter(Boolean).length;

  let label = "Enter a password";
  let tone: "muted" | "amber" | "emerald" = "muted";
  let progress = 0;

  if (password.length > 0) {
    if (!hasMin) {
      label = `${minLength}+ characters needed`;
      tone = "amber";
      progress = Math.min(35, Math.round((password.length / minLength) * 35));
    } else if (checksMet === 1) {
      label = "Fair — add numbers or capitals to strengthen";
      tone = "amber";
      progress = 58;
    } else if (checksMet === 2) {
      label = "Good password";
      tone = "emerald";
      progress = 80;
    } else {
      label = "Strong password";
      tone = "emerald";
      progress = 100;
    }
  }

  return { hasMin, hasLower, hasUpper, hasNumberOrSymbol, label, tone, progress };
}

export function AuthModal({
  isOpen,
  onClose,
  onSuccess,
  initialMode = "login",
  initialResetToken = null,
  initialIdentity = "artist",
  adminContext = false,
  skipOnboardingOnSignup = false,
  contextNotice = null,
}: AuthModalProps) {
  const { login, demoLogin, demoAdminLogin, signup, claimOwnerAdmin, isLoading } = useAuth();
  const [mode, setMode] = useState<ModalMode>(initialMode);

  // Auth form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const identityType = "artist" as const;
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
    const hasResetLinkToken = Boolean(initialResetToken && initialResetToken.trim());
    setMode(hasResetLinkToken ? "forgot" : adminContext && initialMode === "signup" ? "login" : initialMode);
    setError(null);
    setSuccessNotice(
      hasResetLinkToken ? "Enter a new password to finish resetting your account." : null
    );
    setShowHelpNote(false);
    setShowPassword(false);
    setShowResetPassword(false);
    setResetRequested(hasResetLinkToken);
    setResetToken(hasResetLinkToken ? initialResetToken!.trim() : "");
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
  }, [adminContext, initialIdentity, initialMode, initialResetToken, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });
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

  const trimmedEmail = email.trim();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const isSignupPasswordValid = password.length >= 8;
  const isOwnerPasswordValid = password.length >= 12;

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(password, mode === "claim_owner" ? 12 : 8),
    [mode, password]
  );
  const resetPasswordStrength = useMemo(
    () => evaluatePasswordStrength(resetNewPassword, 8),
    [resetNewPassword]
  );

  if (!isOpen) return null;

  const switchMode = (next: ModalMode) => {
    setMode(next);
    setError(null);
    setSuccessNotice(null);
    setShowHelpNote(false);
    setResetRequested(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessNotice(null);

    if (!(mode === "forgot" && resetRequested) && !isEmailValid) {
      setError("Enter a valid email address.");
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
            res.message || "If an account matches that email, recovery instructions have been sent."
          );
        } else {
          if (!resetToken.trim() || resetToken.trim().length < 8) {
            setError("Enter the recovery code from your email.");
            return;
          }
          if (resetNewPassword.length < 8) {
            setError("New password must be at least 8 characters long.");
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
        setError(err.message || "Password recovery could not be completed.");
      } finally {
        setRecoverySubmitting(false);
      }
      return;
    }

    if (mode === "claim_owner") {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setError("Enter your full name to continue.");
        return;
      }
      if (!isOwnerPasswordValid) {
        setError("Owner password must be at least 12 characters long.");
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
        setError(err.message || "Owner account setup failed.");
      }
      return;
    }

    if (mode === "signup") {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setError("Enter your artist or full name (at least 2 characters).");
        return;
      }
      if (!isSignupPasswordValid) {
        setError("Create a password with at least 8 characters.");
        return;
      }
    }

    try {
      let authedUser: User;
      if (mode === "login") {
        authedUser = await login({ email: trimmedEmail, password });
      } else {
        authedUser = await signup(
          {
            email: trimmedEmail,
            password,
            fullName: fullName.trim(),
            identityType,
          },
          skipOnboardingOnSignup ? { skipAutoOnboarding: true } : undefined
        );
      }
      onSuccess?.(authedUser);
      onClose();
    } catch (err: any) {
      setError(err.message || "We could not sign you in. Check your email and password.");
    }
  };

  const handleDemoLogin = async (type: "artist" | "admin") => {
    setError(null);
    setSuccessNotice(null);
    try {
      const demoUser = type === "admin" ? await demoAdminLogin() : await demoLogin();
      onSuccess?.(demoUser);
      onClose();
    } catch (err: any) {
      setError(err.message || "Preview session could not be started.");
    }
  };

  const isDuplicateSignupError =
    mode === "signup" && Boolean(error && /already exists/i.test(error));

  const isSignupSplit = mode === "signup" && !adminContext;

  const headerTitle =
    mode === "claim_owner"
      ? "Initial Owner Setup"
      : mode === "forgot"
      ? resetRequested
        ? "Set a new password"
        : "Reset your password"
      : mode === "signup"
      ? "Create your artist account"
      : adminContext
      ? "Team sign in"
      : "Welcome back";

  const headerSubtitle =
    mode === "claim_owner"
      ? "Claim the initial studio owner account once for platform operations."
      : mode === "forgot"
      ? resetRequested
        ? "Enter your recovery code and choose a fresh password."
        : "Enter the email linked to your KeedoHub account."
      : mode === "signup"
      ? "Open your Artist Workspace in seconds and refine your Artist DNA anytime."
      : adminContext
      ? "Sign in with authorized KeedoHub team credentials."
      : "Sign in to manage releases, studio briefs, and deliverables.";

  const showCustomerDemo = Boolean(setupStatus?.demoEnabled) && !adminContext;
  const showAdminDemo = Boolean(setupStatus?.adminDemoEnabled) && adminContext;
  const showDemoAccess = mode === "login" && !isLoading && (showCustomerDemo || showAdminDemo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-[2px] animate-fade-in"
      onClick={() => {
        if (!isLoading && !recoverySubmitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] shadow-2xl overflow-hidden text-left outline-none max-h-[94vh] flex flex-col ${
          isSignupSplit ? "max-w-[440px] md:max-w-[820px]" : "max-w-[440px]"
        }`}
      >
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            isSignupSplit ? "md:grid md:grid-cols-[5fr_7fr]" : ""
          }`}
        >
          {/* SIGN UP: Asymmetric Editorial Artist Value Panel (Desktop) */}
          {isSignupSplit && (
            <aside className="hidden md:flex flex-col justify-between p-7 lg:p-8 bg-[var(--bento-bg)] border-r border-[var(--bento-border)]">
              <div className="space-y-6">
                <div className="flex items-center gap-2.5">
                  <KeedohubLogo size="sm" showText={false} />
                  <span className="font-['Space_Grotesk'] text-sm font-bold tracking-tight text-[var(--bento-text)]">
                    KEEDOHUB
                  </span>
                </div>

                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                    For Independent Artists
                  </p>
                  <h2 className="font-['Space_Grotesk'] text-2xl font-bold leading-[1.15] tracking-tight text-[var(--bento-text)] [text-wrap:balance]">
                    Build releases that look like your sound.
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
                    Keep your visual direction, release briefs, proofs, and delivered campaign kits inside one calm artist studio.
                  </p>
                </div>

                <div className="border-t border-[var(--bento-border)] pt-4 space-y-3.5">
                  <div>
                    <p className="text-xs font-bold text-[var(--bento-text)]">Direct Creative Briefs</p>
                    <p className="text-[11px] text-[var(--bento-muted)] mt-0.5 leading-relaxed">
                      Commission cover artwork, motion loops, lyric visuals, and press kits.
                    </p>
                  </div>
                  <div className="border-t border-[var(--bento-border)] pt-3">
                    <p className="text-xs font-bold text-[var(--bento-text)]">Artist DNA &amp; Releases</p>
                    <p className="text-[11px] text-[var(--bento-muted)] mt-0.5 leading-relaxed">
                      Store your audio masters, genre direction, and EPK once across every project.
                    </p>
                  </div>
                  <div className="border-t border-[var(--bento-border)] pt-3">
                    <p className="text-xs font-bold text-[var(--bento-text)]">Work Desk &amp; Library</p>
                    <p className="text-[11px] text-[var(--bento-muted)] mt-0.5 leading-relaxed">
                      Review proofs, request changes, and download approved files cleanly.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--bento-muted)]">Already joined?</span>
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Sign in instead
                </button>
              </div>
            </aside>
          )}

          {/* MAIN INTERACTIVE FORM COLUMN */}
          <div className="flex flex-col justify-between p-5 sm:p-7">
            <div className="space-y-5">
              {/* Top Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  {!isSignupSplit && (
                    <div className="flex items-center gap-2 mb-1.5">
                      <KeedohubLogo size="sm" showText={false} />
                      <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                        {adminContext
                          ? "Studio Operations"
                          : mode === "forgot"
                          ? "Account Recovery"
                          : "KeedoHub"}
                      </span>
                    </div>
                  )}
                  <h3
                    id="auth-modal-title"
                    className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight leading-tight"
                  >
                    {headerTitle}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {headerSubtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close authentication dialog"
                  className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Guest Brief Draft Continuity Context */}
              {contextNotice && (mode === "login" || mode === "signup") && (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2.5 text-xs text-[var(--bento-text)] leading-relaxed">
                  {contextNotice}
                </div>
              )}

              {/* Mode Switcher on Mobile Sign Up or Standard Sign In */}
              {!adminContext && (mode === "login" || mode === "signup") && (
                <div
                  className={`grid grid-cols-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-1 text-xs ${
                    isSignupSplit ? "md:hidden" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`py-2 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mode === "login"
                        ? "bg-theme-accent font-bold"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className={`py-2 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mode === "signup"
                        ? "bg-theme-accent font-bold"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {/* First-Run Owner Setup Banner (only when platform has zero owner yet) */}
              {setupStatus?.allowFirstRunClaim && mode !== "claim_owner" && mode !== "forgot" && (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--bento-text)]">
                    <ShieldAlert className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                    <span>First-run platform setup available</span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">
                    Claim the initial studio owner account once. This option locks permanently once created.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchMode("claim_owner")}
                    className="w-full py-2 px-3 rounded-lg bg-theme-accent text-xs font-bold cursor-pointer transition-opacity hover:opacity-95"
                  >
                    Set up owner account
                  </button>
                </div>
              )}

              {/* Back link for Recovery / Claim Owner */}
              {(mode === "forgot" || mode === "claim_owner") && (
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
              )}

              {/* Main Form */}
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300 space-y-1.5"
                  >
                    <p className="leading-relaxed">{error}</p>
                    {isDuplicateSignupError && (
                      <button
                        type="button"
                        onClick={() => switchMode("login")}
                        className="font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        Sign in with {trimmedEmail || "this email"} instead
                      </button>
                    )}
                  </div>
                )}

                {successNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{successNotice}</span>
                  </div>
                )}

                {(mode === "signup" || mode === "claim_owner") && (
                  <div>
                    <label
                      htmlFor="auth-full-name"
                      className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5"
                    >
                      {mode === "claim_owner" ? "Owner full name" : "Artist or stage name"}
                    </label>
                    <input
                      id="auth-full-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={mode === "claim_owner" ? "e.g. Jordan Mercer" : "e.g. Aria Vance"}
                      className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] placeholder-[var(--bento-subtle)] text-sm focus:outline-none focus:border-[var(--accent-color)] transition-colors"
                    />
                  </div>
                )}

                {!(mode === "forgot" && resetRequested && Boolean(initialResetToken?.trim())) && (
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required={!(mode === "forgot" && resetRequested)}
                      disabled={mode === "forgot" && resetRequested}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="artist@example.com"
                      className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] placeholder-[var(--bento-subtle)] text-sm focus:outline-none focus:border-[var(--accent-color)] transition-colors disabled:opacity-65"
                    />
                  </div>
                )}

                {mode !== "forgot" ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-[var(--bento-text)]"
                      >
                        Password
                      </label>
                      {mode === "login" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === "signup" ? "Create a password (8+ characters)" : "Enter your password"}
                        className="w-full pl-3.5 pr-10 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] placeholder-[var(--bento-subtle)] text-sm focus:outline-none focus:border-[var(--accent-color)] transition-colors"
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

                    {/* Password requirements & strength meter (Sign Up & Owner Setup) */}
                    {(mode === "signup" || mode === "claim_owner") && (
                      <div className="space-y-2 pt-0.5">
                        <div className="h-1 w-full rounded-full bg-[var(--bento-border)] overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${
                              passwordStrength.tone === "emerald"
                                ? "bg-emerald-500"
                                : passwordStrength.tone === "amber"
                                ? "bg-amber-500"
                                : "bg-transparent"
                            }`}
                            style={{ width: `${passwordStrength.progress}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                          <span
                            className={
                              passwordStrength.tone === "emerald"
                                ? "text-emerald-600 dark:text-emerald-400 font-medium"
                                : passwordStrength.tone === "amber"
                                ? "text-amber-600 dark:text-amber-400 font-medium"
                                : "text-[var(--bento-muted)]"
                            }
                          >
                            {passwordStrength.label}
                          </span>
                          <div className="flex items-center gap-3 text-[var(--bento-muted)]">
                            <span className="inline-flex items-center gap-1">
                              {passwordStrength.hasMin ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Circle className="w-2.5 h-2.5 opacity-50" />
                              )}
                              <span>{mode === "claim_owner" ? "12+ chars" : "8+ chars"}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              {passwordStrength.hasNumberOrSymbol ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Circle className="w-2.5 h-2.5 opacity-50" />
                              )}
                              <span>Number or symbol</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  resetRequested && (
                    <div className="space-y-3 pt-1">
                      {resetPreviewCode && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-[var(--bento-text)] space-y-1">
                          <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            Local recovery code
                          </div>
                          <div className="font-mono text-xs select-all break-all">{resetPreviewCode}</div>
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="auth-reset-token"
                          className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5"
                        >
                          Recovery code
                        </label>
                        <input
                          id="auth-reset-token"
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder="Paste your recovery code"
                          className="w-full px-3.5 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm font-mono focus:outline-none focus:border-[var(--accent-color)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-reset-new-password"
                          className="block text-xs font-semibold text-[var(--bento-text)]"
                        >
                          New password
                        </label>
                        <div className="relative">
                          <input
                            id="auth-reset-new-password"
                            type={showResetPassword ? "text" : "password"}
                            required
                            autoComplete="new-password"
                            value={resetNewPassword}
                            onChange={(e) => setResetNewPassword(e.target.value)}
                            placeholder="At least 8 characters"
                            className="w-full pl-3.5 pr-10 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-[var(--bento-text)] text-sm focus:outline-none focus:border-[var(--accent-color)]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPassword((v) => !v)}
                            aria-label={showResetPassword ? "Hide new password" : "Show new password"}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                          >
                            {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          {resetPasswordStrength.label}
                        </p>
                      </div>
                    </div>
                  )
                )}

                <button
                  type="submit"
                  disabled={isLoading || recoverySubmitting}
                  className="w-full py-3 px-4 font-['Space_Grotesk'] font-bold text-sm rounded-xl shadow-sm transition-opacity flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 bg-theme-accent hover:opacity-95 whitespace-nowrap"
                >
                  {isLoading || recoverySubmitting ? (
                    <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : mode === "claim_owner" ? (
                    <>
                      <ShieldAlert className="w-4 h-4" />
                      <span>Create owner account</span>
                    </>
                  ) : mode === "forgot" ? (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>{resetRequested ? "Update password" : "Send recovery code"}</span>
                    </>
                  ) : mode === "login" ? (
                    <>
                      <span>{adminContext ? "Sign in to operations" : "Sign in"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <span>Create artist account</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {mode === "signup" && (
                  <p className="text-[11px] text-[var(--bento-muted)] text-center leading-relaxed">
                    We&apos;ll send a quick confirmation link to verify your email after your workspace opens.
                  </p>
                )}
              </form>

              {/* Sign-in Help (restrained disclosure) */}
              {mode === "login" && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowHelpNote((v) => !v)}
                    className="text-[11px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                  >
                    {showHelpNote ? "Hide sign-in help" : "Trouble signing in?"}
                  </button>
                  {showHelpNote && (
                    <p className="mt-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 text-left text-[11px] text-[var(--bento-muted)] leading-relaxed">
                      Use the email you registered with KeedoHub. If you forgot your password, click{" "}
                      <strong className="text-[var(--bento-text)]">Forgot password?</strong> above to issue a recovery code.
                    </p>
                  )}
                </div>
              )}

              {/* Temporary Sandbox Preview (Strict context isolation: Artist Demo only on normal Sign In, Team Demo only on Admin Sign In) */}
              {showDemoAccess && (
                <div className="pt-2 border-t border-[var(--bento-border)] space-y-2.5">
                  <p className="text-[11px] font-semibold text-[var(--bento-subtle)]">
                    {showAdminDemo ? "Non-production sandbox preview" : "Sandbox preview"}
                  </p>
                  {showAdminDemo && (
                    <button
                      type="button"
                      onClick={() => handleDemoLogin("admin")}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ShieldCheck className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--bento-text)] truncate">
                            Enter Admin Demo
                          </div>
                          <div className="text-[11px] text-[var(--bento-muted)] truncate">
                            Isolated non-production Admin HQ sandbox
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                    </button>
                  )}
                  {showCustomerDemo && (
                    <button
                      type="button"
                      onClick={() => handleDemoLogin("artist")}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--accent-border)] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Music className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--bento-text)] truncate">
                            Preview Artist Workspace
                          </div>
                          <div className="text-[11px] text-[var(--bento-muted)] truncate">
                            Explore releases, Artist DNA, and Work Desk with sample data
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--bento-muted)] shrink-0" />
                    </button>
                  )}
                </div>
              )}

              {/* Honest notice on Team Sign In when Admin Demo is disabled (e.g. production) */}
              {adminContext && mode === "login" && setupStatus && !setupStatus.adminDemoEnabled && (
                <div className="pt-2 border-t border-[var(--bento-border)]">
                  <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">
                    Admin Demo sign-in is disabled in this environment to protect live studio data. Sign in with your authorized team account above.
                  </p>
                </div>
              )}
            </div>

            {/* Clean Footer Switcher */}
            {!adminContext && (mode === "login" || mode === "signup") && (
              <div className="mt-5 pt-4 border-t border-[var(--bento-border)] flex items-center justify-between text-xs text-[var(--bento-muted)]">
                <span>{mode === "login" ? "New to KeedoHub?" : "Already have an account?"}</span>
                <button
                  type="button"
                  onClick={() => switchMode(mode === "login" ? "signup" : "login")}
                  className="font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {mode === "login" ? "Create an artist account" : "Sign in"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
