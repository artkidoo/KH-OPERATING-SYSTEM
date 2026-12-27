import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Crown,
  History,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  AdminBillingOverviewResponse,
  CatalogPlanItem,
  SystemAdminRole,
} from "../../types";
import { SkeletonLine, SkeletonRect } from "../skeletons/ModuleSkeletons";

interface BillingAdminTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
  initialSearch?: string | null;
  onOpenWorkspace?: (wsName: string) => void;
}

type BillingSubView = "subscriptions" | "transactions" | "webhooks" | "catalog" | "audit";
type SubscriptionAdminActionType =
  | "grant_pro_override"
  | "grant_premier_override"
  | "clear_override"
  | "suspend"
  | "reactivate"
  | "cancel"
  | "revoke_refund";

export const BillingAdminTab: React.FC<BillingAdminTabProps> = ({
  currentUserRole,
  onRefreshStats,
  initialSearch,
  onOpenWorkspace,
}) => {
  const [data, setData] = useState<AdminBillingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<BillingSubView>("subscriptions");
  const [searchQuery, setSearchQuery] = useState(initialSearch || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [txModeFilter, setTxModeFilter] = useState<"all" | "live" | "test">("all");
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Audited subscription action modal
  const [actionTarget, setActionTarget] = useState<
    AdminBillingOverviewResponse["subscriptions"][number] | null
  >(null);
  const [actionType, setActionType] = useState<SubscriptionAdminActionType>("grant_pro_override");
  const [actionReason, setActionReason] = useState("");
  const [actionExpiresAt, setActionExpiresAt] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Reconcile state
  const [reconcilingTxId, setReconcilingTxId] = useState<string | null>(null);

  // Editable catalog draft
  const [catalogDraft, setCatalogDraft] = useState<CatalogPlanItem[]>([]);
  const [savingCatalog, setSavingCatalog] = useState(false);

  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.billing.adminOverview();
      setData(res);
      setCatalogDraft(res.catalog || []);
    } catch (err: any) {
      setNotice({
        type: "error",
        message: err?.message || "Failed to load admin billing overview.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  useEffect(() => {
    if (initialSearch) {
      setSearchQuery(initialSearch);
    }
  }, [initialSearch]);

  const filteredSubscriptions = useMemo(() => {
    const list = data?.subscriptions || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.workspaceName.toLowerCase().includes(q) ||
        s.ownerEmail.toLowerCase().includes(q) ||
        s.planCode.toLowerCase().includes(q) ||
        s.workspaceId.toLowerCase().includes(q)
      );
    });
  }, [data?.subscriptions, searchQuery, statusFilter]);

  const filteredTransactions = useMemo(() => {
    const list = data?.transactions || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((t) => {
      const isTest = Boolean(t.isTestTransaction || t.paymentMode === "test" || t.isSandbox);
      if (txModeFilter === "test" && !isTest) return false;
      if (txModeFilter === "live" && isTest) return false;
      if (!q) return true;
      return (
        t.reference.toLowerCase().includes(q) ||
        (t.workspaceName || "").toLowerCase().includes(q) ||
        (t.userEmail || "").toLowerCase().includes(q) ||
        t.provider.toLowerCase().includes(q)
      );
    });
  }, [data?.transactions, searchQuery, txModeFilter]);

  const metrics = useMemo(() => {
    const subs = data?.subscriptions || [];
    const txs = data?.transactions || [];
    return {
      totalSubs: subs.length,
      activePro: subs.filter((s) => (s.effectiveTier === "pro" || s.effectiveTier === "premier") && s.status === "active").length,
      graceOrPastDue: subs.filter((s) => s.status === "grace_period" || s.status === "past_due")
        .length,
      manualOverrides: subs.filter((s) => Boolean(s.manualOverride)).length,
      succeededTx: txs.filter((t) => t.status === "succeeded").length,
    };
  }, [data]);

  const openActionModal = (
    sub: AdminBillingOverviewResponse["subscriptions"][number],
    initialAction: SubscriptionAdminActionType = "grant_pro_override"
  ) => {
    setActionTarget(sub);
    setActionType(initialAction);
    setActionReason("");
    setActionExpiresAt("");
  };

  const handleSubmitSubscriptionAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    if (actionReason.trim().length < 5) {
      setNotice({
        type: "error",
        message: "Audit rationale of at least 5 characters is required for every billing override.",
      });
      return;
    }
    setActionBusy(true);
    try {
      await api.billing.adminSubscriptionAction(actionTarget.id, {
        action: actionType,
        reason: actionReason.trim(),
        expiresAt:
          (actionType === "grant_pro_override" || actionType === "grant_premier_override") && actionExpiresAt
            ? new Date(actionExpiresAt).toISOString()
            : undefined,
      });
      setNotice({
        type: "success",
        message: `Audited action "${actionType}" applied to ${actionTarget.workspaceName}.`,
      });
      setActionTarget(null);
      await loadBilling();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({
        type: "error",
        message: err?.message || "Failed to execute subscription action.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleReconcileTx = async (txId: string) => {
    setReconcilingTxId(txId);
    setNotice(null);
    try {
      const res = await api.billing.adminReconcileTransaction(txId);
      setNotice({
        type: res.reconciled ? "success" : "error",
        message:
          res.message ||
          `Provider check returned outcome "${res.outcome}" for transaction ${txId}.`,
      });
      await loadBilling();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({
        type: "error",
        message: err?.message || "Provider reconciliation failed.",
      });
    } finally {
      setReconcilingTxId(null);
    }
  };

  const updateCatalogField = (
    planCode: string,
    field:
      | "storageMB"
      | "generations"
      | "exports"
      | "productionRequests"
      | "revisions"
      | "monthlyUSD"
      | "annualUSD"
      | "monthlyNGN"
      | "annualNGN",
    val: number
  ) => {
    setCatalogDraft((prev) =>
      prev.map((item) => {
        if (item.plan !== planCode) return item;
        if (
          field === "storageMB" ||
          field === "generations" ||
          field === "exports" ||
          field === "productionRequests" ||
          field === "revisions"
        ) {
          return { ...item, [field]: Number.isFinite(val) ? Math.max(0, val) : 0 };
        }
        return {
          ...item,
          pricing: {
            ...item.pricing,
            [field]: Number.isFinite(val) ? Math.max(0, val) : 0,
          },
        };
      })
    );
  };

  const handleSaveCatalog = async () => {
    setSavingCatalog(true);
    setNotice(null);
    try {
      const payload = catalogDraft.map((p) => ({
        plan: p.plan,
        label: p.label,
        storageMB: p.storageMB,
        generations: p.generations,
        exports: p.exports,
        productionRequests: p.productionRequests,
        revisions: p.revisions,
        pricing: p.pricing,
      }));
      await api.billing.adminUpdateCatalog(payload);
      setNotice({
        type: "success",
        message: "Membership catalog pricing and entitlement limits saved.",
      });
      await loadBilling();
    } catch (err: any) {
      setNotice({
        type: "error",
        message: err?.message || "Failed to update membership catalog.",
      });
    } finally {
      setSavingCatalog(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {notice && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between border ${
            notice.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-rose-500/10 border-rose-500/30 text-rose-400"
          }`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Read-only notice for support */}
      {!canMutate && (
        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Support read-only billing inspection mode. Overrides, catalog updates, and provider
            reconciliation require <span className="font-mono font-bold">admin</span> or{" "}
            <span className="font-mono font-bold">super_admin</span>.
          </span>
        </div>
      )}

      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-theme-main flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-theme-accent" />
            Membership, Billing &amp; Entitlements Governance
          </h2>
          <p className="text-xs text-theme-muted mt-0.5">
            Inspect Paystack gateway health, reconcile transactions, manage
            audited Pro/Premier overrides, and configure catalog pricing.
          </p>
        </div>

        <button
          type="button"
          onClick={loadBilling}
          disabled={loading}
          className="self-start sm:self-auto px-3 py-1.5 rounded-xl border border-theme-main hover:bg-theme-elevated text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Billing
        </button>
      </div>

      {/* Payment Provider Runtime Readiness */}
      {data?.paystackConfigSummary && (data.paystackConfigSummary.isTestMode || data.paystackConfigSummary.configError) && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            data.paystackConfigSummary.configError
              ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
              : "border-amber-500/40 bg-amber-500/10 text-amber-200"
          }`}
        >
          <div className="space-y-1">
            <div className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {data.paystackConfigSummary.configError
                  ? `Paystack Configuration Blocked (${data.paystackConfigSummary.configCode || "ERROR"})`
                  : "Paystack Test Mode Active (Isolated from Live Artist Entitlements)"}
              </span>
            </div>
            <p className="text-[11px] opacity-90">
              {data.paystackConfigSummary.configError
                ? data.paystackConfigSummary.configError
                : data.paystackConfigSummary.designatedTestOnly
                ? `Only super_admin/admin and allowlisted emails (${data.paystackConfigSummary.allowedTestEmails.join(", ") || "none configured"}) can initiate Paystack Test Mode checkouts. Standard artist accounts are blocked from test entitlements.`
                : "Paystack Test Mode active in non-production runtime."}
            </p>
          </div>
          <div className="text-[11px] font-mono shrink-0 px-2.5 py-1 rounded-lg bg-black/20 border border-white/10">
            Webhook: {data.paystackConfigSummary.webhookUrlPath}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(data?.providers || []).map((prov) => (
          <div
            key={prov.provider}
            className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-theme-accent" />
                <span className="text-sm font-bold text-theme-main">{prov.label} Gateway</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                  prov.configError
                    ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                    : prov.configured && prov.mode === "test"
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                    : prov.configured
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                }`}
              >
                {prov.configError
                  ? "CONFIG ERROR"
                  : prov.configured
                  ? `${prov.mode.toUpperCase()} READY`
                  : "UNCONFIGURED"}
              </span>
            </div>
            <p className="text-xs text-theme-muted">{prov.summary}</p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-theme-elevated text-theme-muted">
                Currencies: {prov.supportedCurrencies.join(", ")}
              </span>
              <span className="px-2 py-0.5 rounded bg-theme-elevated text-theme-muted">
                Webhooks: {prov.webhookConfigured ? "Verified" : "Missing Secret"}
              </span>
              {prov.designatedTestOnly && (
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                  Admin/Test Accounts Only
                </span>
              )}
              {prov.missingEnvVars.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400">
                  Missing: {prov.missingEnvVars.join(", ")}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Subscriptions", value: metrics.totalSubs },
          { label: "Active Paid Pro", value: metrics.activePro },
          { label: "Grace / Past Due", value: metrics.graceOrPastDue },
          { label: "Manual Overrides", value: metrics.manualOverrides },
          { label: "Verified Payments", value: metrics.succeededTx },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-theme-main bg-theme-card p-3 text-center"
          >
            <p className="text-[11px] text-theme-muted">{kpi.label}</p>
            <p className="text-xl font-extrabold text-theme-main mt-0.5">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Sub-view Switcher & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "subscriptions", label: "Subscriptions & Overrides" },
              { id: "transactions", label: "Payment Transactions" },
              { id: "webhooks", label: `Webhook Events (${data?.webhookEvents?.length || 0})` },
              { id: "catalog", label: "Catalog Pricing & Quotas" },
              { id: "audit", label: "Billing Audit Log" },
            ] as { id: BillingSubView; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                subView === tab.id
                  ? "bg-theme-accent text-white"
                  : "border border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(subView === "subscriptions" || subView === "transactions") && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-theme-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search workspace, email, ref..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-theme-main bg-theme-card text-xs text-theme-main focus:outline-none focus:border-theme-accent"
              />
            </div>
            {subView === "subscriptions" && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-theme-main bg-theme-card text-xs text-theme-main"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="grace_period">Grace Period</option>
                <option value="past_due">Past Due</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
                <option value="suspended">Suspended</option>
                <option value="refunded">Refunded</option>
                <option value="inactive">Inactive</option>
              </select>
            )}
            {subView === "transactions" && (
              <select
                value={txModeFilter}
                onChange={(e) => setTxModeFilter(e.target.value as "all" | "live" | "test")}
                className="px-2.5 py-1.5 rounded-xl border border-theme-main bg-theme-card text-xs text-theme-main"
              >
                <option value="all">All Modes (Live &amp; Test)</option>
                <option value="live">Live Only</option>
                <option value="test">Test Mode Only</option>
              </select>
            )}
          </div>
        )}
      </div>

      {/* SUBSCRIPTIONS TABLE */}
      {subView === "subscriptions" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-theme-main bg-theme-elevated/40 text-theme-muted font-semibold">
                  <th className="py-3 px-4">Workspace &amp; Owner</th>
                  <th className="py-3 px-4">Plan &amp; Effective</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Period / Override</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-main/50">
                {loading ? (
                  <>
                    {[0, 1, 2, 3].map((row) => (
                      <tr key={row} aria-label="Loading subscription row">
                        <td className="py-3.5 px-4"><SkeletonLine width="w-40" height="h-4" /></td>
                        <td className="py-3.5 px-4"><SkeletonLine width="w-24" height="h-4" /></td>
                        <td className="py-3.5 px-4"><SkeletonRect className="w-20 h-6 rounded-md" /></td>
                        <td className="py-3.5 px-4"><SkeletonLine width="w-28" height="h-3.5" /></td>
                        <td className="py-3.5 px-4 text-right"><SkeletonRect className="w-24 h-7 rounded-lg ml-auto" /></td>
                      </tr>
                    ))}
                  </>
                ) : filteredSubscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-theme-muted">
                      No matching subscriptions found.
                    </td>
                  </tr>
                ) : (
                  filteredSubscriptions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-theme-elevated/30">
                      <td className="py-3 px-4">
                        <div className="font-bold text-theme-main">{sub.workspaceName}</div>
                        <div className="text-[11px] text-theme-muted font-mono">
                          {sub.ownerEmail || sub.workspaceId} • {sub.workspaceIdentity.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-theme-main flex items-center gap-1.5">
                          {(sub.effectiveTier === "pro" || sub.effectiveTier === "premier") && (
                            <Crown className={`w-3.5 h-3.5 ${sub.effectiveTier === "premier" ? "text-emerald-400" : "text-amber-400"}`} />
                          )}
                          <span>{sub.effectivePlanCode}</span>
                        </div>
                        <div className="text-[10px] text-theme-muted">{sub.entitlementReason}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border border-theme-main bg-theme-elevated text-theme-main uppercase">
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-theme-muted">
                        {sub.manualOverride ? (
                          <div className="text-amber-300 font-semibold">
                            Override: {sub.manualOverride.tier.toUpperCase()} —{" "}
                            {sub.manualOverride.reason}
                          </div>
                        ) : sub.currentPeriodEnd ? (
                          <span>Ends {new Date(sub.currentPeriodEnd).toLocaleDateString()}</span>
                        ) : (
                          <span>Starter / No active cycle</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {onOpenWorkspace && (
                            <button
                              type="button"
                              onClick={() => onOpenWorkspace(sub.workspaceName)}
                              className="px-2.5 py-1 rounded-lg border border-theme-main hover:border-theme-accent text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
                            >
                              Workspace
                            </button>
                          )}
                          {canMutate && (
                            <button
                              type="button"
                              onClick={() => openActionModal(sub)}
                              className="px-2.5 py-1 rounded-lg border border-theme-main hover:border-theme-accent text-xs font-semibold text-theme-main cursor-pointer"
                            >
                              Manage / Override
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TRANSACTIONS TABLE */}
      {subView === "transactions" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-theme-main bg-theme-elevated/40 text-theme-muted font-semibold">
                  <th className="py-3 px-4">Reference &amp; Provider</th>
                  <th className="py-3 px-4">Workspace &amp; Purchase</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status &amp; Entitlement</th>
                  <th className="py-3 px-4 text-right">Reconcile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-main/50">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-theme-muted">
                      No payment transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => {
                    const isTestTx = Boolean(tx.isTestTransaction || tx.paymentMode === "test" || tx.isSandbox);
                    return (
                      <tr key={tx.id} className="hover:bg-theme-elevated/30">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-theme-main">{tx.reference}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border uppercase ${
                                isTestTx
                                  ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                  : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                              }`}
                            >
                              {isTestTx ? "TEST" : "LIVE"}
                            </span>
                          </div>
                          <div className="text-[11px] text-theme-muted uppercase">
                            {tx.provider} • {new Date(tx.createdAt).toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-theme-main">{tx.workspaceName}</div>
                          <div className="text-[11px] text-theme-muted font-mono">
                            {tx.purchaseType === "release_activation"
                              ? `Release Kit (${tx.activationPackageKey || "single"})`
                              : `${tx.planCode} (${tx.billingInterval})`}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-theme-main">
                          {tx.currency} {tx.amount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border border-theme-main bg-theme-elevated uppercase">
                              {tx.status}
                            </span>
                            {tx.entitlementDisposition && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border uppercase ${
                                  tx.entitlementDisposition === "granted"
                                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                    : tx.entitlementDisposition === "test_isolated"
                                    ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                    : tx.entitlementDisposition === "withheld" || tx.entitlementDisposition === "revoked"
                                    ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                    : "bg-theme-elevated text-theme-muted border-theme-main"
                                }`}
                              >
                                {tx.entitlementDisposition.replace("_", " ")}
                              </span>
                            )}
                          </div>
                          {(tx.failureReason || tx.entitlementNote) && (
                            <div className="text-[10px] text-theme-muted mt-0.5 max-w-[260px] truncate" title={tx.failureReason || tx.entitlementNote}>
                              {tx.failureReason || tx.entitlementNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canMutate && (
                            <button
                              type="button"
                              onClick={() => handleReconcileTx(tx.id)}
                              disabled={reconcilingTxId === tx.id}
                              className="px-2.5 py-1 rounded-lg border border-theme-main hover:border-theme-accent text-xs font-semibold text-theme-main disabled:opacity-50 cursor-pointer"
                            >
                              {reconcilingTxId === tx.id ? "Checking…" : "Reconcile"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WEBHOOK EVENTS LOG */}
      {subView === "webhooks" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden">
          <div className="px-4 py-3 border-b border-theme-main flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-theme-main">Verified &amp; Rejected Gateway Webhooks</h3>
              <p className="text-[11px] text-theme-muted">
                Every Paystack (HMAC-SHA512) delivery with replay deduplication. Historical legacy gateway records remain read-only.
              </p>
            </div>
            <span className="text-[11px] font-mono text-theme-muted">
              {(data?.webhookEvents || []).length} event(s)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-theme-main bg-theme-elevated/40 text-theme-muted font-semibold">
                  <th className="py-2.5 px-4">Provider &amp; Event</th>
                  <th className="py-2.5 px-4">Reference &amp; Mode</th>
                  <th className="py-2.5 px-4">Signature</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-main/50">
                {(data?.webhookEvents || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-theme-muted">
                      No payment gateway webhook deliveries recorded yet.
                    </td>
                  </tr>
                ) : (
                  (data?.webhookEvents || []).map((ev) => (
                    <tr key={ev.id} className="hover:bg-theme-elevated/30">
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-bold text-theme-main uppercase">
                          {ev.provider} · {ev.eventType}
                        </div>
                        <div className="text-[11px] text-theme-muted">{ev.rawSummary}</div>
                        {ev.rejectionReason && (
                          <div className="text-[10px] font-mono text-rose-400">
                            Reason: {ev.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-theme-main">
                        <div>{ev.reference || "—"}</div>
                        {(ev.paymentMode || ev.domain) && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-theme-elevated text-[9px] uppercase text-theme-muted">
                            mode: {ev.paymentMode || ev.domain}
                            {ev.domain && ev.paymentMode && ev.domain !== ev.paymentMode ? ` (payload: ${ev.domain})` : ""}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                            ev.signatureVerified
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                              : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                          }`}
                        >
                          {ev.signatureVerified ? "VERIFIED" : "REJECTED"}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] uppercase text-theme-main">
                        {ev.processingStatus}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-theme-muted">
                        {new Date(ev.receivedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CATALOG PRICING & QUOTAS */}
      {subView === "catalog" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden">
          <div className="px-4 py-3 border-b border-theme-main flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-theme-main">
                Membership Plan Pricing &amp; Entitlements
              </h3>
              <p className="text-[11px] text-theme-muted">
                Prices and Creative Dept limits saved here govern live checkout. Member discounts on Release Campaign Kits apply automatically (Pro 25% off · Premier 50% off).
              </p>
            </div>
            {canMutate && (
              <button
                type="button"
                onClick={handleSaveCatalog}
                disabled={savingCatalog}
                className="px-3.5 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCatalog ? "Saving…" : "Save Catalog"}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-theme-main bg-theme-elevated/40 text-theme-muted font-semibold">
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">USD/mo</th>
                  <th className="py-2.5 px-3 text-right">USD/yr</th>
                  <th className="py-2.5 px-3 text-right">NGN/mo</th>
                  <th className="py-2.5 px-3 text-right">NGN/yr</th>
                  <th className="py-2.5 px-3 text-center">Release Kits</th>
                  <th className="py-2.5 px-3 text-right">Generations</th>
                  <th className="py-2.5 px-3 text-right">Exports</th>
                  <th className="py-2.5 px-3 text-right">Briefs/mo</th>
                  <th className="py-2.5 px-3 text-right">Revisions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-main/50 tabular-nums">
                {catalogDraft.map((item) => {
                  const discountLabel =
                    item.plan === "artist_premier" || item.tier === "premier"
                      ? "50% off"
                      : item.plan === "artist_pro" || item.tier === "pro"
                      ? "25% off"
                      : "Standard";
                  return (
                    <tr key={item.plan}>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-theme-main">{item.plan}</div>
                        <div className="text-[10px] text-theme-muted">{item.label}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            item.availability === "active"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-theme-elevated text-theme-muted"
                          }`}
                        >
                          {item.availability}
                        </span>
                      </td>
                      {(
                        [
                          ["monthlyUSD", item.pricing.monthlyUSD],
                          ["annualUSD", item.pricing.annualUSD],
                          ["monthlyNGN", item.pricing.monthlyNGN],
                          ["annualNGN", item.pricing.annualNGN],
                        ] as const
                      ).map(([field, value]) => (
                        <td key={field} className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            disabled={!canMutate || item.availability !== "active"}
                            value={value}
                            onChange={(e) =>
                              updateCatalogField(item.plan, field, Number(e.target.value))
                            }
                            className="w-20 text-right bg-theme-elevated/50 border border-theme-main rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-theme-main disabled:opacity-50"
                          />
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            discountLabel !== "Standard"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-theme-elevated text-theme-muted"
                          }`}
                        >
                          {discountLabel}
                        </span>
                      </td>
                      {(
                        [
                          ["generations", item.generations],
                          ["exports", item.exports],
                          ["productionRequests", item.productionRequests],
                          ["revisions", item.revisions],
                        ] as const
                      ).map(([field, value]) => (
                        <td key={field} className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            disabled={!canMutate || item.availability !== "active"}
                            value={value}
                            onChange={(e) =>
                              updateCatalogField(item.plan, field, Number(e.target.value))
                            }
                            className="w-20 text-right bg-theme-elevated/50 border border-theme-main rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-theme-main disabled:opacity-50"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BILLING AUDIT LOG */}
      {subView === "audit" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
            <History className="w-4 h-4 text-theme-accent" />
            Immutable Billing &amp; Override Audit Trail
          </div>
          {(data?.auditLogs || []).length === 0 ? (
            <p className="text-xs text-theme-muted py-4">No billing audit events recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-[480px] overflow-y-auto">
              {(data?.auditLogs || []).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl border border-theme-main bg-theme-elevated/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-theme-main flex items-center gap-2">
                      <span className="font-mono text-theme-accent">{log.action}</span>
                      <span className="text-[11px] font-normal text-theme-muted">
                        by {log.actorEmail} ({log.actorRole})
                      </span>
                    </div>
                    <p className="text-[11px] text-theme-muted">{log.reason}</p>
                    {(log.previousPlan || log.newPlan) && (
                      <p className="text-[10px] font-mono text-theme-muted">
                        {log.previousPlan || "—"} ({log.previousStatus || "—"}) →{" "}
                        {log.newPlan || "—"} ({log.newStatus || "—"})
                      </p>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-theme-muted shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AUDITED SUBSCRIPTION OVERRIDE / LIFECYCLE MODAL */}
      {actionTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitSubscriptionAction}
            className="w-full max-w-md rounded-2xl border border-theme-main bg-theme-card p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-theme-main flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Audited Subscription Control
              </h3>
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                className="p-1 rounded-lg hover:bg-theme-elevated text-theme-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-theme-elevated/50 border border-theme-main text-xs space-y-0.5">
              <div className="font-bold text-theme-main">{actionTarget.workspaceName}</div>
              <div className="text-[11px] text-theme-muted font-mono">
                Current: {actionTarget.effectivePlanCode} • Status: {actionTarget.status}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-theme-muted block">Action</label>
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value as SubscriptionAdminActionType)}
                className="w-full px-3 py-2 rounded-xl border border-theme-main bg-theme-main text-xs text-theme-main"
              >
                <option value="grant_pro_override">Grant Audited Pro Override</option>
                <option value="grant_premier_override">Grant Audited Premier Override</option>
                <option value="clear_override">Clear Manual Override</option>
                <option value="suspend">Suspend Subscription</option>
                <option value="reactivate">Reactivate Subscription</option>
                <option value="cancel">Cancel Subscription</option>
                <option value="revoke_refund">Revoke for Refund / Chargeback</option>
              </select>
            </div>

            {(actionType === "grant_pro_override" || actionType === "grant_premier_override") && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-theme-muted block">
                  Override Expiration Date (Optional)
                </label>
                <input
                  type="date"
                  value={actionExpiresAt}
                  onChange={(e) => setActionExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-theme-main bg-theme-main text-xs text-theme-main"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-theme-muted block">
                Required Audit Rationale <span className="text-rose-400">*</span>
              </label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Document why this membership state or override is being applied..."
                className="w-full px-3 py-2 rounded-xl border border-theme-main bg-theme-main text-xs text-theme-main"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                disabled={actionBusy}
                className="px-3.5 py-2 rounded-xl border border-theme-main text-xs font-semibold text-theme-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy || actionReason.trim().length < 5}
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? (
                  "Applying…"
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Commit Audited Change
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
