# Deliver AcceptThis rotations to the API

AcceptThis sends signed requests to
`https://reactlyve.com/.well-known/acceptthis/tokens`. The production Node
server in [scripts/server.mjs](../scripts/server.mjs) handles that exact route
before compression, files or SPA rewrites. It sends the original bytes and
`AcceptThis-Signature` over HTTPS to
`https://api.reactlyve.com/.well-known/acceptthis/tokens`. The destination is
fixed, independent of `VITE_API_URL`. The server discards upstream bodies and
headers, refuses redirects and allows 11 seconds for delivery. Only a backend
204 counts as success. The API verifies the signature and manages all tokens.

## Render settings

1. Deploy `reactlyve-backend` first. Confirm its custom domain
   `api.reactlyve.com` serves the new route directly at the root, outside
   `/api`. Configure the pinned public JWK, encryption key and initial signup
   token **only on the backend** as described in its deployment instructions.
2. Use a Render [Node web service](https://render.com/docs/web-services) for
   `reactlyve-frontend`. Keep the existing public Vite settings. Use Node
   22.12+ and set the build command to
   `npm ci --include=dev --legacy-peer-deps && npm run build` and the start
   command to `npm start`. The server listens on `0.0.0.0` using Render's
   `PORT`. Use `/` for a frontend health check. Keep both services on
   [always-on instances](https://render.com/docs/free#spinning-down-on-idle)
   so a cold start cannot consume the 12-second delivery window.
3. Under **Settings → Custom Domains**, make
   [the root domain](https://render.com/docs/custom-domains) `reactlyve.com`
   canonical. Adding `www.reactlyve.com` first can redirect the root to
   `www`, which fails delivery. Keep TLS active on both domains. Render
   [terminates TLS at its edge](https://render.com/tutorials/web-service-vs-static-site/web-services)
   and supplies `X-Forwarded-Proto: https`. Remove any redirect, login
   challenge, cache rule, body transformation or request capture on this path
   from any additional edge proxy. Disable header and body logging in tracing
   and error reporting for both hops.

If the current frontend uses a **Static Site**, deploy the Node web service
alongside it first. A static publish of `dist`, `serve dist` and Vite preview
do not run the relay. Test the new service's public pages, private route headers
and cookie banner on its Render hostname, then move the root custom domain and
verify its DNS and TLS in Render. Keep the old site available for rollback.
The relay only accepts requests for the root host. Keep automatic rotation off
until the production checks below pass.

## Checks before enabling rotation

Run the local checks with no secrets. The routing tests use a simulated API.

```sh
npm run test:routing
npm run build
node scripts/check-serving.mjs
```

With the backend configured, use this harmless, deliberately invalid signature
to check the entire public route. The command prints status and duration only
and follows no redirects.

```sh
node --input-type=module -e "const start=Date.now(); const r=await fetch('https://reactlyve.com/.well-known/acceptthis/tokens',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','AcceptThis-Signature':Buffer.alloc(64).toString('base64')},body:'{}',signal:AbortSignal.timeout(12000)}); console.log(r.status,Date.now()-start,'ms'); if(r.status!==401) process.exitCode=1"
```

Expect **401** for this invalid signature. Stop on a redirect, an HTML
response, a timeout, 204, 404 or 5xx. Confirm both services see the request
using status-only logs. In the Reactlyve installation in AcceptThis, enable
automatic rotation for **signup** and use **Rotate now** once. Verify success
in the dashboard and HTTP 204 within 12 seconds. This real signed test confirms
that no intermediary changed the bytes. Never copy a token into a test command,
browser, issue, chat or log.
