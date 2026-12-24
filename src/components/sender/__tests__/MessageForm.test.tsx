import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { messagesApi, messageLinksApi } from '../../../services/api';
import { showToast } from '../../common/ErrorToast';
import MessageForm from '../MessageForm';

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../../../services/api', () => ({
  messagesApi: { createWithFormData: jest.fn() },
  messageLinksApi: { create: jest.fn(), list: jest.fn() },
}));
jest.mock('../../common/ErrorToast', () => ({ showToast: jest.fn() }));
jest.mock('../MediaUploader', () => () => null);
jest.mock('../PasscodeCreator', () => () => null);

const links = (count: number) => ({
  data: { links: Array.from({ length: count }, (_, i) => ({ id: 'link-' + i, onetime: true })) },
});

beforeEach(() => { jest.resetAllMocks(); });

async function fillAndSubmit() {
  render(<MessageForm />);
  fireEvent.change(screen.getByLabelText('Your Surprise Message'), { target: { value: 'Surprise' } });
  fireEvent.click(screen.getByLabelText('Create a one-time link'));
  fireEvent.change(screen.getByLabelText(/number of one-time links/i), { target: { value: '3' } });
  const submit = screen.getByRole('button', { name: 'Create Message' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
}

async function submitThreeLinks() {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: { id: 'message', shareableLink: 'https://example.com/view/message' },
  });
  (messageLinksApi.create as jest.Mock)
    .mockResolvedValueOnce({ data: {} })
    .mockRejectedValueOnce(new Error('network error'))
    .mockResolvedValue({ data: {} });
  await fillAndSubmit();
  await screen.findByText('2 of 3 one-time links created.');
}

it('keeps the draft and skips one-time links when message creation is explicitly rejected', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({ data: { success: false } });
  await fillAndSubmit();
  await waitFor(() => expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' })));
  expect(screen.getByLabelText('Your Surprise Message')).toHaveValue('Surprise');
  expect(messageLinksApi.create).not.toHaveBeenCalled();
  expect(messageLinksApi.list).not.toHaveBeenCalled();
});

it('counts distinct one-time links and ignores duplicate and reusable rows', async () => {
  const partial = links(2);
  partial.data.links.push({ id: 'link-0', onetime: true }, { id: 'public', onetime: false });
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(partial).mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(4);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it.each([
  { reason: 'failed response', data: { ...links(2).data, success: false } },
  { reason: 'missing link ID', data: { links: [{ onetime: true }, { onetime: true, id: 'link-1' }] } },
])('requires a refresh before retrying an unreliable list ($reason)', async ({ data }) => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2))
    .mockResolvedValueOnce({ data })
    .mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  fireEvent.click(screen.getByText('Retry missing links'));
  const refresh = await screen.findByText('Refresh links');
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(refresh);
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('reports a partial batch and retries only its missing link on the same message', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
  expect(showToast).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  expect(screen.queryByText('Retry missing links')).not.toBeInTheDocument();
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
  expect(messageLinksApi.create).toHaveBeenCalledTimes(4);
  const calls = (messageLinksApi.create as jest.Mock).mock.calls;
  expect(calls[3]).toEqual(['message', true, calls[1][2]]);
  expect(calls[1][2]).toEqual(expect.any(String));
});

it('deduplicates the original POST even if it commits after the retry refresh', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: { id: 'message', shareableLink: 'https://example.com/view/message' },
  });
  const stored = new Set<string>();
  let completeOriginal!: () => void;
  const create = messageLinksApi.create as jest.Mock;
  create.mockImplementation(async (_id, _onetime, key = 'unkeyed-' + create.mock.calls.length) => {
    if (create.mock.calls.length === 2) {
      completeOriginal = () => stored.add(key);
      throw new Error('timeout');
    }
    stored.add(key);
    return { data: { id: key } };
  });
  (messageLinksApi.list as jest.Mock).mockImplementation(async () => ({
    data: { links: Array.from(stored, id => ({ id, onetime: true })) },
  }));
  await fillAndSubmit();
  fireEvent.click(await screen.findByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.list).toHaveBeenCalledTimes(3);
  completeOriginal();
  expect(stored.size).toBe(3);
  expect(create.mock.calls[3][2]).toBe(create.mock.calls[1][2]);
});

it('reports all distinct links if the list contains more than the requested count', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: { id: 'message', shareableLink: 'https://example.com/view/message' },
  });
  (messageLinksApi.create as jest.Mock).mockResolvedValue({ data: {} });
  (messageLinksApi.list as jest.Mock).mockResolvedValue(links(4));
  await fillAndSubmit();
  expect(await screen.findByRole('alert')).toHaveTextContent('4 one-time links');
  expect(screen.getAllByRole('listitem')).toHaveLength(4);
  expect(screen.queryByText('Retry missing links')).not.toBeInTheDocument();
});

it('lets the sender copy the primary URL while optional links are still loading', async () => {
  const shareableLink = 'https://example.com/view/message';
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({ data: { id: 'message', shareableLink } });
  (messageLinksApi.create as jest.Mock).mockResolvedValue({ data: {} });
  let finish!: () => void;
  (messageLinksApi.list as jest.Mock).mockReturnValue(new Promise(resolve => {
    finish = () => resolve(links(3));
  }));
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  await fillAndSubmit();
  await waitFor(() => expect(messageLinksApi.list).toHaveBeenCalled());
  expect(screen.getByLabelText('Shareable Link')).toHaveValue(shareableLink);
  expect(screen.getByRole('status')).toHaveTextContent('Checking links');
  expect(screen.getByRole('button', { name: /checking links/i })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Copy Link' }));
  expect(writeText).toHaveBeenCalledWith(shareableLink);
  await act(async () => finish());
  await screen.findByText('3 of 3 one-time links created.');
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('checks for a lost acknowledgement and avoids a duplicate when the list was unavailable', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  fireEvent.click(screen.getByText('Refresh links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
});

it('does not retry a POST if the missing link has appeared on the server', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});
