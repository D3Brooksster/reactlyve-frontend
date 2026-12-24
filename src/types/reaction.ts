import type { Reply } from './message';

export type ReactionDeliveryStatus = 'opened' | 'processing' | 'ready' | 'unavailable' | 'received';

export interface Reaction {
  id: string;
  messageId: string;
  videoUrl?: string | null;
  hasVideo?: boolean;
  hasReply?: boolean;
  deliveryStatus?: ReactionDeliveryStatus;
  thumbnailUrl?: string;
  duration: number;
  name?: string;
  createdAt: string;
  updatedAt: string;
  moderation_status?: string | null;
  moderation_details?: string | null;
  /** Normalized camelCase fields */
  moderationStatus?: string | null;
  moderationDetails?: string | null;
  downloadUrl?: string;
  replies?: Reply[];
}

export interface ReactionUploadData {
  messageId: string;
  video: Blob;
  name?: string;
}

