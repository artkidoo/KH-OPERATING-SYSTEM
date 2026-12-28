import React, { useEffect, useMemo, useState } from "react";
import { Disc3, Palette, Search, Users, X } from "lucide-react";
import { api } from "../../services/api";
import {
  AdminDomainConfig,
  AdminSubTab,
  QuickJumpShortcut,
  buildNestedShortcuts,
} from "./adminNavigation";

interface AdminQuickJumpProps {
  isOpen: boolean;
  onClose: () => void;
  domains: AdminDomainConfig[];
  onNavigate: (
    tab: AdminSubTab,
    opts?: { workspaceId?: string | null; search?: string | null; releaseId?: string | null }
  ) => void;
}

export const AdminQuickJump: React.FC<AdminQuickJumpProps> = ({
  isOpen,
  onClose,
  domains,
  onNavigate,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [artists, setArtists] = useState<
    Array<{ id: string; name: string; releaseCount: number }>
  >([]);
  const [releases, setReleases] = useState<
    Array<{ id: string; title: string; artistName: string; workspaceId: string }>
  >([]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIndex(0);
    setQuery("");
    if (artists.length === 0) {
      api.admin
        .getWorkspaces()
        .then((res) => {
          const list = (res?.workspaces || []) as any[];
          setArtists(
            list.map((w) => ({
              id: w.id,
              name: w.artistName || w.name || "Artist Workspace",
              releaseCount: typeof w.releaseCount === "number" ? w.releaseCount : Array.isArray(w.releases) ? w.releases.length : 0,
            }))
          );
        })
        .catch(() => {});
    }
    if (releases.length === 0) {
      api.admin
        .getReleases({ pageSize: 50 })
        .then((res) => {
          setReleases(
            (res.releases || []).map((r) => ({
              id: r.id,
              title: r.title,
              artistName: r.artistName,
              workspaceId: r.workspaceId,
            }))
          );
        })
        .catch(() => {});
    }
  }, [isOpen, artists.length, releases.length]);

  const entries: QuickJumpShortcut[] = useMemo(() => {
    const base = buildNestedShortcuts(domains);
    const artistEntries: QuickJumpShortcut[] = artists.flatMap((ws) => [
      {
        key: `ws-${ws.id}`,
        id: "ws-mgmt" as AdminSubTab,
        label: ws.name,
        description: `Artist workspace · ${ws.releaseCount} release${ws.releaseCount === 1 ? "" : "s"}`,
        domainLabel: "Artist",
        icon: <Users className="w-3.5 h-3.5" />,
        opts: { search: ws.name, workspaceId: ws.id },
      },
      {
        key: `ws-ci-${ws.id}`,
        id: "creative-identity" as AdminSubTab,
        label: `${ws.name} — Creative Identity`,
        description: "Open identity proposal and approval history",
        domainLabel: "Creative",
        icon: <Palette className="w-3.5 h-3.5" />,
        opts: { workspaceId: ws.id },
      },
    ]);
    const releaseEntries: QuickJumpShortcut[] = releases.map((rel) => ({
      key: `rel-${rel.id}`,
      id: "release-registry" as AdminSubTab,
      label: rel.title,
      description: `Release by ${rel.artistName}`,
      domainLabel: "Release",
      icon: <Disc3 className="w-3.5 h-3.5" />,
      opts: { search: rel.title, workspaceId: rel.workspaceId, releaseId: rel.id },
    }));
    return [...base, ...artistEntries, ...releaseEntries];
  }, [domains, artists, releases]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 18);
    const score = (e: QuickJumpShortcut) => {
      const lbl = e.label.toLowerCase();
      if (lbl === q) return 4;
      if (lbl.startsWith(q)) return 3;
      if (lbl.includes(q)) return 2;
      if (e.domainLabel.toLowerCase().includes(q)) return 1;
      return 0;
    };
    return entries
      .filter(
        (e) =>
          e.label.toLowerCase().includes(q) ||
          e.domainLabel.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q)
      )
      .sort((a, b) => score(b) - score(a))
      .slice(0, 24);
  }, [entries, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Admin HQ global search and quick jump"
        className="w-full max-w-xl rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-3 border-b border-[var(--bento-border)] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
          <input
            type="text"
            autoFocus
            aria-label="Search destinations, artists, releases, or tools"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((p) => Math.min(p + 1, Math.max(0, matches.length - 1)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((p) => Math.max(p - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                const item = matches[selectedIndex];
                if (item) {
                  onNavigate(item.id, item.opts);
                  onClose();
                }
              } else if (e.key === "Escape") {
                onClose();
              }
            }}
            placeholder="Jump to destination, artist, release, or tool…"
            className="flex-1 bg-transparent text-sm text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="p-1 rounded-md text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          role="listbox"
          aria-label="Quick jump results"
          className="max-h-96 overflow-y-auto divide-y divide-[var(--bento-border)]"
        >
          {matches.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--bento-muted)]">
              No destinations, artists, or releases matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            matches.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onNavigate(item.id, item.opts);
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active ? "bg-[var(--accent-light)]" : "hover:bg-[var(--bento-elevated)]/50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[var(--accent-pill-text)] shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--bento-text)] truncate">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[var(--bento-muted)] truncate">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--bento-subtle)] whitespace-nowrap shrink-0">
                    {item.domainLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
