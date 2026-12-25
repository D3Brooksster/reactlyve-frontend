import type { Reaction } from './reaction';

export interface Message {
  id: string;
  userId?: string;
  senderId: string;
  reactionId?: string;
  content: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  hasPasscode?: boolean;
  requiresPasscode?: boolean;
  passcode?: string;
  shareableLink?: string | null;
  singleUseOnly?: boolean;
  link?: string;
  url?: string;
  viewCount?: number;
  viewed?: boolean; // deprecated, use linkViewed
  linkViewed?: boolean;
  onetime?: boolean;
  linkId?: string;
  createdAt: string;
  updatedAt?: string;
  videoUrl?: string | null;
  mediaType?: 'image' | 'video';
  duration?: number;
  downloadUrl?: string;
  reaction_length?: number;
  max_reactions_allowed?: number | null; // Add this line
  special_occasion_reactions_used?: number | null;
  reactions_used?: number;
  reactions_remaining?: number;
  moderation_status?: string | null;
  moderation_details?: string | null;
  isreply?: string;
  sender?: {
    name: string;
    picture?: string;
  };
  passcodeVerified?: boolean;
  replies?: Reply[];
  reactions?: Reaction[];
}

export interface Reply {
  id: string;
  text: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  thumbnailUrl?: string | null;
  duration?: number;
  downloadUrl?: string;
  createdAt: string;
}

export interface MessageFormData {
  message: string;
  image?: File | null;
  hasPasscode: boolean;
  passcode?: string;
}

export interface MessageWithReactions extends Message {
  reactions: Reaction[];
}

export interface MessageLink {
  id: string;
  onetime: boolean;
  viewed: boolean; // deprecated, use linkViewed
  linkViewed?: boolean;
  createdAt: string;
  updatedAt: string;
}
