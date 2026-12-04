import React from "react";
import { Lock, Shield, ArrowRight, BookOpen, Compass } from "lucide-react";
import { ActiveTab } from "../../types";

interface AuthGateProps {
  areaName?: string;
  adminContext?: boolean;
  onOpenAuth: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
  onNavigatePublic: (tab: ActiveTab) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  areaName = "Private Operating Environment",
  adminContext = false,
  onOpenAuth,
  onNavigatePublic,
}) => {
  return (
    <div className="w-full min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-8 sm:p-12 text-center shadow-2xl backdrop-blur-xl space-y-6">
        {/* Glow */}
        <div className="absolute -top-20 -right-20 w-64 h-64 bg-red-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Lock Badge */}
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] shadow-inner">
          <Lock className="w-8 h-8" />
        </div>

        {/* Title */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)]">
            <Shield className="w-3.5 h-3.5 text-amber-500" />
            <span>{adminContext ? "Admin Access Required" : "Protected Area"}</span>
          </div>

          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-black text-[var(--bento-text)] tracking-tight">
            Authentication Required
          </h2>

          <p className="text-sm text-[var(--bento-muted)] max-w-md mx-auto leading-relaxed">
            <strong className="text-[var(--bento-text)]">{areaName}</strong> is a private workspace environment storing your catalog, Artist/Brand DNA, and operational assets. Please sign in to access your operating context.
          </p>
        </div>

        {/* Primary Auth Actions */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth("login")}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-theme-accent text-white font-bold text-xs tracking-wide transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
          >
            <span>Sign In to Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth("signup")}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] text-[var(--bento-text)] font-bold text-xs tracking-wide transition-all border border-[var(--bento-border)] cursor-pointer"
          >
            Create Free Account
          </button>
        </div>

        {/* Public Alternatives */}
        <div className="pt-6 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--bento-muted)]">
          <span className="text-[var(--bento-subtle)]">Explore public resources:</span>
          <button
            type="button"
            onClick={() => onNavigatePublic("overview")}
            className="hover:text-[var(--bento-text)] transition-colors cursor-pointer flex items-center gap-1"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePublic("resources")}
            className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Resources</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePublic("journal")}
            className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Journal</span>
          </button>
        </div>
      </div>
    </div>
  );
};
