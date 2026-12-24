import { act, renderHook } from '@testing-library/react';
import useWebcam from '../useWebcam';

const mediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

function mockCamera() {
  let grant!: (stream: MediaStream) => void;
  const permission = new Promise<MediaStream>(resolve => { grant = resolve; });
  const camera = { stop: jest.fn() };
  const microphone = { stop: jest.fn() };
  const stream = { getTracks: () => [camera, microphone] } as unknown as MediaStream;
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: () => permission },
  });
  return { grant: () => grant(stream), stream, camera, microphone };
}

afterEach(() => {
  jest.useRealTimers();
  if (mediaDevices) Object.defineProperty(navigator, 'mediaDevices', mediaDevices);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
});

it('releases both devices if access is granted after the request times out', async () => {
  jest.useFakeTimers();
  const { grant, camera, microphone } = mockCamera();
  const { result } = renderHook(() => useWebcam());
  await act(async () => {
    const start = result.current.startWebcam();
    jest.advanceTimersByTime(10000);
    await expect(start).rejects.toThrow('timed out');
  });
  await act(async () => { grant(); });
  expect(result.current.stream).toBeNull();
  expect(camera.stop).toHaveBeenCalledTimes(1);
  expect(microphone.stop).toHaveBeenCalledTimes(1);
});

it('releases both devices when access is granted after leaving the preview', async () => {
  const { grant, camera, microphone } = mockCamera();
  const { result, unmount } = renderHook(() => useWebcam());
  let start!: Promise<void>;
  act(() => { start = result.current.startWebcam(); });
  unmount();
  grant();
  await start;
  expect(camera.stop).toHaveBeenCalledTimes(1);
  expect(microphone.stop).toHaveBeenCalledTimes(1);
});

it('stops an active camera and microphone on unmount', async () => {
  const { grant, stream, camera, microphone } = mockCamera();
  const { result, unmount } = renderHook(() => useWebcam());
  await act(async () => {
    const start = result.current.startWebcam();
    grant();
    await start;
  });
  expect(result.current.stream).toBe(stream);
  expect(camera.stop).not.toHaveBeenCalled();
  unmount();
  expect(camera.stop).toHaveBeenCalledTimes(1);
  expect(microphone.stop).toHaveBeenCalledTimes(1);
});
