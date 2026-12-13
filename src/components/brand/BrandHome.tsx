// Brand Home — Phase 4 Brand Creative OS Desktop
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
  Wand2,
  ShieldCheck,
  FileText,
  LibraryBig,
  Fingerprint,
} from "lucide-react";
import { WorkspaceCulturePulse } from "../culture/WorkspaceCulturePulse";
import { WorkspaceVectorScene } from "../workspace/WorkspaceVectorScene";
import { LifecycleIntelligenceStrip } from "../workspace/LifecycleIntelligenceStrip";

function statusClassForKit(status: string): string {
  switch (status) {
    case "Delivered":
    case "Approved":
      return "text-emerald-600 dark:text-emerald-400";
    case "In Review":
      return "text-purple-600 dark:text-purple-300";
    case "Requested":
      return "text-amber-600 dark:text-amber-300";
    default:
      return "text-[var(--bento-subtle)]";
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
  const brandSecondaryHex = brandPalette[1]?.hex || "";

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

  const osDockApps = [
    {
      id: "creative-department",
      label: "Creative Studio",
      meta: "On-brand artboards",
      icon: <Wand2 className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "marketing",
      label: "Strategy & Kits",
      meta: `${kits.length} turnkey kits`,
      icon: <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "review",
      label: "Review Room",
      meta: `${reviewJobs.length} proofs ready`,
      icon: <ShieldCheck className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "documents",
      label: "Documents",
      meta: "Decks & Profiles",
      icon: <FileText className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "library",
      label: "Brand Vault",
      meta: `${w.assets.length} masters`,
      icon: <LibraryBig className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "brand-profile",
      label: "Brand DNA",
      meta: `${readiness.score}% ready`,
      icon: <Fingerprint className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
  ];

  return (
    <div className="workspace-page space-y-5 max-w-6xl mx-auto">
      {/* Transparent Vector-Led Brand Creative OS Stage */}
      <section
        className="workspace-os-stage relative overflow-hidden p-5 sm:p-7"
        style={brandPrimaryHex ? { borderColor: `${brandPrimaryHex}55` } : undefined}
      >
        <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-25" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Brand Identity & Command Stage */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
              <span
                className="h-[2px] w-4 shrink-0"
                style={{ backgroundColor: brandPrimaryHex || "var(--accent-color)" }}
              />
              <span>Brand Creative OS</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)] font-medium">{industryLabel}</span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
                {brandName}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-xl leading-relaxed">
                {plan?.brandProfile?.tagline ||
                  "Your Brand Creative OS — grounded in Brand DNA, campaign moments, and studio production."}
              </p>
            </div>

            {(brandPalette.length > 0 || brandTypography?.heading || brandMood) && (
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--bento-muted)]">
                {brandPalette.length > 0 && (
                  <div className="inline-flex items-center gap-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                      Palette
                    </span>
                    {brandPalette.map((sw, idx) => (
                      <span
                        key={`${sw.hex}-${idx}`}
                        className="h-3.5 w-3.5 rounded-sm border border-[var(--bento-border)] shrink-0"
                        style={{ backgroundColor: sw.hex }}
                        title={`${sw.name || sw.role || "Color"}: ${sw.hex}`}
                      />
                    ))}
                  </div>
                )}
                {brandTypography?.heading && (
                  <span className="font-mono">
                    {brandTypography.heading}
                    {brandTypography.body ? ` / ${brandTypography.body}` : ""}
                  </span>
                )}
                {brandMood && (
                  <span className="text-[var(--bento-subtle)] truncate max-w-xs">{brandMood}</span>
                )}
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-[var(--bento-muted)]">
                  Brand DNA Readiness ({readiness.completedCount}/{readiness.totalCount})
                </span>
                <span className="font-bold text-[var(--bento-text)]">{readiness.score}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bento-border)] overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    readiness.score >= 80
                      ? "bg-emerald-500"
                      : readiness.score >= 50
                      ? "bg-amber-500"
                      : "bg-[var(--accent-color)]"
                  }`}
                  style={{ width: `${readiness.score}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bento-subtle)]">
                <span>
                  Next: <span className="text-[var(--bento-text)] font-medium">{nextMoveLabel}</span>
                </span>
                {readiness.missingItems.length > 0 && (
                  <span>Missing: {readiness.missingItems.slice(0, 2).join(" · ")}</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigateSection("brand-profile")}
                className="bg-theme-accent rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Calibrate Brand DNA
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("requests")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/50 px-3.5 py-2.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors tabular-nums whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                <span>Requests ({pendingRequests.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("marketing")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/50 px-3.5 py-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                <span>Strategy &amp; Moments</span>
              </button>
            </div>
          </div>

          {/* Right Floating Transparent Animated Vector Brand Workstation */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <WorkspaceVectorScene
              variant="brand-os"
              accentHex={brandPrimaryHex || undefined}
              secondaryHex={brandSecondaryHex || undefined}
              className="max-w-[400px]"
            />
          </div>
        </div>
      </section>

      {/* Transparent OS App Launcher Dock — Instant 1-Click Navigation */}
      <nav aria-label="Brand OS Quick Launch" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {osDockApps.map((app) => (
          <button
            key={app.id}
            type="button"
            onClick={() => onNavigateSection(app.id)}
            className="workspace-os-glass group rounded-2xl p-3 text-left flex flex-col justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              {app.icon}
              <ArrowRight className="w-3 h-3 text-[var(--bento-subtle)] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--bento-text)] truncate">{app.label}</p>
              <p className="text-[10px] font-mono text-[var(--bento-subtle)] truncate tabular-nums">
                {app.meta}
              </p>
            </div>
          </button>
        ))}
      </nav>

      <LifecycleIntelligenceStrip
        workspaceId={ws?.id}
        identity="brand"
        onNavigateSection={onNavigateSection}
        onNotify={onNotify}
      />

      {((plan?.warnings && plan.warnings.length > 0) || reviewJobs.length > 0) && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
          {reviewJobs.map((job) => (
            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
              <span className="flex items-center gap-2 font-semibold">
                <Eye className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                Client review ready: {job.serviceName} ({job.status})
              </span>
              <button
                type="button"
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
        <div className="workspace-os-glass min-w-0 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <h2 className="text-sm font-bold text-[var(--bento-text)]">Industry Creative Opportunities</h2>
            <button
              type="button"
              onClick={() => onNavigateSection("marketing")}
              className="flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
            >
              Manage All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {topOpportunities.length === 0 ? (
            <p className="text-xs text-[var(--bento-subtle)] py-3">All current creative opportunities are covered or delivered.</p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {topOpportunities.map((opp) => (
                <div key={opp.key} className="workspace-os-row min-w-0 py-3 px-1.5 space-y-1.5 rounded-lg">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)]">{opp.title}</p>
                      <p className="text-[11px] text-[var(--bento-muted)]">{opp.format}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-[var(--bento-subtle)] capitalize">
                      {opp.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="min-w-0 flex-1 text-[11px] text-[var(--bento-subtle)] truncate">{opp.rationale}</span>
                    {opp.status === "suggested_opportunity" || opp.status === "planned" ? (
                      <button
                        type="button"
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

        <div className="workspace-os-glass min-w-0 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h2 className="text-sm font-bold text-[var(--bento-text)]">Upcoming Business Moments</h2>
            <button
              type="button"
              onClick={() => onNavigateSection("marketing")}
              className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
            >
              Calendar <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {upcomingMoments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center space-y-2">
              <Calendar className="w-5 h-5 text-[var(--bento-subtle)] mx-auto" />
              <p className="text-xs text-[var(--bento-muted)]">No upcoming launches, seasonal promos, or anniversaries scheduled yet.</p>
              <button
                type="button"
                onClick={() => onNavigateSection("marketing")}
                className="rounded-lg border border-[var(--bento-border)] bg-transparent px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40 cursor-pointer"
              >
                Schedule Business Moment
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {upcomingMoments.map((m) => (
                <div key={m.id} className="workspace-os-row py-3 px-1.5 flex items-center justify-between gap-3 rounded-lg">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--bento-text)] truncate">{m.title}</p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {m.targetDate} · {m.momentCategory.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-bold uppercase ${
                      m.creativeCoverageStatus === "covered" || m.creativeCoverageStatus === "completed"
                        ? "text-emerald-600 dark:text-emerald-300"
                        : m.creativeCoverageStatus === "in_progress"
                        ? "text-amber-600 dark:text-amber-300"
                        : "text-red-600 dark:text-red-300"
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
      <div className="workspace-os-glass p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
          <h2 className="text-sm font-bold text-[var(--bento-text)]">Brand Kits Readiness</h2>
          <button
            type="button"
            onClick={() => onNavigateSection("marketing")}
            className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
          >
            View All Kits <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid gap-2.5 grid-cols-2 lg:grid-cols-3">
          {kits.map((kit) => (
            <button
              key={kit.id}
              type="button"
              onClick={() => onNavigateSection("marketing")}
              className="flex flex-col items-start sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-transparent p-3 text-left cursor-pointer hover:border-[var(--accent-border)] hover:bg-[var(--bento-elevated)]/30 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0 w-full sm:w-auto sm:flex-1">
                {kit.status === "Delivered" || kit.status === "Approved" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-[var(--bento-subtle)] shrink-0" />
                )}
                <span className="truncate text-xs font-bold text-[var(--bento-text)]">{kit.name}</span>
              </span>
              <span className={`shrink-0 font-mono text-[10px] font-bold uppercase ${statusClassForKit(kit.status)}`}>
                {kit.status}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Projects / Requests / Brand Vault */}
      <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
        <div className="workspace-os-glass min-w-0 p-5">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">ACTIVE PROJECTS</p>
            <button type="button" onClick={() => onNavigateSection("projects")} className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">
              All
            </button>
          </div>
          <div className="divide-y divide-[var(--bento-border)] mt-1">
            {activeProjects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProject(p.id)}
                className="workspace-os-row w-full text-left py-2.5 px-1 cursor-pointer rounded-lg"
              >
                <p className="text-xs font-bold text-[var(--bento-text)] flex items-center gap-1.5 truncate">
                  <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                  <span className="truncate">{p.title}</span>
                </p>
                <p className="text-[10px] font-mono text-[var(--bento-subtle)] mt-0.5">{p.status}</p>
              </button>
            ))}
            {activeProjects.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-4">No active projects yet.</p>}
          </div>
        </div>

        <div className="workspace-os-glass min-w-0 p-5">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">STUDIO REQUESTS</p>
            <button type="button" onClick={() => onNavigateSection("requests")} className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">
              All
            </button>
          </div>
          <div className="divide-y divide-[var(--bento-border)] mt-1">
            {pendingRequests.map((r: any) => (
              <div key={r.id} className="workspace-os-row py-2.5 px-1 rounded-lg">
                <p className="text-xs font-bold text-[var(--bento-text)] truncate">{r.title || r.serviceName}</p>
                <p className="text-[10px] font-mono text-amber-600 dark:text-amber-300 mt-0.5">{String(r.lifecycleStatus || r.status)}</p>
              </div>
            ))}
            {pendingRequests.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-4">Nothing outstanding.</p>}
          </div>
        </div>

        <div className="workspace-os-glass min-w-0 p-5">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <p className="text-[11px] font-bold tracking-widest text-[var(--bento-subtle)]">BRAND ASSET VAULT</p>
            <button type="button" onClick={() => onNavigateSection("library")} className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">
              My Assets
            </button>
          </div>
          <div className="divide-y divide-[var(--bento-border)] mt-1">
            {recentAssets.map((a: any) => (
              <div key={a.id} className="workspace-os-row py-2.5 px-1 rounded-lg">
                <p className="text-xs font-bold text-[var(--bento-text)] truncate">{a.name || a.title}</p>
                <p className="text-[10px] font-mono text-[var(--bento-subtle)] capitalize mt-0.5">{a.category}</p>
              </div>
            ))}
            {recentAssets.length === 0 && <p className="text-xs text-[var(--bento-subtle)] py-4">Delivered Brand assets will appear here.</p>}
          </div>
        </div>
      </div>

      <WorkspaceCulturePulse
        identity={"brand" as any}
        workspaceId={ws?.id}
        placement="workspace_contextual"
        onNavigateSection={onNavigateSection}
      />
    </div>
  );
}

export default BrandHome;
