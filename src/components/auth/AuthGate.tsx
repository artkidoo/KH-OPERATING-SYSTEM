import React from "react";
import { Shield, ArrowRight, BookOpen, Compass } from "lucide-react";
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
    <div className="w-full min-h-[70vh] flex items-center justify-center px-3 sm:px-4 py-10 sm:py-16">
      <div className="workspace-os-stage bg-bento-grid relative w-full max-w-xl overflow-hidden p-6 sm:p-10 text-center space-y-6">
        {/* OS Window Path Header */}
        <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3 font-mono text-[10px] text-[var(--bento-muted)]">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-color)]" />
            <span className="font-bold text-[var(--bento-text)]">
              keedohub.os / {adminContext ? "admin-gate" : "workspace-gate"}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 uppercase tracking-wider font-bold text-amber-500">
            <Shield className="w-3 h-3" />
            {adminContext ? "Admin Access" : "Protected OS"}
          </span>
        </div>

        {/* Transparent Animated OS Lock Vector */}
        <svg
          viewBox="0 0 120 92"
          fill="none"
          className="mx-auto block w-28 h-auto select-none pointer-events-none"
          aria-hidden="true"
        >
          <path d="M12 12 H22 M12 12 V22" stroke="var(--bento-subtle)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M108 12 H98 M108 12 V22" stroke="var(--bento-subtle)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
          <g className="kh-vec-orbit">
            <circle
              cx="60"
              cy="46"
              r="34"
              stroke="var(--bento-border)"
              strokeWidth="1.2"
              strokeDasharray="16 6"
            />
            <circle cx="94" cy="46" r="2.6" fill="var(--accent-color)" />
          </g>
          <path
            d="M48 42 V34 C48 27.4 53.4 22 60 22 C66.6 22 72 27.4 72 34 V42"
            stroke="var(--bento-text)"
            strokeWidth="2"
            strokeLinecap="round"
            className="kh-vec-draw"
          />
          <rect
            x="40"
            y="42"
            width="40"
            height="30"
            rx="7"
            fill="var(--accent-color)"
            fillOpacity="0.14"
            stroke="var(--accent-color)"
            strokeWidth="1.8"
          />
          <circle cx="60" cy="56" r="3.2" fill="var(--accent-color)" />
          <line x1="60" y1="59" x2="60" y2="65" stroke="var(--accent-color)" strokeWidth="2" strokeLinecap="round" />
        </svg>

        {/* Title */}
        <div className="space-y-2">
          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight [text-wrap:balance]">
            Authentication Required
          </h2>

          <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md mx-auto leading-relaxed">
            <strong className="text-[var(--bento-text)]">{areaName}</strong> is an isolated workspace storing your music releases, Artist DNA, and studio assets. Sign in or join to launch your operating session.
          </p>
        </div>

        {/* Primary Auth Actions */}
        <div className="pt-1 grid grid-cols-2 gap-2.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onOpenAuth("login")}
            className="px-4 py-3 rounded-xl bg-theme-accent font-bold text-xs tracking-wide transition-opacity hover:opacity-95 shadow-sm cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <span>Sign In</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth("signup")}
            className="workspace-os-glass px-4 py-3 text-[var(--bento-text)] font-bold text-xs tracking-wide hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Create Account
          </button>
        </div>

        {/* Public Alternatives */}
        <div className="pt-5 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--bento-muted)]">
          <span className="text-[var(--bento-subtle)]">Explore public pages:</span>
          <button
            type="button"
            onClick={() => onNavigatePublic("overview")}
            className="hover:text-[var(--bento-text)] transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePublic("resources")}
            className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Resources</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePublic("journal")}
            className="hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Blog</span>
          </button>
        </div>
      </div>
    </div>
  );
};
