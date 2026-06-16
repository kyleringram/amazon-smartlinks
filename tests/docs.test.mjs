import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('Instagram device test template is valid JSON', async () => {
  const body = await readFile(new URL('../docs/instagram-device-test.template.json', import.meta.url), 'utf8');
  const template = JSON.parse(body);

  assert.equal(typeof template.smartlinksDeploymentUrl, 'string');
  assert.equal(Array.isArray(template.results), true);
  assert.equal(template.results.length, 4);
  assert.deepEqual(
    template.results.map((result) => `${result.platform}:${result.amazonAppInstalled}`),
    ['ios:true', 'ios:false', 'android:true', 'android:false']
  );
});

test('Beacons guide documents the expected SmartLinks chain', async () => {
  const body = await readFile(new URL('../docs/BEACONS.md', import.meta.url), 'utf8');

  assert.match(body, /Instagram -> Beacons page -> SmartLinks URL -> Amazon app or browser fallback/);
  assert.match(body, /not just a unique URL/);
  assert.match(body, /Do not paste the raw Amazon affiliate URL into Beacons/);
});
