import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authOrigin } from '../src/lib/auth-origin';

test('both Tutti domains keep their own sign-in cookies during migration', () => {
  const old = 'https://musician-calls.vercel.app';
  const site = 'https://tutti.davidhartel.com';
  assert.equal(authOrigin(site, old), site);
  assert.equal(authOrigin(old, site), old);
  for (const origin of [
    null,
    site + '.example.org',
    'http://tutti.davidhartel.com',
    'https://davidhartel.com',
  ]) {
    assert.equal(authOrigin(origin, old), old);
  }
  assert.equal(authOrigin(site, 'http://localhost:3020'), 'http://localhost:3020');
});
