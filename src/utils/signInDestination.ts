import { occasionIdea } from '../marketing/occasions';

// Only return to an existing protected route after the round trip through Google.
export function signInDestination(path: string | null): string {
  const prefix = '/create?idea=';
  if (path?.startsWith(prefix) && occasionIdea(path.slice(prefix.length))) return path;
  return path && /^\/(?:create|dashboard|profile|admin|(?:message|reaction)\/[\w-]+)$/.test(path)
    ? path
    : '/dashboard';
}

const key = 'reactlyve:sign-in-destination';

export function rememberDestination(path: string) {
  try {
    sessionStorage.setItem(key, signInDestination(path));
  } catch {
    // Storage can be disabled. Sign-in should still work.
  }
}

export function takeDestination() {
  try {
    const path = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return signInDestination(path);
  } catch {
    return '/dashboard';
  }
}
