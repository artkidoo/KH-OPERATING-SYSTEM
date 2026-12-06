import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { IdentityType } from "../types";
import {
  X,
  Sparkles,
  LogIn,
  Music,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Eye,
  EyeOff,
  HelpCircle,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialMode?: "login" | "signup";
  initialIdentity?: "artist" | "brand";
  adminContext?: boolean;
}

export function AuthModal({
  isOpen,
  onClose,
  onSuccess,
  initialMode = "login",
  initialIdentity = "artist",
  adminContext = false,
}: AuthModalProps) {
  const { login, demoLogin, signup, isLoading } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);

  // Streamlined auth fields (4 essentials on signup; detailed workspace setup happens in OnboardingModal)
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [identityType, setIdentityType] = useState<IdentityType>(initialIdentity);
  const [showHelpNote, setShowHelpNote] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setIdentityType(initialIdentity);
    setError(null);
    setShowHelpNote(false);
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
      if (event.key === "Escape" && !isLoading) {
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
  }, [isLoading, isOpen, onClose]);

  if (!isOpen) return null;

  const trimmedEmail = email.trim();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const isSignupPasswordValid = password.length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isEmailValid) {
      setError("Please enter a valid email address.");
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
      if (mode === "login") {
        await login({ email: trimmedEmail, password });
      } else {
        await signup({
          email: trimmedEmail,
          password,
          fullName: fullName.trim(),
          identityType,
        });
      }
      onSuccess?.();
      onClose();
    } catch (err: any) {
      setError(err.message || "Authentication failed. Please check your credentials.");
    }
  };

  const handleDemoLogin = async (type: "artist" | "brand") => {
    setError(null);
    try {
      await demoLogin(type);
      onSuccess?.();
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
                {mode === "login"
                  ? adminContext
                    ? "Sign In to Admin HQ"
                    : "Sign In to KeedoHub"
                  : "Create Your Account"}
              </h3>
              <p className="text-xs text-zinc-400">
                {mode === "login"
                  ? adminContext
                    ? "Authorized KeedoHub operations access"
                    : "Access your Artist or Brand workspace"
                  : "4 quick details — set up your workspace next"}
              </p>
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

        {/* Single Unified Scrollable Body (Form + Assistance + Demo Cards scroll together cleanly) */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Compact Mode Switcher Tabs (Customer contexts) */}
          {!adminContext && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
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
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  mode === "signup" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Create Account
              </button>
            </div>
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

            {mode === "signup" && (
              <>
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Full Name or Artist Name
                  </label>
                  <input
                    id="auth-full-name"
                    type="text"
                    required
                    autoFocus
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Tems, Vector, or Acme Studio"
                    className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-red-500 transition-colors"
                  />
                </div>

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
              </>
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
                autoFocus={mode === "login"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-sm focus:outline-none focus:border-red-500 transition-colors"
              />
            </div>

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

            {mode === "login" && (
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setShowHelpNote((v) => !v)}
                  className="text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Need help signing in?</span>
                </button>
              </div>
            )}

            {mode === "login" && showHelpNote && (
              <div className="p-3 rounded-xl border border-zinc-800 bg-zinc-900/70 text-[11px] text-zinc-300 leading-relaxed">
                Password resets are verified directly with KeedoHub support so accounts and master workspace files remain protected. Contact support from the public Contact page or ask an organization administrator.
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-lg shadow-red-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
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

          {/* Demo Preview Buttons (Customer login only — inside unified scroll container) */}
          {mode === "login" && !isLoading && !adminContext && (
            <div className="space-y-3 pt-1">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-zinc-800" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-zinc-950 px-2.5 text-zinc-500 font-medium">
                    Instant Sandbox Demo
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDemoLogin("artist")}
                  className="group flex items-center gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800/60 hover:border-red-500/50 transition-all cursor-pointer text-left"
                >
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-purple-600 to-violet-700 flex items-center justify-center shrink-0">
                    <Music className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-white">Artist Demo</div>
                    <p className="text-[10px] text-zinc-400 truncate">Release &amp; cover kit</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoLogin("brand")}
                  className="group flex items-center gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800/60 hover:border-red-500/50 transition-all cursor-pointer text-left"
                >
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-700 flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-white">Brand Demo</div>
                    <p className="text-[10px] text-zinc-400 truncate">Brand DNA &amp; docs</p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-800/60 bg-zinc-900/30 flex items-center justify-between text-xs text-zinc-400 shrink-0">
          <div className="flex items-center gap-1.5 text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Isolated workspace security</span>
          </div>
          {!adminContext && (
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError(null);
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
