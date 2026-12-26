import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

async function openChat() {
  render(<Conversations />);
  fireEvent.click(await screen.findByText("Test Customer"));
  await screen.findByRole("button", { name: "Attach image or video" });
}

it("opens the file picker and sends an image with no caption as multipart media", async () => {
  await openChat();
  const input = screen.getByLabelText("Choose image or video") as HTMLInputElement;
  const click = jest.spyOn(input, "click");
  fireEvent.click(screen.getByRole("button", { name: "Attach image or video" }));
  expect(click).toHaveBeenCalled();
  const file = new File(["photo"], "test.jpg", { type: "image/jpeg" });
  fireEvent.change(input, { target: { files: [file] } });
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
  await openChat();
  const input = screen.getByLabelText("Choose image or video");
  fireEvent.click(screen.getByRole("button", { name: "Attach image or video" }));
  fireEvent.change(input, { target: { files: [new File(["pdf"], "test.pdf", { type: "application/pdf" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a JPEG or PNG");
  expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Attach image or video" }));
  fireEvent.change(input, { target: { files: [new File(["video"], "clip.mp4", { type: "video/mp4" })] } });
  post.mockRejectedValue(new Error("timeout"));
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Media delivery could not be confirmed");
  expect(screen.getByText(/clip\.mp4/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove attachment" }));
  expect(screen.queryByText(/clip\.mp4/)).not.toBeInTheDocument();
});
