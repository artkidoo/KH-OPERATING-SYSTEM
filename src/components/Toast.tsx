import React, { useEffect } from "react";
import { CheckCircle2, Info, AlertCircle, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  text: string;
  type?: "success" | "info" | "error";
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const Toast: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  useEffect(() => {
    if (toasts.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDismiss(toasts[toasts.length - 1].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toasts, onDismiss]);

  if (toasts.length === 0) return null;

  return (
    <div
      id="toast-notifications-container"
      aria-live="polite"
      aria-atomic="true"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-3 p-4 pointer-events-none"
    >
      {toasts.map((t) => {
        const isError = t.type === "error";
        const isSuccess = t.type === "success";
        const barColor = isError
          ? "bg-red-500"
          : isSuccess
          ? "bg-emerald-500"
          : "bg-[#FF1E1E]";
        const ringColor = isError
          ? "border-red-500/45"
          : isSuccess
          ? "border-emerald-500/40"
          : "border-[var(--accent-border)]";

        return (
          <div
            key={t.id}
            role={isError ? "alert" : "status"}
            className={`pointer-events-auto relative overflow-hidden w-full max-w-sm rounded-2xl border ${ringColor} bg-[var(--bento-card)] text-[var(--bento-text)] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.68)] kh-toast-pop`}
          >
            <div className="px-4 py-3.5 flex items-center justify-between gap-3 text-xs sm:text-[13px]">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
                    isError
                      ? "bg-red-500/15 text-red-400"
                      : isSuccess
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                  }`}
                >
                  {isSuccess && <CheckCircle2 className="w-4 h-4" />}
                  {isError && <AlertCircle className="w-4 h-4" />}
                  {(!t.type || t.type === "info") && <Info className="w-4 h-4" />}
                </span>
                <span className="font-semibold text-left leading-snug break-words">
                  {t.text}
                </span>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(t.id)}
                className="p-1.5 rounded-lg hover:bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="h-[2px] w-full bg-[var(--bento-border)] overflow-hidden">
              <div className={`h-full w-full ${barColor} kh-toast-progress`} />
            </div>
          </div>
        );
      })}
    </div>
  );
};
