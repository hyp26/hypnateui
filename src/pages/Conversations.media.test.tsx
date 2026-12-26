import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import api from "../lib/api";
import { Conversations } from "./Conversations";

jest.mock("../lib/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../lib/socket", () => {
  const socket = { on: jest.fn(), off: jest.fn(), emit: jest.fn(), connected: true };
  return { getSocket: () => socket, disconnectSocket: jest.fn() };
});

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;

beforeEach(() => {
  get.mockReset(); post.mockReset();
  HTMLElement.prototype.scrollIntoView = jest.fn();
  get.mockImplementation(async (url: string) => ({ data: url.endsWith("/messages") ? [] : [
    { id: 4, platform: "TELEGRAM", status: "OPEN", customerName: "Test Customer", unreadCount: 0 },
  ] }));
});

async function openChat(platform = "TELEGRAM") {
  get.mockImplementation(async (url: string) => ({ data: url.endsWith("/messages") ? [] : [
    { id: 4, platform, status: "OPEN", customerName: "Test Customer", unreadCount: 0 },
    { id: 5, platform: "WHATSAPP", status: "OPEN", customerName: "Another Customer", unreadCount: 0 },
  ] }));
  render(<Conversations />);
  fireEvent.click(await screen.findByText("Test Customer"));
  return await screen.findByLabelText("Attach image or video") as HTMLInputElement;
}

it.each(["TELEGRAM", "WHATSAPP", "INSTAGRAM", "FACEBOOK"])("uses a native file control and sends an image without a caption for %s", async platform => {
  const input = await openChat(platform);
  expect(input).toBeEnabled();
  expect(input).toHaveAttribute("type", "file");
  expect(input).not.toHaveAttribute("hidden");
  expect(input.parentElement).toHaveStyle({ width: "44px", height: "44px" });
  const file = new File(["photo"], "test.jpg", { type: "image/jpeg" });
  userEvent.upload(input, file);
  expect(screen.getByText(/test\.jpg/)).toBeInTheDocument();
  post.mockResolvedValue({ data: { id: 7, conversationId: 4, sender: "SELLER", text: "[Image message]", type: "image", isRead: true, createdAt: "2026-12-26T00:00:00Z" } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  const [url, body] = post.mock.calls[0];
  expect(url).toBe("/api/conversations/4/messages/media");
  expect(body.get("file")).toBe(file);
  expect(body.get("caption")).toBe("");
  await waitFor(() => expect(screen.queryByText(/test\.jpg/)).not.toBeInTheDocument());
});

it("keeps a selected MP4 after an unconfirmed send and rejects a PDF selection", async () => {
  const input = await openChat("INSTAGRAM");
  fireEvent.change(input, { target: { files: [new File(["pdf"], "test.pdf", { type: "application/pdf" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a JPEG or PNG");
  expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  const video = new File(["video"], "clip.mp4", { type: "video/mp4" });
  // The previous synthetic invalid selection installed an array, not a native FileList.
  fireEvent.change(input, { target: { files: [video] } });
  post.mockRejectedValue(new Error("timeout"));
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Media delivery could not be confirmed");
  expect(screen.getByText(/clip\.mp4/)).toBeInTheDocument();
  expect(post.mock.calls[0][0]).toBe("/api/conversations/4/messages/media");
  expect(post.mock.calls[0][1].get("file")).toBe(video);
  fireEvent.click(screen.getByRole("button", { name: "Remove attachment" }));
  expect(screen.queryByText(/clip\.mp4/)).not.toBeInTheDocument();
});

it.each(["INSTAGRAM", "FACEBOOK"])("keeps %s drafts and prevents a caption from being silently lost", async platform => {
  const input = await openChat(platform);
  fireEvent.change(screen.getByPlaceholderText("Type a message…"), { target: { value: "A caption" } });
  userEvent.upload(input, new File(["image"], "photo.png", { type: "image/png" }));
  expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  expect(screen.getByText(/Send (Instagram|Facebook) text separately/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove attachment" }));
  expect(screen.getByPlaceholderText("Type a message…")).toHaveValue("A caption");
  expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
});

it("remounts the picker when changing customers and ignores a late old selection", async () => {
  const input = await openChat("INSTAGRAM");
  fireEvent.click(screen.getByText("Another Customer"));
  const newInput = screen.getByLabelText("Attach image or video");
  expect(newInput).not.toBe(input);
  fireEvent.change(input, { target: { files: [new File(["image"], "stale.jpg", { type: "image/jpeg" })] } });
  expect(screen.queryByText(/stale\.jpg/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
});

it("allows a Facebook MP4 and keeps it for manual retry after an unconfirmed send", async () => {
  const input = await openChat("FACEBOOK");
  const video = new File(["video"], "facebook.mp4", { type: "video/mp4" });
  userEvent.upload(input, video);
  post.mockRejectedValue(new Error("timeout"));
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Media delivery could not be confirmed");
  expect(screen.getByText(/facebook\.mp4/)).toBeInTheDocument();
  expect(post.mock.calls[0][1].get("file")).toBe(video);
});
