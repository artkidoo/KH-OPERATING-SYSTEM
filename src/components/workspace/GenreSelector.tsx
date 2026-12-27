import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Search, X } from "lucide-react";

export const PRESET_GENRES = [
  "Afro-Fusion",
  "Afrobeats",
  "Alté",
  "Amapiano",
  "Afro-Soul",
  "R&B",
  "Hip-Hop",
  "Rap",
  "Pop",
  "Soul",
  "Gospel",
  "Highlife",
  "Reggae",
  "Dancehall",
  "Alternative",
  "Electronic",
  "Jazz",
  "Indie",
  "Folk",
  "Fuji",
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
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");

  const normalizedPrimary = primaryGenre.trim();
  const visibleSecondary = secondaryGenres
    .filter((s) => s.trim() && s.trim().toLowerCase() !== normalizedPrimary.toLowerCase())
    .slice(0, maxSecondary);
  const totalSelected = (normalizedPrimary ? 1 : 0) + visibleSecondary.length;
  const secondaryLimitReached = visibleSecondary.length >= maxSecondary;

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...PRESET_GENRES];
    return PRESET_GENRES.filter((g) => g.toLowerCase().includes(q));
  }, [query]);

  const selectPrimary = (genre: string) => {
    const clean = genre.trim();
    if (!clean) return;
    onPrimaryGenreChange(clean);
    if (onSecondaryGenresChange) {
      onSecondaryGenresChange(
        visibleSecondary.filter((s) => s.toLowerCase() !== clean.toLowerCase())
      );
    }
    setQuery("");
  };

  const toggleSecondary = (genre: string) => {
    if (!onSecondaryGenresChange) return;
    const clean = genre.trim();
    if (!clean || clean.toLowerCase() === normalizedPrimary.toLowerCase()) return;
    const exists = visibleSecondary.some((s) => s.toLowerCase() === clean.toLowerCase());
    if (exists) {
      onSecondaryGenresChange(
        visibleSecondary.filter((s) => s.toLowerCase() !== clean.toLowerCase())
      );
    } else if (!secondaryLimitReached) {
      onSecondaryGenresChange([...visibleSecondary, clean].slice(0, maxSecondary));
      setQuery("");
    }
  };

  const handleAddCustom = () => {
    const clean = query.trim();
    if (!clean) return;
    if (!normalizedPrimary) {
      selectPrimary(clean);
    } else if (showSecondary && onSecondaryGenresChange && !secondaryLimitReached) {
      toggleSecondary(clean);
    } else {
      selectPrimary(clean);
    }
  };

  const queryMatchesExisting = PRESET_GENRES.some(
    (g) => g.toLowerCase() === query.trim().toLowerCase()
  );

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      {/* Collapsed Summary Bar with Removable Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[var(--bento-text)]">
          {primaryLabel}
          {showSecondary && (
            <span className="ml-1.5 font-normal text-[var(--bento-subtle)]">
              · {secondaryLabel} optional (max {maxTotalGenres})
            </span>
          )}
        </label>
        <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
          {totalSelected}/{maxTotalGenres}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2">
        {normalizedPrimary ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-2.5 py-1 text-xs font-semibold text-white">
            <span>{normalizedPrimary}</span>
            <button
              type="button"
              aria-label={`Remove primary genre ${normalizedPrimary}`}
              onClick={() => onPrimaryGenreChange("")}
              className="opacity-80 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ) : (
          <span className="text-xs text-[var(--bento-subtle)]">No primary genre selected</span>
        )}

        {showSecondary &&
          visibleSecondary.map((sec) => (
            <span
              key={sec}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--bento-text)]"
            >
              <span>{sec}</span>
              <button
                type="button"
                aria-label={`Remove secondary genre ${sec}`}
                onClick={() => toggleSecondary(sec)}
                className="text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5" />
          <span>{expanded ? "Done" : totalSelected > 0 ? "Edit" : "Choose"}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable Searchable Panel */}
      {expanded && (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                placeholder="Search genres or type a custom genre..."
                className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] pl-8 pr-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
              />
            </div>
            {query.trim() && !queryMatchesExisting && (
              <button
                type="button"
                onClick={handleAddCustom}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FF1E1E] px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            )}
          </div>

          <div className="max-h-44 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5 pr-1">
            {filteredPresets.map((preset) => {
              const isPrimary = normalizedPrimary.toLowerCase() === preset.toLowerCase();
              const isSecondary = visibleSecondary.some(
                (s) => s.toLowerCase() === preset.toLowerCase()
              );
              const atSecondaryCap = !isPrimary && !isSecondary && Boolean(normalizedPrimary) && (!showSecondary || secondaryLimitReached);

              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    if (isPrimary) {
                      onPrimaryGenreChange("");
                    } else if (isSecondary) {
                      toggleSecondary(preset);
                    } else if (!normalizedPrimary) {
                      selectPrimary(preset);
                    } else if (showSecondary && onSecondaryGenresChange && !secondaryLimitReached) {
                      toggleSecondary(preset);
                    } else {
                      selectPrimary(preset);
                    }
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer truncate ${
                    isPrimary
                      ? "bg-[#FF1E1E] border-[#FF1E1E] text-white font-semibold"
                      : isSecondary
                      ? "bg-white/[0.08] border-white/25 text-[var(--bento-text)] font-semibold"
                      : atSecondaryCap
                      ? "bg-[var(--bento-input)] border-[var(--bento-border)] text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                      : "bg-[var(--bento-input)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-white/20"
                  }`}
                  title={
                    isPrimary
                      ? `${preset} (Primary — click to clear)`
                      : isSecondary
                      ? `${preset} (Secondary — click to remove)`
                      : !normalizedPrimary
                      ? `Set ${preset} as Primary`
                      : showSecondary && !secondaryLimitReached
                      ? `Add ${preset} as Secondary`
                      : `Replace Primary with ${preset}`
                  }
                >
                  {isPrimary ? `${preset} ★` : preset}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--bento-subtle)]">
            First choice sets your primary genre. Up to {maxSecondary} secondary genres can be added.
          </p>
        </div>
      )}
    </div>
  );
}
