import React from "react";
import { useTheme } from "../context/ThemeContext";
import { Check, Moon, Palette, Sun, X } from "lucide-react";

interface ThemeSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ThemeSelectorModal: React.FC<ThemeSelectorModalProps> = ({ isOpen, onClose }) => {
  const { colorTheme, setColorTheme, themeMode, setThemeMode, themeOptions } = useTheme();

  if (!isOpen) return null;

  return (
    <div
      id="theme-selector-backdrop"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="theme-selector-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-theme-title"
        className="w-full max-w-sm bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--bento-border)] flex items-center justify-between bg-[var(--bento-elevated)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] flex items-center justify-center shrink-0"
              style={{ color: "var(--accent-pill-text)" }}
            >
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="studio-theme-title"
                className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] truncate"
              >
                Studio Theme
              </h3>
              <p className="text-[11px] text-[var(--bento-muted)] truncate">
                Surface mode &amp; visual palette
              </p>
            </div>
          </div>
          <button
            id="close-theme-modal-btn"
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-[var(--bento-border)] flex items-center justify-center cursor-pointer transition-colors shrink-0"
            aria-label="Close theme selector"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Surface Mode Segmented Control */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Surface Mode
            </div>
            <div
              role="group"
              aria-label="Surface mode"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bento-bg-deep)] border border-[var(--bento-border)]"
            >
              <button
                id="theme-mode-dark-btn"
                type="button"
                onClick={() => setThemeMode("dark")}
                aria-pressed={themeMode === "dark"}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  themeMode === "dark"
                    ? "bg-[var(--bento-card)] text-[var(--bento-text)] border border-[var(--accent-border)] shadow-sm"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-transparent"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                id="theme-mode-light-btn"
                type="button"
                onClick={() => setThemeMode("light")}
                aria-pressed={themeMode === "light"}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  themeMode === "light"
                    ? "bg-[var(--bento-card)] text-[var(--bento-text)] border border-[var(--accent-border)] shadow-sm"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-transparent"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
            </div>
          </div>

          {/* Accent Palette Grid */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
              Accent Palette
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {themeOptions.map((t) => {
                const isSelected = colorTheme === t.id;
                return (
                  <button
                    key={t.id}
                    id={`theme-card-${t.id}`}
                    type="button"
                    onClick={() => setColorTheme(t.id)}
                    className={`rounded-xl border p-3 text-left cursor-pointer transition-all flex items-center justify-between gap-2.5 ${
                      isSelected
                        ? "bg-[var(--bento-elevated)] border-[var(--accent-color)] ring-1 ring-[var(--accent-color)] shadow-sm"
                        : "bg-[var(--bento-card)] border-[var(--bento-border)] hover:bg-[var(--bento-card-hover)] hover:border-[var(--accent-border)]"
                    }`}
                    aria-pressed={isSelected}
                    aria-label={`Use ${t.name} palette`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-lg border border-black/10 shrink-0 shadow-xs"
                        style={{ backgroundColor: t.primaryColor }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {t.name}
                      </span>
                    </div>

                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? "bg-[var(--accent-color)] text-[var(--accent-text)]"
                          : "border border-[var(--bento-border)] text-transparent"
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 bg-[var(--bento-elevated)] border-t border-[var(--bento-border)] flex items-center justify-between gap-3 text-xs">
          <span className="text-[11px] font-mono text-[var(--bento-muted)]">
            Applies across entire platform
          </span>
          <button
            id="apply-theme-done-btn"
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-theme-accent text-[var(--accent-text)] font-bold text-xs cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
