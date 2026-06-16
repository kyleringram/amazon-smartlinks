const AMAZON_DOMAINS = [
  'amazon.com',
  'amazon.ca',
  'amazon.co.uk',
  'amazon.de',
  'amazon.fr',
  'amazon.it',
  'amazon.es',
  'amazon.co.jp',
  'amazon.in',
  'amazon.com.au',
  'amazon.com.br',
  'amazon.com.mx',
  'amazon.nl',
  'amazon.sg',
  'amazon.ae',
  'amazon.sa',
  'amazon.se',
  'amazon.pl',
  'amazon.eg',
  'amazon.com.tr',
  'amazon.co.za'
];

const AMAZON_SHORTENERS = ['a.co', 'amzn.to'];

const ANDROID_PACKAGES = [
  { domains: ['amazon.in'], packageName: 'in.amazon.mShop.android.shopping' },
  { domains: ['amazon.co.uk'], packageName: 'uk.amazon.mShop.android' },
  { domains: ['amazon.de'], packageName: 'de.amazon.mShop.android' },
  { domains: ['amazon.fr'], packageName: 'fr.amazon.mShop.android' },
  { domains: ['amazon.co.jp'], packageName: 'jp.amazon.mShop.android' }
];

const DEFAULT_ANDROID_PACKAGE = 'com.amazon.mShop.android.shopping';

export function normalizeAmazonUrl(input) {
  const raw = String(input || '').trim();

  if (!raw) {
    throw new Error('Paste an Amazon product or affiliate URL.');
  }

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  let url;

  try {
    url = new URL(withScheme);
  } catch {
    throw new Error('That does not look like a valid URL.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Use an Amazon http or https URL.');
  }

  if (!isAmazonHost(url.hostname)) {
    throw new Error('Use an Amazon URL, such as amazon.com, a.co, or amzn.to.');
  }

  url.protocol = 'https:';
  url.hash = url.hash || '';

  return url;
}

export function isAmazonHost(hostname) {
  const host = stripWww(hostname);

  if (AMAZON_SHORTENERS.includes(host)) {
    return true;
  }

  return AMAZON_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function isAmazonShortener(hostname) {
  return AMAZON_SHORTENERS.includes(stripWww(hostname));
}

export function stripWww(hostname) {
  return String(hostname || '').toLowerCase().replace(/^www\./, '');
}

export function encodeSmartTarget(targetUrl) {
  const value = typeof targetUrl === 'string' ? targetUrl : targetUrl.href;
  const bytes = new TextEncoder().encode(value);
  let binary = '';

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  const base64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(binary, 'binary').toString('base64');

  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeSmartTarget(value) {
  if (!value) {
    throw new Error('This smart link is missing its Amazon URL.');
  }

  const base64 = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = typeof atob === 'function'
    ? atob(padded)
    : Buffer.from(padded, 'base64').toString('binary');
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

  return new TextDecoder().decode(bytes);
}

export function makeSmartLink({ targetUrl, baseUrl, title = '', preview = false }) {
  const destination = normalizeAmazonUrl(targetUrl);
  const smartUrl = new URL(baseUrl);

  smartUrl.search = '';
  smartUrl.hash = '';
  smartUrl.searchParams.set('u', encodeSmartTarget(destination.href));

  if (title.trim()) {
    smartUrl.searchParams.set('title', title.trim());
  }

  if (preview) {
    smartUrl.searchParams.set('preview', '1');
  }

  return smartUrl.href;
}

export function parseSmartLinkParams(searchParams) {
  const params = searchParams instanceof URLSearchParams
    ? searchParams
    : new URLSearchParams(searchParams);
  const encodedTarget = params.get('u');
  const rawTarget = encodedTarget ? decodeSmartTarget(encodedTarget) : params.get('url');
  const destination = normalizeAmazonUrl(rawTarget);

  return {
    destination,
    title: params.get('title') || 'Amazon',
    preview: params.get('preview') === '1'
  };
}

export function getAndroidPackage(destination) {
  const host = stripWww(destination.hostname);
  const match = ANDROID_PACKAGES.find(({ domains }) => (
    domains.some((domain) => host === domain || host.endsWith(`.${domain}`))
  ));

  return match?.packageName || DEFAULT_ANDROID_PACKAGE;
}

export function buildAndroidIntent(destination) {
  const url = normalizeAmazonUrl(destination.href || destination);
  const packageName = getAndroidPackage(url);
  const path = `${url.hostname}${url.pathname}${url.search}${url.hash}`;

  return `intent://${path}#Intent;scheme=https;package=${packageName};S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
}

export function detectPlatform(userAgent) {
  const agent = String(userAgent || '').toLowerCase();

  if (/android/.test(agent)) {
    return 'android';
  }

  if (/(iphone|ipad|ipod)/.test(agent)) {
    return 'ios';
  }

  return 'desktop';
}

export function getPrimaryOpenUrl(destination, userAgent) {
  const url = normalizeAmazonUrl(destination.href || destination);
  const platform = detectPlatform(userAgent);

  if (platform === 'android') {
    return buildAndroidIntent(url);
  }

  return url.href;
}

export function buildBrowserFallbackUrl(destination) {
  const url = normalizeAmazonUrl(destination.href || destination);

  if (!isAmazonShortener(url.hostname)) {
    url.searchParams.set('nodl', '1');
  }

  return url.href;
}

export function summarizeDestination(destination) {
  const url = normalizeAmazonUrl(destination.href || destination);
  const host = stripWww(url.hostname);
  const path = url.pathname === '/' ? '' : url.pathname;

  return {
    host,
    path,
    shortener: isAmazonShortener(host)
  };
}
