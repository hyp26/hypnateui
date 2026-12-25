import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TelegramChannelCard } from './TelegramChannelCard';
import api from '../../lib/api';

jest.mock('../../lib/api', () => ({
  __esModule: true, default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('../../stores/useIntegrationStore', () => ({
  useIntegrationStore: (selector: any) => selector({
    connectWhatsApp: jest.fn(), connectChannel: jest.fn(),
  }),
}));
jest.mock('../ui/Modal', () => ({
  Modal: ({ children, isOpen, title }: any) => isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}));
jest.mock('../ui/Button', () => ({
  Button: ({ children, isLoading, ...props }: any) => <button {...props} disabled={isLoading}>{children}</button>,
}));

const disconnected = { connected: false, connectionStatus: 'NOT_CONNECTED', botName: null, botUsername: null, updatedAt: null, hasReservation: false };
const active = { ...disconnected, connected: true, connectionStatus: 'ACTIVE', botUsername: 'shop_test_bot', hasReservation: true };
const removed = { ...disconnected, connectionStatus: 'DISCONNECTED', hasReservation: true };
const retryable = { ...disconnected, connectionStatus: 'RECONNECT_REQUIRED', hasReservation: true };

describe('Telegram settings channel lifecycle', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (api.get as jest.Mock).mockResolvedValue({ data: disconnected });
  });

  it('opens the real token modal and waits for backend status before showing connected', async () => {
    render(<TelegramChannelCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Telegram' }));
    expect(screen.getByRole('dialog', { name: 'Connect Telegram Bot' })).toBeInTheDocument();
    expect(screen.queryByText('Connected', { exact: true })).not.toBeInTheDocument();
    const input = screen.getByLabelText(/bot token/i);
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.change(input, { target: { value: '123456:fake_test_token' } });
    (api.post as jest.Mock).mockResolvedValue({ data: { success: true } });
    (api.get as jest.Mock).mockResolvedValue({ data: active });
    fireEvent.click(screen.getByRole('button', { name: /connect bot/i }));
    expect(await screen.findByText('@shop_test_bot')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/api/channels/telegram', { botToken: '123456:fake_test_token' }, { timeout: 45000 });
    expect(api.get).toHaveBeenCalledWith('/api/channels/telegram/status');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('restores an active connection from backend state after a fresh mount and disconnects through the API', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: active });
    render(<TelegramChannelCard />);
    expect(await screen.findByText('@shop_test_bot')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(api.post).not.toHaveBeenCalled();
    (api.post as jest.Mock).mockResolvedValue({ data: removed });
    (api.get as jest.Mock).mockResolvedValue({ data: removed });
    fireEvent.click(screen.getByRole('button', { name: /confirm disconnect/i }));
    await waitFor(() => expect(screen.queryByText('Connected', { exact: true })).not.toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith('/api/channels/telegram/disconnect', undefined, { timeout: 45000 });
    expect(screen.getByRole('button', { name: 'Reconnect Telegram' })).toBeEnabled();
  });

  it('does not claim disconnection succeeded when provider cleanup fails', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: active });
    render(<TelegramChannelCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    (api.post as jest.Mock).mockRejectedValue(new Error('temporary failure'));
    (api.get as jest.Mock).mockResolvedValue({ data: retryable });
    fireEvent.click(screen.getByRole('button', { name: /confirm disconnect/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be confirmed/i);
    expect(await screen.findByText(/connection needs attention/i)).toBeInTheDocument();
    expect(screen.queryByText('Telegram disconnected.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeEnabled();
  });

  it('releases an unused disabled reservation only after explicit confirmation', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { ...retryable, reservationId: 42 } });
    render(<TelegramChannelCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Release unused bot' }));
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByText(/Telegram may still retain the old webhook/i)).toBeInTheDocument();
    (api.post as jest.Mock).mockResolvedValue({ data: { ...disconnected, released: true, remoteCleanupConfirmed: false } });
    (api.get as jest.Mock).mockResolvedValue({ data: disconnected });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm release' }));
    expect(await screen.findByRole('button', { name: 'Connect Telegram' })).toBeEnabled();
    expect(api.post).toHaveBeenCalledWith('/api/channels/telegram/release-unused', { reservationId: 42, confirm: true }, { timeout: 45000 });
    expect(screen.getByText(/Unused bot released locally/i)).toBeInTheDocument();
  });

  it('preserves a reservation and explains when history prevents release', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { ...retryable, reservationId: 42 } });
    render(<TelegramChannelCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Release unused bot' }));
    (api.post as jest.Mock).mockRejectedValue({ response: { status: 409, data: { code: 'TELEGRAM_HISTORY_EXISTS' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm release' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/existing Telegram history/i);
    expect(await screen.findByRole('button', { name: 'Reconnect Telegram' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Connect Telegram' })).not.toBeInTheDocument();
  });

  it('revalidates through the backend and refreshes the status', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: active });
    render(<TelegramChannelCard />);
    (api.post as jest.Mock).mockResolvedValue({ data: { ...active, valid: true } });
    fireEvent.click(await screen.findByRole('button', { name: 'Revalidate' }));
    expect(await screen.findByText('Telegram connection verified.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/api/channels/telegram/validate', undefined, { timeout: 45000 });
  });

  it('shows unknown status rather than a fake connected/disconnected state on a failed fetch', async () => {
    (api.get as jest.Mock).mockRejectedValue(new Error('offline'));
    render(<TelegramChannelCard />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not check/i);
    expect(screen.queryByRole('button', { name: 'Connect Telegram' })).not.toBeInTheDocument();
    expect(screen.queryByText('Connected', { exact: true })).not.toBeInTheDocument();
    (api.get as jest.Mock).mockResolvedValue({ data: disconnected });
    fireEvent.click(screen.getByRole('button', { name: /retry status/i }));
    expect(await screen.findByRole('button', { name: 'Connect Telegram' })).toBeInTheDocument();
  });
});
