import { type Dispatch, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Copy,
  Image,
  Link2,
  LockKeyhole,
  MailOpen,
  MessageCircle,
  Plus,
  Trash2,
  Video,
} from 'lucide-react';
import type { MessageWithReactions } from '../../types/message';
import { formatDate } from '../../utils/formatters';
import { normalizeMessage } from '../../utils/normalizeKeys';
import LoadingSpinner from '../common/LoadingSpinner';
import LinksModal from './LinksModal';
import { MessageDelivery } from './DeliveryStatus';
import { copyText } from './clipboard';

interface MessageListProps {
  messages: MessageWithReactions[];
  onDeleteMessage: Dispatch<MessageWithReactions>;
  loading: boolean;
  refreshing: boolean;
}

export default function MessageList({
  messages,
  onDeleteMessage,
  loading,
  refreshing,
}: MessageListProps) {
  const [managing, setManaging] = useState<MessageWithReactions | null>(null);
  const [revoked, setRevoked] = useState<string[]>([]);

  if (loading) {
    return (
      <div role="status" className="flex justify-center py-16">
        <LoadingSpinner />
        <span className="sr-only">Loading messages</span>
      </div>
    );
  }

  if (!messages.length) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white px-5 py-16 text-center dark:border-neutral-700 dark:bg-neutral-850">
        <MailOpen
          className="mx-auto mb-5 -rotate-6 text-primary-600 dark:text-primary-400"
          strokeWidth={1.6}
          size={56}
          aria-hidden
        />
        <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
          No messages yet
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-neutral-600 dark:text-neutral-300">
          Create a surprise and share the link. You’ll find your messages and any reactions here.
        </p>
        <Link to="/create" className="btn btn-primary mt-6">
          <Plus size={18} aria-hidden />
          Create a message
        </Link>
      </div>
    );
  }

  return (
    <>
      <h2 className="mb-3 text-xl font-bold tracking-tight text-neutral-900 dark:text-white">
        Your messages
      </h2>
      <ul className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-700 dark:border-neutral-700 dark:bg-neutral-850">
        {messages.map(raw => {
          const message: MessageWithReactions = normalizeMessage(raw);
          const reusableLink = message.singleUseOnly || message.onetime ? null : message.shareableLink;
          const Icon = message.videoUrl ? Video : message.imageUrl ? Image : MessageCircle;
          const title =
            message.content?.trim() ||
            (message.videoUrl ? 'Video message' : message.imageUrl ? 'Photo message' : 'Message');
          return (
            <li
              key={message.id}
              className="flex flex-col gap-3 p-4 sm:px-6 md:flex-row md:items-center md:gap-6 md:py-5"
            >
              <Link
                to={`/message/${message.id}`}
                className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg sm:gap-4"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-300">
                  <Icon size={21} aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-1.5 font-semibold text-neutral-900 group-hover:text-primary-600 dark:text-white dark:group-hover:text-primary-400">
                    <span className="truncate">{title}</span>
                    <ArrowUpRight
                      className="shrink-0 text-neutral-500 dark:text-neutral-400"
                      size={16}
                      aria-hidden
                    />
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 sm:text-sm dark:text-neutral-400">
                    <time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time>
                    {message.special_occasion_reactions_used != null && <span className="font-bold text-primary-700 dark:text-primary-300">Special Occasion</span>}
                    {message.singleUseOnly && <span>One-time only</span>}
                    {(message.hasPasscode || message.passcode || message.requiresPasscode) && (
                      <span className="inline-flex items-center gap-1">
                        <LockKeyhole size={13} aria-hidden /> Protected
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex">
                    <MessageDelivery message={message} />
                  </div>
                </div>
              </Link>
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                {reusableLink && !revoked.includes(reusableLink) && (
                  <button
                    onClick={() => copyText(reusableLink, 'Link')}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-primary-700 hover:bg-primary-50 sm:px-3 dark:text-primary-300 dark:hover:bg-primary-900/30"
                  >
                    <Copy size={16} aria-hidden /> Copy link
                  </button>
                )}
                <button
                  onClick={() => setManaging(message)}
                  disabled={refreshing}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 hover:bg-neutral-100 sm:px-3 dark:hover:bg-neutral-700"
                >
                  <Link2 size={17} aria-hidden /> Manage links
                </button>
                <button
                  className="ml-auto grid size-10 place-items-center rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                  title="Delete message"
                  disabled={refreshing}
                  aria-label={`Delete message “${title.slice(0, 60)}”`}
                  onClick={() => onDeleteMessage(message)}
                >
                  <Trash2 size={17} aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {managing && (
        <LinksModal
          isOpen
          onClose={() => setManaging(null)}
          shareableLink={managing.shareableLink}
          onPrimaryDeleted={url => setRevoked(previous => [...previous, url])}
          messageId={managing.id}
          singleUseOnly={managing.singleUseOnly}
          passcode={managing.passcode}
        />
      )}
    </>
  );
}
