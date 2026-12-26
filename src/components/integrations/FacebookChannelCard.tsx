import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Facebook, Loader2 } from "lucide-react";
import api from "../../lib/api";

export interface FacebookStatus {
  connected: boolean;
  configured: boolean;
  reserved: boolean;
  pageName: string | null;
  accountId: string | null;
  needsAttention: boolean;
  webhookState: string | null;
}

function readStatus(data: unknown): FacebookStatus {
  const value = data as FacebookStatus | null;
  if (!value || typeof value.connected !== "boolean" || typeof value.configured !== "boolean" ||
      typeof value.reserved !== "boolean" || typeof value.needsAttention !== "boolean" ||
      (value.accountId !== null && (typeof value.accountId !== "string" || !/^[1-9][0-9]{0,29}$/.test(value.accountId))) ||
      (value.pageName !== null && typeof value.pageName !== "string") ||
      (value.webhookState !== null && typeof value.webhookState !== "string")) {
    throw new Error("Invalid Facebook status response");
  }
  return value;
}

// The backend issues the OAuth state and exact redirect URL. Never navigate
// to an arbitrary URL returned by an unexpected or compromised response.
export function facebookAuthorizationUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("Invalid Facebook authorization URL");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "www.facebook.com" ||
      !/^\/v\d{1,2}\.\d+\/dialog\/oauth\/?$/.test(url.pathname) ||
      url.username || url.password || url.port || url.hash || !url.searchParams.get("state")) {
    throw new Error("Invalid Facebook authorization URL");
  }
  return url.toString();
}

const button: React.CSSProperties = {
  padding: "7px 14px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#f8fafc",
  color: "#475569", fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", flexShrink: 0,
};
const primary: React.CSSProperties = { ...button, border: "none", background: "linear-gradient(135deg,#0d9488,#0f766e)", color: "#fff" };
const danger: React.CSSProperties = { ...button, borderColor: "#fecaca", background: "#fef2f2", color: "#dc2626" };
const navigateToFacebook = (url: string) => window.location.assign(url);

interface Props {
  canConnect: boolean;
  onUpgrade: () => void;
  onAuthorize?: (url: string) => void;
}

// Keyed by the authenticated seller in Settings. Connection state is always
// fetched from the backend, never simulated or stored across sellers.
export const FacebookChannelCard: React.FC<Props> = ({ canConnect, onUpgrade, onAuthorize = navigateToFacebook }) => {
  const [pageId, setPageId] = useState("");
  const [status, setStatus] = useState<FacebookStatus | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const mounted = useRef(false);
  const request = useRef(0);

  const refresh = useCallback(async (keepError = false) => {
    const sequence = ++request.current;
    setBusy(true);
    if (!keepError) setError(null);
    try {
      const { data } = await api.get("/api/channels/facebook/status");
      const next = readStatus(data);
      if (mounted.current && sequence === request.current) setStatus(next);
    } catch {
      if (mounted.current && sequence === request.current) {
        setStatus(null);
        setError(previous => previous || "Could not verify Facebook connection status. Please retry.");
      }
    } finally {
      if (mounted.current && sequence === request.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => { mounted.current = false; request.current += 1; };
  }, [refresh]);

  const connect = async () => {
    if (!canConnect || !status?.configured || busy) return;
    const selectedPage = status.accountId || pageId.trim();
    if (selectedPage && !/^[1-9][0-9]{0,29}$/.test(selectedPage)) {
      setError("Enter a valid numeric Facebook Page ID.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post("/api/channels/facebook/connect", { returnTo: "settings", ...(selectedPage ? { pageId: selectedPage } : {}) });
      const url = facebookAuthorizationUrl(data?.authorizationUrl);
      if (mounted.current) onAuthorize(url);
    } catch {
      if (mounted.current) setError("Could not start Facebook authorization. Please retry or reconnect your Page.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const perform = async (action: "validate" | "disconnect") => {
    if (busy || (action === "validate" && !canConnect)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setConfirmDisconnect(false);
    try {
      const { data } = await api.post("/api/channels/facebook/" + action, undefined, { timeout: 70000 });
      const next = readStatus({ ...data, configured: status?.configured ?? false });
      if (action === "validate" ? !next.connected : next.connected ||
          (next.reserved && next.webhookState !== "DISCONNECTED")) throw new Error("Action not confirmed");
      if (mounted.current) setNotice(action === "validate" ? "Facebook connection verified." : "Facebook disconnected.");
    } catch {
      if (mounted.current) setError(action === "validate"
        ? "Facebook could not be verified. Reconnect the same Page."
        : "Facebook disconnect could not be confirmed. Refresh the status and retry.");
    } finally {
      if (mounted.current) await refresh(true);
    }
  };

  const connected = status?.connected === true;
  const canDisconnect = status?.reserved && status.webhookState !== "DISCONNECTED";

  return (
    <section aria-label="Facebook integration" className="channel-card" style={{
      display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "14px 16px", borderRadius: 14,
      border: connected ? "1.5px solid #bbf7d0" : "1.5px solid #f1f5f9", background: connected ? "#f0fdf4" : "#fff",
    }}>
      <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,#2563eb,#1d4ed8)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Facebook size={20} color="#fff" aria-hidden="true" />
      </div>
      <div style={{ flex: 1, minWidth: 140 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 14, color: "#0f172a" }}>Facebook</strong>
          {connected && <span style={{ display: "flex", alignItems: "center", gap: 4, color: "#16a34a", fontSize: 11, fontWeight: 700 }}><CheckCircle2 size={10} /> Connected</span>}
        </div>
        <p style={{ fontSize: 12, color: "#64748b", margin: "2px 0 0" }}>
          {status?.pageName ? status.pageName : "Connect your Facebook Page for Messenger chats"}
        </p>
        {!canConnect && <span style={{ color: "#7c3aed", fontSize: 10, fontWeight: 700 }}>Requires Pro or Business</span>}
        {canConnect && status && !status.configured && <p style={{ fontSize: 12, color: "#64748b", margin: "4px 0 0" }}>Included in your plan. Facebook setup is pending.</p>}
        {status?.needsAttention && <p style={{ fontSize: 12, color: "#a16207", margin: "4px 0 0" }}>Connection needs attention. Reconnect the same Page or retry disconnect.</p>}
        {busy && <span role="status" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "#64748b" }}><Loader2 size={12} /> Checking Facebook…</span>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {!canConnect && <button type="button" style={button} onClick={onUpgrade} aria-label="Upgrade to Pro to connect Facebook">Upgrade · Pro</button>}
        {!status && !busy && <button type="button" style={button} onClick={() => void refresh()}>Retry status</button>}
        {canConnect && status && (
          <>
            {connected && status.configured && <button type="button" style={button} disabled={busy} onClick={() => void perform("validate")}>Revalidate</button>}
            <button type="button" style={status.configured ? primary : button} disabled={busy || !status.configured} onClick={() => void connect()}>
              {status.configured ? (status.reserved ? "Reconnect Facebook" : "Connect Facebook") : "Setup pending"}
            </button>
          </>
        )}
        {canDisconnect && !confirmDisconnect && <button type="button" style={danger} disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect</button>}
        {canDisconnect && confirmDisconnect && (
          <>
            <button type="button" style={danger} disabled={busy} onClick={() => void perform("disconnect")}>Confirm disconnect</button>
            <button type="button" style={button} disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</button>
          </>
        )}
      </div>
      {canConnect && status?.configured && !status.accountId && (
        <details style={{ width: "100%", fontSize: 12, color: "#475569" }}>
          <summary style={{ cursor: "pointer" }}>Connecting one of several Pages?</summary>
          <label style={{ display: "block", marginTop: 8 }}>
            Facebook Page ID (optional)
            <input value={pageId} onChange={e => setPageId(e.target.value)} disabled={busy}
              inputMode="numeric" autoComplete="off" maxLength={30}
              style={{ display: "block", width: "100%", maxWidth: 320, boxSizing: "border-box", padding: 8, marginTop: 4, border: "1px solid #cbd5e1", borderRadius: 8 }} />
          </label>
          <p style={{ margin: "4px 0 0" }}>Leave blank if you authorize only one Page.</p>
        </details>
      )}
      {error && <div role="alert" style={{ width: "100%", display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: "#b91c1c" }}><AlertCircle size={14} />{error}</div>}
      {notice && <div role="status" style={{ width: "100%", fontSize: 12, color: "#15803d" }}>{notice}</div>}
    </section>
  );
};
