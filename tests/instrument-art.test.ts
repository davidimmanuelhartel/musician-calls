import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instruments } from '../src/lib/i18n';
import { instrumentArt } from '../src/lib/instrument-art';

test('named instruments use local vector art and unknown instruments use the record', () => {
  for (const key of Object.keys(instruments)) {
    if (key === 'other') continue;
    const path = instrumentArt(key);
    assert.ok(path, key);
    assert.match(path, /^\/art\/[a-z-]+\.svg$/);
    const art = readFileSync('public' + path, 'utf8');
    assert.match(art, /<svg .*viewBox=/);
    assert.doesNotMatch(art, /<image|<script|href="(?!#)/);
  }
  assert.equal(instrumentArt('other'), undefined);
  assert.equal(instrumentArt('constructor'), undefined);
});
