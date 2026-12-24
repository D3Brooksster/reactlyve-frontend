import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { useState, useRef, useEffect } from 'react';
import { Check, ImagePlus, X } from 'lucide-react';
import { classNames } from '../../utils/classNames';

type MediaType = 'image' | 'video';

interface MediaUploaderProps {
  onMediaSelect: (file: File | null, type?: MediaType) => void;
  onProcessingChange: (processing: boolean) => void;
  maxSizeMB?: number;
  disabled?: boolean;
}

const FFMPEG_CORE_BASE_URL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
const COMPRESSION_THRESHOLD_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30;

function readDuration(file: File): Promise<number | null> {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const finish = (duration: number | null) => {
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => finish(video.duration);
    video.onerror = () => finish(null);
    video.src = url;
  });
}

async function convertVideo(
  file: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void
) {
  const ffmpeg = new FFmpeg();
  const stop = () => ffmpeg.terminate();
  signal.addEventListener('abort', stop);
  let coreURL: string | undefined;
  let wasmURL: string | undefined;
  try {
    coreURL = await toBlobURL(`${FFMPEG_CORE_BASE_URL}/ffmpeg-core.js`, 'text/javascript');
    signal.throwIfAborted();
    wasmURL = await toBlobURL(`${FFMPEG_CORE_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm');
    signal.throwIfAborted();
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpeg.on('progress', ({ progress }) => {
      if (!signal.aborted) onProgress(Math.round(Math.max(0, Math.min(1, progress)) * 100));
    });
    const input = 'input.' + file.name.split('.').pop();
    await ffmpeg.writeFile(input, await fetchFile(file));
    const status = await ffmpeg.exec([
      '-i',
      input,
      '-vf',
      "scale='if(gt(iw,ih),1280,-2)':'if(gt(iw,ih),-2,1280)'",
      '-c:v',
      'libx264',
      '-crf',
      '28',
      '-preset',
      'ultrafast',
      '-movflags',
      '+faststart',
      '-loglevel',
      'error',
      'output.mp4',
    ]);
    if (status !== 0) throw new Error('Conversion failed');
    const output = await ffmpeg.readFile('output.mp4');
    if (!(output instanceof Uint8Array) || !output.length) throw new Error('Invalid video');
    return new File([output], file.name.replace(/\.[^/.]+$/, '_c.mp4'), { type: 'video/mp4' });
  } finally {
    signal.removeEventListener('abort', stop);
    ffmpeg.terminate();
    if (coreURL) URL.revokeObjectURL(coreURL);
    if (wasmURL) URL.revokeObjectURL(wasmURL);
  }
}

const MediaUploader = ({
  onMediaSelect,
  onProcessingChange,
  maxSizeMB = 100,
  disabled = false,
}: MediaUploaderProps) => {
  const input = useRef<HTMLInputElement>(null);
  const processing = useRef<AbortController | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [selected, setSelected] = useState<{ file: File; url: string; type: MediaType } | null>(
    null
  );
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => processing.current?.abort(), []);
  useEffect(
    () => () => {
      if (selected) URL.revokeObjectURL(selected.url);
    },
    [selected]
  );

  const reset = () => {
    processing.current?.abort();
    processing.current = null;
    setPendingName('');
    setProgress(null);
    onProcessingChange(false);
    setSelected(null);
    onMediaSelect(null);
  };

  const selectFile = async (file?: File) => {
    if (!file || disabled || processing.current) return;
    setError('');
    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`Choose a file smaller than ${maxSizeMB} MB.`);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isVideo =
      file.type.startsWith('video/') ||
      ['mov', 'mkv', 'avi', 'mp4', 'webm', 'hvec', 'hevc'].includes(ext);
    if (!isVideo) {
      const isImage =
        file.type.startsWith('image/') ||
        (!file.type && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp'].includes(ext));
      if (!isImage || ['heic', 'heif', 'heics', 'heifs'].includes(ext)) {
        setError('Choose a supported image or video, such as a JPG, PNG or MP4.');
        return;
      }
      setSelected({ file, type: 'image', url: URL.createObjectURL(file) });
      onMediaSelect(file, 'image');
      return;
    }

    // Submit only after confirming the final file is playable and within the duration limit.
    const controller = new AbortController();
    const { signal } = controller;
    processing.current = controller;
    setPendingName(file.name);
    onProcessingChange(true);
    try {
      let ready = file;
      let duration = await readDuration(file);
      if (signal.aborted) return;
      if (duration != null && duration > MAX_VIDEO_SECONDS) {
        setError(`Choose a video up to ${MAX_VIDEO_SECONDS} seconds long.`);
        return;
      }
      if (
        duration === null ||
        ['mov', 'hvec', 'hevc'].includes(ext) ||
        file.size > COMPRESSION_THRESHOLD_BYTES
      ) {
        setProgress(0);
        ready = await convertVideo(file, signal, setProgress);
        if (signal.aborted) return;
        duration = await readDuration(ready);
        if (signal.aborted) return;
      }
      if (duration === null || !Number.isFinite(duration)) {
        setError('We couldn’t read this video. Try an MP4 file.');
        return;
      }
      if (duration > MAX_VIDEO_SECONDS) {
        setError(`Choose a video up to ${MAX_VIDEO_SECONDS} seconds long.`);
        return;
      }
      setSelected({ file: ready, type: 'video', url: URL.createObjectURL(ready) });
      onMediaSelect(ready, 'video');
    } catch {
      if (!signal.aborted) setError('We couldn’t prepare this video. Try a smaller MP4 file.');
    } finally {
      if (!signal.aborted) {
        processing.current = null;
        setPendingName('');
        setProgress(null);
        onProcessingChange(false);
      }
    }
  };

  return (
    <div>
      <input
        type="file"
        ref={input}
        onChange={event => {
          void selectFile(event.target.files?.[0]);
          event.target.value = '';
        }}
        accept="image/*,video/*"
        className="hidden"
        aria-label="Photo or video"
        disabled={disabled}
      />

      {pendingName ? (
        <div className="rounded-xl border border-neutral-200 p-5 dark:border-neutral-700">
          <div role="status">
            <p className="text-sm font-semibold">
              {progress === null
                ? 'Checking your video…'
                : progress === 0
                  ? 'Preparing your video…'
                  : `Compressing video · ${progress}%`}
            </p>
            <p className="my-2 truncate text-sm text-neutral-600 dark:text-neutral-400">
              {pendingName}
            </p>
          </div>
          <progress
            aria-label="Video preparation"
            className="block h-2 w-full accent-primary-600"
            max={100}
            value={progress || undefined}
          />
          <button
            type="button"
            className="mt-2 min-h-10 rounded-lg text-sm font-semibold text-primary-700 hover:underline dark:text-primary-300"
            onClick={reset}
          >
            Cancel
          </button>
        </div>
      ) : selected ? (
        <div className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-700">
          {selected.type === 'video' ? (
            <video
              src={selected.url}
              aria-label="Video preview"
              controls
              playsInline
              className="max-h-64 w-full bg-black object-contain"
            />
          ) : (
            <img
              src={selected.url}
              onError={() => {
                reset();
                setError('We couldn’t display this photo. Try a JPG or PNG.');
              }}
              className="max-h-64 w-full bg-neutral-50 object-contain dark:bg-neutral-900"
              alt="Selected photo preview"
            />
          )}
          <div className="flex items-center gap-3 px-4 py-3">
            <Check
              size={18}
              className="shrink-0 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div className="min-w-0 grow">
              <p className="truncate text-sm font-semibold">{selected.file.name}</p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {selected.type === 'image' ? 'Photo' : 'Video'} ·{' '}
                {(selected.file.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
            <button
              type="button"
              onClick={reset}
              aria-label="Remove attachment"
              className="rounded-full p-3 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              disabled={disabled}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={classNames(
            'flex min-h-40 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-5 text-center text-sm transition-colors disabled:opacity-60',
            dragging
              ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
              : 'border-neutral-300 bg-neutral-50 hover:border-primary-400 dark:border-neutral-600 dark:bg-neutral-900 dark:hover:border-primary-400'
          )}
          onClick={() => input.current?.click()}
          onDragOver={event => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            void selectFile(event.dataTransfer.files[0]);
          }}
          disabled={disabled}
        >
          <ImagePlus
            className="pointer-events-none mb-2 size-7 text-primary-600 dark:text-primary-400"
            aria-hidden="true"
          />
          <span className="pointer-events-none font-semibold">
            <span className="text-primary-700 dark:text-primary-300">Choose a file</span>
            <span className="hidden sm:inline"> or drop it here</span>
          </span>
          <span className="pointer-events-none text-xs text-neutral-600 dark:text-neutral-400">
            Up to {maxSizeMB} MB · Videos up to {MAX_VIDEO_SECONDS} seconds
          </span>
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
};

export default MediaUploader;
