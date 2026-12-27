// Run after npm run build. Exercise the same rewrites and headers as serve dist.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import handler from 'serve-handler';

const config = JSON.parse(await readFile('dist/serve.json', 'utf8'));
const server = createServer((req, res) => handler(req, res, { ...config, public: 'dist' }));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
async function get(path) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { redirect: 'error' });
  assert.equal(response.status, 200, path);
  return { headers: response.headers, body: await response.text() };
}

try {
  for (const path of ['/', '/pricing', '/privacy']) {
    const { headers, body } = await get(path);
    assert.equal(headers.get('x-robots-tag'), null, path);
    assert.doesNotMatch(body, /noindex/, path);
  }
  for (const path of ['/view/a.b', '/m/test', '/reaction/test', '/message/test', '/login',
    '/signup', '/dashboard', '/profile', '/admin', '/create', '/auth/success?code=test',
    '/pricing/request/plus', '/pricing/request/special-occasion']) {
    const { headers, body } = await get(path);
    assert.equal(headers.get('cache-control'), 'private, no-store', path);
    assert.match(headers.get('x-robots-tag'), /noindex/, path);
    assert.match(body, /name="robots" content="noindex/, path);
  }
  const bundle = (await readdir('dist/assets')).find(file => file.endsWith('.js'));
  assert.match((await get('/assets/' + bundle)).headers.get('cache-control'), /immutable/);
  const security = await get('/.well-known/security.txt');
  assert.match(security.headers.get('content-type'), /^text\/plain/);
  assert.match(security.body, /^Contact: mailto:support@reactlyve\.com/m);
  assert.ok(Date.parse(security.body.match(/^Expires: (.+)/m)?.[1]) > Date.now());
  console.log('Public pages, private routes, static bundle and security.txt passed.');
} finally {
  server.close();
}
