import { ACCEPTTHIS_POLICY_BASE } from '../components/constants/acceptThis';
import {
  loadPolicy,
  localPolicyLink,
  policyPath,
  policySource,
  policyVersion,
  type PolicyKind,
} from './policies';

jest.mock('../components/constants/apiRoutes', () => ({ API_BASE_URL: '/api' }));

const originalFetch = window.fetch;
const signal = new AbortController().signal;
const request = jest.fn();
const published = (version: number, html = `<p>Text ${version}</p>`) => ({
  status: 200,
  ok: true,
  json: async () => ({ kind: 'terms', version, publishedAt: '2026-12-26', html }),
});

beforeEach(() => {
  window.fetch = request.mockReset();
});

afterEach(() => {
  window.fetch = originalFetch;
});

it.each([
  ['terms', '/terms'],
  ['acceptable', '/acceptable-use'],
  ['subscription', '/subscription-terms'],
  ['privacy', '/privacy'],
  ['cookies', '/cookie-policy'],
  ['ai', '/ai-use'],
] as [PolicyKind, string][])('keeps the %s edition on its local route', (kind, path) => {
  const hosted = `${ACCEPTTHIS_POLICY_BASE}/${kind}`;
  expect(policyPath(kind)).toBe(path);
  expect(policyPath(kind, 3)).toBe(`${path}?v=3`);
  expect(policySource(kind, 3)).toBe(`${hosted}?area=*&lang=en&source=3&v=3`);
  expect(localPolicyLink(hosted)).toBe(path);
  expect(localPolicyLink(policySource(kind, 3))).toBe(`${path}?v=3`);
  expect(localPolicyLink(`${hosted}?area=*&lang=en&v=3`)).toBe(`${path}?v=3`);
  expect(localPolicyLink(`https://reactlyve.com${path}?v=3`)).toBe(`${path}?v=3`);
});

it('does not substitute the latest publication or another edition for a bad request', async () => {
  expect(policyVersion('')).toBeUndefined();
  expect(policyVersion('?v=3')).toBe(3);
  for (const search of [
    '?v=', '?v=0', '?v=-1', '?v=1.1', '?v=1e2', '?v=01', '?v=9007199254740992',
    '?v=2&v=2', '?version=2', '?area=EU', '?lang=fr', '?source=3', '?source=1&v=2',
  ]) {
    expect(policyVersion(search)).toBeNull();
    expect(localPolicyLink(`${ACCEPTTHIS_POLICY_BASE}/terms${search}`)).toBeUndefined();
  }
  expect(await loadPolicy('terms', signal, 0)).toEqual({ status: 'error' });
  expect(await loadPolicy('../other' as PolicyKind, signal)).toEqual({ status: 'error' });
  expect(request).not.toHaveBeenCalled();
});

it('does not claim another site, an unrecognised document or an unsafe URL', () => {
  for (const url of [
    'https://api.acceptthis.co.uk/p/other/terms',
    `${ACCEPTTHIS_POLICY_BASE}/terms/other`,
    `${ACCEPTTHIS_POLICY_BASE}/__proto__`,
    ACCEPTTHIS_POLICY_BASE.replace('https://', 'https://user@') + '/terms',
    ACCEPTTHIS_POLICY_BASE.replace('.uk', '.uk.example') + '/terms',
    'https://reactlyve.com.example/terms',
    'javascript:bad()',
  ]) {
    expect(localPolicyLink(url)).toBeUndefined();
  }
});

it('rewrites only recognised article links after sanitising, without hosted form options', async () => {
  request.mockResolvedValueOnce(published(5, `
    <a href="${ACCEPTTHIS_POLICY_BASE}/acceptable?v=8&record=1&item=test" onclick="bad()">Read</a>
    <a href="https://reactlyve.com/privacy#privacy-requests">Request</a>
    <a href="https://example.com/terms">External</a>
    <a href="mailto:support@reactlyve.com">Contact</a>
    <form><input type="email"><button>Submit</button></form>
  `));
  const { publication } = await loadPolicy('terms', signal, 5);
  const article = document.createElement('article');
  article.innerHTML = publication!.html;
  const [read, privacy, external, contact] = article.querySelectorAll('a');
  expect(read).toHaveAttribute('href', '/acceptable-use?v=8');
  expect(read).toHaveAttribute('target', '_blank');
  expect(read).toHaveAttribute('rel', 'noopener noreferrer');
  expect(privacy).toHaveAttribute('href', '/privacy#privacy-requests');
  expect(external).toHaveAttribute('href', 'https://example.com/terms');
  expect(contact).toHaveAttribute('href', 'mailto:support@reactlyve.com');
  expect(article.querySelector('form,input,button,[onclick]')).toBeNull();
});

it('keeps outage copies separate and evicts a mismatching or withdrawn edition', async () => {
  const unavailable = { status: 503 };
  request
    .mockResolvedValueOnce(published(7))
    .mockResolvedValueOnce(published(8))
    .mockResolvedValueOnce(unavailable)
    .mockResolvedValueOnce(unavailable)
    .mockResolvedValueOnce(published(8))
    .mockResolvedValueOnce(unavailable)
    .mockResolvedValueOnce(unavailable)
    .mockResolvedValueOnce({ status: 404 })
    .mockResolvedValueOnce(unavailable);
  await loadPolicy('terms', signal, 7);
  expect(request).toHaveBeenCalledWith('/api/policies/terms?v=7', {
    cache: 'no-store', credentials: 'omit', signal,
  });
  await loadPolicy('terms', signal);
  expect(await loadPolicy('terms', signal, 8)).toEqual({ status: 'error' });
  expect(await loadPolicy('terms', signal, 7)).toMatchObject({
    status: 'cached', publication: { version: 7 },
  });
  expect(await loadPolicy('terms', signal, 7)).toEqual({ status: 'error' });
  expect(await loadPolicy('terms', signal, 7)).toEqual({ status: 'error' });
  expect(await loadPolicy('terms', signal)).toMatchObject({
    status: 'cached', publication: { version: 8 },
  });
  expect(await loadPolicy('terms', signal)).toEqual({ status: 'missing' });
  expect(await loadPolicy('terms', signal)).toEqual({ status: 'error' });
});
