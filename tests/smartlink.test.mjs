import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBrowserFallbackUrl,
  buildAndroidIntent,
  decodeSmartTarget,
  detectPlatform,
  encodeSmartTarget,
  getAndroidPackage,
  getPrimaryOpenUrl,
  makeSmartLink,
  normalizeAmazonUrl,
  parseSmartLinkParams,
  summarizeDestination
} from '../src/smartlink.js';

test('normalizes Amazon URLs and keeps affiliate parameters', () => {
  const url = normalizeAmazonUrl('www.amazon.com/dp/B08N5WRWNW?tag=creator-20&psc=1');

  assert.equal(url.href, 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20&psc=1');
});

test('allows Amazon short links but rejects non-Amazon hosts', () => {
  assert.equal(normalizeAmazonUrl('https://amzn.to/example').hostname, 'amzn.to');
  assert.throws(
    () => normalizeAmazonUrl('https://example.com/dp/B08N5WRWNW'),
    /Use an Amazon URL/
  );
});

test('encodes and decodes smart link targets', () => {
  const target = 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20&keywords=cafe';
  const encoded = encodeSmartTarget(target);

  assert.equal(decodeSmartTarget(encoded), target);
  assert.doesNotMatch(encoded, /[+/=]/);
});

test('builds shareable smart links from a base URL', () => {
  const smartLink = makeSmartLink({
    targetUrl: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20',
    baseUrl: 'https://links.example.com/go/amazon',
    title: 'Desk setup'
  });
  const parsed = parseSmartLinkParams(new URL(smartLink).searchParams);

  assert.equal(new URL(smartLink).origin, 'https://links.example.com');
  assert.equal(new URL(smartLink).pathname, '/go/amazon');
  assert.equal(parsed.destination.href, 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');
  assert.equal(parsed.title, 'Desk setup');
});

test('selects Android packages for known marketplaces', () => {
  assert.equal(getAndroidPackage(new URL('https://www.amazon.com/dp/B08N5WRWNW')), 'com.amazon.mShop.android.shopping');
  assert.equal(getAndroidPackage(new URL('https://www.amazon.co.uk/dp/B08N5WRWNW')), 'uk.amazon.mShop.android');
  assert.equal(getAndroidPackage(new URL('https://www.amazon.de/dp/B08N5WRWNW')), 'de.amazon.mShop.android');
});

test('builds Android intent URLs with browser fallback', () => {
  const destination = new URL('https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');
  const intent = buildAndroidIntent(destination);

  assert.match(intent, /^intent:\/\/www\.amazon\.com\/dp\/B08N5WRWNW\?tag=creator-20#Intent;/);
  assert.match(intent, /package=com\.amazon\.mShop\.android\.shopping/);
  assert.match(intent, /S\.browser_fallback_url=https%3A%2F%2Fwww\.amazon\.com%2Fdp%2FB08N5WRWNW%3Ftag%3Dcreator-20/);
});

test('detects platform from user agent', () => {
  assert.equal(detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'android');
  assert.equal(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'ios');
  assert.equal(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'desktop');
});

test('chooses intent for Android and HTTPS for iOS or desktop', () => {
  const destination = new URL('https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');

  assert.match(getPrimaryOpenUrl(destination, 'Android'), /^intent:\/\//);
  assert.equal(getPrimaryOpenUrl(destination, 'iPhone'), destination.href);
  assert.equal(getPrimaryOpenUrl(destination, 'Macintosh'), destination.href);
});

test('builds browser fallback URLs without dropping affiliate parameters', () => {
  const fallback = buildBrowserFallbackUrl('https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20&psc=1');
  const url = new URL(fallback);

  assert.equal(url.searchParams.get('tag'), 'creator-20');
  assert.equal(url.searchParams.get('psc'), '1');
  assert.equal(url.searchParams.get('nodl'), '1');
});

test('summarizes destinations for UI display', () => {
  assert.deepEqual(
    summarizeDestination('https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20'),
    {
      host: 'amazon.com',
      path: '/dp/B08N5WRWNW',
      shortener: false
    }
  );
  assert.equal(summarizeDestination('https://a.co/example').shortener, true);
});
