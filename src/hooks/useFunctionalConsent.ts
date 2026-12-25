import { useSyncExternalStore } from 'react';

declare global {
  interface Window {
    AcceptThis?: {
      getState(): {
        status: 'pending' | 'saved' | 'changed' | 'unavailable';
        choices: { functional?: boolean };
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

function functionalConsent() {
  const state = window.AcceptThis?.getState();
  // While the embed is loading, leave any existing preference untouched.
  if (!state) return undefined;
  return state.status === 'saved' && state.choices.functional === true;
}

export function useFunctionalConsent() {
  return useSyncExternalStore(subscribe, functionalConsent);
}
