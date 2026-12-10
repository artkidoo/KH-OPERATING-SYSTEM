// PHASE 2 + PHASE 7 — useMembership: central entitlement hook backed by workspace & server evaluation.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { hasCapability, Capability } from "../domain/membership";
import { resolveMembershipPlan } from "../domain/membershipPlan";
import { api } from "../services/api";
import type { EvaluatedWorkspaceEntitlements, WorkspaceMembershipResponse } from "../types";

export const MEMBERSHIP_UPDATED_EVENT = "keedohub:membership-updated";

export function emitMembershipUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(MEMBERSHIP_UPDATED_EVENT));
  }
}

export function useMembership(options: { loadDetails?: boolean } = {}) {
  const { activeWorkspace } = useAuth();
  const { workspace } = useWorkspace();
  const wsId = workspace?.id || activeWorkspace?.id;
  const identity = (workspace?.identityType || activeWorkspace?.identityType || "artist") as "artist" | "brand";

  const [details, setDetails] = useState<WorkspaceMembershipResponse | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const refresh = useCallback(async () => {
    if (!wsId) return null;
    setLoadingDetails(true);
    try {
      const res = await api.billing.getWorkspaceMembership(wsId);
      setDetails(res);
      return res;
    } catch {
      return null;
    } finally {
      setLoadingDetails(false);
    }
  }, [wsId]);

  useEffect(() => {
    if (options.loadDetails && wsId) {
      refresh();
    }
  }, [options.loadDetails, wsId, refresh]);

  useEffect(() => {
    if (typeof window === "undefined" || !wsId) return;
    const handleUpdate = () => {
      void refresh();
    };
    window.addEventListener(MEMBERSHIP_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(MEMBERSHIP_UPDATED_EVENT, handleUpdate);
  }, [wsId, refresh]);

  const plan = useMemo(() => {
    if (details?.entitlements?.effectivePlanCode) {
      return details.entitlements.effectivePlanCode as ReturnType<typeof resolveMembershipPlan>;
    }
    return resolveMembershipPlan(identity, (workspace || activeWorkspace) as { settings?: Record<string, unknown> });
  }, [details?.entitlements?.effectivePlanCode, identity, workspace, activeWorkspace]);

  const can = useCallback((cap: Capability) => hasCapability(plan, cap), [plan]);
  const tier = plan.endsWith("_pro") ? "pro" : "free";

  return {
    plan,
    tier,
    identity,
    can,
    details,
    entitlements: details?.entitlements as EvaluatedWorkspaceEntitlements | undefined,
    loadingDetails,
    refresh,
  };
}
