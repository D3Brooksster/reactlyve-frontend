import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { messagesApi, messageLinksApi, profileApi } from '../../../services/api';
import { showToast } from '../../common/ErrorToast';
import MessageForm from '../MessageForm';

let mockSender: Record<string, unknown> | null = null;
const mockRefresh = jest.fn();
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockSender, refreshProfile: mockRefresh }),
}));
jest.mock('../../../services/api', () => ({
  messagesApi: { createWithFormData: jest.fn() },
  messageLinksApi: { create: jest.fn(), list: jest.fn() },
  profileApi: { getEmailPreferences: jest.fn(), setReactionEmail: jest.fn() },
}));
jest.mock('../../common/ErrorToast', () => ({ showToast: jest.fn() }));
jest.mock('../MediaUploader', () => () => null);

const links = (count: number) => ({
  data: { links: Array.from({ length: count }, (_, i) => ({ id: 'link-' + i, onetime: true })) },
});

beforeEach(() => {
  jest.resetAllMocks();
  mockSender = null;
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValue({ data: null });
});

async function fillAndSubmit(count = 3) {
  render(<MessageForm />);
  fireEvent.change(screen.getByLabelText('Your Surprise Message'), {
    target: { value: 'Surprise' },
  });
  fireEvent.click(screen.getByLabelText('One-time only'));
  // Flush form validation before checking the button, including on a cold jsdom render.
  await act(async () => {
    fireEvent.change(screen.getByLabelText(/number of one-time links/i), {
      target: { value: String(count) },
    });
  });
  const submit = screen.getByRole('button', { name: 'Create Message' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
}

async function submitThreeLinks() {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: {
      id: 'message',
      shareableLink: 'https://example.com/m/link-0',
      onetime: true,
      singleUseOnly: true,
    },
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
  await waitFor(() =>
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }))
  );
  expect(screen.getByLabelText('Your Surprise Message')).toHaveValue('Surprise');
  expect(messageLinksApi.create).not.toHaveBeenCalled();
  expect(messageLinksApi.list).not.toHaveBeenCalled();
});

it('counts distinct one-time links and ignores duplicate and reusable rows', async () => {
  const partial = links(2);
  partial.data.links.push({ id: 'link-0', onetime: true }, { id: 'public', onetime: false });
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(partial)
    .mockResolvedValueOnce(links(2))
    .mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it.each([
  { reason: 'failed response', data: { ...links(2).data, success: false } },
  { reason: 'stale link list', data: links(0).data },
  {
    reason: 'missing link ID',
    data: { links: [{ onetime: true }, { onetime: true, id: 'link-1' }] },
  },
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
  expect(messageLinksApi.create).toHaveBeenCalledTimes(2);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('reports a partial batch and retries only its missing link on the same message', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2))
    .mockResolvedValueOnce(links(2))
    .mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
  expect(showToast).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  expect(screen.queryByText('Retry missing links')).not.toBeInTheDocument();
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
  const calls = (messageLinksApi.create as jest.Mock).mock.calls;
  expect(calls[2]).toEqual(['message', true, calls[1][2]]);
  expect(calls[1][2]).toEqual(expect.any(String));
});

it('deduplicates the original POST even if it commits after the retry refresh', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: {
      id: 'message',
      shareableLink: 'https://example.com/m/link-0',
      onetime: true,
      singleUseOnly: true,
    },
  });
  const stored = new Set<string>(['link-0']);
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
  expect(create.mock.calls[2][2]).toBe(create.mock.calls[1][2]);
});

it('reports all distinct links if the list contains more than the requested count', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: {
      id: 'message',
      shareableLink: 'https://example.com/m/link-0',
      onetime: true,
      singleUseOnly: true,
    },
  });
  (messageLinksApi.create as jest.Mock).mockResolvedValue({ data: {} });
  (messageLinksApi.list as jest.Mock).mockResolvedValue(links(4));
  await fillAndSubmit();
  expect(await screen.findByRole('alert')).toHaveTextContent('4 one-time links');
  expect(screen.getAllByRole('listitem')).toHaveLength(4);
  expect(screen.queryByText('Retry missing links')).not.toBeInTheDocument();
});

it('limits concurrent writes, waits for the slowest and retries only the failed key', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: {
      id: 'message',
      shareableLink: '/m/link-0',
      onetime: true,
      singleUseOnly: true,
    },
  });
  const finish: ((success: boolean) => void)[] = [];
  const create = messageLinksApi.create as jest.Mock;
  create.mockImplementation(() =>
    new Promise(resolve => finish.push(success => resolve({ data: { success } })))
  );
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(5))
    .mockResolvedValueOnce(links(5))
    .mockResolvedValueOnce(links(6));

  await fillAndSubmit(6);
  await waitFor(() => expect(create).toHaveBeenCalledTimes(4));
  expect(mockRefresh).toHaveBeenNthCalledWith(1, { ifStale: true });
  expect(mockRefresh).toHaveBeenNthCalledWith(2);
  await act(async () => finish[2](false));
  expect(create).toHaveBeenCalledTimes(5);
  expect(new Set(create.mock.calls.map(call => call[2])).size).toBe(5);
  await act(async () => {
    finish[4](true);
    finish[3](true);
    finish[1](true);
  });
  expect(messageLinksApi.list).not.toHaveBeenCalled();
  await act(async () => finish[0](true));
  expect(messageLinksApi.list).toHaveBeenCalledTimes(1);

  fireEvent.click(await screen.findByText('Retry missing links'));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(6));
  expect(create.mock.calls[5]).toEqual(create.mock.calls[2]);
  await act(async () => finish[5](true));
  await screen.findByText('6 of 6 one-time links created.');
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('keeps the first one-time link available while the other two are loading', async () => {
  const shareableLink = 'https://example.com/m/link-0';
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: { id: 'message', shareableLink, onetime: true, singleUseOnly: true },
  });
  (messageLinksApi.create as jest.Mock).mockResolvedValue({ data: {} });
  let finish!: () => void;
  (messageLinksApi.list as jest.Mock).mockReturnValue(
    new Promise(resolve => {
      finish = () => resolve(links(3));
    })
  );
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  await fillAndSubmit();
  await waitFor(() => expect(messageLinksApi.list).toHaveBeenCalled());
  expect(screen.getByLabelText('One-time link 1')).toHaveValue(shareableLink);
  expect(screen.getByRole('status')).toHaveTextContent('Checking links');
  expect(screen.getByRole('button', { name: /checking links/i })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Copy One-time link 1' }));
  expect(writeText).toHaveBeenCalledWith(shareableLink);
  expect(messageLinksApi.create).toHaveBeenCalledTimes(2);
  expect(screen.queryByLabelText('Shareable Link')).not.toBeInTheDocument();
  await act(async () => finish());
  await screen.findByText('3 of 3 one-time links created.');
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('checks for a lost acknowledgement and avoids a duplicate when the list was unavailable', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  expect(screen.getByLabelText('One-time link 1')).toHaveValue('https://example.com/m/link-0');
  fireEvent.click(screen.getByText('Refresh links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(2);
});

it('does not retry a POST if the missing link has appeared on the server', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2))
    .mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(2);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('requires a valid passcode when protection is selected and submits the chosen recording length', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', shareableLink: 'https://example.com/view/message' },
  });
  render(<MessageForm />);
  fireEvent.change(screen.getByLabelText('Your Surprise Message'), {
    target: { value: 'Surprise' },
  });
  const submit = screen.getByRole('button', { name: 'Create Message' });
  await waitFor(() => expect(submit).toBeEnabled());

  fireEvent.click(screen.getByLabelText('Protect this message with a passcode'));
  await waitFor(() => expect(submit).toBeDisabled());
  fireEvent.change(screen.getByLabelText('Passcode'), { target: { value: '123' } });
  expect(screen.getByText('Enter at least 4 characters.')).toBeInTheDocument();
  expect(submit).toBeDisabled();

  fireEvent.change(screen.getByLabelText('Passcode'), { target: { value: 'ABCD' } });
  fireEvent.change(screen.getByLabelText('Reaction length'), { target: { value: '25' } });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  expect(await screen.findByLabelText('Shareable Link')).toHaveValue(
    'https://example.com/view/message'
  );
  const data = (messagesApi.createWithFormData as jest.Mock).mock.calls[0][0] as FormData;
  expect(data.get('reaction_length')).toBe('25');
  expect(data.get('hasPasscode')).toBe('true');
  expect(data.get('passcode')).toBe('ABCD');
});

it('creates just the initial one-time link and sends both flags', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', shareableLink: '/m/first', onetime: true, singleUseOnly: true },
  });
  await fillAndSubmit(1);
  expect(await screen.findByLabelText('One-time link 1')).toHaveValue(
    window.location.origin + '/m/first'
  );
  expect(screen.queryByLabelText('Shareable Link')).not.toBeInTheDocument();
  expect(screen.queryByText('Reusable')).not.toBeInTheDocument();
  const data = (messagesApi.createWithFormData as jest.Mock).mock.calls[0][0] as FormData;
  expect(data.get('onetime')).toBe('true');
  expect(data.get('singleUseOnly')).toBe('true');
  expect(messageLinksApi.create).not.toHaveBeenCalled();
  expect(messageLinksApi.list).not.toHaveBeenCalled();
});

it('offers reaction alerts on a signed-in free Google account’s share screen', async () => {
  mockSender = { id: 'free', role: 'guest', googleId: 'free-google-member' };
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', shareableLink: '/m/first', onetime: true, singleUseOnly: true },
  });
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValueOnce({
    data: { available: true, reactionReady: false, marketingSuppressed: false },
  });
  (profileApi.setReactionEmail as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await fillAndSubmit(1);
  const option = await screen.findByRole('checkbox', { name: /email me when a reaction is ready/i });
  expect(option).toHaveAccessibleDescription(/all your messages.*profile/i);
  expect(screen.queryByText(/manage contact preferences/i)).toBeNull();
  expect(screen.queryByRole('button', { name: /marketing emails/i })).toBeNull();
  expect(option).not.toBeChecked();
  expect(profileApi.setReactionEmail).not.toHaveBeenCalled();
  fireEvent.click(option);
  await screen.findByText(/couldn’t confirm your change/i);
  expect(profileApi.setReactionEmail).toHaveBeenCalledWith(true);
  expect(screen.getByRole('button', { name: 'Copy One-time link 1' })).toBeEnabled();
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});

it('keeps links available when email preferences are offline', async () => {
  mockSender = { id: 'user', role: 'user' };
  (profileApi.getEmailPreferences as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', shareableLink: '/m/first', onetime: true, singleUseOnly: true },
  });
  await fillAndSubmit(1);
  expect(await screen.findByRole('button', { name: 'Copy One-time link 1' })).toBeEnabled();
  expect(profileApi.getEmailPreferences).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it.each([
  { onetime: false },
  { onetime: true, singleUseOnly: false },
  { onetime: true },
  { onetime: undefined },
])('does not share a URL when one-time creation was not confirmed (%j)', async flags => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', shareableLink: '/m/wrong', ...flags },
  });
  await fillAndSubmit();
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm your link settings');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(messageLinksApi.create).not.toHaveBeenCalled();
  expect(messageLinksApi.list).not.toHaveBeenCalled();
});

it('switches back to reusable without requesting any extra links', async () => {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', shareableLink: 'https://example.com/m/reusable', onetime: false },
  });
  render(<MessageForm />);
  fireEvent.change(screen.getByLabelText('Your Surprise Message'), {
    target: { value: 'Surprise' },
  });
  fireEvent.click(screen.getByLabelText('One-time only'));
  fireEvent.change(screen.getByLabelText(/number of one-time links/i), { target: { value: '8' } });
  fireEvent.click(screen.getByLabelText('Reusable'));
  expect(screen.queryByLabelText(/number of one-time links/i)).not.toBeInTheDocument();
  const submit = screen.getByRole('button', { name: 'Create Message' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  expect(await screen.findByLabelText('Shareable Link')).toHaveValue(
    'https://example.com/m/reusable'
  );
  expect(messageLinksApi.create).not.toHaveBeenCalled();
  expect(messageLinksApi.list).not.toHaveBeenCalled();
  const data = (messagesApi.createWithFormData as jest.Mock).mock.calls[0][0] as FormData;
  expect(data.get('onetime')).toBe('false');
  expect(data.has('singleUseOnly')).toBe(false);
});

it('uses an extra credit only by choice, even with a full regular allowance, and retries safely', async () => {
  mockSender = {
    role: 'guest',
    planId: 'free',
    maxMessagesPerMonth: 3,
    currentMessagesThisMonth: 3,
    specialOccasionCredits: 1,
    maxReactionsPerMessage: 3,
  };
  const send = messagesApi.createWithFormData as jest.Mock;
  send.mockRejectedValueOnce(new Error('interrupted')).mockResolvedValueOnce({
    data: {
      id: 'm',
      shareableLink: 'https://example.com/m/paid',
      onetime: false,
      specialOccasion: true,
    },
  });
  render(<MessageForm />);
  const text = screen.getByLabelText('Your Surprise Message');
  expect(text).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Use a Special Occasion credit/ }));
  expect(text).toBeEnabled();
  fireEvent.change(text, { target: { value: 'A surprise for ten people' } });
  fireEvent.click(screen.getByLabelText('One-time only'));
  expect(screen.getByLabelText(/number of one-time links/i)).toHaveAttribute('max', '10');
  fireEvent.click(screen.getByLabelText('Reusable'));
  const submit = screen.getByRole('button', { name: 'Create with 1 credit' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('Retry the unchanged message');
  fireEvent.click(submit);
  expect(await screen.findByLabelText('Shareable Link')).toHaveValue('https://example.com/m/paid');
  const data = send.mock.calls.map(([value]) => value as FormData);
  expect(data[0].get('useSpecialOccasion')).toBe('true');
  expect(data[0].get('specialOccasionRequestId')).toMatch(/^[0-9a-f-]{36}$/);
  expect(data[0].get('specialOccasionRequestId')).toBe(data[1].get('specialOccasionRequestId'));
});

it.each([
  {
    planId: 'plus',
    maxReactionsPerMonth: 30,
    reactionsReceivedThisMonth: 30,
    maxReactionsPerMessage: 5,
  },
  {
    planId: 'custom',
    maxReactionsPerMonth: null,
    reactionsReceivedThisMonth: 0,
    maxReactionsPerMessage: 0,
  },
])('keeps a credit usable without any ordinary reactions on $planId', limits => {
  mockSender = {
    ...limits,
    maxMessagesPerMonth: 10,
    currentMessagesThisMonth: 6,
    specialOccasionCredits: 1,
  };
  render(<MessageForm />);
  const text = screen.getByLabelText('Your Surprise Message');
  expect(text).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent(/no reactions available/);
  fireEvent.click(screen.getByRole('checkbox', { name: /Use a Special Occasion credit/ }));
  expect(text).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('does not spend a credit when creating an ordinary message', async () => {
  mockSender = {
    role: 'guest',
    planId: 'plus',
    maxMessagesPerMonth: 10,
    currentMessagesThisMonth: 2,
    specialOccasionCredits: 2,
    maxReactionsPerMessage: 5,
  };
  const send = messagesApi.createWithFormData as jest.Mock;
  send.mockResolvedValueOnce({
    data: { id: 'normal', shareableLink: 'https://example.com/m/normal', onetime: false },
  });
  render(<MessageForm />);
  expect(screen.getByRole('checkbox', { name: /Use a Special Occasion credit/ })).not.toBeChecked();
  fireEvent.change(screen.getByLabelText('Your Surprise Message'), {
    target: { value: 'Ordinary message' },
  });
  const submit = screen.getByRole('button', { name: 'Create Message' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await screen.findByLabelText('Shareable Link');
  expect((send.mock.calls[0][0] as FormData).has('useSpecialOccasion')).toBe(false);
});
