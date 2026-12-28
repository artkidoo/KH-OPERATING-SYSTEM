import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../../services/api";
import { SystemAdminRole } from "../../types";
import { ProductionCenter } from "../ProductionCenter";
import { OpsConsole } from "./OpsConsole";
import type { ProductionPrimarySection } from "./adminNavigation";

interface ProductionDeliveryViewProps {
  section: ProductionPrimarySection;
  currentUserRole: SystemAdminRole;
  canProduction: boolean;
  queueMode: "jobs" | "requests";
  deliveryMode: "review" | "deliveries" | "library";
  onChangeQueueMode: (mode: "jobs" | "requests") => void;
  onChangeDeliveryMode: (mode: "review" | "deliveries" | "library") => void;
  pendingJobId: string | null;
  onClearJob: () => void;
  onOpenJob: (jobId: string) => void;
  onOpenCreativeIdentity: (wsId: string) => void;
  onOpenWorkspaceBilling: (wsName: string) => void;
  onOpenWorkspaceAdmin: (wsName: string, wsId?: string | null) => void;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

export const ProductionDeliveryView: React.FC<ProductionDeliveryViewProps> = ({
  section,
  currentUserRole,
  canProduction,
  queueMode,
  deliveryMode,
  onChangeQueueMode,
  onChangeDeliveryMode,
  pendingJobId,
  onClearJob,
  onOpenJob,
  onOpenCreativeIdentity,
  onOpenWorkspaceBilling,
  onOpenWorkspaceAdmin,
  onNotify,
}) => {
  if (!canProduction) {
    return (
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-xs text-[var(--bento-muted)]">
        Production Queue, Content &amp; Delivery, and Performance &amp; Usage require an <strong className="text-[var(--bento-text)]">admin</strong> or <strong className="text-[var(--bento-text)]">super_admin</strong> account.
      </div>
    );
  }

  // 1. PRODUCTION QUEUE (Jobs + Creative Requests/Intake/Briefs unified)
  if (section === "production-queue") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1">
            {(
              [
                { id: "jobs", label: "Active Jobs & Assignment" },
                { id: "requests", label: "Intake Requests & Briefs" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeQueueMode(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  queueMode === opt.id
                    ? "bg-theme-accent text-white"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[var(--bento-muted)]">
            Request → Assignment → Production → Proof → Approval/Revision → Delivery → Library
          </span>
        </div>

        {queueMode === "jobs" ? (
          <ProductionCenter
            initialMode="jobs"
            hideModeSwitcher={true}
            initialJobId={pendingJobId}
            onClearJob={onClearJob}
            onNotify={onNotify}
          />
        ) : (
          <OpsConsole
            section="requests"
            hideTopNav={true}
            canProduction={canProduction}
            currentUserRole={currentUserRole}
            openProduction={onOpenJob}
            onOpenArtworkStudio={onOpenCreativeIdentity}
            onOpenWorkspaceBilling={onOpenWorkspaceBilling}
            onOpenWorkspaceAdmin={(wsName, wsId) => onOpenWorkspaceAdmin(wsName, wsId || null)}
          />
        )}
      </div>
    );
  }

  // 2. CONTENT & DELIVERY (QC/Proofs + Final Delivery + Library Assets unified)
  if (section === "content-delivery") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1">
            {(
              [
                { id: "review", label: "QC, Proofs & Approvals" },
                { id: "deliveries", label: "Final Delivery" },
                { id: "library", label: "Delivered Library" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeDeliveryMode(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  deliveryMode === opt.id
                    ? "bg-theme-accent text-white"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[var(--bento-muted)]">
            Shared production lifecycle with actor, version, revision, and delivery timestamps
          </span>
        </div>

        {deliveryMode === "review" && (
          <ProductionCenter
            initialMode="jobs"
            initialQueueFilter="internal_review"
            hideModeSwitcher={true}
            initialJobId={pendingJobId}
            onClearJob={onClearJob}
            onNotify={onNotify}
          />
        )}

        {deliveryMode === "deliveries" && (
          <ProductionCenter
            initialMode="deliveries"
            hideModeSwitcher={true}
            onNotify={onNotify}
          />
        )}

        {deliveryMode === "library" && (
          <OpsConsole
            section="library"
            hideTopNav={true}
            canProduction={canProduction}
            currentUserRole={currentUserRole}
            openProduction={onOpenJob}
            onOpenArtworkStudio={onOpenCreativeIdentity}
            onOpenWorkspaceBilling={onOpenWorkspaceBilling}
            onOpenWorkspaceAdmin={(wsName, wsId) => onOpenWorkspaceAdmin(wsName, wsId || null)}
          />
        )}
      </div>
    );
  }

  // 3. PERFORMANCE & USAGE (Genuine backend metrics only)
  return <ProductionPerformancePanel />;
};

const ProductionPerformancePanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<any>(null);
  const [workload, setWorkload] = useState<Awaited<ReturnType<typeof api.production.workload>> | null>(null);
  const [assetsTotal, setAssetsTotal] = useState<number | null>(null);
  const [projectsTotal, setProjectsTotal] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const failures: string[] = [];
    try {
      const [uRes, wRes, aRes, pRes] = await Promise.all([
        api.production.usage().catch(() => {
          failures.push("usage");
          return { usage: null };
        }),
        api.production.workload().catch(() => {
          failures.push("workload");
          return null;
        }),
        api.admin.getAssets().catch(() => {
          failures.push("assets");
          return { assets: [], total: 0 };
        }),
        api.admin.getProjects().catch(() => {
          failures.push("projects");
          return { projects: [], total: 0 };
        }),
      ]);
      setUsage(uRes?.usage ?? null);
      setWorkload(wRes ?? null);
      setAssetsTotal(typeof aRes?.total === "number" ? aRes.total : (aRes?.assets || []).length);
      setProjectsTotal(typeof pRes?.total === "number" ? pRes.total : (pRes?.projects || []).length);
      if (failures.length > 0) {
        setError(`Could not load live ${failures.join(", ")} metrics from the server.`);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load production performance metrics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const queues = workload?.queues ?? null;
  const studios = workload?.studios ?? [];
  const stageEntries: Array<[string, number]> = queues
    ? [
        ["Intake", queues.intake],
        ["Awaiting Clarification", queues.awaiting_clarification],
        ["Unassigned", queues.unassigned],
        ["In Production", queues.in_production],
        ["Internal Review", queues.internal_review],
        ["Client Review", queues.client_review],
        ["Revisions", queues.revisions],
        ["Delivery Ready", queues.delivery_ready],
        ["Blocked", queues.blocked],
        ["Overdue", queues.overdue],
        ["Delivered", queues.delivered],
      ]
    : [];

  const summaryRows = [
    { label: "Total Production Jobs", value: queues?.all ?? usage?.totalJobs ?? "—" },
    { label: "In Production", value: queues?.in_production ?? usage?.activeJobs ?? "—" },
    { label: "Internal QC Pending", value: queues?.internal_review ?? "—" },
    { label: "Blocked / Overdue", value: queues ? (queues.blocked ?? 0) + (queues.overdue ?? 0) : "—" },
    { label: "Delivered Jobs", value: queues?.delivered ?? usage?.deliveredJobs ?? "—" },
    { label: "Delivered Assets", value: assetsTotal ?? "—" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--bento-muted)]">
          Live production throughput and studio workload from real job, project, and asset records.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[var(--bento-border)] rounded-xl bg-[var(--bento-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] overflow-hidden">
        {summaryRows.map((item) => (
          <div key={item.label} className="px-4 py-3.5">
            <div className="text-[11px] text-[var(--bento-muted)]">{item.label}</div>
            <div className="text-xl font-mono font-bold tabular-nums text-[var(--bento-text)] mt-1">
              {loading ? "…" : item.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <h3 className="text-xs font-bold text-[var(--bento-text)]">Workload by Studio</h3>
            <span className="text-[11px] font-mono tabular-nums text-[var(--bento-muted)]">
              {projectsTotal ?? 0} projects
            </span>
          </div>
          {studios.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)] py-4">
              No studio workload records available yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {studios
                .slice()
                .sort((a, b) => b.activeCount - a.activeCount)
                .map((s) => (
                  <div key={s.studio} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <span className="text-[var(--bento-text)] capitalize">{s.studio.replace(/_/g, " ")}</span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-[var(--bento-muted)]">{s.unassignedCount} unassigned</span>
                      {s.overdueCount > 0 && <span className="text-red-400">{s.overdueCount} overdue</span>}
                      <span className="font-bold text-[var(--bento-text)]">{s.activeCount} active</span>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <h3 className="text-xs font-bold text-[var(--bento-text)]">Jobs by Stage</h3>
            <span className="text-[11px] font-mono text-[var(--bento-muted)]">Live counts</span>
          </div>
          {stageEntries.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)] py-4">
              No production stage breakdown available yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {stageEntries.map(([stage, count]) => (
                <div key={stage} className="py-2 flex items-center justify-between text-xs">
                  <span className="text-[var(--bento-text)]">{stage}</span>
                  <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {usage && typeof usage === "object" && (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
          <h3 className="text-xs font-bold text-[var(--bento-text)] border-b border-[var(--bento-border)] pb-2.5">
            Platform Usage Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {Object.entries(usage)
              .filter(([, v]) => typeof v === "number" || typeof v === "string")
              .map(([k, v]) => (
                <div key={k}>
                  <div className="text-[11px] text-[var(--bento-muted)] capitalize">
                    {k.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}
                  </div>
                  <div className="font-mono font-bold tabular-nums text-[var(--bento-text)] mt-0.5">
                    {String(v)}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
