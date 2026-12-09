// Brand Kits — Phase 4 Industry-Prioritized Turnkey Brand Kits
import React, { useMemo } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { CheckCircle2, Send } from "lucide-react";
import { BRAND_KITS, deriveKitStatus } from "../../domain/brandKits";

export function BrandKitsView({
  onNotify,
  onRequest,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onRequest: (reqType: string, title: string, metadata?: Record<string, any>) => void;
}) {
  const w = useWorkspace();
  const serverKits = w.brandPlan?.kits;

  const rows = useMemo(() => {
    if (serverKits && serverKits.length > 0) {
      return serverKits.map((k) => ({
        kit: {
          id: k.id,
          name: k.name,
          tagline: k.tagline,
          description: k.description,
          deliverables: k.deliverables,
          requestType: k.requestType,
        },
        isPriority: k.isIndustryPriority,
        status:
          k.status === "Delivered"
            ? "Delivered"
            : k.status === "Approved"
            ? "Approved"
            : k.status === "In Review"
            ? "Review"
            : k.status === "Requested"
            ? "In Progress"
            : "Not Started",
        deliveredAssetsCount: k.deliveredAssetsCount,
      }));
    }

    const readyPct = w.brandPlan?.readiness?.score ?? 0;
    return BRAND_KITS.map((kit) => {
      const rel = w.creativeRequests.filter(
        (r: any) => r.requestType === kit.requestType || r.serviceName === kit.requestType || r.serviceName === kit.name
      );
      const hasReq = rel.length > 0;
      const inRev = rel.some((r: any) =>
        ["IN_REVIEW", "CLIENT_REVIEW", "REVIEWING", "REVISION_REQUESTED"].includes(String(r.lifecycleStatus || r.status))
      );
      const appr = rel.some((r: any) =>
        ["COMPLETED", "DELIVERED", "APPROVED", "APPROVED_FOR_PRODUCTION"].includes(String(r.lifecycleStatus || r.status))
      );
      const del = w.assets.some(
        (a: any) => a.metadata?.kitId === kit.id || a.metadata?.brandOpportunityKey === kit.id
      );
      return {
        kit,
        isPriority: false,
        deliveredAssetsCount: 0,
        status: deriveKitStatus({
          profileComplete: readyPct >= 60,
          hasRequest: hasReq,
          requestInReview: inRev,
          requestApproved: appr,
          hasDeliveredAsset: del,
        }),
      };
    });
  }, [serverKits, w.creativeRequests, w.assets, w.brandPlan?.readiness?.score]);

  const [sel, setSel] = React.useState(rows[0]?.kit.id || BRAND_KITS[0].id);
  const current = rows.find((r) => r.kit.id === sel) || rows[0];
  void onNotify;

  return (
    <div className="space-y-4">
      <div className="bento-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)]">
              {w.brandPlan?.industryProfile?.label ? `${w.brandPlan.industryProfile.label.toUpperCase()} KITS` : "BRAND ASSET KITS"}
            </p>
            <h1 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">Brand Kits</h1>
          </div>
          {w.brandPlan?.industryProfile && (
            <span className="font-mono text-[11px] font-semibold text-[var(--accent-pill-text)]">
              Prioritized for {w.brandPlan.industryProfile.shortLabel}
            </span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 lg:grid-cols-3 gap-2">
          {rows.map(({ kit, status, isPriority }) => (
            <button
              key={kit.id}
              onClick={() => setSel(kit.id)}
              className={`rounded-xl border p-2.5 sm:p-3 text-left cursor-pointer transition-colors flex flex-col justify-between ${
                sel === kit.id
                  ? "border-[var(--accent-color)] bg-red-500/10"
                  : "border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)]"
              }`}
            >
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                  <span className="text-xs font-bold text-[var(--bento-text)] line-clamp-1">{kit.name}</span>
                  <span
                    className={`rounded-md border px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold shrink-0 w-fit ${
                      status === "Delivered" || status === "Approved"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : status === "Review"
                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                        : status === "In Progress"
                        ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        : "bg-[var(--bento-card)] text-[var(--bento-muted)] border-[var(--bento-border)]"
                    }`}
                  >
                    {status}
                  </span>
                </div>
                <span className="mt-1 block text-[11px] text-[var(--bento-muted)] line-clamp-2">{kit.tagline}</span>
              </div>
              {isPriority && (
                <span className="mt-1.5 inline-block text-[10px] font-bold text-amber-700 dark:text-amber-300">Recommended</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {current && (
        <div className="bento-card rounded-2xl p-4 sm:p-5">
          <h2 className="text-sm font-bold text-[var(--bento-text)]">{current.kit.name}</h2>
          <p className="mt-1 text-xs text-[var(--bento-muted)]">{current.kit.description}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {current.kit.deliverables.map((d) => (
              <div key={d} className="flex items-start gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2 sm:p-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-[11px] sm:text-xs text-[var(--bento-text)] leading-snug">{d}</span>
              </div>
            ))}
          </div>
          <button
            onClick={() =>
              onRequest(current.kit.requestType, current.kit.name, {
                kitId: current.kit.id,
                brandOpportunityKey: current.kit.id,
              })
            }
            className="mt-4 flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer shadow-sm"
          >
            <Send className="w-3.5 h-3.5" /> Request {current.kit.name}
          </button>
        </div>
      )}
    </div>
  );
}

export default BrandKitsView;
