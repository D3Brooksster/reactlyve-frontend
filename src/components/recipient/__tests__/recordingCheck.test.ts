import { TextDecoder } from 'node:util';
import { Blob as TestBlob } from 'node:buffer';
import { act, renderHook } from '@testing-library/react';
import useMediaRecorder from '../../../hooks/useMediaRecorder';
import { checkRecording } from '../recordingCheck';

const originals = Object.getOwnPropertyDescriptors(globalThis);
const webm = '\x1a\x45\xdf\xa3V_VP8A_OPUS\x1f\x43\xb6\x75payload';
const mp4 = '0000ftypisomhdlr00000000videhdlr00000000sounmdatpayload';
const input = () => ({ enabled: true, readyState: 'live', muted: false });
const streamWith = (video = [input()], audio = [input()]) => ({
  active: true,
  getVideoTracks: () => video,
  getAudioTracks: () => audio,
} as unknown as MediaStream);

class Recorder {
  static isTypeSupported = jest.fn();
  static instances: Recorder[] = [];
  state = 'inactive';
  onstart?: () => void;
  onerror?: () => void;
  onstop?: () => void;
  ondataavailable?: (event: { data: Blob }) => void;
  constructor(public stream: MediaStream, public options: MediaRecorderOptions) {
    Recorder.instances.push(this);
  }
  start = jest.fn((timeSlice?: number) => {
    this.state = 'recording';
    if (timeSlice === undefined) this.onstart?.();
  });
  stop = jest.fn(() => { this.state = 'inactive'; });
  finish(data: string) {
    this.ondataavailable?.({ data: new Blob([Uint8Array.from(data, ch => ch.charCodeAt(0))]) });
    this.onstop?.();
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  Recorder.instances = [];
  Recorder.isTypeSupported.mockReturnValue(true);
  Object.assign(globalThis, { MediaRecorder: Recorder, Blob: TestBlob, TextDecoder });
});
afterEach(() => {
  for (const key of ['Blob', 'TextDecoder', 'MediaRecorder']) {
    if (originals[key]) Object.defineProperty(globalThis, key, originals[key]);
    else Reflect.deleteProperty(globalThis, key);
  }
  jest.useRealTimers();
});

it.each([
  streamWith([], [input()]), streamWith([input()], []),
  streamWith([{ ...input(), readyState: 'ended' }]),
  streamWith([input()], [{ ...input(), muted: true }]),
  streamWith([{ ...input(), enabled: false }]),
])('fails closed for missing or unusable inputs %#', async stream => {
  await expect(checkRecording(stream, new AbortController().signal)).rejects.toThrow();
  expect(Recorder.instances).toHaveLength(0);
});

it.each(['', 'junk', webm.replace('A_OPUS', ''), mp4.replace('vide', ''), mp4.split('mdat')[0]])(
  'declines empty, unrecognised or single-track output %#', async data => {
    const pending = checkRecording(streamWith(), new AbortController().signal);
    jest.advanceTimersByTime(1000);
    Recorder.instances[0].finish(data);
    await expect(pending).rejects.toThrow();
  }
);

it.each(['abort', 'timeout', 'recorder error', 'lost microphone'])('discards the check on %s', async failure => {
  const controller = new AbortController();
  const mic = input();
  const pending = checkRecording(streamWith([input()], [mic]), controller.signal);
  const check = Recorder.instances[0];
  if (failure === 'abort') controller.abort();
  if (failure === 'recorder error') check.onerror?.();
  if (failure === 'lost microphone') mic.readyState = 'ended';
  jest.advanceTimersByTime(5000);
  check.finish(webm);
  await expect(pending).rejects.toThrow();
  expect(check.stop).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it.each([['video/webm;codecs=vp8,opus', webm], ['video/mp4', mp4]])(
  'checks %s, then waits for the native start and returns only the real take', async (type, sample) => {
    const stream = streamWith();
    Recorder.isTypeSupported.mockImplementation(t => t === type);
    const pending = checkRecording(stream, new AbortController().signal);
    jest.advanceTimersByTime(1000);
    Recorder.instances[0].finish(sample);
    const options = await pending;
    expect(options.mimeType).toBe(type);
    const { result, unmount } = renderHook(() => useMediaRecorder({ stream }));
    const claim = jest.fn();
    act(() => { result.current.startRecording(options, claim); });
    const take = Recorder.instances[1];
    expect(take.options).toBe(Recorder.instances[0].options);
    expect(claim).not.toHaveBeenCalled();
    act(() => { take.onstart?.(); take.onstart?.(); });
    expect(claim).toHaveBeenCalledTimes(1);
    const stillRecording = claim.mock.calls[0][0];
    expect(stillRecording()).toBe(true);
    act(() => { result.current.stopRecording(); });
    expect(stillRecording()).toBe(false);
    act(() => { take.finish('real take'); });
    expect(result.current.recordedBlob?.type).toBe(type.split(';')[0]);
    expect(await result.current.recordedBlob?.text()).toBe('real take');
    unmount();
  }
);

it.each(['native error', 'missing start', 'unmount'])('never claims a take on %s', failure => {
  const { result, unmount } = renderHook(() => useMediaRecorder({ stream: streamWith() }));
  const claim = jest.fn();
  act(() => { result.current.startRecording({ mimeType: 'video/mp4' }, claim); });
  const recorder = Recorder.instances[0];
  if (failure === 'unmount') unmount();
  act(() => {
    if (failure === 'native error') recorder.onerror?.();
    jest.advanceTimersByTime(5000);
    recorder.onstart?.();
    recorder.finish('late data');
  });
  expect(claim).not.toHaveBeenCalled();
  expect(result.current.recordedBlob).toBeNull();
  expect(recorder.stop).toHaveBeenCalledTimes(1);
});
