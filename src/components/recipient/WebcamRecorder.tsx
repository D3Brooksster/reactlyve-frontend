import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { ffmpegCore, mediaBytes } from '../../utils/ffmpegCore';
import { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import useWebcam from '../../hooks/useWebcam';
import useMediaRecorder from '../../hooks/useMediaRecorder';
import Button from '../common/Button';
import PermissionRequest from './PermissionRequest';
import { supportsMediaRecording } from '../../utils/validators';
import { checkRecording, liveInputs } from './recordingCheck';

interface WebcamRecorderProps {
  onRecordingComplete: (blob: Blob, interrupted: boolean) => void;
  onCancel?: () => void;
  maxDuration?: number;
  countdownDuration?: number;
  onRecordingStarted?: (stillRecording: () => boolean) => void;
  onPreparationFailed?: () => void;
  committed: boolean;
  triggerCountdownSignal?: boolean;
  onRecordingStatusChange?: (isRecording: boolean) => void;
  onReadyChange?: (isReady: boolean) => void;
}

const COMPRESSION_THRESHOLD_BYTES = 10 * 1024 * 1024;
// Bound the whole optional step, including the first download of the WASM core.
const COMPRESSION_TIMEOUT_MS = 10_000;

const WebcamRecorder = ({
  onRecordingComplete,
  onCancel,
  maxDuration = 15000,
  countdownDuration = 5,
  onRecordingStarted,
  onPreparationFailed,
  committed,
  triggerCountdownSignal,
  onRecordingStatusChange,
  onReadyChange,
}: WebcamRecorderProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [countdown, setCountdown] = useState(countdownDuration);
  const [checked, setChecked] = useState<MediaRecorderOptions | null>(null);
  const started = useRef(false);
  const claiming = useRef(false);
  const cutShort = useRef(false);
  const onStart = useRef(onRecordingStarted);
  useEffect(() => { onStart.current = onRecordingStarted; }, [onRecordingStarted]);
  const [webcamInitialized, setWebcamInitialized] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const supported = supportsMediaRecording();

  const {
    stream,
    videoRef,
    startWebcam,
    stopWebcam,
    error: webcamError,
  } = useWebcam({ facingMode: 'user', audio: true });
  const {
    status: recordingStatus,
    recordedBlob,
    startRecording,
    stopRecording,
    clearRecording,
    error: recordingError,
    duration: recorderDuration,
  } = useMediaRecorder({ stream, maxDuration });
  const isRecording = recordingStatus === 'recording';
  const recordingCompleted = committed && recordingStatus === 'stopped' && !!recordedBlob;
  const showCountdown = webcamInitialized && triggerCountdownSignal && countdown > 0;

  // Mount only after the recipient asks for a preview. Defer
  // the request one tick to avoid a second prompt during Strict Mode replay.
  useEffect(() => {
    if (!supported) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        await startWebcam();
        if (active) setWebcamInitialized(true);
      } catch {
        // useWebcam exposes the permission failure for an explicit retry.
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [supported, startWebcam, attempt]);

  useEffect(() => {
    if (!stream || !videoRef.current) return;
    if (videoRef.current.srcObject !== stream) videoRef.current.srcObject = stream;
  }, [stream, showPreview, videoRef, isRecording]);

  useEffect(() => {
    if (!stream || !webcamInitialized || (committed && !isRecording)) {
      onReadyChange?.(false);
      return;
    }
    const tracks = stream.getTracks();
    const interrupted = (event?: Event) => {
      if (event?.type !== 'pagehide' && liveInputs(stream) && !document.hidden) return;
      if (!claiming.current && !committed) return onPreparationFailed?.();
      // A mobile browser can suspend duration timers while the page is hidden.
      // Stop now and let the recorder flush the original take, never restart.
      if (cutShort.current) return;
      cutShort.current = true;
      stopRecording();
      stopWebcam();
    };
    onReadyChange?.(!committed && liveInputs(stream));
    interrupted();
    for (const track of tracks) {
      track.addEventListener('ended', interrupted);
      track.addEventListener('mute', interrupted);
    }
    document.addEventListener('visibilitychange', interrupted);
    window.addEventListener('pagehide', interrupted);
    return () => {
      for (const track of tracks) {
        track.removeEventListener('ended', interrupted);
        track.removeEventListener('mute', interrupted);
      }
      document.removeEventListener('visibilitychange', interrupted);
      window.removeEventListener('pagehide', interrupted);
    };
  }, [webcamInitialized, stream, onReadyChange, onPreparationFailed, committed, isRecording, stopRecording, stopWebcam]);

  useEffect(() => {
    if (!triggerCountdownSignal) {
      if (started.current) clearRecording();
      started.current = false;
      claiming.current = false;
      cutShort.current = false;
      setCountdown(countdownDuration);
      setChecked(null);
      return;
    }
    if (!stream || committed) return;
    const controller = new AbortController();
    void checkRecording(stream, controller.signal).then(options => {
      if (!controller.signal.aborted) setChecked(options);
    }, () => {
      if (!controller.signal.aborted) onPreparationFailed?.();
    });
    return () => controller.abort();
  }, [triggerCountdownSignal, stream, committed, countdownDuration, onPreparationFailed, clearRecording]);

  useEffect(() => {
    if (showCountdown) containerRef.current?.scrollIntoView({ block: 'center' });
  }, [showCountdown]);

  useEffect(() => {
    if (!showCountdown) return;
    const timer = window.setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [showCountdown, countdown]);

  useEffect(() => {
    if (!triggerCountdownSignal || countdown || !checked || !stream || started.current) return;
    if (!liveInputs(stream) || document.hidden) return onPreparationFailed?.();
    started.current = true;
    startRecording(checked, stillRecording => {
      if (!liveInputs(stream) || document.hidden) return onPreparationFailed?.();
      claiming.current = true;
      onStart.current?.(() => !cutShort.current && !document.hidden && liveInputs(stream) && stillRecording());
    });
  }, [triggerCountdownSignal, countdown, checked, stream, startRecording, onPreparationFailed]);

  useEffect(() => {
    onRecordingStatusChange?.(isRecording);
  }, [isRecording, onRecordingStatusChange]);

  useEffect(() => {
    if (!recordingError) return;
    if (!claiming.current && !committed) onPreparationFailed?.();
    if (stream) stopWebcam();
  }, [recordingError, stream, stopWebcam, committed, onPreparationFailed]);

  useEffect(() => {
    if (!recordingCompleted || !recordedBlob) return;
    stopWebcam();
    if (recordedBlob.size <= COMPRESSION_THRESHOLD_BYTES) {
      onRecordingComplete(recordedBlob, cutShort.current);
      return;
    }

    setIsCompressing(true);
    const ffmpeg = new FFmpeg();
    let active = true;
    const cleanup = () => {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      ffmpeg.terminate();
    };
    const finish = (blob: Blob) => {
      if (!active) return;
      cleanup();
      setIsCompressing(false);
      onRecordingComplete(blob, cutShort.current);
    };
    const timer = window.setTimeout(() => finish(recordedBlob), COMPRESSION_TIMEOUT_MS);
    const compress = async () => {
      await ffmpeg.load(ffmpegCore);
      if (!active) return recordedBlob;
      ffmpeg.on('progress', ({ progress }) => {
        if (active) setCompressionProgress(Math.max(0, Math.min(1, progress)));
      });
      const inputFileName = 'input.webm';
      const outputFileName = 'output_compressed.mp4';
      const bytes = await fetchFile(recordedBlob);
      if (!active) return recordedBlob;
      await ffmpeg.writeFile(inputFileName, bytes);
      const connection = (navigator as Navigator & { connection?: { downlink?: number } }).connection;
      const crfValue = connection?.downlink && connection.downlink < 1 ? '30' : '25';

      const status = await ffmpeg.exec([
        '-i',
        inputFileName,
        '-vf',
        "scale='if(gt(iw,ih),1280,-2)':'if(gt(iw,ih),-2,1280)'",
        '-c:v',
        'libx264',
        '-crf',
        crfValue,
        '-preset',
        'ultrafast',
        '-movflags',
        '+faststart',
        '-loglevel',
        'error',
        outputFileName,
      ]);
      if (status !== 0 || !active) return recordedBlob;
      const data = await ffmpeg.readFile(outputFileName);
      if (!(data instanceof Uint8Array) || !data.length || data.length >= recordedBlob.size) {
        return recordedBlob;
      }
      return new Blob([mediaBytes(data)], { type: 'video/mp4' });
    };

    void compress().then(finish, () => finish(recordedBlob));
    return cleanup;
  }, [recordedBlob, recordingCompleted, onRecordingComplete, stopWebcam]);

  if (!supported || recordingError) {
    return (
      <div
        role="alert"
        className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
      >
        <p>
          {!supported
            ? 'This browser can’t record video. Open the link in another browser or on another device.'
            : committed
              ? 'Recording failed. This reaction can’t be recorded again. Please contact the sender.'
              : 'Recording failed. Checking the link…'}
        </p>
        {onCancel && (
          <Button className="mt-3" variant="outline" onClick={onCancel}>
            Go back
          </Button>
        )}
      </div>
    );
  }

  if (webcamError) {
    return (
      <div className="mt-4">
        <PermissionRequest onRetry={() => setAttempt(value => value + 1)} onCancel={onCancel} />
      </div>
    );
  }

  const remaining = Math.max(0, Math.ceil((maxDuration - recorderDuration) / 1000));
  const progress = Math.round(compressionProgress * 100);

  return (
    <div ref={containerRef} className="text-center">
      {(!isRecording || showPreview) && !recordingCompleted && (
        <div className="relative mx-auto mt-4 aspect-video w-full max-w-md overflow-hidden rounded-2xl bg-neutral-900">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Camera preview"
            className="h-full w-full object-cover"
          />
          {!webcamInitialized ? (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-sm text-white"
            >
              <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
              Allow camera and microphone access in your browser.
            </div>
          ) : showCountdown ? (
            <div
              role="status"
              aria-atomic="true"
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 text-white"
            >
              <span className="text-sm font-semibold">
                {checked ? 'Recording starts in' : 'Checking camera and mic…'}
              </span>
              <span className="text-6xl font-bold tabular-nums">{countdown}</span>
            </div>
          ) : (
            !isRecording && (
              <span
                role="status"
                className="absolute bottom-3 left-3 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white"
              >
                {triggerCountdownSignal ? 'Starting recording…' : 'Preview only'}
              </span>
            )
          )}
        </div>
      )}

      {isRecording && (
        <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white p-2 shadow-sm dark:border-neutral-700 dark:bg-neutral-850">
          <span className="flex items-center gap-2 px-2 text-sm font-semibold text-neutral-900 dark:text-white">
            <span className="size-2.5 rounded-full bg-red-600" aria-hidden="true" />
            <span role="status">Recording</span>
            <span role="timer" className="tabular-nums">
              {remaining}s left
            </span>
          </span>
          <Button
            variant="outline"
            size="sm"
            leftIcon={showPreview ? <EyeOff size={16} /> : <Eye size={16} />}
            onClick={() => setShowPreview(value => !value)}
          >
            {showPreview ? 'Hide preview' : 'Show preview'}
          </Button>
        </div>
      )}

      {isCompressing && (
        <div
          role="status"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-neutral-950/85 px-5 text-center text-white"
        >
          <p className="text-xl font-bold">Preparing your video…</p>
          <progress
            aria-label="Video compression"
            value={progress}
            max={100}
            className="my-3 h-2 w-3/4 max-w-xs rounded-full accent-primary-500"
          />
          <p className="text-sm tabular-nums">{progress}%</p>
        </div>
      )}
    </div>
  );
};

export default WebcamRecorder;
