// Brand Home — Phase 4 Brand Creative Department Dashboard
import React from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Send,
  FolderKanban,
  Calendar,
  Sparkles,
  AlertTriangle,
  Eye,
} from "lucide-react";
import { WorkspaceCulturePulse } from "../culture/WorkspaceCulturePulse";

function badgeClassForKitStatus(status: string): string {
  switch (status) {
    case "Delivered":
      return "text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/30";
    case "Approved":
      return "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
    case "In Review":
      return "text-purple-700 dark:text-purple-300 bg-purple-500/10 border-purple-500/20";
    case "Requested":
      return "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/20";
    default:
      return "text-[var(--bento-muted)] bg-[var(--bento-elevated)] border-[var(--bento-border)]";
  }
}

export function BrandHome({
  onNotify,
  onNavigateSection,
  onOpenProject,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (s: string) => void;
  onOpenProject: (id: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const w = useWorkspace();
  const ws = w.workspace || activeWorkspace;
  const plan = w.brandPlan;

  const [pursueKey, setPursueKey] = React.useState<string | null>(null);

  const readiness = plan?.readiness || {
    score: 0,
    completedCount: 0,
    totalCount: 8,
    missingItems: [],
    readyForProduction: false,
  };

  const kits = plan?.kits || [];
  const topOpportunities = (plan?.creativeOpportunities || [])
    .filter((o) => o.status !== "dismissed" && o.status !== "delivered")
    .slice(0, 3);
  const upcomingMoments = (plan?.moments || [])
    .filter((m) => m.status !== "cancelled" && m.status !== "achieved")
    .slice(0, 3);
  const reviewJobs = (plan?.activeJobs || []).filter(
    (j) => j.status === "CLIENT_REVIEW" || j.status === "REVISION_REQUESTED"
  );

  const activeProjects = w.projects.filter((p) => p.status !== "completed").slice(0, 4);
  const pendingRequests = w.creativeRequests
    .filter((r: any) => !["DELIVERED", "COMPLETED", "CANCELLED"].includes(String(r.lifecycleStatus || r.status || "SUBMITTED")))
    .slice(0, 4);
  const recentAssets = [...w.assets].slice(0, 4);

  const brandName = plan?.brandProfile?.brandName || w.brandCore?.brandName || ws?.name || "Your Brand";
  const industryLabel = plan?.brandProfile?.industryLabel || w.brandCore?.industry || "Brand Workspace";
  const fallbackTokenPalette = [
    plan?.designTokens?.primaryColor
      ? { hex: plan.designTokens.primaryColor, name: "Primary" }
      : null,
    plan?.designTokens?.secondaryColor
      ? { hex: plan.designTokens.secondaryColor, name: "Secondary" }
      : null,
    plan?.designTokens?.accentColor
      ? { hex: plan.designTokens.accentColor, name: "Accent" }
      : null,
  ].filter(Boolean) as { name?: string; hex: string; role?: string }[];

  const brandPalette: { name?: string; hex: string; role?: string }[] = (
    w.brandCore?.colorPalette?.length ? w.brandCore.colorPalette : fallbackTokenPalette
  ).slice(0, 5);
  const brandTypography =
    w.brandCore?.typographyPairing ||
    (plan?.designTokens?.headingFont
      ? {
          heading: plan.designTokens.headingFont,
          body: plan.designTokens.bodyFont || "Sans",
        }
      : undefined);
  const brandMood =
    w.brandCore?.visualDirection?.moodSummary ||
    plan?.designTokens?.visualDirection ||
    "";
  const brandPrimaryHex = brandPalette[0]?.hex || "";

  const handleQuickPursue = async (oppKey: string, oppTitle: string) => {
    setPursueKey(oppKey);
    try {
      await w.decideBrandOpportunity(oppKey, { action: "pursue" });
      onNotify(`Commissioned "${oppTitle}" with Brand DNA tokens attached.`, "success");
      onNavigateSection("requests");
    } catch (err: any) {
      onNotify(err?.message || "Could not submit creative request", "error");
    } finally {
      setPursueKey(null);
    }
  };

  const nextMoveLabel =
    reviewJobs.length > 0
      ? `Review deliverable ready for "${reviewJobs[0].serviceName}"`
      : readiness.missingItems[0]
      ? `Add ${readiness.missingItems[0]} to complete Brand DNA`
      : topOpportunities[0]?.title || upcomingMoments[0]?.title || "Explore Brand Creative Department";

  return (
    <div className="workspace-page space-y-5">
      <div
        className="bento-card-highlight p-4 sm:p-6"
        style={brandPrimaryHex ? { borderColor: `${brandPrimaryHex}55` } : undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
            <span
              className="h-[2px] w-4 shrink-0"
              style={{ backgroundColor: brandPrimaryHex || "var(--accent-color)" }}
            />
            <span>Brand Creative Department</span>
          </div>
          <span className="font-mono text-[11px] font-medium text-[var(--bento-muted)]">
            {industryLabel}
          </span>
        </div>
        <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-[var(--bento-text)]">{brandName}</h1>
        <p className="mt-1 text-xs text-[var(--bento-muted)]">
          {plan?.brandProfile?.tagline || "Your ongoing Brand Creative OS — grounded in Brand DNA, active offers, and upcoming moments."}
        </p>

        {(brandPalette.length > 0 || brandTypography?.heading || brandMood) && (
          <div className="mt-3 pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center gap-3 text-[11px]">
            {brandPalette.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)] mr-1">
                  Palette
                </span>
                {brandPalette.map((sw, idx) => (
                  <span
                    key={`${sw.hex}-${idx}`}
                    className="h-4 w-4 rounded-sm border border-white/20 shadow-xs"
                    style={{ backgroundColor: sw.hex }}
                    title={`${sw.name || sw.role || "Color"}: ${sw.hex}`}
                  />
                ))}
              </div>
            )}
            {brandTypography?.heading && (
              <span className="text-[var(--bento-muted)] font-mono">
                Type:{" "}
                <strong className="text-[var(--bento-text)]">
                  {brandTypography.heading}
                  {brandTypography.body ? ` / ${brandTypography.body}` : ""}
                </strong>
              </span>
            )}
            {brandMood && (
              <span className="text-[var(--bento-subtle)] truncate max-w-md">
                {brandMood}
              </span>
            )}
          </div>
        )}

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--bento-muted)] tabular-nums">
              Brand DNA Readiness ({readiness.completedCount}/{readiness.totalCount})
            </span>
            <span className="font-bold text-[var(--bento-text)] tabular-nums">{readiness.score}%</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-[var(--bento-elevated)] overflow-hidden">
            <div className="h-full bg-red-500 transition-all" style={{ width: `${readiness.score}%` }} />
          </div>
          {readiness.missingItems.length > 0 && (
            <p className="mt-1 text-[11px] text-[var(--bento-subtle)]">
              Missing: {readiness.missingItems.slice(0, 3).join(" · ")}
            </p>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <button
            onClick={() => onNavigateSection("brand-profile")}
            className="bg-theme-accent rounded-xl px-3 sm:px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap text-center"
          >
            Brand DNA
          </button>
          <button
            onClick={() => onNavigateSection("requests")}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors tabular-nums whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" /> Requests ({pendingRequests.length})
          </button>
          <button
            onClick={() => onNavigateSection("marketing")}
            className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" /> Strategy &amp; Moments
          </button>
        </div>

        <p className="mt-3 text-[11px] text-[var(--bento-subtle)]">
          Recommended next: <span className="text-[var(--bento-text)] font-semibold">{nextMoveLabel}</span>
        </p>
      </div>

      {((plan?.warnings && plan.warnings.length > 0) || reviewJobs.length > 0) && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
          {reviewJobs.map((job) => (
            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
              <span className="flex items-center gap-2 font-semibold">
                <Eye className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                Client review ready: {job.serviceName} ({job.status})
              </span>
              <button
                onClick={() => (job.projectId ? onOpenProject(job.projectId) : onNavigateSection("requests"))}
                className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/30 cursor-pointer"
              >
                Review Proof
              </button>
            </div>
          ))}
          {(plan?.warnings || []).map((warn) => (
            <p key={warn} className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              <span>{warn}</span>
            </p>
          ))}
        </div>
      )}

      {/* Priority Creative Opportunities + Upcoming Moments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="bento-card min-w-0 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--bento-text)]">Industry Creative Opportunities</h2>
            <button
              onClick={() => onNavigateSection("marketing")}
              className="flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
            >
              Manage All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {topOpportunities.length === 0 ? (
            <p className="text-xs text-[var(--bento-subtle)] py-3">All current creative opportunities are covered or delivered.</p>
          ) : (
            <div className="space-y-2.5">
              {topOpportunities.map((opp) => (
                <div key={opp.key} className="min-w-0 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)]">{opp.title}</p>
                      <p className="text-[11px] text-[var(--bento-muted)]">{opp.format}</p>
                    </div>
                    <span className="shrink-0 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-0.5 text-[10px] font-mono font-semibold text-[var(--bento-muted)] capitalize">
                      {opp.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="min-w-0 flex-1 text-[11px] text-[var(--bento-subtle)] truncate">{opp.rationale}</span>
                    {opp.status === "suggested_opportunity" || opp.status === "planned" ? (
                      <button
                        disabled={pursueKey === opp.key}
                        onClick={() => void handleQuickPursue(opp.key, opp.title)}
                        className="bg-theme-accent shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {pursueKey === opp.key ? "Submitting..." : "Commission"}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bento-card min-w-0 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--bento-text)]">Upcoming Business Moments</h2>
            <button
              onClick={() => onNavigateSection("marketing")}
              className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
            >
              Calendar <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {upcomingMoments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-center space-y-2">
              <Calendar className="w-5 h-5 text-[var(--bento-subtle)] mx-auto" />
              <p className="text-xs text-[var(--bento-muted)]">No upcoming launches, seasonal promos, or anniversaries scheduled yet.</p>
              <button
                onClick={() => onNavigateSection("marketing")}
                className="rounded-lg bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] hover:opacity-80 cursor-pointer"
              >
                Schedule Business Moment
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingMoments.map((m) => (
                <div key={m.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--bento-text)] truncate">{m.title}</p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {m.targetDate} · {m.momentCategory.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold ${
                      m.creativeCoverageStatus === "covered" || m.creativeCoverageStatus === "completed"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : m.creativeCoverageStatus === "in_progress"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                    }`}
                  >
                    {m.creativeCoverageStatus.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Turnkey Brand Kits Readiness */}
      <div className="bento-card p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--bento-text)]">Brand Kits Readiness</h2>
          <button
            onClick={() => onNavigateSection("marketing")}
            className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
          >
            View All Kits <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="mt-3 grid gap-2 sm:gap-3 grid-cols-2 lg:grid-cols-3">
          {kits.map((kit) => (
            <button
              key={kit.id}
              onClick={() => onNavigateSection("marketing")}
              className="flex flex-col items-start sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3 text-left cursor-pointer hover:border-[var(--accent-border)] transition-colors"
            >
              <span className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto sm:flex-1">
                {kit.status === "Delivered" || kit.status === "Approved" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--bento-subtle)] shrink-0" />
                )}
                <span className="truncate text-[11px] sm:text-xs font-bold text-[var(--bento-text)]">{kit.name}</span>
              </span>
              <span className={`shrink-0 rounded-md border px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold ${badgeClassForKitStatus(kit.status)}`}>
                {kit.status}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Projects / Requests / Assets */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 md:grid-cols-3">
        <div className="bento-card min-w-0 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">ACTIVE PROJECTS</p>
            <button onClick={() => onNavigateSection("projects")} className="text-[10px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">
              All
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {activeProjects.map((p) => (
              <button
                key={p.id}
                onClick={() => onOpenProject(p.id)}
                className="w-full text-left rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 cursor-pointer hover:border-[var(--accent-border)]"
              >
                <p className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-1.5">
                  <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  {p.title}
                </p>
                <p className="text-[11px] text-[var(--bento-subtle)]">{p.status}</p>
              </button>
            ))}
            {activeProjects.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-3">No active projects yet.</p>}
          </div>
        </div>

        <div className="bento-card min-w-0 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">STUDIO REQUESTS</p>
            <button onClick={() => onNavigateSection("requests")} className="text-[10px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">
              All
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {pendingRequests.map((r: any) => (
              <div key={r.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
                <p className="text-xs font-bold text-[var(--bento-text)] truncate">{r.title || r.serviceName}</p>
                <p className="text-[11px] text-amber-600 dark:text-amber-300">{String(r.lifecycleStatus || r.status)}</p>
              </div>
            ))}
            {pendingRequests.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-3">Nothing outstanding.</p>}
          </div>
        </div>

        <div className="bento-card col-span-2 md:col-span-1 min-w-0 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">BRAND ASSET VAULT</p>
            <button onClick={() => onNavigateSection("library")} className="text-[10px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">
              My Assets
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {recentAssets.map((a: any) => (
              <div key={a.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
                <p className="text-xs font-bold text-[var(--bento-text)] truncate">{a.name || a.title}</p>
                <p className="text-[11px] text-[var(--bento-subtle)] capitalize">{a.category}</p>
              </div>
            ))}
            {recentAssets.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-3">Delivered Brand assets will appear here.</p>}
          </div>
        </div>
      </div>

      <WorkspaceCulturePulse
        identity="brand"
        workspaceId={ws?.id}
        placement="workspace_contextual"
        onNavigateSection={onNavigateSection}
      />
    </div>
  );
}

export default BrandHome;
