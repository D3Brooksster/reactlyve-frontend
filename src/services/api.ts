import axios from 'axios';
import toast from 'react-hot-toast';
import { GENERAL_ERRORS } from '../components/constants/errorMessages';
import type { PlanId, User } from '../types/user';
import type { EmailReport, EmailSearch, EmailSearchResult } from '../types/emailReport';
import { API_BASE_URL, REPLY_ROUTES, AUTH_ROUTES } from '../components/constants/apiRoutes';

const emailPreferencesPath = '/auth/email-preferences';

// Axios instance for authenticated requests
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Requests will include credentials (cookies) automatically via withCredentials

// Global response error handler
api.interceptors.response.use(
  response => response,
  error => {
    const code = error.response?.data?.code;
    if (code === 'POLICY_REVIEW_REQUIRED' || code === 'POLICY_REVIEW_UNAVAILABLE') {
      window.dispatchEvent(new Event('reactlyve:policy-review'));
      return Promise.reject(error);
    }
    // These actions show their own errors and retry controls.
    const url = error.config?.url ?? '';
    if (
      url === AUTH_ROUTES.LOGOUT ||
      url === emailPreferencesPath ||
      url.startsWith('/admin/email-communications') ||
      code === 'SUBSCRIPTION_AGREEMENT_REQUIRED' ||
      code === 'SUBSCRIPTION_AGREEMENT_UNAVAILABLE' ||
      url.endsWith('/verify-passcode') ||
      url.startsWith('/reactions/init/') ||
      /^\/reactions\/[^/]+\/video$/.test(url)
    ) {
      return Promise.reject(error);
    }
    let errorMessage = GENERAL_ERRORS.SOMETHING_WENT_WRONG;

    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      errorMessage = GENERAL_ERRORS.TIMEOUT;
    } else if (!error.response) {
      errorMessage = GENERAL_ERRORS.NETWORK_ERROR;
    } else {
      const status = error.response.status;
      if (status >= 500) {
        errorMessage = GENERAL_ERRORS.SERVER_ERROR;
      } else if (status === 404) {
        errorMessage = GENERAL_ERRORS.NOT_FOUND;
      } else if (status === 403) {
        errorMessage = GENERAL_ERRORS.FORBIDDEN;
      }
    }

    if (error.response?.status !== 401) {
      toast.error(errorMessage);
    }
    return Promise.reject(error);
  }
);

// ------------------ AUTH API ------------------
// Note: Backend's /auth/user now returns user object with camelCase keys
// (e.g., response.data.user.googleId, response.data.user.createdAt)
export const authApi = {
  getUser: () => api.get(AUTH_ROUTES.USER),
  logout: () => api.post(AUTH_ROUTES.LOGOUT, undefined, { timeout: 10_000 }),
};

// ------------------ MESSAGES API ------------------
// Note: Backend responses for getAll, getById now return objects with camelCase keys
// (e.g., message.createdAt, message.imageUrl, message.reactions: [{ videoUrl, createdAt }])
export const messagesApi = {
  createWithFormData: async (formData: FormData) => {
    // FormData keys (content, passcode) should be lowercase to match backend expectation
    return api.post('/messages/send', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  getAll: () => api.get('/messages'),
  getById: (id: string) => api.get(`/messages/${id}`),
  delete: (id: string) => api.delete(`/messages/${id}/delete`),
  getByShareableLink: (linkId: string) => {
    const publicApi = axios.create({
      baseURL: API_BASE_URL,
      headers: { 'Content-Type': 'application/json' },
      timeout: 5000, // It's good practice to have a timeout for public APIs
    });

    const encodedLinkId = linkId.includes('http') ? encodeURIComponent(linkId) : linkId;
    // Backend for this route also returns camelCased message objects if passcode not required
    return publicApi.get(`/messages/shared/${encodedLinkId}`);
  },
  verifyPasscode: (messageId: string, passcode: string) => {
    const publicApi = axios.create({
      baseURL: API_BASE_URL,
      headers: { 'Content-Type': 'application/json' },
    });
    // Backend expects { passcode: "value" } (lowercase)
    // Backend returns camelCased message object upon success
    return publicApi.post(`/messages/${messageId}/verify-passcode`, { passcode });
  },
  updateMessageDetails: async (
    messageId: string,
    data: { reaction_length?: number; passcode?: string | null }
  ) => {
    return api.put(`/messages/${messageId}`, data);
  },
  submitForManualReview: (messageId: string) => api.post(`/messages/${messageId}/manual-review`),
};

export const messageLinksApi = {
  create: (messageId: string, onetime?: boolean, idempotencyKey?: string) =>
    api.post(`/messages/${messageId}/links`, { onetime, idempotencyKey }),
  list: (messageId: string) => api.get(`/messages/${messageId}/links`),
  delete: (linkId: string) => api.delete(`/messages/links/${linkId}`),
};

// ------------------ REACTIONS API ------------------
export const reactionsApi = {
  init: (messageId: string, sessionId: string, name: string, linkId: string, passcode: string | undefined, recordingReady: true) => {
    return api.post(`/reactions/init/${messageId}`, {
      sessionid: sessionId,
      name,
      linkId,
      oneTake: true,
      recordingReady,
      passcode,
    }, { timeout: 8000 });
  },

  uploadVideoToReaction: (reactionId: string, video: Blob) => {
    const formData = new FormData();
    formData.append('video', video, video.type.startsWith('video/mp4') ? 'reaction.mp4' : 'reaction.webm');
    // Backend returns { success, message, videoUrl } (camelCase)
    return api.put(`/reactions/${reactionId}/video`, formData, {
      timeout: 120_000,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // Backend for getByMessageId now returns objects with camelCase keys
  // (e.g., reaction.videoUrl, reaction.createdAt)
  getByMessageId: (messageId: string) => api.get(`/reactions/message/${messageId}`),
  // Backend for getById now returns object with camelCase keys
  getById: (id: string) => api.get(`/reactions/${id}`),
  deleteReactionById: (reactionId: string) => api.delete(`/reactions/${reactionId}/delete`),
  deleteAllForMessage: (messageId: string) => api.delete(`/messages/${messageId}/reactions/delete`),
  submitForManualReview: (reactionId: string) => api.post(`/reactions/${reactionId}/manual-review`),
};

// ------------------ REPLIES API ------------------
export const repliesApi = {
  sendText: (reactionId: string, text: string) => {
    const publicApi = axios.create({
      baseURL: API_BASE_URL,
      headers: { 'Content-Type': 'application/json' },
    });
    // Backend expects { text: "value" } (lowercase)
    return publicApi.post(REPLY_ROUTES.UPLOAD(reactionId), { text });
  },
  sendMedia: (reactionId: string, media: Blob, text?: string) => {
    const formData = new FormData();
    formData.append('media', media, 'reply.webm');
    if (text) formData.append('text', text);
    return api.post(REPLY_ROUTES.UPLOAD_MEDIA(reactionId), formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// ------------------ ADMIN API ------------------

type PlanAssignment =
  | { plan: Exclude<PlanId, 'custom'> }
  | { plan: 'special-occasion'; expectedCredits: number };

// Interface for the payload sent to updateUserLimits, using snake_case
interface UpdateUserLimitsPayload {
  max_messages_per_month?: number | null;
  max_reactions_per_month?: number | null;
  max_reactions_per_message?: number | null;
  last_usage_reset_date?: string | null; // Should be an ISO date string
}

interface UpdateUserModerationPayload {
  moderate_images?: boolean;
  moderate_videos?: boolean;
}

// Note: Backend responses for getUsers and updateUserRole now return user objects with camelCase keys
// (e.g., user.googleId, user.createdAt)
export const adminApi = {
  getEmailReport: (signal: AbortSignal) =>
    api.get<EmailReport>('/admin/email-communications/overview', { signal, timeout: 30000 }),
  searchEmailAccounts: (search: EmailSearch, signal: AbortSignal) =>
    api.post<EmailSearchResult>('/admin/email-communications/search', search, {
      signal,
      timeout: 30000,
    }),
  getUsers: () => api.get('/admin/users'),
  updateUserRole: (userId: string, role: User['role']) =>
    api.put(`/admin/users/${userId}/role`, { role }),
  updateUserPlan: (userId: string, assignment: PlanAssignment) =>
    api.put<{ user: User }>(`/admin/users/${userId}/plan`, assignment),
  deleteUser: (userId: string) => api.delete(`/admin/users/${userId}`),
  getStats: () => api.get('/admin/stats'), // Assuming this endpoint returns data; check its casing if complex.
  getUserDetails: async (userId: string) => {
    const res = await api.get(`/admin/users/${userId}/details`);
    return res;
  },
  updateUserLimits: async (userId: string, limits: UpdateUserLimitsPayload) => {
    const response = await api.put(`/admin/users/${userId}/limits`, limits);
    return response;
  },
  // The backend does not expose a dedicated /moderation endpoint.
  // Moderation flags are updated via the same limits route.
  updateUserModeration: async (userId: string, moderation: UpdateUserModerationPayload) => {
    const response = await api.put(`/admin/users/${userId}/limits`, moderation);
    return response;
  },
  getModerationSummary: async () => {
    const res = await api.get('/admin/moderation/pending-counts');
    return res;
  },
  getUserPendingModeration: async (userId: string) => {
    const res = await api.get(`/admin/users/${userId}/pending-moderation`);
    return res;
  },
};

// ------------------ PROFILE API ------------------
export interface EmailPreferences {
  available: boolean;
  reactionReady: boolean;
  marketingSuppressed: boolean;
}

// Note: Backend response for getProfileMe now returns user object with camelCase keys
// (e.g., user.googleId, user.createdAt)
export const profileApi = {
  getProfileMe: () => api.get('/profile/me'),
  getEmailPreferences: (signal: AbortSignal) =>
    api.get<EmailPreferences>(emailPreferencesPath, { signal, timeout: 5000 }),
  setReactionEmail: (reactionReady: boolean) =>
    api.put<EmailPreferences>(emailPreferencesPath, { reactionReady }, { timeout: 10_000 }),
  stopMarketingEmails: () =>
    api.put<EmailPreferences>(emailPreferencesPath, { marketingSuppressed: true }, { timeout: 10_000 }),
  deleteProfileMe: () => api.delete('/profile/me'),
};

export default api;
