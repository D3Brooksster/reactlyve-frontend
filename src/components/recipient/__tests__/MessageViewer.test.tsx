import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { reactionsApi, repliesApi } from '../../../services/api';
import View from '../../../pages/View';
import { ThemeProvider } from '../../../context/ThemeContext';
import { cleanReactionSessions } from '../reactionSessions';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  reactionsApi: { init: jest.fn(), uploadVideoToReaction: jest.fn() },
  repliesApi: { sendText: jest.fn() },
}));
jest.mock('react-hot-toast', () => ({ success: jest.fn(), error: jest.fn() }));
jest.mock('../../../utils/mediaHelpers', () => ({ getTransformedCloudinaryUrl: (url: string) => url }));
jest.mock('../../common/DarkModeToggle', () => () => null);
const mockRequestMedia = jest.fn();
const mockStillRecording = jest.fn();
jest.mock('../WebcamRecorder', () => {
  const { useEffect } = jest.requireActual('react');
  return function Recorder({ triggerCountdownSignal, committed, onRecordingStarted, onRecordingComplete, onReadyChange }: {
    onReadyChange: (ready: boolean) => void;
    triggerCountdownSignal: boolean;
    committed: boolean;
    onRecordingStarted: (stillRecording: () => boolean) => void;
    onRecordingComplete: (blob: Blob) => void;
  }) {
    useEffect(() => {
      mockRequestMedia();
      onReadyChange(true);
    }, [onReadyChange]);
    useEffect(() => {
      if (triggerCountdownSignal && !committed) onRecordingStarted(mockStillRecording);
    }, [triggerCountdownSignal, committed, onRecordingStarted]);
    return committed ? (
      <button onClick={() => {
        onRecordingComplete(new Blob(['recording']));
      }}>Finish recording</button>
    ) : null;
  };
});

async function loadMessage(mediaType?: 'image' | 'video', mediaUrl = 'https://example.com/media', onetime = false) {
  (api.get as jest.Mock).mockResolvedValueOnce({
    data: { id: 'message', content: 'Hello', onetime, mediaType: mediaType ?? null, imageUrl: mediaType && mediaUrl },
  });
  (reactionsApi.init as jest.Mock).mockResolvedValue({ data: { reactionId: 'rx' } });
  const router = createMemoryRouter([{
    path: '*',
    element: <Routes>
      <Route path="/view/:id" element={<View />} />
      <Route path="/about" element={<p>About</p>} />
    </Routes>,
  }], { initialEntries: ['/about', '/view/link'] });
  await act(async () => {
    render(<ThemeProvider><RouterProvider router={router} /></ThemeProvider>);
  });
  const enable = screen.getByRole('button', { name: /enable camera and mic/i });
  expect(screen.queryByRole('button', { name: 'Start Reaction' })).not.toBeInTheDocument();
  expect(reactionsApi.init).not.toHaveBeenCalled();
  return { router, enable };
}

async function openMessage(...args: Parameters<typeof loadMessage>) {
  const { router, enable } = await loadMessage(...args);
  fireEvent.click(enable);
  expect(screen.getByLabelText(/say hello/i)).toBeInTheDocument();
  return router;
}

async function finishRecording() {
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  const start = screen.getByRole('button', { name: 'Start Reaction' });
  expect(start).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /automatically send my first reaction/i }));
  expect(start).toBeEnabled();
  await act(async () => { fireEvent.click(start); });
  await act(async () => { fireEvent.click(screen.getByText('Finish recording')); });
}

const createURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const revokeURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
beforeEach(() => {
  localStorage.clear();
  jest.resetAllMocks();
  mockStillRecording.mockReturnValue(true);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: jest.fn(() => 'blob:first-take') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete window.AcceptThis;
  document.cookie = 'theme=; max-age=0; path=/';
  if (createURL) Object.defineProperty(URL, 'createObjectURL', createURL);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (revokeURL) Object.defineProperty(URL, 'revokeObjectURL', revokeURL);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
  jest.restoreAllMocks();
});

it('keeps an unsent reply available for retry without logging its request', async () => {
  const text = 'A private test reply';
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
  (repliesApi.sendText as jest.Mock).mockRejectedValueOnce({
    config: { data: JSON.stringify({ text }) },
  });
  await openMessage();
  await finishRecording();
  const reply = screen.getByRole('textbox', { name: /reply to/i });
  fireEvent.change(reply, { target: { value: text } });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send reply' })); });
  expect(repliesApi.sendText).toHaveBeenCalledWith('rx', text);
  expect(screen.getByRole('alert')).toHaveTextContent('Failed to send reply. Please try again.');
  expect(reply).toHaveValue(text);
  expect(reply).toBeEnabled();
  expect(log).not.toHaveBeenCalled();
});

it('keeps cookie choices and policy receipts separate from camera access, sending and retry', async () => {
  const upload = reactionsApi.uploadVideoToReaction as jest.Mock;
  upload.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { success: true } });
  const { enable } = await loadMessage();

  function updateChoices(enabled: boolean) {
    const state = {
      status: 'saved' as const,
      choices: { functional: enabled, analytics: enabled },
      expiresAt: Date.now() + 86400000,
    };
    window.AcceptThis = { getState: () => state, openPreferences: jest.fn() };
    act(() => {
      window.dispatchEvent(new CustomEvent('acceptthis:change', { detail: state }));
      window.dispatchEvent(new CustomEvent('acceptthis:receipt', { detail: { id: 'choice' } }));
      window.dispatchEvent(new CustomEvent('acceptthis:agreement', { detail: { id: 'agreement' } }));
    });
  }

  updateChoices(true);
  updateChoices(false);
  expect(mockRequestMedia).not.toHaveBeenCalled();
  fireEvent.click(enable);
  updateChoices(true);
  expect(mockRequestMedia).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(reactionsApi.init).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();

  await finishRecording();
  const retry = await screen.findByText('Retry upload');
  const key = 'reaction-session-message-link';
  const session = localStorage.getItem(key);
  expect(session).not.toBeNull();
  updateChoices(false);
  expect(localStorage.getItem(key)).toBe(session);
  expect(mockRequestMedia).toHaveBeenCalledTimes(1);
  expect(reactionsApi.init).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(retry).toBeVisible();
  fireEvent.click(retry);
  await screen.findByText('Reaction uploaded');
  expect(upload.mock.calls[1][1]).toBe(upload.mock.calls[0][1]);
});

it('waits for a verified passcode before loading protected content and prompting for camera access', async () => {
  const link = { data: { id: 'message', hasPasscode: true } };
  (api.get as jest.Mock).mockResolvedValueOnce(link);
  (reactionsApi.init as jest.Mock).mockResolvedValueOnce({ data: { reactionId: 'rx' } });
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
  (api.post as jest.Mock)
    .mockResolvedValueOnce({ status: 200, data: { verified: false } })
    .mockResolvedValueOnce({
      status: 200,
      data: { verified: true, message: { id: 'message', hasPasscode: true, content: 'Hello', mediaType: null } },
    });
  const router = createMemoryRouter([{ path: '/m/:id', element: <View /> }], {
    initialEntries: ['/m/link'],
  });
  render(<RouterProvider router={router} />);
  const input = await screen.findByLabelText('Passcode');
  const submit = screen.getByRole('button', { name: /submit passcode/i });
  expect(input).toHaveAttribute('type', 'password');
  fireEvent.change(input, { target: { value: 'wrong' } });
  await act(async () => { fireEvent.click(submit); });
  expect(screen.getByText(/incorrect passcode/i)).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/enable camera and mic/i)).not.toBeInTheDocument();

  fireEvent.change(input, { target: { value: 'correct' } });
  await act(async () => { fireEvent.click(submit); });
  expect(screen.getByRole('button', { name: /enable camera and mic/i })).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(reactionsApi.init).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Enable camera and mic'));
  await finishRecording();
  expect(reactionsApi.init).toHaveBeenCalledWith('message', expect.any(String), 'Sam', 'link', 'correct', true);
  expect(localStorage.length).toBe(1);
  expect(JSON.parse(localStorage.getItem(localStorage.key(0)!)!)).toEqual({
    id: expect.any(String), started: true, expiresAt: expect.any(Number),
  });
});

it('keeps the link spent without revealing or uploading if the recorder stopped before the acknowledgement', async () => {
  await openMessage(undefined, undefined, true);
  let acknowledge!: () => void;
  (reactionsApi.init as jest.Mock).mockReturnValueOnce(new Promise(resolve => {
    acknowledge = () => resolve({ data: { reactionId: 'rx' } });
  }));
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Start Reaction' }));
  expect(reactionsApi.init).toHaveBeenCalledTimes(1);
  mockStillRecording.mockReturnValue(false);
  await act(async () => { acknowledge(); });
  expect(screen.getByText('Recording interrupted')).toBeVisible();
  expect(screen.queryByText('Hello')).toBeNull();
  expect(screen.queryByText('Finish recording')).toBeNull();
  expect(screen.queryByText('Start Reaction')).toBeNull();
  expect(reactionsApi.uploadVideoToReaction).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem('reaction-session-message-link')!).started).toBe(true);
});

it('lets recipients leave preview without starting a reaction or consuming the link', async () => {
  await openMessage(undefined, undefined, true);
  fireEvent.click(screen.getByRole('button', { name: /turn off camera and mic/i }));
  expect(screen.getByRole('button', { name: /enable camera and mic/i })).toBeInTheDocument();
  expect(screen.queryByLabelText(/say hello/i)).not.toBeInTheDocument();
  expect(reactionsApi.init).not.toHaveBeenCalled();
});

it('rechecks the first take before claiming if a different tab has started', async () => {
  await openMessage(undefined, undefined, true);
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  localStorage.setItem('reaction-session-message-link', JSON.stringify({
    id: 'other-tab', started: true, expiresAt: Date.now() + 60000,
  }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start Reaction' })); });
  expect(screen.getByText('Reaction already started')).toBeInTheDocument();
  expect(reactionsApi.init).not.toHaveBeenCalled();
  expect(reactionsApi.uploadVideoToReaction).not.toHaveBeenCalled();
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
});

it('respects Retry-After when starting a reaction without consuming the link', async () => {
  await openMessage();
  (reactionsApi.init as jest.Mock).mockRejectedValueOnce({
    isAxiosError: true, response: { status: 429, headers: { 'retry-after': '3' } },
  });
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  const start = screen.getByRole('button', { name: 'Start Reaction' });
  jest.useFakeTimers();
  try {
    await act(async () => { fireEvent.click(start); });
    expect(start).toHaveTextContent('Try again in 3 seconds');
    expect(start).toBeDisabled();
    expect(screen.queryByText('Finish recording')).toBeNull();
    act(() => { jest.advanceTimersByTime(3000); });
    expect(start).toBeEnabled();
    expect(reactionsApi.init).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(localStorage.key(0)!)!).started).toBe(false);
  } finally {
    jest.useRealTimers();
  }
});

it('protects the same recording on Back and when switching links until upload succeeds', async () => {
  // jsdom does not implement the Request constructor used for router navigations.
  if (!globalThis.Request) {
    Object.defineProperty(globalThis, 'Request', {
      configurable: true,
      value: class {
        method = 'GET';
        constructor(public url: string, init: RequestInit) { Object.assign(this, init); }
      },
    });
  }
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  const upload = reactionsApi.uploadVideoToReaction as jest.Mock;
  upload.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { success: true } });
  const router = await openMessage(undefined, undefined, true);
  await finishRecording();
  await screen.findByText('Retry upload');
  await act(async () => { await router.navigate(-1); });
  await act(async () => { await router.navigate('/view/other'); });
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(router.state.location.pathname).toBe('/view/link');
  expect(api.get).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Retry upload'));
  await screen.findByText('Reaction uploaded');
  expect(upload.mock.calls[1][0]).toBe('rx');
  expect(upload.mock.calls[1][1]).toBe(upload.mock.calls[0][1]);
  expect(reactionsApi.init).toHaveBeenCalledTimes(1);
  await act(async () => { await router.navigate(-1); });
  await screen.findByText('About');
  expect(confirm).toHaveBeenCalledTimes(2);
});

it.each(['network error', 'missing confirmation'])('retries the original recording after %s without announcing early success', async failure => {
  const upload = reactionsApi.uploadVideoToReaction as jest.Mock;
  let confirm!: () => void;
  if (failure === 'network error') upload.mockRejectedValueOnce(new Error('offline'));
  else upload.mockResolvedValueOnce({ data: {} });
  upload.mockReturnValueOnce(
    new Promise(resolve => { confirm = () => resolve({ data: { success: true } }); })
  );
  await openMessage();
  await finishRecording();
  const retry = await screen.findByText('Retry upload');
  expect(screen.queryByText('Record Video Reply')).not.toBeInTheDocument();
  fireEvent.click(retry);
  expect(upload).toHaveBeenCalledTimes(2);
  expect(upload.mock.calls[0][0]).toBe('rx');
  expect(upload.mock.calls[1][0]).toBe('rx');
  expect(upload.mock.calls[1][1]).toBe(upload.mock.calls[0][1]);
  expect(reactionsApi.init).toHaveBeenCalledTimes(1);
  expect(toast.success).not.toHaveBeenCalled();
  expect(screen.queryByText('Retry upload')).not.toBeInTheDocument();
  await act(async () => confirm());
  await screen.findByText('Reaction uploaded');
  expect(toast.success).toHaveBeenCalledTimes(1);
});

it('keeps a failed upload available for playback without replacement or discard controls', async () => {
  const upload = reactionsApi.uploadVideoToReaction as jest.Mock;
  upload.mockResolvedValueOnce({ data: { success: false } });
  await openMessage();
  await finishRecording();
  const preview = screen.getByLabelText('Review your reaction');
  expect(preview).toHaveAttribute('src', 'blob:first-take');
  expect(preview).toHaveAttribute('controls');
  expect(URL.createObjectURL).toHaveBeenCalledWith(upload.mock.calls[0][1]);
  expect(screen.getByText('Retry upload')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /discard|delete|record|retake|start reaction/i })).toBeNull();
  expect(screen.queryByText('Reaction uploaded')).toBeNull();
  expect(toast.success).not.toHaveBeenCalled();
});

it('releases the local playback URL on exit and does not offer another take on reload', async () => {
  const upload = reactionsApi.uploadVideoToReaction as jest.Mock;
  upload.mockResolvedValueOnce({ data: { success: true } });
  await openMessage();
  await finishRecording();
  expect(screen.getByText('Reaction uploaded')).toBeInTheDocument();
  expect(screen.getByLabelText('Review your reaction')).toHaveAttribute('controls');
  expect(screen.getByRole('button', { name: 'Send reply' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /discard|delete|record|retake|start reaction/i })).toBeNull();
  cleanup();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:first-take');

  (api.get as jest.Mock).mockResolvedValueOnce({ data: { id: 'message', content: 'Hello', mediaType: null } });
  const router = createMemoryRouter([{ path: '/m/:id', element: <View /> }], {
    initialEntries: ['/m/link'],
  });
  await act(async () => { render(<RouterProvider router={router} />); });
  expect(screen.getByText('Reaction already started')).toBeInTheDocument();
  expect(screen.queryByText('Enable camera and mic')).toBeNull();
  expect(reactionsApi.init).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledTimes(1);
});

it('reuses the session after a lost response and respects a server-side conflict', async () => {
  await openMessage();
  const init = reactionsApi.init as jest.Mock;
  init.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce({
    isAxiosError: true, response: { status: 409, data: { code: 'REACTION_ALREADY_STARTED' } },
  });
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  const start = screen.getByRole('button', { name: 'Start Reaction' });
  await act(async () => { fireEvent.click(start); });
  await act(async () => { fireEvent.click(start); });
  expect(init.mock.calls[0][1]).toEqual(init.mock.calls[1][1]);
  expect(screen.getByText('Reaction already started')).toBeInTheDocument();
  expect(screen.queryByText('Finish recording')).toBeNull();
});

it('preserves legacy first takes and pending retries for a fixed 30 days, then cleans only reaction data', async () => {
  const now = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
  const pending = 'reaction-session-message-link';
  const started = 'reaction-session-other-used';
  localStorage.setItem(pending, JSON.stringify({ id: 'pending-id', started: false }));
  localStorage.setItem(started, JSON.stringify({ id: 'used-id', started: true }));
  localStorage.setItem('reaction-session-corrupt', '{');
  localStorage.setItem('unrelated', 'keep');
  cleanReactionSessions();
  const expiresAt = now + 30 * 86_400_000;
  expect(JSON.parse(localStorage.getItem(started)!)).toEqual({ id: 'used-id', started: true, expiresAt });
  expect(localStorage.getItem('reaction-session-corrupt')).toBeNull();

  clock.mockReturnValue(now + 86_400_000);
  cleanReactionSessions();
  await openMessage();
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValue({ data: { success: true } });
  await finishRecording();
  expect(reactionsApi.init).toHaveBeenCalledWith('message', 'pending-id', 'Sam', 'link', undefined, true);
  expect(JSON.parse(localStorage.getItem(pending)!)).toEqual({ id: 'pending-id', started: true, expiresAt });

  clock.mockReturnValue(expiresAt);
  cleanReactionSessions();
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem('unrelated')).toBe('keep');
});

it('does not reuse an expired session and clears the retry marker when the API confirms expiry', async () => {
  const key = 'reaction-session-message-link';
  localStorage.setItem(key, JSON.stringify({ id: 'stale', started: true, expiresAt: Date.now() - 1 }));
  await openMessage();
  const init = reactionsApi.init as jest.Mock;
  init.mockRejectedValueOnce({ isAxiosError: true, response: { status: 410 } });
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start Reaction' })); });
  expect(init.mock.calls[0][1]).not.toBe('stale');
  expect(screen.getByText('This link has expired')).toBeInTheDocument();
  expect(localStorage.getItem(key)).toBeNull();
});

it('shows an expired one-time link on HTTP 410 without requesting the message', async () => {
  (api.get as jest.Mock).mockRejectedValueOnce({ isAxiosError: true, response: { status: 410 } });
  const router = createMemoryRouter([{ path: '/m/:id', element: <View /> }], {
    initialEntries: ['/m/link'],
  });
  await act(async () => { render(<RouterProvider router={router} />); });
  expect(screen.getByText('This link has expired')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(1);
});

it('loads the older metadata-only link format when the media type is absent', async () => {
  (api.get as jest.Mock)
    .mockResolvedValueOnce({ data: { id: 'message', content: 'Hello' } })
    .mockResolvedValueOnce({ data: { id: 'message', content: 'Hello', mediaType: null } });
  const router = createMemoryRouter([{ path: '/m/:id', element: <View /> }], {
    initialEntries: ['/m/link'],
  });
  await act(async () => { render(<RouterProvider router={router} />); });
  expect(screen.getByText('Enable camera and mic')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/messages/message');
});

function trackPreloads(type: 'image' | 'video') {
  const requests: (HTMLImageElement | HTMLVideoElement)[] = [];
  const prototype = type === 'image' ? HTMLImageElement.prototype : HTMLMediaElement.prototype;
  jest.spyOn(prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement | HTMLVideoElement, value: string) {
    this.setAttribute('src', value);
    // Only count media from the attachment fixtures, excluding page assets.
    if (value.startsWith('https://example.com/')) requests.push(this);
  });
  return requests;
}

it.each(['image', 'video'] as const)('bounds persistent %s preload errors to one attempt and three manual retries', async type => {
  const requests = trackPreloads(type);
  await openMessage(type, undefined, true);
  for (let attempt = 0; attempt <= 3; attempt++) {
    await waitFor(() => expect(requests).toHaveLength(attempt + 1));
    expect(requests[attempt].src).toBe('https://example.com/media' + (attempt ? '?retry=' + attempt : ''));
    fireEvent.error(requests[attempt]);
    expect(requests).toHaveLength(attempt + 1);
    if (attempt < 3) fireEvent.click(screen.getByText('Retry'));
  }
  expect(screen.getByRole('alert')).toHaveTextContent('after 3 retries');
  expect(screen.queryByText('Retry')).not.toBeInTheDocument();
  expect(requests).toHaveLength(4);
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  const start = screen.getByRole('button', { name: 'Start Reaction' });
  fireEvent.click(start);
  expect(reactionsApi.init).not.toHaveBeenCalled();
  expect(start).toBeDisabled();
});

it('shares the retry limit across video preload and playback and preserves the media fragment', async () => {
  const src = 'https://example.com/movie.mp4?quality=high';
  const requests = trackPreloads('video');
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
  await openMessage('video', src + '#t=5', true);
  await waitFor(() => expect(requests).toHaveLength(1));
  fireEvent.error(requests[0]);
  fireEvent.click(screen.getByText('Retry'));
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Start Reaction' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.canPlay(requests[1]);
  await finishRecording();
  await screen.findByText('Reaction uploaded');

  for (let attempt = 1; attempt <= 3; attempt++) {
    const video = document.querySelector('video')!;
    expect(video).toHaveAttribute('src', `${src}&retry=${attempt}#t=5`);
    fireEvent.error(video);
    if (attempt < 3) fireEvent.click(screen.getByText('Retry'));
  }
  expect(screen.getByRole('alert')).toHaveTextContent('after 3 retries');
  expect(screen.queryByText('Retry')).not.toBeInTheDocument();
});

it('keeps the retry URL on success and shows the final error after the countdown', async () => {
  const requests = trackPreloads('image');
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
  await openMessage('image');
  fireEvent.load(requests[0]);
  await finishRecording();
  await screen.findByText('Reaction uploaded');
  for (let attempt = 1; attempt <= 3; attempt++) {
    fireEvent.error(screen.getByAltText('Message attachment'));
    fireEvent.click(screen.getByText('Retry'));
    const image = screen.getByAltText('Message attachment');
    fireEvent.load(image);
    expect(image).toHaveAttribute('src', 'https://example.com/media?retry=' + attempt);
  }
  fireEvent.error(screen.getByAltText('Message attachment'));
  expect(screen.getByRole('alert')).toHaveTextContent('after 3 retries');
  expect(screen.queryByText('Retry')).not.toBeInTheDocument();
});
