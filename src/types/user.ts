export type PlanId = 'free' | 'plus' | 'creator' | 'custom';

export interface User {
    id: string;
    googleId?: string | null;
    email: string;
    name: string;
    picture?: string;
    role: 'user' | 'admin' | 'guest';
    planId?: PlanId;
    specialOccasionCredits?: number;
    lastLogin: string; // Changed from last_login
    blocked: boolean;
    policyReview?: 'current' | 'required' | 'unavailable';
    createdAt?: string;
    updatedAt?: string;
    maxMessagesPerMonth: number | null;
    currentMessagesThisMonth: number | null;
    maxReactionsPerMonth: number | null;
    reactionsReceivedThisMonth: number; // Added
    lastUsageResetDate: string | null;
    maxReactionsPerMessage: number | null;
    moderateImages?: boolean;
    moderateVideos?: boolean;
    pendingManualReviews?: number;
}
