import { ACCEPTTHIS_POLICY_BASE } from '../components/constants/acceptThis';

export const policyTitles = {
  terms: 'Terms of Use',
  acceptable: 'Acceptable Use Policy',
  subscription: 'Subscription Terms',
  privacy: 'Privacy Notice',
  cookies: 'Cookie Policy',
  ai: 'AI Use Notice',
};

export type PolicyKind = keyof typeof policyTitles;
const paths: Record<PolicyKind, string> = {
  terms: '/terms',
  acceptable: '/acceptable-use',
  subscription: '/subscription-terms',
  privacy: '/privacy',
  cookies: '/cookie-policy',
  ai: '/ai-use',
};

export function policyPath(kind: PolicyKind, version?: number) {
  return paths[kind] + (version === undefined ? '' : `?v=${version}`);
}

export function policySource(kind: PolicyKind, version?: number) {
  const pin = version === undefined ? '' : `&source=${version}&v=${version}`;
  return `${ACCEPTTHIS_POLICY_BASE}/${kind}?area=*&lang=en${pin}`;
}

// Only the global English text is available locally. Never turn a malformed
// edition (null) into a request for the latest publication (undefined).
export function policyVersion(search: string): number | undefined | null {
  const params = new URLSearchParams(search);
  for (const key of params.keys()) {
    if (!['area', 'lang', 'source', 'v'].includes(key) || params.getAll(key).length !== 1) {
      return null;
    }
  }
  if ((params.get('area') ?? '*') !== '*' || (params.get('lang') ?? 'en') !== 'en') return null;
  const v = params.get('v');
  if (params.has('source') && params.get('source') !== v) return null;
  if (v === null) return undefined;
  return /^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : null;
}

// Match a complete site and document path, never a substring of an external
// URL. Discard hosted form options when linking to our read-only reader.
export function localPolicyLink(href: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return;
  }
  if (url.username || url.password) return;
  const local = url.origin === 'https://reactlyve.com' || url.origin === 'https://www.reactlyve.com';
  const kind = (Object.keys(paths) as PolicyKind[]).find(key =>
    local
      ? url.pathname === paths[key]
      : url.origin + url.pathname === `${ACCEPTTHIS_POLICY_BASE}/${key}`
  );
  if (!kind) return;
  for (const key of ['record', 'identify', 'item']) url.searchParams.delete(key);
  const version = policyVersion(url.search);
  if (version !== null) return policyPath(kind, version) + url.hash;
}
