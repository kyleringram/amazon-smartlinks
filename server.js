import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildBrowserFallbackUrl,
  detectPlatform,
  getPrimaryOpenUrl,
  isAmazonHost,
  isAmazonShortener,
  normalizeAmazonUrl,
  parseSmartLinkParams,
  summarizeDestination
} from './src/smartlink.js';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC_DIR = join(ROOT_DIR, 'public');

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/x-icon']
]);

export function createSmartLinkServer(options = {}) {
  const shortLinkResolver = options.shortLinkResolver || resolveAmazonShortLink;

  return createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

      if (requestUrl.pathname === '/healthz') {
        sendText(response, 200, 'ok');
        return;
      }

      if (requestUrl.pathname === '/go' || requestUrl.pathname === '/go/amazon') {
        await handleGo(request, response, requestUrl, shortLinkResolver);
        return;
      }

      await serveStatic(response, requestUrl.pathname);
    } catch (error) {
      sendHtml(response, 500, renderErrorPage('SmartLinks error', error.message));
    }
  });
}

async function handleGo(request, response, requestUrl, shortLinkResolver) {
  let smartLink;

  try {
    smartLink = parseSmartLinkParams(requestUrl.searchParams);
  } catch (error) {
    sendHtml(response, 400, renderErrorPage('Invalid smart link', error.message));
    return;
  }

  if (smartLink.preview) {
    await serveIndex(response);
    return;
  }

  const destination = await shortLinkResolver(smartLink.destination);
  const platform = detectPlatform(request.headers['user-agent']);
  const summary = summarizeDestination(destination);

  if (platform === 'ios') {
    sendHtml(response, 200, renderOpenPage({
      destination,
      fallbackUrl: buildBrowserFallbackUrl(destination),
      summary,
      title: smartLink.title
    }));
    return;
  }

  const location = getPrimaryOpenUrl(destination, request.headers['user-agent']);

  response.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store, max-age=0',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-SmartLink-Destination': summary.host
  });
  response.end();
}

export async function resolveAmazonShortLink(destination, fetchImpl = fetch) {
  const original = normalizeAmazonUrl(destination.href || destination);

  if (!isAmazonShortener(original.hostname)) {
    return original;
  }

  let current = original;

  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetchImpl(current.href, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(1500),
        headers: {
          'user-agent': 'Mozilla/5.0 SmartLinks short-link resolver'
        }
      });
      const location = response.headers.get('location');

      if (!location) {
        break;
      }

      const next = normalizeAmazonUrl(new URL(location, current).href);

      if (!isAmazonHost(next.hostname)) {
        break;
      }

      current = next;

      if (!isAmazonShortener(current.hostname)) {
        return current;
      }
    }
  } catch {
    return original;
  }

  return current;
}

async function serveStatic(response, pathname) {
  if (pathname === '/' || pathname === '/index.html') {
    await serveIndex(response);
    return;
  }

  if (pathname === '/src/smartlink.js' || pathname === '/src/qr.js') {
    await streamFile(response, join(ROOT_DIR, pathname.slice(1)));
    return;
  }

  const safePath = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendHtml(response, 404, renderErrorPage('Not found', 'That file is not available.'));
    return;
  }

  await streamFile(response, filePath);
}

async function serveIndex(response) {
  await streamFile(response, join(PUBLIC_DIR, 'index.html'));
}

async function streamFile(response, filePath) {
  try {
    const fileStat = await stat(filePath);

    if (!fileStat.isFile()) {
      throw new Error('not a file');
    }

    const contentType = MIME_TYPES.get(extname(filePath)) || 'application/octet-stream';
    response.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store'
    });
    createReadStream(filePath).pipe(response);
  } catch {
    sendHtml(response, 404, renderErrorPage('Not found', 'That page is not available.'));
  }
}

function sendText(response, statusCode, body) {
  response.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(body);
}

function sendHtml(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

function renderErrorPage(title, message) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="/styles.css">
  </head>
  <body class="error-page">
    <main class="error-shell">
      <p class="eyebrow">SmartLinks</p>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <a class="button primary" href="/">Create a new link</a>
    </main>
  </body>
</html>`;
}

function renderOpenPage({ destination, fallbackUrl, summary, title }) {
  const destinationLabel = `${summary.host}${summary.path}`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)} | SmartLinks</title>
    <link rel="stylesheet" href="/styles.css?v=20260616">
  </head>
  <body>
    <main class="app-shell">
      <section class="redirect-shell" aria-labelledby="open-title">
        <p class="eyebrow">SmartLinks</p>
        <h1 id="open-title">Opening Amazon</h1>
        <p class="lede">Trying to open this product in the Amazon app. If that does not work, continue in your browser.</p>
        <div class="destination-strip">
          <span>Destination</span>
          <strong>${escapeHtml(destinationLabel)}</strong>
        </div>
        ${summary.shortener ? '<p class="notice">Canonical Amazon product URLs open the app more reliably than shortened links.</p>' : ''}
        <div class="button-row centered">
          <a class="button primary" href="${escapeHtml(destination.href)}">Open in Amazon</a>
          <a class="button secondary" href="${escapeHtml(fallbackUrl)}">Continue in browser</a>
        </div>
      </section>
    </main>
    <script>
      window.setTimeout(() => {
        window.location.replace(${escapeJsString(destination.href)});
      }, 150);
    </script>
  </body>
</html>`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsString(value) {
  return JSON.stringify(String(value)).replace(/</g, '\\u003c');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '0.0.0.0';
  const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const server = createSmartLinkServer();

  server.listen(port, host, () => {
    console.log(`SmartLinks running at http://${displayHost}:${port}`);
  });
}
