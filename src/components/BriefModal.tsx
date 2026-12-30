import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { StudioBriefComposer } from "./brief/StudioBriefComposer";
import { CreativeRequest, ProductionJob } from "../types";

interface BriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  initialProjectType?: "artist";
  onRequireAuth?: (authMode: "login" | "signup") => void;
  onSubmitted?: (result: { request: CreativeRequest; job?: ProductionJob }) => void;
  onNavigateToWorkDesk?: () => void;
  onOpenOnboarding?: () => void;
}

export const BriefModal: React.FC<BriefModalProps> = ({
  isOpen,
  onClose,
  onNotify,
  onRequireAuth,
  onSubmitted,
  onNavigateToWorkDesk,
  onOpenOnboarding,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      id="brief-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="brief-modal-container"
        ref={dialogRef}
        tabIndex={-1}
        className="relative w-full max-w-2xl rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150 text-left outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="brief-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Editorial Header */}
        <div className="px-5 sm:px-7 pt-5 pb-4 border-b border-[var(--bento-border)] flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
              KeedoHub Production Studio
            </p>
            <h2
              id="brief-modal-title"
              className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)] tracking-tight"
            >
              Request Creative Work
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Submit a studio brief directly to our creative team and track every proof inside Work Desk.
            </p>
          </div>
          <button
            id="close-brief-modal-btn"
            type="button"
            onClick={onClose}
            aria-label="Close creative brief dialog"
            className="p-1.5 rounded-lg hover:bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Guided Studio Brief Body */}
        <div className="p-5 sm:p-7 overflow-y-auto flex-1">
          <StudioBriefComposer
            mode="public-modal"
            persistDraft
            onNotify={onNotify}
            onClose={onClose}
            onRequireAuth={onRequireAuth}
            onSubmitted={onSubmitted}
            onNavigateToWorkDesk={onNavigateToWorkDesk}
            onOpenOnboarding={onOpenOnboarding}
          />
        </div>
      </div>
    </div>
  );
};
