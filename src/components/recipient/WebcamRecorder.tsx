import { FFmpeg, type FileData } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import useWebcam from '../../hooks/useWebcam';
import useMediaRecorder from '../../hooks/useMediaRecorder';
import Button from '../common/Button';
import PermissionRequest from './PermissionRequest';
import { supportsMediaRecording } from '../../utils/validators';

interface WebcamRecorderProps {
  onRecordingComplete: (blob: Blob) => void;
  onCancel?: () => void;
  maxDuration?: number;
  countdownDuration?: number;
  onCountdownComplete?: () => void;
  triggerCountdownSignal?: boolean;
  onRecordingStatusChange?: (isRecording: boolean) => void;
  onReadyChange?: (isReady: boolean) => void;
}

const FFMPEG_CORE_BASE_URL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
const COMPRESSION_THRESHOLD_BYTES = 10 * 1024 * 1024;

const WebcamRecorder = ({
  onRecordingComplete,
  onCancel,
  maxDuration = 15000,
  countdownDuration = 5,
  onCountdownComplete,
  triggerCountdownSignal,
  onRecordingStatusChange,
  onReadyChange,
}: WebcamRecorderProps) => {
  const [ffmpeg] = useState(() => new FFmpeg());
  const containerRef = useRef<HTMLDivElement>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [countdown, setCountdown] = useState(countdownDuration);
  const [webcamInitialized, setWebcamInitialized] = useState(false);
  const [recordingCompleted, setRecordingCompleted] = useState(false);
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
    error: recordingError,
    duration: recorderDuration,
  } = useMediaRecorder({ stream, maxDuration });
  const isRecording = recordingStatus === 'recording';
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
    onReadyChange?.(webcamInitialized && !!stream);
  }, [webcamInitialized, stream, onReadyChange]);

  useEffect(() => {
    if (showCountdown) containerRef.current?.scrollIntoView({ block: 'center' });
  }, [showCountdown]);

  useEffect(() => {
    if (!showCountdown || !stream) return;
    const timer = window.setTimeout(() => {
      setCountdown(countdown - 1);
      if (countdown === 1) startRecording();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [showCountdown, countdown, stream, startRecording]);

  useEffect(() => {
    onRecordingStatusChange?.(isRecording);
  }, [isRecording, onRecordingStatusChange]);

  useEffect(() => {
    if (isRecording) onCountdownComplete?.();
  }, [isRecording, onCountdownComplete]);

  useEffect(() => {
    if (recordingError && stream) stopWebcam();
  }, [recordingError, stream, stopWebcam]);

  useEffect(() => {
    if (!webcamInitialized) return;
    let active = true;
    const load = async () => {
      try {
        const coreURL = await toBlobURL(
          `${FFMPEG_CORE_BASE_URL}/ffmpeg-core.js`,
          'text/javascript'
        );
        const wasmURL = await toBlobURL(
          `${FFMPEG_CORE_BASE_URL}/ffmpeg-core.wasm`,
          'application/wasm'
        );
        if (active) await ffmpeg.load({ coreURL, wasmURL });
      } catch (error) {
        // Compression is optional. The original video can still be sent.
        console.warn('Video compression is unavailable', error);
      }
    };
    void load();
    return () => {
      active = false;
      ffmpeg.terminate();
    };
  }, [ffmpeg, webcamInitialized]);

  useEffect(() => {
    if (recordingStatus !== 'stopped' || !recordedBlob || recordingCompleted) return;
    setRecordingCompleted(true);
    stopWebcam();

    const process = async (blob: Blob) => {
      if (blob.size <= COMPRESSION_THRESHOLD_BYTES || !ffmpeg.loaded) return blob;

      setIsCompressing(true);
      try {
        ffmpeg.on('progress', ({ progress }) =>
          setCompressionProgress(Math.max(0, Math.min(1, progress)))
        );
        const inputFileName = 'input.webm';
        const outputFileName = 'output_compressed.mp4';
        await ffmpeg.writeFile(inputFileName, await fetchFile(blob));
        const connection = (navigator as Navigator & { connection?: { downlink?: number } })
          .connection;
        const crfValue = connection?.downlink && connection.downlink < 1 ? '30' : '25';

        const ffmpegCommand = [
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
        ];
        await ffmpeg.exec(ffmpegCommand);
        const data: FileData = await ffmpeg.readFile(outputFileName);
        await ffmpeg.deleteFile(inputFileName);
        await ffmpeg.deleteFile(outputFileName);
        if (data instanceof Uint8Array && data.length > 0) {
          return new Blob([data.buffer], { type: 'video/mp4' });
        }
      } catch (error) {
        console.warn('Compression failed. Using the original recording.', error);
      } finally {
        setIsCompressing(false);
      }
      return blob;
    };

    void process(recordedBlob).then(onRecordingComplete);
  }, [ffmpeg, recordingStatus, recordedBlob, recordingCompleted, onRecordingComplete, stopWebcam]);

  if (!supported || recordingError) {
    return (
      <div
        role="alert"
        className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
      >
        <p>
          {!supported
            ? 'This browser can’t record video. Open the link in another browser or on another device.'
            : 'Recording failed. This reaction can’t be recorded again. Please contact the sender.'}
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
              <span className="text-sm font-semibold">Recording starts in</span>
              <span className="text-6xl font-bold tabular-nums">{countdown}</span>
            </div>
          ) : (
            !isRecording && (
              <span
                role="status"
                className="absolute bottom-3 left-3 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white"
              >
                Preview only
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
