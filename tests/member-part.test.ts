import test from 'node:test';
import assert from 'node:assert/strict';
import { memberPartSchema, partLabel } from '../src/lib/member-part';
import { joinSchema } from '../src/lib/ensembles';

test('a part is optional, requires an instrument and is a positive whole number', () => {
  assert.deepEqual(memberPartSchema.parse({}), { instrument: '', part_number: null });
  assert.equal(memberPartSchema.parse({ instrument: 'violin', part_number: '' }).part_number, null);
  assert.equal(memberPartSchema.safeParse({ part_number: '1' }).success, false);
  for (const part_number of ['-1', '0', '2.3', '1e1', '100'])
    assert.equal(
      memberPartSchema.safeParse({ instrument: 'trombone', part_number }).success,
      false,
    );
  const member = joinSchema.parse({
    token: 'a'.repeat(64),
    name: 'Ada',
    instrument: 'trombone',
    part_number: '3',
  });
  assert.equal(partLabel(member.instrument, member.part_number, 'da'), 'Basun 3');
  assert.equal(partLabel('trombone', null, 'en'), 'Trombone');
});
