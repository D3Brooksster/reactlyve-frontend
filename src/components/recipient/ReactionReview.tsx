import { useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react';
import Button from '../common/Button';

export type UploadStatus = 'uploading' | 'failed' | 'confirmed';

interface ReactionReviewProps {
  recording: Blob;
  uploadStatus: UploadStatus;
  retryUpload: () => void;
}

export default function ReactionReview({ recording, uploadStatus, retryUpload }: ReactionReviewProps) {
  const [url, setUrl] = useState('');
  const [playbackFailed, setPlaybackFailed] = useState(false);

  // Playback stays local to this page, independent of network and moderation delays.
  useEffect(() => {
    if (!URL.createObjectURL) {
      setPlaybackFailed(true);
      return;
    }
    const localUrl = URL.createObjectURL(recording);
    setUrl(localUrl);
    return () => URL.revokeObjectURL(localUrl);
  }, [recording]);

  return (
    <section
      aria-labelledby="reaction-review"
      className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-700"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="reaction-review" className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">
          Your first reaction
        </h2>
        {uploadStatus === 'confirmed' && (
          <span role="status" className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            <CheckCircle2 size={16} aria-hidden="true" /> Reaction uploaded
          </span>
        )}
      </div>

      {uploadStatus === 'uploading' && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-200">
          <LoaderCircle size={18} aria-hidden="true" className="shrink-0 animate-spin" />
          Uploading your reaction… Keep this tab open.
        </p>
      )}
      {uploadStatus === 'failed' && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-semibold">We couldn’t confirm your upload.</p>
            <p className="mt-1">Keep this tab open. Retrying sends the same recording.</p>
          </div>
          <Button type="button" leftIcon={<RefreshCw size={16} />} onClick={retryUpload}>
            Retry upload
          </Button>
        </div>
      )}

      {playbackFailed ? (
        <p role="status" className="mt-3 rounded-xl bg-neutral-50 p-4 text-sm dark:bg-neutral-800">
          This browser can’t play your recording here.
        </p>
      ) : url && (
        <video
          src={url}
          aria-label="Review your reaction"
          controls
          playsInline
          preload="metadata"
          className="mt-4 max-h-[55dvh] w-full rounded-xl bg-neutral-950"
          onError={() => setPlaybackFailed(true)}
        />
      )}
      <p className="mt-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
        {playbackFailed ? '' : 'You can replay your reaction while this page is open. '}
        You can’t re-record or delete it.
      </p>
    </section>
  );
}
