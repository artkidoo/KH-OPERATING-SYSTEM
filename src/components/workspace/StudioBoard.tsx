import React from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useMembership } from "../../hooks/useMembership";
import {
  Briefcase,
  ArrowRight,
  Clock,
  CheckCircle2,
  Send,
  Layers,
  ShieldCheck,
} from "lucide-react";

export function StudioBoard({
  onNotify,
  onNavigateSection,
}: {
  onNotify?: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
}) {
  const { assets, releases, creativeRequests, brandPlan, projects } = useWorkspace();
  const { identity } = useMembership();

  const awaitingReviewCount = creativeRequests.filter((r) =>
    ["IN_REVIEW", "CLIENT_REVIEW", "REVIEWING"].includes(
      String(r.lifecycleStatus || r.status || "").toUpperCase()
    )
  ).length;

  const activeRequestCount = creativeRequests.filter(
    (r) =>
      !["DELIVERED", "COMPLETED", "CANCELLED"].includes(
        String(r.lifecycleStatus || r.status || "").toUpperCase()
      )
  ).length;

  const deliveredCount = assets.length;
  const activeFocusLabel =
    identity === "brand"
      ? brandPlan?.readiness
        ? `Brand DNA ${brandPlan.readiness.score}% ready`
        : "Configure Brand DNA"
      : releases.length > 0
      ? `${releases.filter((r) => r.status !== "cancelled").length} active release${
          releases.filter((r) => r.status !== "cancelled").length === 1 ? "" : "s"
        }`
      : "No release registered yet";

  const go = (sec: string, msg?: string) => {
    if (onNavigateSection) {
      onNavigateSection(sec);
    } else if (msg) {
      onNotify?.(msg, "info");
    }
  };

  return (
    <div className="bento-card rounded-3xl p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)]">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-[var(--bento-text)] truncate">
              Production Pulse
            </h3>
            <p className="text-[10px] text-[var(--bento-subtle)] truncate">
              Managed Studio queue
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--bento-muted)]">
          {identity === "brand" ? "Brand" : "Artist"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-center">
        <button
          type="button"
          onClick={() => go("my-work", "Open My Work to inspect awaiting approvals.")}
          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 text-center transition-colors hover:border-[var(--accent-border)] cursor-pointer"
        >
          <span className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase block">
            Awaiting Review
          </span>
          <span className="text-sm font-black font-mono tabular-nums text-[var(--bento-text)] mt-0.5 block">
            {awaitingReviewCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => go("requests", "Open My Work to track active requests.")}
          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 text-center transition-colors hover:border-[var(--accent-border)] cursor-pointer"
        >
          <span className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase block">
            Active Jobs
          </span>
          <span className="text-sm font-black font-mono tabular-nums text-[var(--bento-text)] mt-0.5 block">
            {activeRequestCount}
          </span>
        </button>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
          <span className="flex items-center gap-2 text-[var(--bento-muted)]">
            <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Delivered Library</span>
          </span>
          <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
            {deliveredCount}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
          <span className="flex items-center gap-2 text-[var(--bento-muted)]">
            <Clock className="w-3.5 h-3.5 text-[var(--bento-subtle)]" />
            <span>Projects</span>
          </span>
          <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
            {projects.length}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
          <span className="flex items-center gap-2 text-[var(--bento-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span className="truncate">{activeFocusLabel}</span>
          </span>
        </div>
      </div>

      <div className="pt-1 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => go("requests", "Submit or review a studio request inside My Work.")}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold transition-all cursor-pointer shadow-sm"
        >
          <Send className="w-3.5 h-3.5" />
          <span>New Studio Brief</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            go(
              identity === "brand" ? "brand-profile" : "profile",
              "Open Identity & DNA settings."
            )
          }
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] transition-colors cursor-pointer"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
          <span>{identity === "brand" ? "Edit Brand DNA" : "Edit Artist DNA"}</span>
        </button>
      </div>
    </div>
  );
}
