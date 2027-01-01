import { act, cleanup, render } from '@testing-library/react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import useMediaRecorder from '../../../hooks/useMediaRecorder';
import useWebcam from '../../../hooks/useWebcam';
import WebcamRecorder from '../WebcamRecorder';

jest.mock('@ffmpeg/ffmpeg', () => ({ FFmpeg: jest.fn() }));
jest.mock('@ffmpeg/util', () => ({ fetchFile: async () => new Uint8Array([1]) }));
jest.mock('../../../utils/ffmpegCore', () => ({
  ffmpegCore: { coreURL: 'core.js', wasmURL: 'core.wasm' },
  mediaBytes: (bytes: Uint8Array) => bytes,
}));
jest.mock('../../../utils/validators', () => ({ supportsMediaRecording: () => true }));
jest.mock('../../../hooks/useMediaRecorder');
jest.mock('../../../hooks/useWebcam');

const threshold = 10 * 1024 * 1024;
const worker = {
  load: jest.fn(),
  on: jest.fn(),
  writeFile: jest.fn(),
  exec: jest.fn(),
  readFile: jest.fn(),
  terminate: jest.fn(),
};

beforeEach(() => {
  jest.useFakeTimers();
  (FFmpeg as jest.Mock).mockImplementation(() => worker);
  worker.load.mockResolvedValue(true);
  worker.exec.mockResolvedValue(0);
  worker.readFile.mockResolvedValue(new Uint8Array([1, 2]));
  (useWebcam as jest.Mock).mockReturnValue({
    stream: {},
    videoRef: { current: null },
    startWebcam: jest.fn().mockResolvedValue(undefined),
    stopWebcam: jest.fn(),
  });
  (useMediaRecorder as jest.Mock).mockReturnValue({ status: 'inactive', duration: 0 });
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

async function preview() {
  const complete = jest.fn();
  const element = <WebcamRecorder committed onRecordingComplete={complete} />;
  const { rerender, unmount } = render(element);
  await act(async () => { jest.advanceTimersByTime(0); });
  expect(FFmpeg).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();

  const stop = async (size: number) => {
    const blob = new Blob(['original'], { type: 'video/webm' });
    Object.defineProperty(blob, 'size', { value: size });
    (useMediaRecorder as jest.Mock).mockReturnValue({ status: 'stopped', recordedBlob: blob });
    await act(async () => {
      rerender(<WebcamRecorder committed onRecordingComplete={complete} />);
    });
    return blob;
  };
  return { stop, complete, unmount };
}

it.each(['pagehide', 'mute', 'ended'])('stops an open take on %s and keeps the original partial clip', async event => {
  const track = Object.assign(new EventTarget(), { enabled: true, readyState: 'live', muted: false });
  const stream = { active: true, getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [track] };
  const stopRecording = jest.fn();
  const stopWebcam = jest.fn();
  const complete = jest.fn();
  (useWebcam as jest.Mock).mockReturnValue({
    stream, videoRef: { current: null }, startWebcam: jest.fn().mockResolvedValue(undefined), stopWebcam,
  });
  (useMediaRecorder as jest.Mock).mockReturnValue({ status: 'recording', duration: 1000, stopRecording });
  const { rerender } = render(<WebcamRecorder committed onRecordingComplete={complete} />);
  await act(async () => { jest.advanceTimersByTime(0); });
  act(() => {
    if (event === 'mute') track.muted = true;
    if (event === 'ended') track.readyState = 'ended';
    (event === 'pagehide' ? window : track).dispatchEvent(new Event(event));
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(stopRecording).toHaveBeenCalledTimes(1);
  expect(stopWebcam).toHaveBeenCalledTimes(1);
  expect(complete).not.toHaveBeenCalled();
  const blob = new Blob(['partial']);
  (useMediaRecorder as jest.Mock).mockReturnValue({ status: 'stopped', recordedBlob: blob, stopRecording });
  rerender(<WebcamRecorder committed onRecordingComplete={complete} />);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledWith(blob, true);
});

it('does not start FFmpeg for camera preview or a recording at the threshold', async () => {
  const { stop, complete } = await preview();
  const original = await stop(threshold);
  expect(FFmpeg).not.toHaveBeenCalled();
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete.mock.calls[0][0]).toBe(original);
});

it('loads the core only for a large recording and releases the worker after compression', async () => {
  const { stop, complete } = await preview();
  await stop(threshold + 1);
  expect(worker.load).toHaveBeenCalledTimes(1);
  expect(worker.exec).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete.mock.calls[0][0]).toMatchObject({ type: 'video/mp4', size: 2 });
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

it.each(['load', 'encode', 'empty output'])('keeps the original recording on %s failure', async step => {
  if (step === 'load') worker.load.mockRejectedValueOnce(new Error('offline'));
  if (step === 'encode') worker.exec.mockResolvedValueOnce(1);
  if (step === 'empty output') worker.readFile.mockResolvedValueOnce(new Uint8Array());
  const { stop, complete } = await preview();
  const original = await stop(threshold + 1);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete.mock.calls[0][0]).toBe(original);
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

it('returns the original once if the core is slow and ignores its late completion', async () => {
  let resolveLoad!: () => void;
  worker.load.mockReturnValueOnce(new Promise<void>(resolve => { resolveLoad = resolve; }));
  const { stop, complete } = await preview();
  const original = await stop(threshold + 1);
  expect(complete).not.toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(10_000); });
  expect(complete.mock.calls[0][0]).toBe(original);
  await act(async () => { resolveLoad(); });
  expect(complete).toHaveBeenCalledTimes(1);
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(worker.exec).not.toHaveBeenCalled();
});

it('terminates a pending conversion without sending anything after unmount', async () => {
  let resolveExec!: (status: number) => void;
  worker.exec.mockReturnValueOnce(new Promise<number>(resolve => { resolveExec = resolve; }));
  const { stop, complete, unmount } = await preview();
  await stop(threshold + 1);
  expect(worker.exec).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => {
    resolveExec(0);
    jest.advanceTimersByTime(10_000);
  });
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(complete).not.toHaveBeenCalled();
});
