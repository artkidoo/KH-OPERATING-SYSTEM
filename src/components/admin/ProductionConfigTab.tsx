import React, { useState, useEffect } from "react";
import { Settings, Save, RefreshCw, Factory, Crown, Loader2, Check, Plus, X, ArrowRight } from "lucide-react";
import { api } from "../../services/api";
import { AdminPanelGridSkeleton } from "../skeletons/ModuleSkeletons";

export function ProductionConfigTab({
  currentUserRole,
  onOpenBillingCatalog,
}: {
  currentUserRole: string;
  onOpenBillingCatalog?: () => void;
}) {
  const [planConfigs, setPlanConfigs] = useState<any[]>([]);
  const [productionConfig, setProductionConfig] = useState<any>(null);
  const [newPriority, setNewPriority] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<"plans" | "production" | null>(null);
  const [note, setNote] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const canEdit = currentUserRole === "super_admin" || currentUserRole === "admin";

  const load = async () => {
    setLoading(true);
    try {
      const [plans, prod] = await Promise.all([api.platform.getPlanConfig(), api.platform.getProductionConfig()]);
      setPlanConfigs(plans.planConfigs || []);
      setProductionConfig(prod.productionConfig || { studios: [], priorities: [], requestCategories: [], assetDefinitionHints: [], revisionLimits: [] });
    } catch (e: any) {
      setNote({ type: "error", msg: e.message || "Failed to load config." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const savePlans = async () => {
    setSaving("plans");
    try {
      await api.platform.updatePlanConfig(planConfigs);
      setNote({ type: "success", msg: "Plan configuration saved." });
    } catch (e: any) {
      setNote({ type: "error", msg: e.message || "Failed to save plans." });
    } finally {
      setSaving(null);
    }
  };

  const saveProduction = async () => {
    setSaving("production");
    try {
      await api.platform.updateProductionConfig(productionConfig);
      setNote({ type: "success", msg: "Production configuration saved." });
    } catch (e: any) {
      setNote({ type: "error", msg: e.message || "Failed to save production config." });
    } finally {
      setSaving(null);
    }
  };

  const updatePlan = (idx: number, key: string, value: any) => {
    setPlanConfigs((prev) => prev.map((p, i) => (i === idx ? { ...p, [key]: value } : p)));
  };

  const addPriority = () => {
    const val = newPriority.trim();
    if (!val || !productionConfig) return;
    const list = Array.isArray(productionConfig.priorities) ? productionConfig.priorities : [];
    if (!list.includes(val)) {
      setProductionConfig({ ...productionConfig, priorities: [...list, val] });
    }
    setNewPriority("");
  };

  const removePriority = (p: string) => {
    if (!productionConfig) return;
    setProductionConfig({
      ...productionConfig,
      priorities: (productionConfig.priorities || []).filter((item: string) => item !== p),
    });
  };

  const addCategory = () => {
    const val = newCategory.trim();
    if (!val || !productionConfig) return;
    const list = Array.isArray(productionConfig.requestCategories) ? productionConfig.requestCategories : [];
    if (!list.includes(val)) {
      setProductionConfig({ ...productionConfig, requestCategories: [...list, val] });
    }
    setNewCategory("");
  };

  const removeCategory = (c: string) => {
    if (!productionConfig) return;
    setProductionConfig({
      ...productionConfig,
      requestCategories: (productionConfig.requestCategories || []).filter((item: string) => item !== c),
    });
  };

  if (loading) return <AdminPanelGridSkeleton panels={4} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center">
            <Settings className="w-5 h-5 text-[var(--accent-pill-text)]" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold font-['Space_Grotesk'] text-[var(--bento-text)]">
              Studios &amp; Plan Matrix
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Configure internal studio routing, priorities, request categories, and plan quota matrices.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onOpenBillingCatalog && (
            <button
              type="button"
              onClick={onOpenBillingCatalog}
              className="px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] flex items-center gap-1.5 cursor-pointer"
            >
              <span>Open Billing Catalog &amp; Pricing</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-xl border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]/50 text-[var(--bento-muted)] cursor-pointer"
            aria-label="Reload configuration"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {note && (
        <div className={`rounded-xl border p-3 text-xs font-bold flex items-center gap-2 ${note.type === "success" ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300" : "border-rose-500/35 bg-rose-500/10 text-rose-300"}`}>
          {note.type === "success" ? <Check className="w-4 h-4" /> : null}
          <span>{note.msg}</span>
        </div>
      )}

      <div className="workspace-os-glass overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400" />
            <p className="text-sm font-bold text-[var(--bento-text)]">Membership Plans &amp; Entitlements Matrix</p>
          </div>
          <span className="text-[11px] font-mono text-[var(--bento-muted)]">Synced with Billing Catalog</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[var(--bento-elevated)]/40 text-[var(--bento-muted)]">
              <tr>
                <th className="text-left px-3 py-2">Plan</th>
                <th className="text-left px-3 py-2">Label</th>
                <th className="text-right px-3 py-2">Storage (MB)</th>
                <th className="text-right px-3 py-2">Generations</th>
                <th className="text-right px-3 py-2">Exports</th>
                <th className="text-right px-3 py-2">Requests</th>
                <th className="text-right px-3 py-2">Revisions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bento-border)] tabular-nums">
              {planConfigs.map((p, idx) => (
                <tr key={p.plan} className="hover:bg-[var(--bento-elevated)]/25">
                  <td className="px-3 py-2 font-mono font-bold text-[var(--bento-text)]">{p.plan}</td>
                  <td className="px-3 py-2"><input disabled={!canEdit} value={p.label || ""} onChange={(e) => updatePlan(idx, "label", e.target.value)} className="w-full bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] outline-none text-[var(--bento-text)] py-0.5" /></td>
                  <td className="px-3 py-2"><input disabled={!canEdit} type="number" value={p.storageMB || 0} onChange={(e) => updatePlan(idx, "storageMB", Number(e.target.value))} className="w-24 bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] outline-none text-[var(--bento-text)] font-mono text-right py-0.5" /></td>
                  <td className="px-3 py-2"><input disabled={!canEdit} type="number" value={p.generations || 0} onChange={(e) => updatePlan(idx, "generations", Number(e.target.value))} className="w-20 bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] outline-none text-[var(--bento-text)] font-mono text-right py-0.5" /></td>
                  <td className="px-3 py-2"><input disabled={!canEdit} type="number" value={p.exports || 0} onChange={(e) => updatePlan(idx, "exports", Number(e.target.value))} className="w-20 bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] outline-none text-[var(--bento-text)] font-mono text-right py-0.5" /></td>
                  <td className="px-3 py-2"><input disabled={!canEdit} type="number" value={p.productionRequests || 0} onChange={(e) => updatePlan(idx, "productionRequests", Number(e.target.value))} className="w-20 bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] outline-none text-[var(--bento-text)] font-mono text-right py-0.5" /></td>
                  <td className="px-3 py-2"><input disabled={!canEdit} type="number" value={p.revisions || 0} onChange={(e) => updatePlan(idx, "revisions", Number(e.target.value))} className="w-16 bg-transparent border-b border-transparent hover:border-[var(--bento-border)] focus:border-[var(--accent-color)] outline-none text-[var(--bento-text)] font-mono text-right py-0.5" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canEdit && (
          <div className="px-4 py-3 border-t border-[var(--bento-border)]">
            <button onClick={savePlans} disabled={saving === "plans"} className="flex items-center gap-1.5 text-xs font-bold bg-theme-accent hover:opacity-95 disabled:opacity-50 text-white px-4 py-2 rounded-xl cursor-pointer">
              {saving === "plans" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save plan config
            </button>
          </div>
        )}
      </div>

      <div className="workspace-os-glass overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--bento-border)] flex items-center gap-2">
          <Factory className="w-4 h-4 text-[var(--accent-pill-text)]" />
          <p className="text-sm font-bold text-[var(--bento-text)]">Internal Production Studios</p>
        </div>
        <div className="p-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {(productionConfig?.studios || []).map((s: any) => (
            <div key={s.studio} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--bento-text)]">{s.label}</p>
                <span className="text-[10px] font-mono text-[var(--bento-muted)]">{s.studio}</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--bento-muted)]">{s.description}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {(s.categories || []).map((c: string) => (
                  <span key={c} className="text-[10px] font-mono bg-[var(--bento-bg)] border border-[var(--bento-border)] text-[var(--bento-muted)] px-1.5 py-0.5 rounded">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="workspace-os-glass p-4 sm:p-5 space-y-4">
        <p className="text-sm font-bold text-[var(--bento-text)]">Request Categories &amp; Priorities</p>
        <div className="space-y-2">
          <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">Priorities</p>
          <div className="flex flex-wrap gap-1.5">
            {(productionConfig?.priorities || []).map((p: string) => (
              <span key={p} className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)] px-2 py-0.5 rounded">
                <span>{p}</span>
                {canEdit && (
                  <button type="button" onClick={() => removePriority(p)} className="hover:opacity-75 cursor-pointer" aria-label={`Remove priority ${p}`}>
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </span>
            ))}
          </div>
          {canEdit && (
            <div className="flex items-center gap-2 max-w-xs pt-1">
              <input
                type="text"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addPriority(); } }}
                placeholder="Add priority..."
                className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-xs text-[var(--bento-text)]"
              />
              <button type="button" onClick={addPriority} className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer inline-flex items-center gap-1">
                <Plus className="w-3 h-3" /> Add
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">Request Categories</p>
          <div className="flex flex-wrap gap-1.5">
            {(productionConfig?.requestCategories || []).map((c: string) => (
              <span key={c} className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-text)] px-2 py-0.5 rounded">
                <span>{c}</span>
                {canEdit && (
                  <button type="button" onClick={() => removeCategory(c)} className="hover:text-rose-400 cursor-pointer" aria-label={`Remove category ${c}`}>
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </span>
            ))}
          </div>
          {canEdit && (
            <div className="flex items-center gap-2 max-w-xs pt-1">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCategory(); } }}
                placeholder="Add request category..."
                className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-xs text-[var(--bento-text)]"
              />
              <button type="button" onClick={addCategory} className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer inline-flex items-center gap-1">
                <Plus className="w-3 h-3" /> Add
              </button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 p-3.5 flex items-start justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-[var(--bento-text)]">
              Self-Serve Artist Kits: Auto-Approve &amp; Deliver Immediately
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              When enabled (default in live mode), artists creating a release receive their 30-day Rollout Kit and 10-Post Promo Pack unlocked immediately without waiting for manual admin sign-off.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer pt-0.5">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={productionConfig?.autoApproveSelfServeCampaigns ?? true}
              onChange={(e) =>
                setProductionConfig({
                  ...(productionConfig || {}),
                  autoApproveSelfServeCampaigns: e.target.checked,
                })
              }
              className="rounded border-[var(--bento-border)]"
            />
            <span className="text-xs font-semibold text-[var(--bento-text)]">
              {(productionConfig?.autoApproveSelfServeCampaigns ?? true) ? "Enabled" : "Manual Review"}
            </span>
          </label>
        </div>

        {canEdit && (
          <button onClick={saveProduction} disabled={saving === "production"} className="flex items-center gap-1.5 text-xs font-bold bg-theme-accent hover:opacity-95 disabled:opacity-50 text-white px-4 py-2 rounded-xl cursor-pointer">
            {saving === "production" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save production config
          </button>
        )}
      </div>
    </div>
  );
}
