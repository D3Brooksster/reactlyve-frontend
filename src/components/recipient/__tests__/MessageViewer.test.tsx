import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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

async function openMessage(mediaType?: 'image' | 'video', mediaUrl = 'https://example.com/media') {
  (api.get as jest.Mock)
    .mockResolvedValueOnce({ data: { id: 'message' } })
    .mockResolvedValueOnce({
      data: { id: 'message', content: 'Hello', mediaType, imageUrl: mediaType && mediaUrl },
    });
  (reactionsApi.init as jest.Mock).mockResolvedValue({ data: { reactionId: 'rx' } });
  render(
    <MemoryRouter initialEntries={['/view/link']}>
      <Routes><Route path="/view/:id" element={<View />} /></Routes>
    </MemoryRouter>
  );
  await screen.findByLabelText(/say hello/i);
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
  await openMessage(type);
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
});

it('shares the retry limit across video preload and playback and preserves the media fragment', async () => {
  const src = 'https://example.com/movie.mp4?quality=high';
  const requests = trackPreloads('video');
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
  await openMessage('video', src + '#t=5');
  await waitFor(() => expect(requests).toHaveLength(1));
  fireEvent.error(requests[0]);
  fireEvent.click(screen.getByText('Retry'));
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
  (reactionsApi.uploadVideoToReaction as jest.Mock).mockResolvedValueOnce({ data: { success: true } });
  await openMessage('image');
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
