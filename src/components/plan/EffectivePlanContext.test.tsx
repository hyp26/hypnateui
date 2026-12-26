import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { billingApi } from "../../lib/billingApi";
import { hasPlanChannel, hasPlanFeature } from "../../config/planEntitlements";
import { EffectivePlanContext, readWorkspaceBilling, useWorkspaceBilling } from "./EffectivePlanContext";
import { PlanGate } from "./PlanGate";

jest.mock("../../lib/billingApi", () => ({ billingApi: { status: jest.fn() } }));
const status = billingApi.status as jest.Mock;
const allowed = (plan: string) => ({ access: { hasAccess: true, plan } });

beforeEach(() => status.mockReset());

test("an effective Business grant inherits Starter and Pro even with a stale selected plan", () => {
  const result = readWorkspaceBilling({
    ...allowed("business"), selectedPlan: "starter", activePlan: null,
  });
  expect(result).toEqual({ state: "allowed", plan: "business" });
  for (const channel of ["whatsapp", "telegram", "instagram", "facebook"] as const) {
    expect(hasPlanChannel(result.plan, channel)).toBe(true);
  }
  expect(hasPlanFeature(result.plan, "advancedAnalytics")).toBe(true);
  expect(hasPlanFeature(result.plan, "hypnateX")).toBe(true);
});

test("Pro includes both social channels; Starter cannot access either", () => {
  for (const channel of ["instagram", "facebook"] as const) {
    expect(hasPlanChannel(readWorkspaceBilling(allowed("pro")).plan, channel)).toBe(true);
    expect(hasPlanChannel(readWorkspaceBilling(allowed("starter")).plan, channel)).toBe(false);
  }
  expect(hasPlanFeature("pro", "hypnateX")).toBe(false);
});

test("denied or malformed billing cannot be promoted by profile plan fields", () => {
  expect(readWorkspaceBilling({ access: { hasAccess: false, plan: "business" }, activePlan: "business" }))
    .toEqual({ state: "blocked", plan: null });
  expect(readWorkspaceBilling({ access: { hasAccess: true }, selectedPlan: "business" }))
    .toEqual({ state: "unknown", plan: null });
});

function Probe({ scope }: { scope: string | null }) {
  const result = useWorkspaceBilling(scope);
  return <div>{result.state}:{result.plan || "none"}</div>;
}

test("a late response from another seller cannot overwrite current access", async () => {
  let resolveOld!: (value: unknown) => void;
  status.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValueOnce(allowed("starter"));
  const { rerender } = render(<Probe scope="seller-a" />);
  expect(screen.getByText("checking:none")).toBeInTheDocument();
  rerender(<Probe scope="seller-b" />);
  expect(await screen.findByText("allowed:starter")).toBeInTheDocument();
  await act(async () => { resolveOld(allowed("business")); });
  expect(screen.getByText("allowed:starter")).toBeInTheDocument();
  expect(screen.queryByText("allowed:business")).not.toBeInTheDocument();
});

test("new navigation refreshes access and hides the previous plan while checking", async () => {
  let resolveNext!: (value: unknown) => void;
  status.mockResolvedValueOnce(allowed("business"))
    .mockImplementationOnce(() => new Promise(resolve => { resolveNext = resolve; }));
  const { rerender } = render(<Probe scope="seller-a:route-1" />);
  expect(await screen.findByText("allowed:business")).toBeInTheDocument();
  rerender(<Probe scope="seller-a:route-2" />);
  expect(screen.getByText("checking:none")).toBeInTheDocument();
  await act(async () => { resolveNext(allowed("starter")); });
  expect(screen.getByText("allowed:starter")).toBeInTheDocument();
  expect(status).toHaveBeenCalledTimes(2);
});

test("billing errors fail closed", async () => {
  status.mockRejectedValueOnce(new Error("offline"));
  render(<Probe scope="seller-a" />);
  await waitFor(() => expect(screen.getByText("unknown:none")).toBeInTheDocument());
});

test("feature gates consume the same effective plan as channel settings", () => {
  const { rerender } = render(<MemoryRouter><EffectivePlanContext.Provider value="business">
    <PlanGate feature="hypnateX"><div>AI workspace</div></PlanGate>
  </EffectivePlanContext.Provider></MemoryRouter>);
  expect(screen.getByText("AI workspace")).toBeInTheDocument();
  rerender(<MemoryRouter><EffectivePlanContext.Provider value="pro">
    <PlanGate feature="hypnateX"><div>AI workspace</div></PlanGate>
  </EffectivePlanContext.Provider></MemoryRouter>);
  expect(screen.queryByText("AI workspace")).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Business plan feature" })).toBeInTheDocument();
});
