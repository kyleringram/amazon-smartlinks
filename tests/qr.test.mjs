import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { makeQrModules, makeQrSvg } from '../src/qr.js';

test('renders a nonblank QR SVG', () => {
  const svg = makeQrSvg('https://links.example.com/go/amazon?u=test');

  assert.match(svg, /^<svg /);
  assert.match(svg, /viewBox="0 0 /);
  assert.match(svg, /<rect x="/);
  assert.match(svg, /aria-label="QR code for smart link"/);
});

test('chooses larger QR versions for longer smart links', () => {
  const shortMatrix = makeQrModules('https://x.test/go/amazon?u=abc');
  const longMatrix = makeQrModules(`https://x.test/go/amazon?u=${'a'.repeat(180)}`);

  assert.equal(shortMatrix.length, 25);
  assert.ok(longMatrix.length > shortMatrix.length);
});

test('matches known QR matrix reference vectors', () => {
  assert.equal(
    matrixDigest(makeQrModules('https://links.example.com/go/amazon?u=test')),
    '00aa7c8f8832aa0722fe922de2106de290eba346b970872c9a76c34e9b274c11'
  );
  assert.equal(
    matrixDigest(makeQrModules(`https://x.test/go/amazon?u=${'a'.repeat(120)}`)),
    'ff8331a3850a979d49ec794e25c5a5a0165e8bf15f858c8931fda35d86beecbf'
  );
});

test('reports links that are too long for the built-in QR code', () => {
  assert.throws(
    () => makeQrModules(`https://x.test/go/amazon?u=${'a'.repeat(400)}`),
    /too long/
  );
});

function matrixDigest(matrix) {
  const bits = matrix.map((row) => row.map((value) => (value ? '1' : '0')).join('')).join('');

  return createHash('sha256').update(bits).digest('hex');
}
