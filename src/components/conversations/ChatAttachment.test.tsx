import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import api from "../../lib/api";
import { ChatAttachment, readChatAttachmentInfo } from "./ChatAttachment";

jest.mock("../../lib/api", () => ({ __esModule: true, default: { get: jest.fn() } }));
const get = api.get as jest.Mock;
beforeEach(() => {
  get.mockReset();
  URL.createObjectURL = jest.fn(() => "blob:chat-test");
  URL.revokeObjectURL = jest.fn();
});

it("loads an authorized image and revokes its object URL on cleanup", async () => {
  get.mockResolvedValue({ status: 200, data: new Blob(["photo"], { type: "image/jpeg" }) });
  const { unmount } = render(<ChatAttachment conversationId={4} messageId={8} info={{ kind: "image", fileName: "photo.jpg" }} />);
  expect(await screen.findByRole("img", { name: "photo.jpg" })).toHaveAttribute("src", "blob:chat-test");
  expect(get).toHaveBeenCalledWith("/api/conversations/4/messages/8/attachment", expect.objectContaining({ responseType: "blob" }));
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:chat-test");
});

it("does not eagerly fetch documents and provides a download, not an iframe", async () => {
  get.mockResolvedValue({ status: 200, data: new Blob(["pdf"], { type: "application/octet-stream" }) });
  render(<ChatAttachment conversationId={4} messageId={8} info={{ kind: "document", fileName: "invoice.pdf" }} />);
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Get document" }));
  expect(await screen.findByRole("link", { name: "Download file" })).toHaveAttribute("download", "invoice.pdf");
});

it("does not display unexpected active content as an image", async () => {
  get.mockResolvedValue({ status: 200, data: new Blob(["<html>"], { type: "text/html" }) });
  render(<ChatAttachment conversationId={4} messageId={8} info={{ kind: "image", fileName: "photo.jpg" }} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Retry attachment" })).toBeInTheDocument());
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("does not interpret legacy placeholders or arbitrary metadata as attachments", () => {
  expect(readChatAttachmentInfo(undefined)).toBeNull();
  expect(readChatAttachmentInfo({ chatAttachment: { kind: "html", fileName: "a.html" } })).toBeNull();
  expect(readChatAttachmentInfo({ chatAttachment: { kind: "document", fileName: "invoice.pdf" } })).toEqual({ kind: "document", fileName: "invoice.pdf" });
});

it("loads a private MP4 on demand and renders a playable video with download", async () => {
  get.mockResolvedValue({ status: 200, data: new Blob(["video"], { type: "video/mp4" }) });
  const { unmount } = render(<ChatAttachment conversationId={4} messageId={9} info={{ kind: "video", fileName: "clip.mp4" }} />);
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Play video" }));
  const player = await screen.findByLabelText("clip.mp4");
  expect(player.tagName).toEqual("VIDEO");
  expect(player).toHaveAttribute("controls");
  expect(player).toHaveAttribute("src", "blob:chat-test");
  expect(screen.getByRole("link", { name: "Download video" })).toHaveAttribute("download", "clip.mp4");
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:chat-test");
});

it("rejects an unexpected video content type", async () => {
  get.mockResolvedValue({ status: 200, data: new Blob(["<html>"], { type: "text/html" }) });
  render(<ChatAttachment conversationId={4} messageId={9} info={{ kind: "video", fileName: "clip.mp4" }} />);
  fireEvent.click(screen.getByRole("button", { name: "Play video" }));
  expect(await screen.findByRole("button", { name: "Retry attachment" })).toBeInTheDocument();
  expect(screen.queryByLabelText("clip.mp4")).toBeNull();
});
