import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import api from "../../lib/api";
import { FacebookChannelCard } from "./FacebookChannelCard";

jest.mock("../../lib/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
const get = api.get as jest.Mock;
const post = api.post as jest.Mock;
const disconnected = { connected: false, configured: true, reserved: false, pageName: null, accountId: null, needsAttention: false, webhookState: null };

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: disconnected });
  post.mockReset();
});

test("eligible plan launches backend-issued Facebook OAuth without simulating a connection", async () => {
  const url = "https://www.facebook.com/v25.0/dialog/oauth?state=test";
  const authorize = jest.fn();
  post.mockResolvedValueOnce({ data: { authorizationUrl: url } });
  render(<FacebookChannelCard canConnect onUpgrade={jest.fn()} onAuthorize={authorize} />);
  fireEvent.click(await screen.findByRole("button", { name: "Connect Facebook" }));
  await waitFor(() => expect(authorize).toHaveBeenCalledWith(url));
  expect(post).toHaveBeenCalledWith("/api/channels/facebook/connect", { returnTo: "settings" });
  expect(screen.queryByText("Connected")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Upgrade/ })).not.toBeInTheDocument();
});

test("unconfigured Facebook shows setup pending rather than an upgrade for eligible plans", async () => {
  get.mockResolvedValueOnce({ data: { ...disconnected, configured: false } });
  render(<FacebookChannelCard canConnect onUpgrade={jest.fn()} />);
  expect(await screen.findByRole("button", { name: "Setup pending" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /Upgrade/ })).not.toBeInTheDocument();
});

test("Starter sees an upgrade and cannot initiate OAuth", async () => {
  const upgrade = jest.fn();
  render(<FacebookChannelCard canConnect={false} onUpgrade={upgrade} />);
  fireEvent.click(screen.getByRole("button", { name: /Upgrade/ }));
  await waitFor(() => expect(screen.queryByText("Checking Facebook…")).not.toBeInTheDocument());
  expect(upgrade).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Connect Facebook" })).not.toBeInTheDocument();
});

test("unexpected OAuth redirect is rejected", async () => {
  const authorize = jest.fn();
  post.mockResolvedValueOnce({ data: { authorizationUrl: "https://example.com/oauth/authorize?state=test" } });
  render(<FacebookChannelCard canConnect onUpgrade={jest.fn()} onAuthorize={authorize} />);
  fireEvent.click(await screen.findByRole("button", { name: "Connect Facebook" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not start Facebook authorization");
  expect(authorize).not.toHaveBeenCalled();
});

test("disconnect waits for explicit confirmation and refreshes authoritative status", async () => {
  const connected = { ...disconnected, connected: true, reserved: true, pageName: "shop", accountId: "1234567890", webhookState: "ACTIVE" };
  const inactive = { ...connected, connected: false, webhookState: "DISCONNECTED" };
  get.mockResolvedValueOnce({ data: connected }).mockResolvedValueOnce({ data: inactive });
  post.mockResolvedValueOnce({ data: inactive });
  render(<FacebookChannelCard canConnect onUpgrade={jest.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm disconnect" }));
  await waitFor(() => expect(screen.queryByText("Connected")).not.toBeInTheDocument());
  expect(post).toHaveBeenCalledWith("/api/channels/facebook/disconnect", undefined, { timeout: 70000 });
  expect(screen.getByRole("button", { name: "Reconnect Facebook" })).toBeEnabled();
});

test("explicit Page ID is passed to OAuth and not treated as proof of ownership", async () => {
  const url = "https://www.facebook.com/v25.0/dialog/oauth?state=test";
  const authorize = jest.fn();
  post.mockResolvedValueOnce({ data: { authorizationUrl: url } });
  render(<FacebookChannelCard canConnect onUpgrade={jest.fn()} onAuthorize={authorize} />);
  await screen.findByRole("button", { name: "Connect Facebook" });
  fireEvent.click(screen.getByText("Connecting one of several Pages?"));
  fireEvent.change(screen.getByLabelText("Facebook Page ID (optional)"), { target: { value: "123456789" } });
  fireEvent.click(screen.getByRole("button", { name: "Connect Facebook" }));
  await waitFor(() => expect(authorize).toHaveBeenCalledWith(url));
  expect(post).toHaveBeenCalledWith("/api/channels/facebook/connect", { returnTo: "settings", pageId: "123456789" });
  expect(screen.queryByText("Connected")).not.toBeInTheDocument();
});
