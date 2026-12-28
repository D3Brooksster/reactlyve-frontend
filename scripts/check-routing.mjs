import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import test from 'node:test';
import { createSite } from './server.mjs';

const path = '/.well-known/acceptthis/tokens';
const signature = Buffer.alloc(64).toString('base64');

// Send real HTTP requests through the production listener. Replace only the
// outgoing fetch so no test can contact the live API.
async function listen(t, deliver) {
  const send = t.mock.fn(deliver);
  const site = createSite({}, send);
  site.listen(0, '127.0.0.1');
  await once(site, 'listening');
  t.after(() => site.close());

  async function post({ url = path, method = 'POST', headers, body = Buffer.from('{}') } = {}) {
    const req = request({
      hostname: '127.0.0.1', port: site.address().port, path: url, method,
      headers: {
        Host: 'reactlyve.com', 'X-Forwarded-Proto': 'https',
        'Content-Type': 'application/json; charset=utf-8', 'AcceptThis-Signature': signature,
        ...headers,
      },
    });
    const response = once(req, 'response');
    if (method === 'POST') {
      req.write(body.subarray(0, 1));
      req.write(body.subarray(1));
    }
    req.end();
    const [res] = await response;
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers.location, undefined);
    assert.equal(res.headers['set-cookie'], undefined);
    for await (const chunk of res) assert.equal(chunk.length, 0);
    return res.statusCode;
  }
  return { post, mock: send.mock };
}

test('forwards only the exact signed bytes and signature over HTTPS, without credentials', async t => {
  const { post, mock } = await listen(t, async () => new Response(null, { status: 204 }));
  const body = Buffer.from('{\r\n "payload"  : "£", "number": 1.000 }\n');
  const headers = {
    Cookie: 'private=example', Authorization: 'ignore', 'X-Forwarded-Host': 'invalid.example',
  };
  assert.equal(await post({ body, headers }), 204);
  assert.equal(mock.callCount(), 1);
  const [url, options] = mock.calls[0].arguments;
  assert.equal(url, 'https://api.reactlyve.com/.well-known/acceptthis/tokens');
  assert.equal(options.method, 'POST');
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json', 'AcceptThis-Signature': signature });
  assert.deepEqual(options.body, body);
  assert.equal(options.redirect, 'error');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  assert.ok(options.signal instanceof AbortSignal);
});

test('rejects alternative paths, HTTP, non-POSTs and invalid envelopes before upstream or SPA', async t => {
  const { post, mock } = await listen(t);
  assert.equal(await post({ url: path + '/' }), 404);
  assert.equal(await post({ url: path + '?extra=1' }), 404);
  assert.equal(await post({ headers: { Host: 'example.org' } }), 404);
  assert.equal(await post({ headers: { 'X-Forwarded-Proto': 'http' } }), 404);
  assert.equal(await post({ method: 'GET' }), 405);
  assert.equal(await post({ headers: { 'Content-Type': 'text/plain' } }), 415);
  assert.equal(await post({ headers: { 'Content-Encoding': 'gzip' } }), 415);
  assert.equal(await post({ headers: { 'AcceptThis-Signature': '' } }), 401);
  assert.equal(await post({ body: Buffer.alloc(2049) }), 413);
  assert.equal(await post({ headers: { 'Content-Length': '2049' }, body: Buffer.alloc(2049) }), 413);
  assert.equal(mock.callCount(), 0);
});

test('never redirects, reflects an upstream response body or acknowledges a failed delivery', async t => {
  for (const [status, expected] of [[200, 502], [307, 502], [401, 401], [409, 409], [503, 503], [null, 502]]) {
    const { post, mock } = await listen(t, async () => {
      if (!status) throw new Error('Upstream unavailable');
      return new Response('discard this', {
        status, headers: { Location: 'https://example.org/', 'Set-Cookie': 'private=example' },
      });
    });
    assert.equal(await post(), expected);
    assert.equal(mock.callCount(), 1);
  }
});

test('an unresponsive API is cut off at 11 seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { post, mock } = await listen(t, async (_url, { signal }) => {
    const aborted = once(signal, 'abort');
    t.mock.timers.tick(11_000);
    await aborted;
    throw new Error('Aborted');
  });
  assert.equal(await post(), 504);
  assert.equal(mock.calls[0].arguments[1].signal.aborted, true);
});
