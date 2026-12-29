// Run after npm run build. Exercise the production server's rewrites and headers.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createSite } from './server.mjs';

const config = JSON.parse(await readFile('dist/serve.json', 'utf8'));
const pages = JSON.parse(await readFile('src/marketing/metadata.json', 'utf8'));
const sdk = 'https://acceptthis.co.uk/src/';
const embed = new URL('embed.mjs', sdk);
embed.search = new URLSearchParams({
  domain: 'reactlyve.com',
  purposes: 'functional,analytics',
  position: 'bottom',
  policy: '6',
  site: '3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb',
});

// Exercise the generated public pages and the separate no-store shell. The browser
// can fetch static tags and resource hints even before a consent callback runs.
function checkInstallation(html, headers, path) {
  const policy = headers.get('content-security-policy');
  assert.ok(policy, path);
  const directives = new Map(policy.split(';').map(rule => {
    const [name, ...values] = rule.trim().split(/\s+/);
    return [name, values];
  }));
  assert.deepEqual(directives.get('script-src'), ["'self'", sdk], path);
  assert.deepEqual(directives.get('worker-src'), ["'self'"], path);
  for (const name of ['frame-ancestors', 'base-uri', 'object-src']) {
    assert.deepEqual(directives.get(name), ["'none'"], path);
  }
  assert.doesNotMatch(policy, /(?:^|\s)(?:https?:|wss?:|\*|'unsafe-eval')(?:[;\s]|$)/, path);
  assert.equal(headers.get('x-frame-options'), 'DENY', path);
  assert.equal(headers.get('x-content-type-options'), 'nosniff', path);
  assert.equal(headers.get('referrer-policy'), 'no-referrer', path);
  assert.match(headers.get('permissions-policy'), /camera=\(self\), microphone=\(self\)/, path);
  const fallback = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.equal(fallback?.[1], policy.replace("; frame-ancestors 'none'", ''), path);
  const scripts = html.match(/<script\b[^>]*>/gi) ?? [];
  assert.ok(scripts.every(tag => tag.includes(' src=')), 'Unexpected inline script on ' + path);
  assert.equal(scripts[0], `<script src="${sdk}guard.js">`, path);
  assert.equal(scripts[1]?.replace(/\s+/g, ' ').replace(' >', '>').replaceAll('&amp;', '&'),
    `<script type="module" src="${embed}">`, path);
  assert.equal(scripts.filter(tag => tag.includes(sdk)).length, 2, path);
  assert.doesNotMatch(html, /<iframe\b|<(?:script|link)\b[^>]*(?:src|href)=["'](?:https?:)?\/\/(?!acceptthis\.co\.uk\/src\/|reactlyve\.com\/)/i, path);
  assert.match(html, /<meta name="referrer" content="no-referrer"/, path);
}
const server = createSite(config);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
async function get(path) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { redirect: 'error' });
  assert.equal(response.status, 200, path);
  return { headers: response.headers, body: await response.text() };
}

try {
  for (const path of new Set([...Object.keys(pages), '/privacy', '/cookie-policy'])) {
    const { headers, body } = await get(path);
    checkInstallation(body, headers, path);
    assert.equal(headers.get('x-robots-tag'), null, path);
    assert.doesNotMatch(body, /noindex/, path);
  }
  for (const path of ['/view/a.b', '/m/test', '/reaction/test', '/message/test', '/login',
    '/signup', '/dashboard', '/profile', '/admin', '/create', '/auth/success?code=test',
    '/pricing/request/plus', '/pricing/request/special-occasion']) {
    const { headers, body } = await get(path);
    checkInstallation(body, headers, path);
    assert.equal(headers.get('cache-control'), 'private, no-store', path);
    assert.match(headers.get('x-robots-tag'), /noindex/, path);
    assert.match(body, /name="robots" content="noindex/, path);
  }
  const assets = await readdir('dist/assets');
  for (const [extension, name, type] of [
    ['js', '@ffmpeg/core', /javascript/],
    ['wasm', '@ffmpeg/core/wasm', /^application\/wasm/],
  ]) {
    const files = assets.filter(file => file.startsWith('ffmpeg-core-') && file.endsWith('.' + extension));
    assert.equal(files.length, 1, 'Expected one local ' + name + ' asset');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/assets/${files[0]}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), type);
    assert.match(response.headers.get('cache-control'), /immutable/);
    const installed = await readFile(new URL(import.meta.resolve(name)));
    assert.ok(installed.equals(Buffer.from(await response.arrayBuffer())), name + ' differs from lockfile install');
  }
  const worker = assets.find(file => /^worker-.*\.js$/.test(file));
  assert.ok(worker, 'Missing FFmpeg worker');
  const workerHeaders = (await get('/assets/' + worker)).headers;
  assert.match(workerHeaders.get('content-security-policy'), /script-src 'self' 'wasm-unsafe-eval'/);
  const security = await get('/.well-known/security.txt');
  assert.match(security.headers.get('content-type'), /^text\/plain/);
  assert.match(security.body, /^Contact: mailto:support@reactlyve\.com/m);
  assert.ok(Date.parse(security.body.match(/^Expires: (.+)/m)?.[1]) > Date.now());
  console.log('Public and private routes, CSP, AcceptThis, local FFmpeg and security.txt passed.');
} finally {
  server.close();
}
