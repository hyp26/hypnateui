import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import api from "../lib/api";
import { EffectivePlanContext } from "../components/plan/EffectivePlanContext";
import type { PlanId } from "../config/planEntitlements";
import { Settings } from "./Settings";

const mockProfile = {
  id: 1, sellerId: 1, name: "Test Seller", email: "seller@example.com", role: "SELLER",
  seller: { selectedPlan: "starter", activePlan: null },
};
jest.mock("../stores/useAuthStore", () => ({
  useAuthStore: (selector: (state: any) => unknown) => selector({
    user: mockProfile, setUser: jest.fn(), logout: jest.fn(),
  }),
}));
jest.mock("../stores/useIntegrationStore", () => ({
  useIntegrationStore: (selector: (state: any) => unknown) => selector({
    whatsapp: { connected: true, phoneNumbers: [] }, loadWhatsAppStatus: jest.fn(),
  }),
}));
jest.mock("../components/integrations/TelegramChannelCard", () => ({
  TelegramChannelCard: () => <div>Telegram test card</div>,
}));
jest.mock("../lib/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

beforeEach(() => {
  (api.get as jest.Mock).mockReset().mockImplementation(async (path: string) => ({
    data: path === "/api/auth/profile" ? mockProfile : {
      connected: false, configured: true, reserved: false, username: null, pageName: null, accountId: null, needsAttention: false, webhookState: null,
    },
  }));
});

async function openIntegrations(plan: PlanId) {
  render(<MemoryRouter><EffectivePlanContext.Provider value={plan}>
    <Settings />
  </EffectivePlanContext.Provider></MemoryRouter>);
  fireEvent.click(screen.getAllByRole("button", { name: "Integrations" })[0]);
  await screen.findByText("Connected Channels");
}

test.each(["business", "pro"] as const)("%s access shows Instagram connect and Facebook connect, not an upgrade, despite Starter profile", async plan => {
  mockProfile.seller.selectedPlan = "starter";
  await openIntegrations(plan);
  expect(await screen.findByRole("button", { name: "Connect Instagram" })).toBeEnabled();
  expect(await screen.findByRole("button", { name: "Connect Facebook" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: /Upgrade.*Instagram/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Upgrade.*Facebook/i })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Revalidate" })).toBeInTheDocument();
});

test("Starter remains gated even when the selected plan says Business", async () => {
  mockProfile.seller.selectedPlan = "business";
  await openIntegrations("starter");
  expect(await screen.findByRole("button", { name: /Upgrade.*Instagram/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Upgrade.*Facebook/i })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Connect Instagram" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Connect Facebook" })).not.toBeInTheDocument();
});
