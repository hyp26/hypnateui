import React, { createContext, useContext, useEffect, useState } from "react";
import { normalizePlan, type PlanId } from "../../config/planEntitlements";
import { billingApi } from "../../lib/billingApi";

export type WorkspaceBilling =
  | { state: "checking" | "blocked" | "unknown"; plan: null }
  | { state: "allowed"; plan: PlanId };

export function readWorkspaceBilling(status: unknown): WorkspaceBilling {
  const response = status as { access?: { hasAccess?: unknown; plan?: unknown } } | null;
  if (response?.access?.hasAccess === false) return { state: "blocked", plan: null };
  const plan = normalizePlan(response?.access?.plan);
  if (response?.access?.hasAccess === true && plan) return { state: "allowed", plan };
  // Never promote based on selectedPlan, activePlan, or a client-side guess.
  return { state: "unknown", plan: null };
}

const checking: WorkspaceBilling = { state: "checking", plan: null };

// One authoritative request per protected workspace navigation / identity.
// Never cache a promise globally or reuse a result from another account.
export function useWorkspaceBilling(scope: string | null): WorkspaceBilling {
  const [snapshot, setSnapshot] = useState<{ scope: string; result: WorkspaceBilling } | null>(null);
  useEffect(() => {
    if (!scope) {
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    setSnapshot(null);
    billingApi.status()
      .then(status => {
        if (!cancelled) setSnapshot({ scope, result: readWorkspaceBilling(status) });
      })
      .catch(() => {
        if (!cancelled) setSnapshot({ scope, result: { state: "unknown", plan: null } });
      });
    return () => { cancelled = true; };
  }, [scope]);

  return scope && snapshot?.scope === scope ? snapshot.result : checking;
}

export const EffectivePlanContext = createContext<PlanId | null>(null);

export const useEffectivePlan = () => useContext(EffectivePlanContext);
