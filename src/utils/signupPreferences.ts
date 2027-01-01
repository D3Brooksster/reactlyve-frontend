import { AUTH_ROUTES } from '../components/constants/apiRoutes';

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

export async function loadPreferences(signal: AbortSignal): Promise<PreferenceForm | null> {
  const response = await fetch(`${AUTH_ROUTES.SIGNUP}/preferences`, {
    credentials: 'include',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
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
        ['email', 'updates', 'reminders', 'sms', 'profiling', 'partners'].includes(key) &&
        typeof text === 'string' &&
        text.trim().length > 0 &&
        text.length <= 180
    )
  )
    return null;
  return data;
}
