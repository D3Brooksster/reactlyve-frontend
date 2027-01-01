import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { messageLinksApi, messagesApi, reactionsApi } from '../../../services/api';
import Dashboard from '../../../pages/Dashboard';
import Message from '../../../pages/Message';
import Reaction from '../../../pages/Reaction';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  messagesApi: { getById: jest.fn(), updateMessageDetails: jest.fn() },
  reactionsApi: { getById: jest.fn() },
  messageLinksApi: { list: jest.fn(), create: jest.fn(), delete: jest.fn() },
}));
jest.mock('react-hot-toast', () => ({ success: jest.fn(), error: jest.fn() }));
jest.mock('../../../utils/mediaHelpers', () => ({
  getTransformedCloudinaryUrl: (url: string) => url,
}));
jest.mock('../../constants/apiRoutes', () => ({ MESSAGE_ROUTES: { GET_ALL: '/messages' } }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'sam' } }) }));
jest.mock('../../../layouts/DashboardLayout', () => ({ children }: { children: ReactNode }) => children);
jest.mock('../../common/Modal', () =>
  ({ isOpen, children, footer, onClose }: {
    isOpen: boolean; children: ReactNode; footer?: ReactNode; onClose: () => void;
  }) => isOpen ? <div role="dialog"><button onClick={onClose}>Close</button>{children}{footer}</div> : null
);

const message = {
  id: 'a',
  content: 'Happy birthday',
  createdAt: '2026-01-01',
  shareablelink: 'https://example.org/m/token',
  videoUrl: 'test.mp4',
  reactions: [],
};
const links = { links: [{ id: 'token', onetime: false }], stats: { liveOneTime: 0, expiredOneTime: 0 } };

function page(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/message/b">Next message</Link>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/message/:id" element={<Message />} />
        <Route path="/reaction/:reactionId" element={<Reaction />} />
      </Routes>
    </MemoryRouter>
  );
}

it('retains dashboard rows on refresh but never shows page one under page two', async () => {
  const data = { messages: [message], stats: { totalMessages: 21, totalReactions: 0 } };
  (api.get as jest.Mock)
    .mockResolvedValueOnce({ data })
    .mockRejectedValueOnce(new Error('offline'))
    .mockReturnValueOnce(new Promise(() => {}));
  page('/dashboard');
  const row = await screen.findByText(message.content);
  fireEvent.click(screen.getByText('Refresh'));
  expect(row).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('refresh');
  expect(row).toBeInTheDocument();
  fireEvent.click(screen.getByText('Next'));
  expect(row).not.toBeInTheDocument();
  expect(screen.getByText('Loading messages')).toBeVisible();
});

it.each(['/message/a', '/reaction/a'])('keeps the player mounted during a refresh of %s', async path => {
  const get = (path.includes('reaction') ? reactionsApi.getById : messagesApi.getById) as jest.Mock;
  const data = { ...message, deliveryStatus: 'ready', replies: [] };
  let finish!: () => void;
  get.mockResolvedValueOnce({ data })
    .mockReturnValueOnce(new Promise(resolve => { finish = () => resolve({ data }); }))
    .mockRejectedValueOnce({ response: { status: 403 } });
  (messageLinksApi.list as jest.Mock).mockResolvedValue({ data: links });
  const { container } = page(path);
  const refresh = await screen.findByText('Refresh');
  const video = container.querySelector('video');
  fireEvent.click(refresh);
  expect(video).toBeInTheDocument();
  expect(refresh).toHaveAttribute('aria-busy', 'true');
  await act(async () => finish());
  expect(container.querySelector('video')).toBe(video);
  fireEvent.click(refresh);
  await screen.findByRole('alert');
  expect(video).not.toBeInTheDocument();
});

it('reports a failed passcode update without logging the request', async () => {
  const passcode = 'private-test-passcode';
  (messagesApi.getById as jest.Mock).mockResolvedValueOnce({ data: message });
  (messageLinksApi.list as jest.Mock).mockResolvedValueOnce({ data: links });
  (messagesApi.updateMessageDetails as jest.Mock).mockRejectedValueOnce({
    config: { data: JSON.stringify({ passcode }) },
  });
  page('/message/a');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit passcode' }));
  const input = screen.getByRole('textbox', { name: 'Passcode' });
  fireEvent.change(input, { target: { value: passcode } });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await act(async () => { fireEvent.click(screen.getByText('Save passcode')); });
    expect(messagesApi.updateMessageDetails).toHaveBeenCalledWith('a', { passcode });
    expect(toast.error).toHaveBeenCalledWith('Failed to update passcode');
    expect(input).toBeEnabled();
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

it('shares the pending list, updates stats after a write and resets on navigation', async () => {
  let finish!: () => void;
  (messagesApi.getById as jest.Mock).mockResolvedValueOnce({ data: message })
    .mockReturnValueOnce(new Promise(() => {}));
  (messageLinksApi.list as jest.Mock)
    .mockReturnValueOnce(new Promise(resolve => { finish = () => resolve({ data: links }); }))
    .mockResolvedValueOnce({ data: { ...links, stats: { liveOneTime: 1, expiredOneTime: 0 } } })
    .mockResolvedValueOnce({ data: { links: [] } });
  (messageLinksApi.create as jest.Mock).mockResolvedValueOnce({});
  page('/message/a');
  fireEvent.click(await screen.findByText('Manage links'));
  expect(messageLinksApi.list).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  fireEvent.click(screen.getByText('Create one-time link'));
  await screen.findByText('1 active · 0 used');
  fireEvent.click(screen.getByText('Close'));
  expect(messageLinksApi.list).toHaveBeenCalledTimes(2);
  expect(messagesApi.getById).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Next message'));
  expect(await screen.findByText('Loading message')).toBeInTheDocument();
  expect(screen.queryByText(message.content)).not.toBeInTheDocument();
  expect(screen.queryByText('1 active · 0 used')).not.toBeInTheDocument();
});

it.each(['/dashboard', '/message/a'])('hides a deleted primary URL immediately on %s', async path => {
  (api.get as jest.Mock).mockResolvedValueOnce({ data: { messages: [message], stats: { totalMessages: 1 } } });
  (messagesApi.getById as jest.Mock).mockResolvedValueOnce({ data: message });
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce({ data: links })
    .mockResolvedValueOnce({ data: { links: [] } });
  (messageLinksApi.delete as jest.Mock).mockResolvedValueOnce({});
  page(path);
  await screen.findByText('Copy link');
  fireEvent.click(screen.getByText('Manage links'));
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.click(await dialog.findByLabelText('Delete link 1'));
  fireEvent.click(dialog.getByText('Delete link'));
  await dialog.findByText(/No links yet/);
  fireEvent.click(dialog.getByText('Close'));
  expect(screen.queryByText('Copy link')).not.toBeInTheDocument();
  expect(messageLinksApi.list).toHaveBeenCalledTimes(2);
});
