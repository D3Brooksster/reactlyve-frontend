import { useState, useCallback, useRef, useEffect } from 'react';

interface UseMediaRecorderOptions {
  stream: MediaStream | null;
  mimeType?: string;
  timeSlice?: number;
  maxDuration?: number;
  audioBitsPerSecond?: number;
  videoBitsPerSecond?: number;
}

type RecordingStatus = 'inactive' | 'recording' | 'paused' | 'stopped' | 'error';

const useMediaRecorder = ({
  stream,
  mimeType = 'video/webm',
  timeSlice = 1000,
  maxDuration = 30000,
  audioBitsPerSecond = 128000,
  videoBitsPerSecond = 2500000,
}: UseMediaRecorderOptions) => {
  const [status, setStatus] = useState<RecordingStatus>('inactive');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const [isDurationLimitReached, setIsDurationLimitReached] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const durationInterval = useRef<number | null>(null);
  const eventTimeout = useRef<number | undefined>(undefined);
  const startTime = useRef<number | null>(null);

  const getSupportedMimeType = useCallback(() => {
    if (MediaRecorder.isTypeSupported(mimeType)) return mimeType;
    const audioFallbacks = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg',
      'audio/wav',
    ];
    const videoFallbacks = [
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const fallbacks = mimeType.startsWith('audio') ? audioFallbacks : videoFallbacks;
    return fallbacks.find(type => MediaRecorder.isTypeSupported(type)) || '';
  }, [mimeType]);

  const releaseRecorder = useCallback(() => {
    window.clearTimeout(eventTimeout.current);
    if (durationInterval.current !== null) window.clearInterval(durationInterval.current);
    durationInterval.current = null;
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    if (!recorder) return;
    recorder.onstart = recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
    if (recorder.state !== 'inactive') {
      try { recorder.stop(); } catch { /* Stream cleanup also stops the device. */ }
    }
  }, []);

  const fail = useCallback(() => {
    releaseRecorder();
    setError(new Error('Recording failed'));
    setStatus('error');
  }, [releaseRecorder]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    window.clearTimeout(eventTimeout.current);
    eventTimeout.current = window.setTimeout(fail, 5000);
    if (durationInterval.current !== null) window.clearInterval(durationInterval.current);
    try { recorder.stop(); } catch { fail(); }
  }, [fail]);

  const updateDuration = useCallback(() => {
    if (!startTime.current) return;

    const elapsed = Date.now() - startTime.current;
    setDuration(elapsed);

    if (maxDuration && elapsed >= maxDuration) {
      stopRecording();
      setIsDurationLimitReached(true);
    }
  }, [maxDuration, stopRecording]);

  const startRecording = useCallback((verified?: MediaRecorderOptions, onStarted?: (stillRecording: () => boolean) => void) => {
    if (mediaRecorderRef.current) return;
    if (!stream) {
      fail();
      return;
    }

    try {
      const type = verified?.mimeType || getSupportedMimeType();
      if (!type) throw new Error('No supported mime type for recording.');

      const recorder = new MediaRecorder(stream, verified ?? {
        mimeType: type,
        audioBitsPerSecond,
        videoBitsPerSecond,
      });

      chunksRef.current = [];
      setRecordedBlob(null);
      setError(null);
      setIsDurationLimitReached(false);
      let started = false;
      recorder.onstart = () => {
        if (started || recorder.state !== 'recording') return;
        started = true;
        window.clearTimeout(eventTimeout.current);
        startTime.current = Date.now();
        setStatus('recording');
        durationInterval.current = window.setInterval(updateDuration, 100);
        // An init acknowledgement can arrive after a native stop/error,
        // before React has rendered the new state. Check this exact recorder.
        onStarted?.(() => mediaRecorderRef.current === recorder && recorder.state === 'recording' &&
          (!maxDuration || Date.now() - startTime.current! < maxDuration));
      };

      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (!started || !chunksRef.current.length) return fail();
        try {
          // Keep codec parameters (including unquoted commas) out of the
          // multipart Content-Type. Playback and upload use the container.
          const container = (recorder.mimeType || type).split(';', 1)[0];
          const blob = new Blob(chunksRef.current, { type: container });
          releaseRecorder();
          setRecordedBlob(blob);
          setStatus('stopped');
        } catch {
          fail();
        }
      };

      recorder.onerror = fail;
      mediaRecorderRef.current = recorder;
      eventTimeout.current = window.setTimeout(fail, 5000);
      recorder.start(timeSlice);
    } catch {
      fail();
    }
  }, [
    stream,
    getSupportedMimeType,
    timeSlice,
    maxDuration,
    updateDuration,
    fail,
    releaseRecorder,
    audioBitsPerSecond,
    videoBitsPerSecond,
  ]);

  const clearRecording = useCallback(() => {
    releaseRecorder();
    setRecordedBlob(null);
    setDuration(0);
    setIsDurationLimitReached(false);
    setStatus('inactive');
    setError(null);
  }, [releaseRecorder]);

  useEffect(() => releaseRecorder, [releaseRecorder]);

  return {
    status,
    recordedBlob,
    duration,
    error,
    startRecording,
    stopRecording,
    clearRecording,
    isDurationLimitReached,
  };
};

export default useMediaRecorder;
