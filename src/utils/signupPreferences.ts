import { ACCEPTTHIS_SIGNUP_URL } from '../components/constants/acceptThis';

export interface SignupPreferences {
  form: number;
  privacy: number;
  choices: Record<string, boolean>;
}

export interface PreferenceForm {
  form: number;
  privacy: number;
  days: number;
  labels: Record<string, string>;
}

const requestOptions = {
  credentials: 'omit',
  referrerPolicy: 'no-referrer',
  cache: 'no-store',
  redirect: 'error',
} as const;

export async function loadPreferences(signal: AbortSignal): Promise<PreferenceForm | null> {
  const response = await fetch(ACCEPTTHIS_SIGNUP_URL, { ...requestOptions, signal });
  if (response.status !== 200) return null;
  const data = await response.json();
  if (
    data?.domain !== 'reactlyve.com' ||
    !Number.isSafeInteger(data.form) ||
    data.form < 1 ||
    !Number.isSafeInteger(data.privacy) ||
    data.privacy < 1 ||
    !Number.isSafeInteger(data.days) ||
    data.days < 0 ||
    !data.labels ||
    typeof data.labels !== 'object' ||
    Array.isArray(data.labels) ||
    !Object.entries(data.labels).every(
      ([key, text]) =>
        ['email', 'updates', 'sms', 'profiling', 'partners'].includes(key) &&
        typeof text === 'string' &&
        text.trim().length > 0 &&
        text.length <= 180
    )
  )
    return null;
  return data;
}

// The account already exists. A 202 requests verification and grants no permissions.
export async function requestConfirmation(email: unknown, selection: SignupPreferences) {
  if (
    typeof email !== 'string' ||
    !email.trim() ||
    !Object.values(selection.choices).some(Boolean)
  ) {
    return false;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(ACCEPTTHIS_SIGNUP_URL, {
      ...requestOptions,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      keepalive: true,
      body: JSON.stringify({ email: email.trim(), ...selection }),
    });
    return response.status === 202;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}
