import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Send } from 'lucide-react';
import api from '../../lib/api';
import { ConnectModal } from './ConnectModal';

export interface TelegramStatus {
  connected: boolean;
  connectionStatus: 'ACTIVE' | 'NOT_CONNECTED' | 'RECONNECT_REQUIRED' | 'DISCONNECTED';
  botName: string | null;
  botUsername: string | null;
  updatedAt: string | null;
  hasReservation: boolean;
}

const readStatus = (data: unknown): TelegramStatus => {
  const value = data as TelegramStatus | null;
  if (!value || typeof value.connected !== 'boolean' ||
      !['ACTIVE', 'NOT_CONNECTED', 'RECONNECT_REQUIRED', 'DISCONNECTED'].includes(value.connectionStatus) ||
      value.connected !== (value.connectionStatus === 'ACTIVE') ||
      typeof value.hasReservation !== 'boolean') {
    throw new Error('Invalid Telegram status response');
  }
  return value;
};

const buttonStyle: React.CSSProperties = {
  padding: '7px 14px', borderRadius: 8, border: '1px solid #cbd5e1',
  background: '#f8fafc', color: '#475569', fontSize: 12,
  fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
};
const primary: React.CSSProperties = {
  ...buttonStyle, border: 'none', background: 'linear-gradient(135deg,#0d9488,#0f766e)', color: '#fff',
};
const danger: React.CSSProperties = {
  ...buttonStyle, borderColor: '#fecaca', background: '#fef2f2', color: '#dc2626',
};

/* Mounted and keyed by authenticated seller in Settings. No persisted
 * integration-store data can determine the connected state. */
export const TelegramChannelCard: React.FC = () => {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const mounted = useRef(false);
  const request = useRef(0);

  const refresh = useCallback(async (keepError = false) => {
    const sequence = ++request.current;
    setBusy(true);
    if (!keepError) setError(null);
    try {
      const response = await api.get('/api/channels/telegram/status');
      const next = readStatus(response.data);
      if (mounted.current && sequence === request.current) setStatus(next);
    } catch {
      if (mounted.current && sequence === request.current) {
        setStatus(null);
        setError(previous => previous || 'Could not check Telegram connection. Please retry.');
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

  const perform = async (action: 'validate' | 'disconnect') => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setConfirmDisconnect(false);
    try {
      const response = await api.post(`/api/channels/telegram/${action}`, undefined, { timeout: 45000 });
      if (!mounted.current) return;
      const next = readStatus(response.data);
      if (action === 'validate' && response.data.valid !== true) throw new Error('Not validated');
      if (action === 'disconnect' && next.connected) throw new Error('Not disconnected');
      setNotice(action === 'validate' ? 'Telegram connection verified.' : 'Telegram disconnected.');
    } catch (err: any) {
      if (!mounted.current) return;
      setError(action === 'validate'
        ? (err?.response?.status === 409 ? 'Telegram needs to be reconnected. Check your bot token.' : 'Telegram could not be verified. Please retry.')
        : 'Disconnect could not be confirmed. Refresh the status and retry if needed.');
    } finally {
      if (mounted.current) await refresh(true);
    }
  };

  const connected = status?.connected === true;
  const needsReconnect = status?.connectionStatus === 'RECONNECT_REQUIRED';
  const canDisconnect = connected || needsReconnect;

  return (
    <section aria-label="Telegram integration" className="channel-card" style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 14,
      border: `1.5px solid ${connected ? '#bbf7d0' : '#f1f5f9'}`,
      background: connected ? '#f0fdf4' : '#fff', flexWrap: 'wrap',
    }}>
      <div style={{ width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg,#0284c7,#0369a1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Send size={20} color="#fff" aria-hidden="true" />
      </div>
      <div style={{ flex: 1, minWidth: 140 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 14, color: '#0f172a' }}>Telegram</strong>
          {connected && <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#16a34a', fontSize: 11, fontWeight: 700 }}><CheckCircle2 size={10} /> Connected</span>}
        </div>
        <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>
          {connected && status?.botUsername ? `@${status.botUsername}` : connected && status?.botName ? status.botName : 'Connect your Telegram Bot for customer support'}
        </p>
        {needsReconnect && <p style={{ color: '#a16207', fontSize: 12, margin: '4px 0 0' }}>Connection needs attention. Reconnect the same bot or retry disconnect.</p>}
        {busy && <span role="status" style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 11, color: '#64748b' }}><Loader2 size={12} /> Checking Telegram...</span>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {!status && !busy && <button type="button" style={buttonStyle} onClick={() => void refresh()}>Retry status</button>}
        {status && <>
          {connected && <button type="button" style={buttonStyle} disabled={busy} onClick={() => void perform('validate')}>Revalidate</button>}
          <button type="button" style={primary} disabled={busy} onClick={() => { setModalOpen(true); setNotice(null); setConfirmDisconnect(false); }}>
            {connected || needsReconnect || status.hasReservation ? 'Reconnect Telegram' : 'Connect Telegram'}
          </button>
          {canDisconnect && !confirmDisconnect && <button type="button" style={danger} disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect</button>}
          {canDisconnect && confirmDisconnect && <>
            <button type="button" style={danger} disabled={busy} onClick={() => void perform('disconnect')}>Confirm disconnect</button>
            <button type="button" style={buttonStyle} disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</button>
          </>}
        </>}
      </div>
      {error && <div role="alert" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 6, color: '#b91c1c', fontSize: 12 }}><AlertCircle size={14} />{error}</div>}
      {notice && <div role="status" style={{ width: '100%', color: '#15803d', fontSize: 12 }}>{notice}</div>}
      {modalOpen && <ConnectModal
        isOpen
        platform="telegram"
        onClose={() => { setModalOpen(false); setNotice(null); void refresh(); }}
      />}
    </section>
  );
};
