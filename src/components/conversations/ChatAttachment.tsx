import React, { useEffect, useState } from "react";
import { Download, Image, FileText, Video } from "lucide-react";
import api from "../../lib/api";

export interface ChatAttachmentInfo {
  kind: "image" | "video" | "document";
  fileName: string;
}

export function readChatAttachmentInfo(metadata: unknown): ChatAttachmentInfo | null {
  if (!metadata || typeof metadata !== "object") return null;
  const item = (metadata as { chatAttachment?: unknown }).chatAttachment;
  if (!item || typeof item !== "object") return null;
  const { kind, fileName } = item as Record<string, unknown>;
  if ((kind !== "image" && kind !== "video" && kind !== "document") || typeof fileName !== "string") return null;
  return { kind, fileName: fileName.replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 120) || "attachment" };
}

export function ChatAttachment({ conversationId, messageId, info }: {
  conversationId: number; messageId: number; info: ChatAttachmentInfo;
}) {
  const [requested, setRequested] = useState(info.kind === "image");
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<"idle" | "loading" | "pending" | "ready" | "failed" | "retry">("idle");
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!requested) return;
    let disposed = false;
    let ownedUrl: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    const controller = new AbortController();
    setUrl(null);
    const load = async () => {
      setPhase("loading");
      try {
        const response = await api.get(
          "/api/conversations/" + conversationId + "/messages/" + messageId + "/attachment",
          { responseType: "blob", timeout: 25000, signal: controller.signal },
        );
        if (disposed) return;
        if (response.status === 202) {
          setPhase("pending");
          if (++polls < 12) timer = setTimeout(() => void load(), 3000);
          else setPhase("retry");
          return;
        }
        if (response.status !== 200 || !(response.data instanceof Blob) || !response.data.size) throw new Error("Invalid attachment");
        if (info.kind === "image" && !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(response.data.type)) {
          throw new Error("Invalid image type");
        }
        if (info.kind === "video" && response.data.type !== "video/mp4") throw new Error("Invalid video type");
        // Documents remain downloads, never active inline content.
        const blob = info.kind === "document" ? new Blob([response.data], { type: "application/octet-stream" }) : response.data;
        ownedUrl = URL.createObjectURL(blob);
        setUrl(ownedUrl);
        setPhase("ready");
      } catch (error: any) {
        if (!disposed) setPhase([404, 410].includes(error?.response?.status) ? "failed" : "retry");
      }
    };
    void load();
    return () => {
      disposed = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      if (ownedUrl) URL.revokeObjectURL(ownedUrl);
    };
  }, [conversationId, messageId, info.kind, requested, attempt]);

  const retry = () => { setRequested(true); setAttempt(value => value + 1); };
  const buttonStyle: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid #cbd5e1", padding: "6px 9px", borderRadius: 7, background: "#f8fafc", color: "#155e75", fontWeight: 600, fontSize: 12, cursor: "pointer", textDecoration: "none" };

  return <div style={{ marginBottom: 6, maxWidth: 300, overflowWrap: "anywhere" }}>
    {phase === "ready" && url && info.kind === "image" ?
      <a href={url} download={info.fileName} aria-label="Download image">
        <img src={url} alt={info.fileName} style={{ display: "block", width: "100%", maxWidth: 280, maxHeight: 280, objectFit: "contain", borderRadius: 8, background: "#f1f5f9" }} />
      </a> : phase === "ready" && url && info.kind === "video" ?
      <div>
        <video src={url} controls playsInline preload="metadata" aria-label={info.fileName}
          style={{ display: "block", width: "100%", maxWidth: 280, maxHeight: 300, borderRadius: 8, background: "#0f172a" }} />
        <a href={url} download={info.fileName} style={{ ...buttonStyle, marginTop: 6 }}><Download size={13} /> Download video</a>
      </div> :
      <>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, fontSize: 12, fontWeight: 600 }}>
          {info.kind === "image" ? <Image size={15} /> : info.kind === "video" ? <Video size={15} /> : <FileText size={15} />}
          {info.fileName}
        </div>
        {phase === "ready" && url && <a href={url} download={info.fileName} style={buttonStyle}><Download size={13} /> Download file</a>}
        {phase === "idle" && <button type="button" onClick={retry} style={buttonStyle}>{info.kind === "video" ? "Play video" : "Get " + info.kind}</button>}
        {(phase === "loading" || phase === "pending") && <span role="status" style={{ fontSize: 12, color: "#64748b" }}>{phase === "pending" ? "Processing attachment..." : "Loading attachment..."}</span>}
        {phase === "retry" && <button type="button" onClick={retry} style={buttonStyle}>Retry attachment</button>}
        {phase === "failed" && <span style={{ fontSize: 12, color: "#b91c1c" }}>Attachment unavailable</span>}
      </>}
  </div>;
}
