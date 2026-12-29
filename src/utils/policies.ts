import DOMPurify from 'dompurify';
import { API_BASE_URL } from '../components/constants/apiRoutes';
import { localPolicyLink, policyTitles, type PolicyKind } from './policyLinks';

export * from './policyLinks';

type Publication = { kind: PolicyKind; version: number; html: string; publishedAt: string };
export type PolicyResult =
  | { status: 'current' | 'cached'; publication: Publication }
  | { status: 'missing' | 'error'; publication?: never };

const recent = new Map<string, { publication: Publication; expires: number }>();
const fallbackLifetime = 5 * 60 * 1000;

function readPublication(
  kind: PolicyKind,
  data: Partial<Publication> | null,
  version?: number
): Publication | null {
  if (
    data?.kind !== kind ||
    typeof data.version !== 'number' ||
    !Number.isSafeInteger(data.version) ||
    data.version < 1 ||
    (version !== undefined && data.version !== version) ||
    typeof data.html !== 'string' ||
    typeof data.publishedAt !== 'string' ||
    !Number.isFinite(Date.parse(data.publishedAt))
  ) {
    return null;
  }

  // Only the Markdown body is supplied by the publisher. React owns the heading
  // and all controls, including cookie settings and links to the hosted copy.
  const body = DOMPurify.sanitize(data.html, {
    RETURN_DOM: true,
    ALLOWED_TAGS: [
      'p', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'strong', 'b', 'em', 'i', 'del',
      'br', 'hr', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'code', 'pre',
      'table', 'caption', 'thead', 'tbody', 'tr', 'th', 'td',
    ],
    ALLOWED_ATTR: ['href'],
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:)/i,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  if (!body?.textContent?.trim()) return null;
  for (const link of body.querySelectorAll('a[href]')) {
    try {
      const url = new URL(link.getAttribute('href')!);
      if (['http:', 'https:', 'mailto:'].includes(url.protocol) && !url.username && !url.password) {
        const local = localPolicyLink(url.href);
        if (local) {
          link.setAttribute('href', local);
          link.setAttribute('target', '_blank');
          link.setAttribute('rel', 'noopener noreferrer');
        }
        continue;
      }
    } catch {
      // Preserve the text of malformed links without making them clickable.
    }
    link.removeAttribute('href');
  }
  return { kind, version: data.version, publishedAt: data.publishedAt, html: body.innerHTML };
}

export async function loadPolicy(
  kind: PolicyKind,
  signal: AbortSignal,
  version?: number
): Promise<PolicyResult> {
  if (
    !Object.prototype.hasOwnProperty.call(policyTitles, kind) ||
    (version !== undefined && (!Number.isSafeInteger(version) || version < 1))
  ) {
    return { status: 'error' };
  }
  const key = kind + (version === undefined ? '' : `?v=${version}`);
  // Always check the publisher first. A withdrawn or invalid publication must
  // not reappear from this tab's short-lived outage fallback.
  try {
    const response = await fetch(`${API_BASE_URL}/policies/${key}`, {
      credentials: 'omit',
      cache: 'no-store',
      signal,
    });
    if (response.ok) {
      const publication = readPublication(kind, await response.json(), version);
      if (signal.aborted) return { status: 'error' };
      if (publication) {
        for (const [name, copy] of recent) {
          if (copy.expires <= Date.now()) recent.delete(name);
        }
        recent.set(key, { publication, expires: Date.now() + fallbackLifetime });
        return { status: 'current', publication };
      }
    }
    if (response.status < 500) {
      recent.delete(key);
      return { status: response.status === 404 ? 'missing' : 'error' };
    }
  } catch (error) {
    if (error instanceof SyntaxError) {
      recent.delete(key);
      return { status: 'error' };
    }
    // The network may have failed or the request may have timed out.
  }
  const copy = recent.get(key);
  if (copy && Date.now() < copy.expires) return { status: 'cached', publication: copy.publication };
  recent.delete(key);
  return { status: 'error' };
}
