import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import api, { messageLinksApi, messagesApi } from '../../../services/api';
import Dashboard from '../../../pages/Dashboard';
import LinkActions from '../LinkActions';
import ReactionContent from '../ReactionContent';
import type { Reaction } from '../../../types/reaction';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  messagesApi: { delete: jest.fn() },
  messageLinksApi: { list: jest.fn(), create: jest.fn() },
}));
jest.mock('../../../utils/mediaHelpers', () => ({
  getTransformedCloudinaryUrl: (url: string) => url,
}));
jest.mock('../../constants/apiRoutes', () => ({ MESSAGE_ROUTES: { GET_ALL: '/messages' } }));
jest.mock('../../../layouts/DashboardLayout', () => ({ children }: { children: ReactNode }) => children);
jest.mock('../../common/Modal', () =>
  ({ isOpen, children, footer }: { isOpen: boolean; children: ReactNode; footer: ReactNode }) =>
    isOpen ? <div role="dialog">{children}{footer}</div> : null
);

function dashboard() {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Dashboard /></MemoryRouter>);
}

describe('Dashboard', () => {
  it('distinguishes a failed load from an empty account and offers retry', async () => {
    const user = userEvent.setup();
    (api.get as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
      data: { messages: [], stats: { totalMessages: 0 } },
    });
    dashboard();
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t load');
    expect(screen.queryByText('No messages yet')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Create a message' })).toHaveAttribute('href', '/create');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('uses aggregate stats and does not reload or delete on cancel', async () => {
    const user = userEvent.setup();
    (api.get as jest.Mock).mockResolvedValueOnce({
      data: {
        messages: [{ id: 'abc', content: 'Hello', createdAt: '2026-01-01', reactions: [] }],
        stats: { totalMessages: 21, totalReactions: 3, reactionRate: '44.7%', viewRate: '60%' },
      },
    });
    dashboard();
    expect(await screen.findByText('45%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hello/ })).toHaveAttribute('href', '/message/abc');
    await user.click(screen.getByRole('button', { name: /Delete message/ }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(messagesApi.delete).not.toHaveBeenCalled();
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('keeps the passcode out of native sharing and toggles the QR code inline', async () => {
    const user = userEvent.setup();
    const share = jest.fn().mockResolvedValue(undefined);
    const url = 'https://example.com/view/message';
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    try {
      render(<LinkActions url={url} passcode="PRIVATE" />);
      await user.click(screen.getByRole('button', { name: 'Share' }));
      expect(share).toHaveBeenCalledWith(expect.objectContaining({ url }));
      expect(share.mock.calls[0][0].text).not.toContain('PRIVATE');
      expect(share.mock.calls[0][0].text).toMatch(/first take.*automatically/i);
      await user.click(screen.getByRole('button', { name: 'QR code' }));
      expect(screen.getByRole('button', { name: 'Hide QR' })).toHaveAttribute('aria-expanded', 'true');
    } finally {
      Reflect.deleteProperty(navigator, 'share');
    }
  });
});

describe('Delivery and sharing', () => {
  const stats = { totalMessages: 1, totalReactions: 0, reactionRate: '0%', viewRate: '0%' };
  const message = { id: 'abc', content: 'Hello', createdAt: '2026-01-01' };
  const reaction: Reaction = {
    id: 'first',
    messageId: 'abc',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    duration: 15,
  };

  it('shows only confirmed opens and reflects multiple delivery states after a refresh', async () => {
    const user = userEvent.setup();
    const reactions = [
      { id: 'legacy' },
      { id: 'init', deliveryStatus: 'opened' },
      { id: 'processing', deliveryStatus: 'processing' },
      { id: 'watch', deliveryStatus: 'ready' },
      { id: 'reply', deliveryStatus: 'received' },
    ];
    (api.get as jest.Mock)
      .mockResolvedValueOnce({ data: { messages: [{ ...message, reactions: [] }], stats } })
      .mockResolvedValueOnce({ data: { messages: [{ ...message, reactions }], stats } });

    dashboard();
    expect(await screen.findByText('Awaiting a reaction')).toBeInTheDocument();
    expect(screen.queryByText('Opened')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Opened')).toHaveTextContent(/Opened\s*\(2\)/);
    expect(screen.getByText('Processing')).toBeInTheDocument();
    expect(screen.getByText('Ready to watch')).toBeInTheDocument();
    expect(screen.getByText('Reply received')).toBeInTheDocument();
  });

  it('does not offer reusable links or let senders share a used one-time link', async () => {
    const user = userEvent.setup();
    (api.get as jest.Mock).mockResolvedValueOnce({
      data: { messages: [{ ...message, singleUseOnly: true, shareablelink: null }], stats },
    });
    (messageLinksApi.list as jest.Mock).mockResolvedValue({
      data: {
        singleUseOnly: true,
        links: [
          { id: 'used', onetime: true, viewed: true },
          { id: 'live', onetime: true, viewed: false },
        ],
      },
    });
    dashboard();
    await screen.findByText('One-time only');
    expect(screen.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage links' }));
    expect(await screen.findByRole('button', { name: 'Create one-time link' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /reusable/i })).not.toBeInTheDocument();
    expect(screen.getByText('One-time link 1 · Used')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Copy link' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'QR code' })).toHaveLength(1);
  });

  it('does not present an empty or moderated recording as playable', () => {
    const { container, rerender } = render(<ReactionContent reaction={reaction} />);
    const status = screen.getByRole('status', { name: 'Reaction delivery' });
    expect(status).toHaveTextContent('Opened');
    expect(container.querySelector('video')).toBeNull();

    const upload = { ...reaction, videoUrl: 'first.mp4', downloadUrl: 'download.mp4' };
    rerender(<ReactionContent reaction={{ ...upload, moderationStatus: 'pending' }} />);
    expect(status).toHaveTextContent('Processing');
    expect(container.querySelector('video')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Download reaction' })).not.toBeInTheDocument();

    rerender(<ReactionContent reaction={{ ...upload, deliveryStatus: 'unavailable' }} />);
    expect(status).toHaveTextContent('Video unavailable');
    expect(container.querySelector('video')).toBeNull();

    rerender(<ReactionContent reaction={{ ...upload, deliveryStatus: 'ready' }} />);
    expect(status).toHaveTextContent('Ready to watch');
    expect(container.querySelector('video')).toHaveAttribute('src', 'first.mp4');
    expect(screen.getByRole('link', { name: 'Download reaction' })).toBeInTheDocument();
  });

  it('keeps legacy media replies playable even without a reaction video', () => {
    const replies = [
      { id: 'a', text: '', createdAt: '2026-01-01', mediaType: 'audio/webm', mediaUrl: 'a.webm' },
      { id: 'b', text: '', createdAt: '2026-01-01', mediaType: 'video', mediaUrl: 'b.webm' },
    ];
    const { container } = render(<ReactionContent reaction={{ ...reaction, replies }} />);
    expect(screen.getByRole('status', { name: 'Reaction delivery' })).toHaveTextContent('Reply received');
    expect(screen.getByLabelText('Audio reply')).toHaveAttribute('src', 'a.webm');
    expect(container.querySelector('video')).toHaveAttribute('src', 'b.webm');
  });
});
