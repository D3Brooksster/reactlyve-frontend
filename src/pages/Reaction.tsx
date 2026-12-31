import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import Button from '../components/common/Button';
import DashboardLayout from '../layouts/DashboardLayout';
import { messagesApi, reactionsApi } from '../services/api';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ReactionContent from '../components/dashboard/ReactionContent';
import type { Reaction } from '../types/reaction';
import { normalizeReaction, normalizeMessage } from '../utils/normalizeKeys';
import { formatDateTime } from '../utils/formatters';
import { resourceUnavailable } from '../utils/resourceUnavailable';

export default function ReactionPage() {
  const { reactionId } = useParams<{ reactionId: string }>();
  return <ReactionDetails key={reactionId} reactionId={reactionId} />;
}

function ReactionDetails({ reactionId }: { reactionId?: string }) {
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [repliesUnavailable, setRepliesUnavailable] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setRefreshFailed(false);
      setRepliesUnavailable(false);
      try {
        if (!reactionId) return;
        const { data } = await reactionsApi.getById(reactionId);
        if (!active) return;
        if (!data) {
          setReaction(null);
          return;
        }
        const normalized = normalizeReaction(data);
        const messageId = normalized.messageId || normalized.messageid;
        // Older reaction responses omit moderation details or replies.
        if (messageId && (!normalized.deliveryStatus || !Array.isArray(data.replies))) {
          try {
            const response = await messagesApi.getById(messageId);
            const parent = normalizeMessage(response.data);
            const fromParent = parent?.reactions?.find(
              (r: Reaction) => r.id === (normalized.id || reactionId)
            );
            if (fromParent) {
              if (fromParent.replies?.length) normalized.replies = fromParent.replies;
              normalized.deliveryStatus ??= fromParent.deliveryStatus;
              normalized.moderationStatus ??= fromParent.moderationStatus;
              normalized.moderationDetails ??= fromParent.moderationDetails;
            }
          } catch {
            if (active) setRepliesUnavailable(true);
          }
        }
        if (active) setReaction({ ...normalized, messageId });
      } catch (error) {
        if (!active) return;
        if (resourceUnavailable(error)) setReaction(null);
        setRefreshFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [reactionId, refresh]);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl">
        <Link
          to={reaction?.messageId ? `/message/${reaction.messageId}` : '/dashboard'}
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-neutral-600 hover:underline dark:text-neutral-300"
        >
          <ArrowLeft size={16} aria-hidden />{' '}
          {reaction?.messageId ? 'Back to message' : 'Dashboard'}
        </Link>
        {loading && !reaction ? (
          <div className="flex justify-center py-12" role="status">
            <LoadingSpinner />
            <span className="sr-only">Loading reaction</span>
          </div>
        ) : !reaction ? (
          <p role="alert">We couldn’t load this reaction. It may no longer be available.</p>
        ) : (
          <article
            key={reaction.id}
            className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6 dark:border-neutral-700 dark:bg-neutral-850"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
                  {reaction.name ? `Reaction from ${reaction.name}` : 'Reaction'}
                </h1>
                <time
                  dateTime={reaction.createdAt}
                  className="mt-1 block text-sm text-neutral-600 dark:text-neutral-400"
                >
                  {formatDateTime(reaction.createdAt)}
                </time>
              </div>
              <Button
                size="sm"
                variant="outline"
                isLoading={loading}
                onClick={() => setRefresh(value => value + 1)}
                leftIcon={<RefreshCw size={16} aria-hidden />}
              >
                Refresh
              </Button>
            </div>
            <ReactionContent reaction={reaction} />
            {refreshFailed && (
              <p role="alert" className="mt-3 text-sm">Couldn’t refresh. Showing the last reaction.</p>
            )}
            {repliesUnavailable && (
              <p role="status" className="mt-3 text-sm">
                Some replies may be missing. Refresh to try again.
              </p>
            )}
          </article>
        )}
      </div>
    </DashboardLayout>
  );
}
