import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import api from "../../lib/api";
import { InstagramChannelCard } from "./InstagramChannelCard";

jest.mock("../../lib/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
const get = api.get as jest.Mock;
const post = api.post as jest.Mock;
const disconnected = { connected: false, configured: true, reserved: false, username: null, needsAttention: false, webhookState: null };

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: disconnected });
  post.mockReset();
});

test("eligible plan launches backend-issued Instagram OAuth without simulating a connection", async () => {
  const url = "https://www.instagram.com/oauth/authorize?state=test";
  const authorize = jest.fn();
  post.mockResolvedValueOnce({ data: { authorizationUrl: url } });
  render(<InstagramChannelCard canConnect onUpgrade={jest.fn()} onAuthorize={authorize} />);
  fireEvent.click(await screen.findByRole("button", { name: "Connect Instagram" }));
  await waitFor(() => expect(authorize).toHaveBeenCalledWith(url));
  expect(post).toHaveBeenCalledWith("/api/channels/instagram/connect", { returnTo: "settings" });
  expect(screen.queryByText("Connected")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Upgrade/ })).not.toBeInTheDocument();
});

test("unconfigured Instagram shows setup pending rather than an upgrade for eligible plans", async () => {
  get.mockResolvedValueOnce({ data: { ...disconnected, configured: false } });
  render(<InstagramChannelCard canConnect onUpgrade={jest.fn()} />);
  expect(await screen.findByRole("button", { name: "Setup pending" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /Upgrade/ })).not.toBeInTheDocument();
});

test("Starter sees an upgrade and cannot initiate OAuth", async () => {
  const upgrade = jest.fn();
  render(<InstagramChannelCard canConnect={false} onUpgrade={upgrade} />);
  fireEvent.click(screen.getByRole("button", { name: /Upgrade/ }));
  await waitFor(() => expect(screen.queryByText("Checking Instagram…")).not.toBeInTheDocument());
  expect(upgrade).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Connect Instagram" })).not.toBeInTheDocument();
});

test("unexpected OAuth redirect is rejected", async () => {
  const authorize = jest.fn();
  post.mockResolvedValueOnce({ data: { authorizationUrl: "https://example.com/oauth/authorize?state=test" } });
  render(<InstagramChannelCard canConnect onUpgrade={jest.fn()} onAuthorize={authorize} />);
  fireEvent.click(await screen.findByRole("button", { name: "Connect Instagram" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not start Instagram authorization");
  expect(authorize).not.toHaveBeenCalled();
});

test("disconnect waits for explicit confirmation and refreshes authoritative status", async () => {
  const connected = { ...disconnected, connected: true, reserved: true, username: "shop", webhookState: "ACTIVE" };
  const inactive = { ...connected, connected: false, webhookState: "DISCONNECTED" };
  get.mockResolvedValueOnce({ data: connected }).mockResolvedValueOnce({ data: inactive });
  post.mockResolvedValueOnce({ data: inactive });
  render(<InstagramChannelCard canConnect onUpgrade={jest.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm disconnect" }));
  await waitFor(() => expect(screen.queryByText("Connected")).not.toBeInTheDocument());
  expect(post).toHaveBeenCalledWith("/api/channels/instagram/disconnect", undefined, { timeout: 70000 });
  expect(screen.getByRole("button", { name: "Reconnect Instagram" })).toBeEnabled();
});
