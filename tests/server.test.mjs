import assert from 'node:assert/strict';
import test from 'node:test';
import { createSmartLinkServer, resolveAmazonShortLink } from '../server.js';
import { makeSmartLink } from '../src/smartlink.js';

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125 Mobile Safari/537.36 Instagram 335.0.0.0.92';
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 335.0.0.0.92';

test('redirects Android smart links to an intent URL with fallback', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const link = makeSmartLink({
      targetUrl: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20',
      baseUrl: `${baseUrl}/go/amazon`
    });
    const response = await fetch(link, {
      headers: { 'user-agent': ANDROID_UA },
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.match(response.headers.get('location'), /^intent:\/\//);
    assert.match(response.headers.get('location'), /S\.browser_fallback_url=https%3A%2F%2Fwww\.amazon\.com%2Fdp%2FB08N5WRWNW%3Ftag%3Dcreator-20/);
  } finally {
    await close();
  }
});

test('serves iOS smart links as an automatic app-open attempt page', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const link = makeSmartLink({
      targetUrl: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20',
      baseUrl: `${baseUrl}/go/amazon`
    });
    const response = await fetch(link, {
      headers: { 'user-agent': IOS_UA },
      redirect: 'manual'
    });
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(body, /Opening Amazon/);
    assert.match(body, /window\.location\.replace\("https:\/\/www\.amazon\.com\/dp\/B08N5WRWNW\?tag=creator-20"\)/);
    assert.match(body, /href="https:\/\/www\.amazon\.com\/dp\/B08N5WRWNW\?tag=creator-20"/);
    assert.match(body, /href="https:\/\/www\.amazon\.com\/dp\/B08N5WRWNW\?tag=creator-20&amp;nodl=1"/);
  } finally {
    await close();
  }
});

test('redirects desktop smart links to the Amazon HTTPS URL', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const link = makeSmartLink({
      targetUrl: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20',
      baseUrl: `${baseUrl}/go/amazon`
    });
    const response = await fetch(link, {
      headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');
  } finally {
    await close();
  }
});

test('serves preview links instead of redirecting', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const link = makeSmartLink({
      targetUrl: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20',
      baseUrl: `${baseUrl}/go/amazon`,
      preview: true
    });
    const response = await fetch(link, {
      headers: { 'user-agent': ANDROID_UA },
      redirect: 'manual'
    });
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(body, /Amazon app-first links/);
  } finally {
    await close();
  }
});

test('keeps the original /go route working for older smart links', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const link = makeSmartLink({
      targetUrl: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20',
      baseUrl: `${baseUrl}/go`
    });
    const response = await fetch(link, {
      headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');
  } finally {
    await close();
  }
});

test('expands Amazon short links before building Android app intents', async () => {
  const expanded = new URL('https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');
  const { baseUrl, close } = await startTestServer({
    shortLinkResolver: async () => expanded
  });

  try {
    const link = makeSmartLink({
      targetUrl: 'https://amzn.to/example',
      baseUrl: `${baseUrl}/go/amazon`
    });
    const response = await fetch(link, {
      headers: { 'user-agent': ANDROID_UA },
      redirect: 'manual'
    });
    const location = response.headers.get('location');

    assert.equal(response.status, 302);
    assert.match(location, /^intent:\/\/www\.amazon\.com\/dp\/B08N5WRWNW/);
    assert.doesNotMatch(location, /amzn\.to/);
  } finally {
    await close();
  }
});

test('resolves Amazon short links from redirect locations', async () => {
  const resolved = await resolveAmazonShortLink('https://amzn.to/example', async () => (
    new Response('', {
      status: 302,
      headers: {
        location: 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20'
      }
    })
  ));

  assert.equal(resolved.href, 'https://www.amazon.com/dp/B08N5WRWNW?tag=creator-20');
});

test('keeps short links when expansion fails', async () => {
  const resolved = await resolveAmazonShortLink('https://amzn.to/example', async () => {
    throw new Error('network down');
  });

  assert.equal(resolved.href, 'https://amzn.to/example');
});

async function startTestServer(options) {
  const server = createSmartLinkServer(options);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    })
  };
}
