import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const origin = 'https://reactlyve.com';
const pages = JSON.parse(await readFile('src/marketing/metadata.json', 'utf8'));
const template = await readFile('dist/index.html', 'utf8');
const metadata = /<!-- page metadata -->[\s\S]*?<!-- end page metadata -->/;
if (!metadata.test(template)) throw new Error('Missing page metadata in dist/index.html');

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

const rewrites = [];
for (const [path, page] of Object.entries(pages)) {
  // The shared SPA shell should never carry a canonical URL for a different page.
  const url = origin + path;
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
  ];
  if (path !== '/') {
    tags.push(`<link rel="canonical" href="${url}" />`, `<meta property="og:url" content="${url}" />`);
    rewrites.push({ source: path, destination: `${path}.html` });
  }

  const file = path === '/' ? 'dist/index.html' : `dist${path}.html`;
  await mkdir(dirname(file), { recursive: true });
  // Preserve the markers so this step can run again without rebuilding the bundle.
  const block = ['<!-- page metadata -->', ...tags, '<!-- end page metadata -->'];
  await writeFile(file, template.replace(metadata, () => block.join('\n    ')));
}

// serve-handler attaches headers to the resolved file. Keep private routes on a
// separate shell so noindex and no-store never spill over to the homepage.
const shell = await readFile('dist/index.html', 'utf8');
await writeFile('dist/private.html', shell.replace('</head>', '<meta name="robots" content="noindex, noarchive" />\n  </head>'));

// serve -s overrides clean URLs with a blanket rewrite, so resolve public pages first.
// Private IDs may contain dots. Leave the rewritten HTML files out of the SPA fallback.
rewrites.push(
  { source: '/:prefix(m|view|message|reaction)/:id', destination: '/private.html' },
  { source: '/:prefix(dashboard|admin|profile|create|signup|login)', destination: '/private.html' },
  { source: '/auth/success', destination: '/private.html' },
  { source: '/pricing/request/:planId', destination: '/private.html' },
  { source: '/:path([^.]+)', destination: '/index.html' },
);
const cache = value => ({ key: 'Cache-Control', value });
const headers = [
  { source: '/private.html', headers: [
    cache('private, no-store'),
    { key: 'X-Robots-Tag', value: 'noindex, noarchive' },
  ] },
  // Only Vite's fingerprinted bundle can be reused across deployments.
  { source: '/assets/**', headers: [cache('public, max-age=31536000, immutable')] },
  { source: '/fonts/**', headers: [cache('public, max-age=86400')] },
  { source: '/*.{svg,png,webp}', headers: [cache('public, max-age=3600')] },
];
await writeFile('dist/serve.json', JSON.stringify({ rewrites, headers, directoryListing: false }, null, 2));

const locations = Object.keys(pages).map(path => `  <url><loc>${origin}${path}</loc></url>`);
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locations.join('\n')}
</urlset>
`);
