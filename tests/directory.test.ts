import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directoryGroups, searchDirectory } from '../src/lib/directory';
const record = { ensemble_id: 'band', created_at: '', phone: '12345678', email: null };
const people = [
  { ...record, id: '1', name: 'Søren Åberg', instrument: 'trombone' },
  { ...record, id: '2', name: 'Søren Dahl', instrument: 'bass_trombone' },
  { ...record, id: '3', name: 'Lærke André', instrument: 'piano' },
];
const groups = directoryGroups(people, 'da', 'trombone');
function results(q: string, key = '') {
  return searchDirectory(groups, q, key).flatMap((g) => g.rows.map((r) => r.player.id));
}
test('search combines name and localized instrument terms in any order', () => {
  assert.deepEqual(results('  BASUN  soren  '), ['1', '2']);
  assert.deepEqual(results('Trombone Soeren aaberg'), ['1']);
  assert.deepEqual(results('Søren', 'trombone'), ['1']);
  assert.deepEqual(results('dahl', 'trombone'), []);
  assert.deepEqual(results('laerke andre klaver'), ['3']);
  assert.deepEqual(results(''), ['1', '2', '3']);
});
test('instrument filter is exact and only populated groups appear', () => {
  assert.deepEqual(results('', 'bass_trombone'), ['2']);
  assert.deepEqual(directoryGroups([], 'en'), []);
  assert.equal(groups.length, 3);
});
