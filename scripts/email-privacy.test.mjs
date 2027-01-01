import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSite } from './server.mjs';

test('cleans only recognised email destinations before serving application code', async t => {
  const server = createSite({});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  for (const [path, target] of [
    ['/create?_sc=first&idea=birthday-1&_se=second&_se=third', '/create?idea=birthday-1'],
    ['/dashboard?%5Fse=private', '/dashboard'],
  ]) {
    const response = await fetch(url + path, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), target);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
  for (const path of ['/create?idea=birthday-1', '/dashboard', '/.well-known/acceptthis/tokens?_se=x']) {
    const response = await fetch(url + path, { redirect: 'manual' });
    assert.equal(response.headers.has('location'), false);
    await response.body?.cancel();
  }
});
