import React from "react";
import { Shield, ArrowRight, BookOpen, Compass, Lock } from "lucide-react";
import { ActiveTab } from "../../types";

interface AuthGateProps {
  areaName?: string;
  adminContext?: boolean;
  onOpenAuth: (mode: "login" | "signup", defaultIdentity?: "artist") => void;
  onNavigatePublic: (tab: ActiveTab) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  areaName = "Artist Workspace",
  adminContext = false,
  onOpenAuth,
  onNavigatePublic,
}) => {
  return (
    <div className="w-full min-h-[68vh] flex items-center justify-center px-3 sm:px-4 py-10 sm:py-16">
      <div className="relative w-full max-w-lg rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-9 text-center space-y-6 shadow-xl">
        <div className="mx-auto w-12 h-12 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] flex items-center justify-center">
          {adminContext ? (
            <Shield className="w-5 h-5 text-[var(--accent-pill-text)]" />
          ) : (
            <Lock className="w-5 h-5 text-[var(--accent-pill-text)]" />
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
            {adminContext ? "Team Access" : "Artist Workspace"}
          </p>
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight [text-wrap:balance]">
            {adminContext ? "Sign in to team operations" : "Sign in to open your workspace"}
          </h2>

          <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md mx-auto leading-relaxed">
            {adminContext
              ? "This area is restricted to authorized KeedoHub studio operators."
              : `Sign in or create an artist account to access your releases, creative requests, and library inside ${areaName}.`}
          </p>
        </div>

        <div className={`pt-1 grid gap-2.5 max-w-sm mx-auto ${adminContext ? "grid-cols-1" : "grid-cols-2"}`}>
          <button
            type="button"
            onClick={() => onOpenAuth("login")}
            className="px-4 py-3 rounded-xl bg-theme-accent font-bold text-xs tracking-wide transition-opacity hover:opacity-95 shadow-sm cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <span>Sign in</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>

          {!adminContext && (
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="px-4 py-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] font-bold text-xs tracking-wide hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Create account
            </button>
          )}
        </div>

        <div className="pt-5 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--bento-muted)]">
          <button
            type="button"
            onClick={() => onNavigatePublic("overview")}
            className="hover:text-[var(--bento-text)] transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
            <span>Back to home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePublic("resources")}
            className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Resources</span>
          </button>
        </div>
      </div>
    </div>
  );
};
