import { useSyncExternalStore } from 'react';

declare global {
  interface Window {
    AcceptThis?: {
      getState(): {
        status: 'pending' | 'saved' | 'changed' | 'unavailable';
        choices: { functional?: boolean };
        expiresAt?: number;
      };
      openPreferences(): void;
    };
  }
}

function subscribe(refresh: () => void) {
  window.addEventListener('acceptthis:ready', refresh);
  window.addEventListener('acceptthis:change', refresh);
  return () => {
    window.removeEventListener('acceptthis:ready', refresh);
    window.removeEventListener('acceptthis:change', refresh);
  };
}

function functionalConsent(): number | null | undefined {
  // While the embed is loading, leave any existing preference untouched.
  if (!window.AcceptThis) return undefined;
  try {
    const { status, choices, expiresAt } = window.AcceptThis.getState();
    // The embed's expiry callback can be delayed in a suspended tab.
    return status === 'saved' && choices?.functional === true &&
      typeof expiresAt === 'number' && Number.isSafeInteger(expiresAt) && expiresAt > Date.now()
      ? expiresAt
      : null;
  } catch {
    // Keep in-page controls usable even if the consent service fails.
    return null;
  }
}

export function useFunctionalConsent() {
  return useSyncExternalStore(subscribe, functionalConsent);
}
