import React, { useState } from "react";
import { Plus, X } from "lucide-react";

export const PRESET_GENRES = [
  "Afro-Fusion",
  "Afrobeats",
  "Alté",
  "Amapiano",
  "R&B",
  "Hip-Hop",
  "Pop",
  "Soul",
  "Gospel",
] as const;

interface GenreSelectorProps {
  primaryGenre: string;
  onPrimaryGenreChange: (value: string) => void;
  secondaryGenres?: string[];
  onSecondaryGenresChange?: (values: string[]) => void;
  showSecondary?: boolean;
  primaryLabel?: string;
  secondaryLabel?: string;
  compact?: boolean;
  /** Total genres allowed including primary + secondary (default: 3 = 1 primary + 2 secondary). */
  maxTotalGenres?: number;
}

export function GenreSelector({
  primaryGenre,
  onPrimaryGenreChange,
  secondaryGenres = [],
  onSecondaryGenresChange,
  showSecondary = true,
  primaryLabel = "Primary Genre",
  secondaryLabel = "Secondary Genres",
  compact = false,
  maxTotalGenres = 3,
}: GenreSelectorProps) {
  const maxSecondary = Math.max(0, maxTotalGenres - 1);
  const [customOpen, setCustomOpen] = useState(() => {
    const trimmed = primaryGenre.trim();
    return Boolean(
      trimmed &&
        !PRESET_GENRES.some((g) => g.toLowerCase() === trimmed.toLowerCase())
    );
  });
  const [customSecondaryInput, setCustomSecondaryInput] = useState("");

  const normalizedPrimary = primaryGenre.trim();
  const isPresetPrimary = PRESET_GENRES.some(
    (g) => g.toLowerCase() === normalizedPrimary.toLowerCase()
  );

  const visibleSecondary = secondaryGenres.slice(0, maxSecondary);
  const totalSelected = (normalizedPrimary ? 1 : 0) + visibleSecondary.length;
  const secondaryLimitReached = visibleSecondary.length >= maxSecondary;

  const toggleSecondary = (genre: string) => {
    if (!onSecondaryGenresChange) return;
    if (genre.toLowerCase() === normalizedPrimary.toLowerCase()) return;
    const exists = visibleSecondary.some(
      (s) => s.toLowerCase() === genre.toLowerCase()
    );
    if (exists) {
      onSecondaryGenresChange(
        visibleSecondary.filter((s) => s.toLowerCase() !== genre.toLowerCase())
      );
    } else if (!secondaryLimitReached) {
      onSecondaryGenresChange([...visibleSecondary, genre].slice(0, maxSecondary));
    }
  };

  const addCustomSecondary = () => {
    if (!onSecondaryGenresChange || secondaryLimitReached) return;
    const val = customSecondaryInput.trim();
    if (!val) return;
    if (val.toLowerCase() === normalizedPrimary.toLowerCase()) {
      setCustomSecondaryInput("");
      return;
    }
    if (!visibleSecondary.some((s) => s.toLowerCase() === val.toLowerCase())) {
      onSecondaryGenresChange([...visibleSecondary, val].slice(0, maxSecondary));
    }
    setCustomSecondaryInput("");
  };

  const customSecondaries = visibleSecondary.filter(
    (s) => !PRESET_GENRES.some((p) => p.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className={compact ? "space-y-2.5" : "space-y-3"}>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-[var(--bento-text)]">
            {primaryLabel}
          </label>
          <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
            {totalSelected}/{maxTotalGenres} selected
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESET_GENRES.map((preset) => {
            const active =
              normalizedPrimary.toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setCustomOpen(false);
                  onPrimaryGenreChange(preset);
                  if (onSecondaryGenresChange) {
                    onSecondaryGenresChange(
                      visibleSecondary.filter(
                        (s) => s.toLowerCase() !== preset.toLowerCase()
                      )
                    );
                  }
                }}
                aria-pressed={active}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border whitespace-nowrap ${
                  active
                    ? "bg-theme-accent text-white border-[var(--accent-border)] font-semibold"
                    : "bg-[var(--bento-input)] text-[var(--bento-muted)] border-[var(--bento-border)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)]"
                }`}
              >
                {preset}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setCustomOpen((v) => !v)}
            aria-pressed={customOpen || (Boolean(normalizedPrimary) && !isPresetPrimary)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border whitespace-nowrap ${
              customOpen || (Boolean(normalizedPrimary) && !isPresetPrimary)
                ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)] font-semibold"
                : "bg-[var(--bento-input)] text-[var(--bento-muted)] border-[var(--bento-border)] hover:text-[var(--bento-text)]"
            }`}
          >
            Custom
          </button>
        </div>

        {(customOpen || (Boolean(normalizedPrimary) && !isPresetPrimary)) && (
          <input
            type="text"
            value={primaryGenre}
            onChange={(e) => onPrimaryGenreChange(e.target.value)}
            placeholder="Enter custom primary genre (e.g. Afro-Soul, Alt-R&B)"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          />
        )}
      </div>

      {showSecondary && onSecondaryGenresChange && maxSecondary > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              {secondaryLabel}{" "}
              <span className="font-normal text-[var(--bento-subtle)]">
                (optional, up to {maxSecondary})
              </span>
            </label>
            <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
              {visibleSecondary.length}/{maxSecondary} secondary
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_GENRES.filter(
              (preset) =>
                preset.toLowerCase() !== normalizedPrimary.toLowerCase()
            ).map((preset) => {
              const selected = visibleSecondary.some(
                (s) => s.toLowerCase() === preset.toLowerCase()
              );
              const disabled = !selected && secondaryLimitReached;
              return (
                <button
                  key={`sec-${preset}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleSecondary(preset)}
                  aria-pressed={selected}
                  className={`rounded-lg px-2 py-1 text-[11px] transition-colors border whitespace-nowrap ${
                    selected
                      ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)] font-semibold cursor-pointer"
                      : disabled
                      ? "bg-[var(--bento-bg)] text-[var(--bento-subtle)] border-[var(--bento-border)] opacity-45 cursor-not-allowed"
                      : "bg-[var(--bento-bg)] text-[var(--bento-muted)] border-[var(--bento-border)] hover:text-[var(--bento-text)] cursor-pointer"
                  }`}
                >
                  {selected ? `✓ ${preset}` : `+ ${preset}`}
                </button>
              );
            })}

            {customSecondaries.map((custom) => (
              <button
                key={`sec-custom-${custom}`}
                type="button"
                onClick={() => toggleSecondary(custom)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)] font-semibold cursor-pointer"
              >
                <span>{custom}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customSecondaryInput}
              disabled={secondaryLimitReached}
              onChange={(e) => setCustomSecondaryInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomSecondary();
                }
              }}
              placeholder={
                secondaryLimitReached
                  ? `Maximum of ${maxTotalGenres} total genres reached`
                  : "Add custom secondary genre..."
              }
              className="flex-1 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] disabled:opacity-50"
            />
            <button
              type="button"
              onClick={addCustomSecondary}
              disabled={!customSecondaryInput.trim() || secondaryLimitReached}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
