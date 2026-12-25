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
  reservationId?: number | null;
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
  const [confirmRelease, setConfirmRelease] = useState(false);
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

  const perform = async (action: 'validate' | 'disconnect' | 'release-unused') => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setConfirmDisconnect(false);
    setConfirmRelease(false);
    try {
      const payload = action === 'release-unused' ? { reservationId: status?.reservationId, confirm: true } : undefined;
      const response = await api.post(`/api/channels/telegram/${action}`, payload, { timeout: 45000 });
      if (!mounted.current) return;
      const next = readStatus(response.data);
      if (action === 'validate' && response.data.valid !== true) throw new Error('Not validated');
      if (action === 'disconnect' && next.connected) throw new Error('Not disconnected');
      if (action === 'release-unused' && (response.data.released !== true || next.hasReservation)) throw new Error('Not released');
      setNotice(action === 'validate' ? 'Telegram connection verified.'
        : action === 'release-unused' ? 'Unused bot released locally. You can connect a new bot. The old remote webhook was not verified.'
        : 'Telegram disconnected.');
    } catch (err: any) {
      if (!mounted.current) return;
      setError(action === 'validate'
        ? (err?.response?.status === 409 ? 'Telegram needs to be reconnected. Check your bot token.' : 'Telegram could not be verified. Please retry.')
        : action === 'release-unused'
          ? (err?.response?.data?.code === 'TELEGRAM_HISTORY_EXISTS'
            ? 'This bot has existing Telegram history. Contact support to preserve it before replacing the bot.'
            : 'Could not release the unused bot. Refresh status and retry.')
          : 'Disconnect could not be confirmed. If the old token is unavailable, you can release an unused, disabled bot.');
    } finally {
      if (mounted.current) await refresh(true);
    }
  };

  const connected = status?.connected === true;
  const needsReconnect = status?.connectionStatus === 'RECONNECT_REQUIRED';
  const canDisconnect = connected || needsReconnect;
  const canRelease = !connected && status?.hasReservation === true && Number.isSafeInteger(status.reservationId) && (status.reservationId ?? 0) > 0;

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
          <button type="button" style={primary} disabled={busy} onClick={() => { setModalOpen(true); setNotice(null); setConfirmDisconnect(false); setConfirmRelease(false); }}>
            {connected || needsReconnect || status.hasReservation ? 'Reconnect Telegram' : 'Connect Telegram'}
          </button>
          {canDisconnect && !confirmDisconnect && <button type="button" style={danger} disabled={busy} onClick={() => { setConfirmDisconnect(true); setConfirmRelease(false); }}>Disconnect</button>}
          {canDisconnect && confirmDisconnect && <>
            <button type="button" style={danger} disabled={busy} onClick={() => void perform('disconnect')}>Confirm disconnect</button>
            <button type="button" style={buttonStyle} disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</button>
          </>}
          {canRelease && !confirmRelease && <button type="button" style={danger} disabled={busy}
            onClick={() => { setConfirmRelease(true); setConfirmDisconnect(false); }}>Release unused bot</button>}
        </>}
      </div>
      {canRelease && confirmRelease && <div style={{ width: '100%', padding: 12, background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10 }}>
        <strong style={{ color: '#9a3412', fontSize: 13 }}>Release the old bot locally?</strong>
        <p style={{ fontSize: 12, color: '#92400e', margin: '5px 0 10px' }}>
          Only use this if the old bot is unavailable and was never used for Telegram messages. Hypnate will remove its unused reservation and reject its webhook requests. Telegram may still retain the old webhook. Existing conversations and webhook history will never be deleted.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={danger} disabled={busy} onClick={() => void perform('release-unused')}>Confirm release</button>
          <button type="button" style={buttonStyle} disabled={busy} onClick={() => setConfirmRelease(false)}>Cancel</button>
        </div>
      </div>}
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
