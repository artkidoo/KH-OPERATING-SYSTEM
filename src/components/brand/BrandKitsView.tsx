// Brand Kits — Phase 4 Industry-Prioritized Turnkey Brand Kits
import React, { useMemo } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { CheckCircle2, Send, Sparkles } from "lucide-react";
import { BRAND_KITS, deriveKitStatus, kitStatusColor } from "../../domain/brandKits";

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
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-red-400">
              {w.brandPlan?.industryProfile?.label ? `${w.brandPlan.industryProfile.label.toUpperCase()} KITS` : "BRAND ASSET KITS"}
            </p>
            <h1 className="text-xl font-bold text-white">Brand Kits</h1>
          </div>
          {w.brandPlan?.industryProfile && (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-[11px] font-bold text-red-300">
              <Sparkles className="w-3 h-3" /> Prioritized for {w.brandPlan.industryProfile.shortLabel}
            </span>
          )}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ kit, status, isPriority }) => (
            <button
              key={kit.id}
              onClick={() => setSel(kit.id)}
              className={`rounded-xl border p-3 text-left cursor-pointer ${
                sel === kit.id ? "border-red-500 bg-red-500/10" : "border-zinc-800 bg-zinc-900/60"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white truncate">{kit.name}</span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0 ${kitStatusColor(status as any)}`}>
                  {status}
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] text-zinc-500">{kit.tagline}</span>
              {isPriority && (
                <span className="mt-1 inline-block text-[10px] font-bold text-amber-300">Recommended for your industry</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {current && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <h2 className="text-sm font-bold text-white">{current.kit.name}</h2>
          <p className="mt-1 text-xs text-zinc-400">{current.kit.description}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {current.kit.deliverables.map((d) => (
              <div key={d} className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs text-zinc-200">{d}</span>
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
            className="mt-4 flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Request {current.kit.name}
          </button>
        </div>
      )}
    </div>
  );
}

export default BrandKitsView;
