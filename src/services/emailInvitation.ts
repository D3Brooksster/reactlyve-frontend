import { API_BASE_URL } from '../components/constants/apiRoutes';

export interface Invitation {
  form: number;
  privacy: number;
  label: string;
  days: number;
}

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
    const { form, privacy, days, label } = await response.json();
    if (
      !Number.isSafeInteger(form) ||
      form < 1 ||
      !Number.isSafeInteger(privacy) ||
      privacy < 1 ||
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
