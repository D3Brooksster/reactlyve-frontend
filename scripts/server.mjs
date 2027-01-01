import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import compression from 'compression';
import serve from 'serve-handler';

const receiver = '/.well-known/acceptthis/tokens';
const maxBytes = 2048;
const compress = compression();

// Render terminates TLS. The destination and headers must never come from
// forwarded host/URL headers, the browser's credentials or Vite configuration.
async function forwardRotation(req, send, signal) {
  const { headers } = req;
  if (!/^reactlyve\.com(:443)?$/i.test(headers.host) || headers['x-forwarded-proto'] !== 'https') {
    return 404;
  }
  if (req.method !== 'POST') return 405;
  if (!/^application\/json(?:\s*;|$)/i.test(headers['content-type']) ||
      (headers['content-encoding'] || 'identity') !== 'identity') return 415;
  const signature = headers['acceptthis-signature'];
  if (signature?.length !== 88) return 401;
  if (Number(headers['content-length']) > maxBytes) return 413;

  // Buffer only the signed bytes, including whitespace, even for chunked POSTs.
  const body = Buffer.alloc(maxBytes);
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (length + chunk.length > maxBytes) return 413;
    length += chunk.copy(body, length);
  }
  const result = await send('https://api.reactlyve.com' + receiver, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'AcceptThis-Signature': signature },
    body: body.subarray(0, length),
    redirect: 'error',
    cache: 'no-store',
    credentials: 'omit',
    signal,
  });
  await result.body?.cancel();
  // A redirect, login page or SPA shell must never acknowledge delivery.
  return result.status === 204 || result.status >= 400 ? result.status : 502;
}

function handleRotation(req, res, send) {
  const controller = new AbortController();
  function reply(status) {
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(status, { 'Cache-Control': 'no-store', Connection: 'close' }).end();
  }
  // Leave time for the acknowledgement to reach AcceptThis within 12 seconds.
  const deadline = setTimeout(() => reply(504), 11_000);
  res.once('close', () => {
    clearTimeout(deadline);
    controller.abort();
  });
  forwardRotation(req, send, controller.signal).then(reply, () => reply(502));
}

export function createSite(config, send = fetch) {
  const options = { ...config, public: 'dist', etag: true };
  return createServer((req, res) => {
    if (req.url === receiver) return handleRotation(req, res, send);
    if (req.url.startsWith('/.well-known/acceptthis/') || !['GET', 'HEAD'].includes(req.method)) {
      return res.writeHead(404, { 'Cache-Control': 'no-store' }).end();
    }
    // Discard Brevo visitor identifiers before the app or any embed loads.
    // Only our fixed email destinations can be the target of the redirect.
    // The first request has already reached the network and hosting provider.
    const path = req.url.split('?', 1)[0];
    if (path === '/create' || path === '/dashboard') {
      const url = new URL(req.url, 'https://reactlyve.com');
      if (url.searchParams.has('_se') || url.searchParams.has('_sc')) {
        url.searchParams.delete('_se');
        url.searchParams.delete('_sc');
        return res.writeHead(302, {
          Location: path + url.search,
          'Cache-Control': 'private, no-store',
          'Referrer-Policy': 'no-referrer',
        }).end();
      }
    }
    compress(req, res, () => serve(req, res, options).catch(() => {
      if (res.headersSent) return res.destroy();
      res.writeHead(500).end();
    }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = JSON.parse(await readFile('dist/serve.json', 'utf8'));
  const server = createSite(config);
  server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
  process.once('SIGTERM', () => server.close());
}
