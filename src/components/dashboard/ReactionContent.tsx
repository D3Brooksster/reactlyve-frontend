import { Download } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { reactionsApi } from '../../services/api';
import type { Reaction } from '../../types/reaction';
import { formatDateTime } from '../../utils/formatters';
import { getTransformedCloudinaryUrl } from '../../utils/mediaHelpers';
import MediaReview from './MediaReview';
import { DeliveryStatus, reactionStatus } from './DeliveryStatus';
import VideoPlayer from './VideoPlayer';

// Mount each player once, including for keyboard users who reach it before scrolling.
function DeferredMedia({ label, children }: {
  label: 'reaction video' | 'video reply' | 'audio reply';
  children: ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const [mounted, setMounted] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const node = container.current;
    if (!node) return;
    if (mounted) {
      if (restoreFocus.current) node.querySelector<HTMLElement>('button, audio')?.focus();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        restoreFocus.current = node.contains(document.activeElement);
        setMounted(true);
      }
    }, { rootMargin: '400px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [mounted]);

  return (
    <div ref={container}>
      {mounted ? children : (
        <button
          type="button"
          className={label === 'audio reply'
            ? 'h-[54px] w-full rounded-lg bg-neutral-100 dark:bg-neutral-800'
            : 'aspect-video w-full rounded-lg bg-black text-white'}
          onClick={() => {
            restoreFocus.current = true;
            setMounted(true);
          }}
        >
          Load {label}
        </button>
      )}
    </div>
  );
}

export function DownloadLink({ url, label }: { url: string; label: string }) {
  return (
    <a
      href={url}
      download
      className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary-700 hover:underline dark:text-primary-300"
    >
      <Download size={16} aria-hidden /> Download {label}
    </a>
  );
}

export default function ReactionContent({ reaction }: { reaction: Reaction }) {
  const delivery = reactionStatus(reaction);
  const status = delivery === 'ready' && !reaction.videoUrl ? 'unavailable' : delivery;
  const moderation = reaction.moderationStatus ?? reaction.moderation_status;
  return (
    <>
      <div role="status" aria-label="Reaction delivery" className="mb-3 flex">
        <DeliveryStatus status={status} />
      </div>
      {moderation === 'rejected' ||
      (status === 'processing' && (moderation === 'manual_review' || moderation === 'pending')) ? (
        <MediaReview
          status={moderation}
          details={reaction.moderationDetails}
          requestReview={() => reactionsApi.submitForManualReview(reaction.id)}
        />
      ) : status === 'ready' && reaction.videoUrl ? (
        <>
          <DeferredMedia label="reaction video">
            <VideoPlayer
              src={getTransformedCloudinaryUrl(reaction.videoUrl, 0)}
              poster={reaction.thumbnailUrl}
              className="aspect-video w-full"
              initialDurationSeconds={reaction.duration}
              preload="none"
            />
          </DeferredMedia>
          {reaction.downloadUrl && <DownloadLink url={reaction.downloadUrl} label="reaction" />}
        </>
      ) : status === 'opened' ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          The recipient opened the message. No video has arrived yet.
        </p>
      ) : null}

      {!!reaction.replies?.length && (
        <section className="mt-4 border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <h3 className="font-semibold">Replies</h3>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-700">
            {reaction.replies.map(reply => (
              <li key={reply.id} className="min-w-0 py-3 last:pb-0">
                <time
                  dateTime={reply.createdAt}
                  className="mb-2 block text-xs text-neutral-600 dark:text-neutral-400"
                >
                  {formatDateTime(reply.createdAt)}
                </time>
                {reply.mediaUrl && reply.mediaType?.startsWith('video') && (
                  <DeferredMedia label="video reply">
                    <VideoPlayer
                      src={getTransformedCloudinaryUrl(reply.mediaUrl, 0)}
                      poster={reply.thumbnailUrl || undefined}
                      className="aspect-video w-full"
                      initialDurationSeconds={reply.duration}
                      preload="none"
                    />
                  </DeferredMedia>
                )}
                {reply.mediaUrl && reply.mediaType?.startsWith('audio') && (
                  <DeferredMedia label="audio reply">
                    <audio
                      controls
                      preload="none"
                      src={reply.mediaUrl}
                      className="w-full"
                      aria-label="Audio reply"
                    />
                  </DeferredMedia>
                )}
                {reply.downloadUrl && <DownloadLink url={reply.downloadUrl} label="reply" />}
                {reply.text && <p className="break-words whitespace-pre-wrap">{reply.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
