const prefix = 'reaction-session-';
// Reusable links have no expiry date in the API. Do not extend this window on retry.
const lifetime = 30 * 24 * 60 * 60 * 1000;

type LinkSession = { id: string; started: boolean; expiresAt: number };

export function reactionSessionKey(messageId: string, linkId: string) {
  return `${prefix}${messageId}-${linkId}`;
}

export function newSession(id: string): LinkSession {
  return { id, started: false, expiresAt: Date.now() + lifetime };
}

function parseSession(raw: string | null): LinkSession | null {
  if (!raw) return null;
  try {
    const { id, started, expiresAt } = JSON.parse(raw);
    if (typeof id !== 'string' || !id || typeof started !== 'boolean') return null;
    // Previous versions saved no timestamp. Keep their first-take and retry state.
    if (expiresAt === undefined) return { ...newSession(id), started };
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return null;
    return { id, started, expiresAt };
  } catch {
    return null;
  }
}

export function readSession(key: string) {
  try {
    return parseSession(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function saveSession(key: string, session: LinkSession | null) {
  try {
    if (session) localStorage.setItem(key, JSON.stringify(session));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function cleanReactionSessions() {
  try {
    // Visit every link on startup, even if the recipient never opens it again.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const raw = localStorage.getItem(key);
      const session = parseSession(raw);
      if (!session || raw !== JSON.stringify(session)) saveSession(key, session);
    }
  } catch {
    // Browsers may block storage. The viewer then declines to start a recording.
  }
}
