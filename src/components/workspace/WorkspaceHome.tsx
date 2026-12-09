// Brand home header
import React from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import { Rocket, FolderKanban, ImagePlus, Send, FileText, Fingerprint, PlusCircle } from "lucide-react";
import { ShellSection } from "./WorkspaceShell";
import { ArtistHome } from "./ArtistHome";
import { BrandHome } from "../brand/BrandHome";

export function WorkspaceHome({ onNav, onOpenProject, onNotify }: {
  onNav: (t: ShellSection) => void;
  onOpenProject: (id: string) => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const { activeWorkspace } = useAuth();
  const { workspace, projects, assets, releases, creativeRequests, businessDocuments } = useWorkspace();
  const { plan, tier, identity } = useMembership();
  const ws = workspace || activeWorkspace;

  // Phase 2: If this is an artist workspace, render the dedicated Artist Home control room
  if (identity === "artist") {
    return (
      <ArtistHome
        onNotify={onNotify}
        onNavigateSection={(sec) => onNav(sec as ShellSection)}
      />
    );
  }

  // Brand OS rebuild Phase 3 §1 — Brand Home is "Your Brand" dashboard.
  if (identity === "brand") {
    return (
      <BrandHome
        onNotify={onNotify}
        onNavigateSection={(sec) => onNav(sec as ShellSection)}
        onOpenProject={onOpenProject}
      />
    );
  }

  const active = projects.filter((p) => p.status !== "completed").slice(0, 4);
  const pending = creativeRequests.filter((r) => !["DELIVERED", "COMPLETED", "CANCELLED"].includes((r.lifecycleStatus as string) || "SUBMITTED")).slice(0, 4);
  const usedMB = Math.max(0.2, assets.reduce((n, a) => n + (a.size || 0), 0) / 1048576);
  const quotaMB = tier === "pro" ? 51200 : 2048;
  const isBrand = identity === "brand";
  const next = isBrand
    ? (pending[0]?.title || active[0]?.title || businessDocuments[0]?.title || "Start your first brand project")
    : (pending[0]?.title || active[0]?.title || releases[0]?.title || "Start your first release project");

  return (
    <div className="workspace-page space-y-5">
      <div className="bento-card-highlight p-4 sm:p-6">
        <p className="text-[11px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)]">
          {isBrand ? "BRAND OPERATING HEADQUARTERS" : "CREATIVE ARTIST HEADQUARTERS"}
        </p>
        <h1 className="mt-1 text-xl sm:text-2xl font-bold text-[var(--bento-text)]">{ws?.name || "Your workspace"}</h1>
        <p className="mt-1 text-xs text-[var(--bento-muted)]">Next: <span className="text-[var(--bento-text)] font-semibold">{next}</span></p>
        <div className="mt-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          {isBrand ? (
            <>
              <button onClick={() => onNav("documents")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <FileText className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Documents
              </button>
              <button onClick={() => onNav("brand-profile")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <Fingerprint className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Brand Identity
              </button>
              <button onClick={() => onNav("library")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <ImagePlus className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Upload Asset
              </button>
              <button onClick={() => onNav("projects")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <FolderKanban className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Projects
              </button>
            </>
          ) : (
            <>
              <button onClick={() => onNav("releases")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <Rocket className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Create Release
              </button>
              <button onClick={() => onNav("library")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <ImagePlus className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Upload Asset
              </button>
              <button onClick={() => onNav("requests")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <Send className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Request Work
              </button>
              <button onClick={() => onNav("projects")} className="flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)] transition-colors whitespace-nowrap">
                <FolderKanban className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />Projects
              </button>
            </>
          )}
        </div>
      </div>
      <div className="grid gap-3 sm:gap-4 grid-cols-2 md:grid-cols-3">
        <div className="bento-card min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">ACTIVE PROJECTS</p>
            <button onClick={() => onNav("projects")} className="text-[10px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">View all</button>
          </div>
          <div className="mt-2 space-y-2">
            {active.map((p) => (<button key={p.id} onClick={() => onOpenProject(p.id)} className="w-full text-left rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3 cursor-pointer hover:border-[var(--accent-border)] transition-colors"><p className="text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">{p.title}</p><p className="text-[11px] text-[var(--bento-subtle)]">{p.status} · {assets.filter((a) => a.projectId === p.id).length} assets</p></button>))}
            {active.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-3">No active projects yet.</p>}
          </div>
        </div>
        <div className="bento-card min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">REQUESTS</p>
            <button onClick={() => onNav("requests")} className="text-[10px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">View all</button>
          </div>
          <div className="mt-2 space-y-2">
            {pending.map((r) => (<div key={r.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3"><p className="text-xs font-bold text-[var(--bento-text)] truncate">{r.title || r.serviceName}</p><p className="text-[11px] text-amber-600 dark:text-amber-300">{r.lifecycleStatus || "SUBMITTED"}</p></div>))}
            {pending.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-3">No pending requests.</p>}
          </div>
        </div>
        <div className="bento-card col-span-2 md:col-span-1 p-4">
          <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">PLAN · {plan.replace("_", " ").toUpperCase()}</p>
          <div className="mt-2 h-2 rounded-full bg-[var(--bento-elevated)] overflow-hidden"><div className="h-full bg-red-500" style={{ width: `${Math.min(100, (usedMB / quotaMB) * 100)}%` }} /></div>
          <p className="mt-1 text-[11px] text-[var(--bento-subtle)] tabular-nums">{usedMB.toFixed(1)} MB of {tier === "pro" ? "50 GB" : "2 GB"}</p>
          <p className="mt-2 text-sm font-bold text-[var(--bento-text)]">
            {isBrand
              ? (businessDocuments[0] ? businessDocuments[0].title : "No documents yet")
              : (releases[0] ? releases[0].title : "No releases yet")}
          </p>
        </div>
      </div>
    </div>
  );
}

