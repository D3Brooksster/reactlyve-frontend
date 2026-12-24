import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { reactionsApi } from '../../../services/api';
import View from '../../../pages/View';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  reactionsApi: { init: jest.fn(), uploadVideoToReaction: jest.fn() },
}));
jest.mock('react-hot-toast', () => ({ success: jest.fn(), error: jest.fn() }));
jest.mock('../../../utils/mediaHelpers', () => ({ getTransformedCloudinaryUrl: (url: string) => url }));
jest.mock('../../common/DarkModeToggle', () => () => null);
jest.mock('../WebcamRecorder', () => {
  return function Recorder({ triggerCountdownSignal, onCountdownComplete, onRecordingComplete }: {
    triggerCountdownSignal: boolean;
    onCountdownComplete: () => void;
    onRecordingComplete: (blob: Blob) => void;
  }) {
    return triggerCountdownSignal ? (
      <button onClick={() => {
        onCountdownComplete();
        onRecordingComplete(new Blob(['recording']));
      }}>Finish recording</button>
    ) : null;
  };
});

async function openMessage(mediaType?: 'image' | 'video', mediaUrl = 'https://example.com/media', onetime = false) {
  (api.get as jest.Mock)
    .mockResolvedValueOnce({ data: { id: 'message', onetime } })
    .mockResolvedValueOnce({
      data: { id: 'message', content: 'Hello', mediaType, imageUrl: mediaType && mediaUrl },
    });
  (reactionsApi.init as jest.Mock).mockResolvedValue({ data: { reactionId: 'rx' } });
  const router = createMemoryRouter([{
    path: '*',
    element: <Routes>
      <Route path="/view/:id" element={<View />} />
      <Route path="/about" element={<p>About</p>} />
    </Routes>,
  }], { initialEntries: ['/about', '/view/link'] });
  render(<RouterProvider router={router} />);
  await screen.findByLabelText(/say hello/i);
  return router;
}

async function finishRecording() {
  fireEvent.change(screen.getByLabelText(/say hello/i), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start Reaction' }));
  fireEvent.click(await screen.findByText('Finish recording'));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });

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
  expect(api.get).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText('Retry upload'));
  await screen.findByText('Record Video Reply');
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
  await screen.findByText('Record Video Reply');
  expect(toast.success).toHaveBeenCalledTimes(1);
});

it('allows a rejected recording to be discarded without marking it as uploaded', async () => {
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: false } });
  await openMessage();
  await finishRecording();
  fireEvent.click(await screen.findByText('Discard recording'));
  expect(screen.queryByText('Retry upload')).not.toBeInTheDocument();
  expect(screen.queryByText('Record Video Reply')).not.toBeInTheDocument();
  expect(toast.success).not.toHaveBeenCalled();
});

function trackPreloads(type: 'image' | 'video') {
  const requests: (HTMLImageElement | HTMLVideoElement)[] = [];
  const prototype = type === 'image' ? HTMLImageElement.prototype : HTMLMediaElement.prototype;
  jest.spyOn(prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement | HTMLVideoElement, value: string) {
    this.setAttribute('src', value);
    requests.push(this);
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
  expect(screen.getByRole('button', { name: 'Start Reaction' })).toBeDisabled();
  fireEvent.canPlay(requests[1]);
  await finishRecording();
  await screen.findByText('Record Video Reply');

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
  await screen.findByText('Record Video Reply');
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
