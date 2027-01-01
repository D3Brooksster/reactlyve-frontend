import { API_BASE_URL } from '../components/constants/apiRoutes';

export interface ReminderReview {
  review: true;
  form: number;
  privacy: number;
}

interface ReminderOffer {
  form: number;
  privacy: number;
  label: string;
  days: number;
}

export type Invitation = ReminderOffer | ReminderReview;

export type InvitationResult = 'confirmed' | 'requested' | 'unchanged' | 'unavailable';

const endpoint = `${API_BASE_URL}/auth/email-invitation`;
const options: RequestInit = {
  credentials: 'include',
  cache: 'no-store',
  redirect: 'error',
  referrerPolicy: 'no-referrer',
};

export async function loadInvitation(): Promise<Invitation | null> {
  try {
    const response = await fetch(endpoint, { ...options, signal: AbortSignal.timeout(12000) });
    if (response.status !== 200) return null;
    const data = await response.json();
    const { form, privacy, days, label } = data;
    if (!Number.isSafeInteger(form) || form < 1 || !Number.isSafeInteger(privacy) || privacy < 1)
      return null;
    if ('review' in data) {
      return data.review === true && Object.keys(data).length === 3
        ? { review: true, form, privacy }
        : null;
    }
    if (
      !Number.isSafeInteger(days) ||
      days < 0 ||
      typeof label !== 'string' ||
      !label.trim() ||
      label.length > 180
    )
      return null;
    return { form, privacy, days, label };
  } catch {
    // The invitation must never delay access or substitute unapproved wording.
    return null;
  }
}

// The server arbitrates concurrent sign-ins. This only records that the
// reminder review is being shown, without submitting a contact choice.
export async function claimReminderReview({ form, privacy }: ReminderReview): Promise<boolean> {
  try {
    const response = await fetch(endpoint, {
      ...options,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'review', form, privacy }),
      signal: AbortSignal.timeout(12000),
    });
    if (response.status !== 200) return false;
    const result = await response.json();
    return result.status === 'review' && Object.keys(result).length === 1;
  } catch {
    return false;
  }
}

type Decision =
  { action: 'dismiss' } | { action: 'subscribe'; form: number; privacy: number; reminders: true };

export async function respondToInvitation(
  decision: Decision
): Promise<InvitationResult | 'dismissed'> {
  try {
    const response = await fetch(endpoint, {
      ...options,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(decision),
      keepalive: decision.action === 'dismiss',
      signal: AbortSignal.timeout(decision.action === 'subscribe' ? 25000 : 10000),
    });
    if (response.status !== 200) return 'unavailable';
    const { status } = await response.json();
    if (decision.action === 'dismiss') return status === 'dismissed' ? status : 'unavailable';
    if (status === 'confirmed' || status === 'requested' || status === 'unchanged') return status;
  } catch {
    // Never retry an uncertain opt-in. The preference centre shows the current choice.
  }
  return 'unavailable';
}
