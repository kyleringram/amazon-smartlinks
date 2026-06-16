import assert from 'node:assert/strict';
import { makeSmartLink } from '../src/smartlink.js';

const ANDROID_INSTAGRAM_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125 Mobile Safari/537.36 Instagram 335.0.0.0.92';
const IOS_INSTAGRAM_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 335.0.0.0.92';
const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/125 Safari/537.36';
const DEFAULT_TARGET = 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20&psc=1';

const baseUrl = process.argv[2];
const targetUrl = process.argv[3] || DEFAULT_TARGET;

if (!baseUrl) {
  console.error('Usage: npm run verify:deploy -- <https://your-domain> [amazon-url]');
  process.exit(2);
}

const normalizedBase = normalizeBaseUrl(baseUrl);
const smartLink = makeSmartLink({
  targetUrl,
  baseUrl: new URL('/go/amazon', normalizedBase).href,
  title: 'Deployment check'
});
const previewLink = makeSmartLink({
  targetUrl,
  baseUrl: new URL('/go/amazon', normalizedBase).href,
  title: 'Deployment check',
  preview: true
});
const target = new URL(targetUrl);
const checks = [];

try {
  assertHttpsOrLocal(normalizedBase);
  await checkHealth(normalizedBase);
  await checkAndroid(smartLink, target);
  await checkIos(smartLink, target);
  await checkDesktop(smartLink, target);
  await checkPreview(previewLink);

  console.log(`\nVerified SmartLinks deployment: ${normalizedBase.origin}`);
  console.log(`Sample smart link: ${smartLink}`);
  for (const check of checks) {
    console.log(`OK ${check}`);
  }
} catch (error) {
  console.error('\nDeployment verification failed.');
  console.error(error.message);

  if (checks.length) {
    console.error('\nCompleted checks:');
    for (const check of checks) {
      console.error(`OK ${check}`);
    }
  }

  process.exit(1);
}

function normalizeBaseUrl(value) {
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  const url = new URL(withScheme);

  url.pathname = '/';
  url.search = '';
  url.hash = '';

  return url;
}

function assertHttpsOrLocal(base) {
  const localHosts = new Set(['localhost', '127.0.0.1', '::1']);

  if (base.protocol !== 'https:' && !localHosts.has(base.hostname)) {
    throw new Error(`Public deployments must use HTTPS. Got: ${base.origin}`);
  }

  checks.push('base URL scheme');
}

async function checkHealth(base) {
  const response = await fetch(new URL('/healthz', base));
  const body = await response.text();

  assert.equal(response.status, 200, '/healthz should return 200');
  assert.equal(body, 'ok', '/healthz should return ok');
  checks.push('health endpoint');
}

async function checkAndroid(url, target) {
  const response = await fetch(url, {
    headers: { 'user-agent': ANDROID_INSTAGRAM_UA },
    redirect: 'manual'
  });
  const location = response.headers.get('location') || '';

  assert.equal(response.status, 302, 'Android Instagram should receive a redirect');
  assert.match(location, /^intent:\/\//, 'Android redirect should use an intent URL');
  assert.match(location, /package=com\.amazon\.mShop\.android\.shopping/, 'Android intent should target Amazon Shopping');
  assert.ok(
    location.includes(`S.browser_fallback_url=${encodeURIComponent(target.href)}`),
    'Android intent should include the original Amazon URL as browser fallback'
  );
  checks.push('Android app intent fallback');
}

async function checkIos(url, target) {
  const response = await fetch(url, {
    headers: { 'user-agent': IOS_INSTAGRAM_UA },
    redirect: 'manual'
  });
  const body = await response.text();

  assert.equal(response.status, 200, 'iOS Instagram should receive an automatic app-open attempt page');
  assert.match(body, /window\.location\.replace/, 'iOS page should automatically try the Amazon Universal Link');
  assert.match(body, /Open in Amazon/, 'iOS page should keep a manual app-open action');
  assert.ok(body.includes(escapeHtml(target.href)), 'iOS page should link to the original Amazon URL');
  assert.ok(body.includes(escapeHtml(withBrowserFallback(target).href)), 'iOS page should include browser fallback URL');
  checks.push('iOS automatic app-open attempt page');
}

async function checkDesktop(url, target) {
  const response = await fetch(url, {
    headers: { 'user-agent': DESKTOP_UA },
    redirect: 'manual'
  });

  assert.equal(response.status, 302, 'Desktop should receive a web redirect');
  assert.equal(response.headers.get('location'), target.href, 'Desktop redirect should preserve the Amazon URL');
  checks.push('desktop web fallback');
}

async function checkPreview(url) {
  const response = await fetch(url, { redirect: 'manual' });
  const body = await response.text();

  assert.equal(response.status, 200, 'Preview should render the builder page');
  assert.match(body, /Amazon app-first links/, 'Preview page should contain the builder UI');
  checks.push('preview mode');
}

function withBrowserFallback(target) {
  const url = new URL(target.href);
  url.searchParams.set('nodl', '1');

  return url;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
