import { CircleAlert, CirclePlay, Clock, Hourglass, MailOpen, MessageCircle } from 'lucide-react';
import type { MessageWithReactions } from '../../types/message';
import type { Reaction, ReactionDeliveryStatus } from '../../types/reaction';

type Status = ReactionDeliveryStatus | 'waiting';

const neutral = 'text-neutral-600 dark:text-neutral-300';
const states = {
  waiting: { label: 'Awaiting a reaction', icon: Clock, color: neutral },
  opened: { label: 'Opened', icon: MailOpen, color: neutral },
  processing: { label: 'Processing', icon: Hourglass, color: 'text-amber-800 dark:text-amber-300' },
  ready: { label: 'Ready to watch', icon: CirclePlay, color: 'text-secondary-800 dark:text-secondary-300' },
  received: { label: 'Reply received', icon: MessageCircle, color: 'text-primary-700 dark:text-primary-300' },
  unavailable: { label: 'Video unavailable', icon: CircleAlert, color: 'text-red-700 dark:text-red-300' },
};

// Older list responses contain just the initialized reaction ID. Only an
// explicit delivery state or confirmed media can establish video availability.
export function reactionStatus(reaction: Reaction): ReactionDeliveryStatus {
  if (reaction.deliveryStatus && Object.prototype.hasOwnProperty.call(states, reaction.deliveryStatus)) {
    return reaction.deliveryStatus;
  }
  const moderation = reaction.moderationStatus ?? reaction.moderation_status;
  if (moderation === 'rejected') return 'unavailable';
  if (reaction.hasVideo ?? !!reaction.videoUrl) {
    return moderation && !['approved', 'not_required'].includes(moderation)
      ? 'processing'
      : 'ready';
  }
  return reaction.hasReply || reaction.replies?.length ? 'received' : 'opened';
}

export function DeliveryStatus({ status, count }: { status: Status; count?: number }) {
  const { label, color, icon: Icon } = states[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${color}`}>
      <Icon className="shrink-0" size={16} aria-hidden />
      {label}
      {count !== undefined && <span className="tabular-nums">({count})</span>}
    </span>
  );
}

export function MessageDelivery({ message }: { message: MessageWithReactions }) {
  if (!message.reactions.length) {
    return <DeliveryStatus status={message.viewed ? 'opened' : 'waiting'} />;
  }

  const counts = new Map<ReactionDeliveryStatus, number>();
  for (const reaction of message.reactions) {
    const status = reactionStatus(reaction);
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }

  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {[...counts].map(([status, count]) => (
        <DeliveryStatus
          key={status}
          status={status}
          count={message.reactions.length > 1 ? count : undefined}
        />
      ))}
    </span>
  );
}
