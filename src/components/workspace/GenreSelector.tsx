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
}: GenreSelectorProps) {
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

  const toggleSecondary = (genre: string) => {
    if (!onSecondaryGenresChange) return;
    if (genre.toLowerCase() === normalizedPrimary.toLowerCase()) return;
    const exists = secondaryGenres.some(
      (s) => s.toLowerCase() === genre.toLowerCase()
    );
    if (exists) {
      onSecondaryGenresChange(
        secondaryGenres.filter((s) => s.toLowerCase() !== genre.toLowerCase())
      );
    } else if (secondaryGenres.length < 6) {
      onSecondaryGenresChange([...secondaryGenres, genre]);
    }
  };

  const addCustomSecondary = () => {
    if (!onSecondaryGenresChange) return;
    const val = customSecondaryInput.trim();
    if (!val) return;
    if (val.toLowerCase() === normalizedPrimary.toLowerCase()) {
      setCustomSecondaryInput("");
      return;
    }
    if (!secondaryGenres.some((s) => s.toLowerCase() === val.toLowerCase())) {
      onSecondaryGenresChange([...secondaryGenres.slice(0, 5), val]);
    }
    setCustomSecondaryInput("");
  };

  const customSecondaries = secondaryGenres.filter(
    (s) => !PRESET_GENRES.some((p) => p.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className={compact ? "space-y-2.5" : "space-y-3"}>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-[var(--bento-text)]">
            {primaryLabel}
          </label>
          {normalizedPrimary && (
            <span className="text-[11px] font-medium text-[var(--accent-pill-text)]">
              {normalizedPrimary}
            </span>
          )}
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
                      secondaryGenres.filter(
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

      {showSecondary && onSecondaryGenresChange && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              {secondaryLabel}{" "}
              <span className="font-normal text-[var(--bento-subtle)]">
                (optional)
              </span>
            </label>
            {secondaryGenres.length > 0 && (
              <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
                {secondaryGenres.length}/6 selected
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_GENRES.filter(
              (preset) =>
                preset.toLowerCase() !== normalizedPrimary.toLowerCase()
            ).map((preset) => {
              const selected = secondaryGenres.some(
                (s) => s.toLowerCase() === preset.toLowerCase()
              );
              return (
                <button
                  key={`sec-${preset}`}
                  type="button"
                  onClick={() => toggleSecondary(preset)}
                  aria-pressed={selected}
                  className={`rounded-lg px-2 py-1 text-[11px] transition-colors cursor-pointer border whitespace-nowrap ${
                    selected
                      ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)] font-semibold"
                      : "bg-[var(--bento-bg)] text-[var(--bento-muted)] border-[var(--bento-border)] hover:text-[var(--bento-text)]"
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
              onChange={(e) => setCustomSecondaryInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomSecondary();
                }
              }}
              placeholder="Add custom secondary genre..."
              className="flex-1 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
            <button
              type="button"
              onClick={addCustomSecondary}
              disabled={!customSecondaryInput.trim()}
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
