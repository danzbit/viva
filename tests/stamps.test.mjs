import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { isApproved, readStamp, takeStamp, writeStamp } from '../plugin/scripts/lib/stamps.mjs';

let dir;
before(() => { dir = mkdtempSync(join(tmpdir(), 'viva-stamps-')); });
after(() => rmSync(dir, { recursive: true, force: true }));

const makeOld = (kind) => {
  const path = join(dir, `${kind}.json`);
  const stamp = JSON.parse(readFileSync(path, 'utf8'));
  writeFileSync(path, JSON.stringify({ ...stamp, at: Date.now() - 25 * 3_600_000 }));
};

test('an exam stamp can be used once', () => {
  writeStamp(dir, 'exam', { scores: [1, 1, 1, 1, 1] });
  assert.deepEqual(takeStamp(dir, 'exam').scores, [1, 1, 1, 1, 1]);
  assert.equal(takeStamp(dir, 'exam'), null);
});

test('a gate stamp expires after 24 hours', () => {
  writeStamp(dir, 'gate', { stage: '1' });
  assert.equal(readStamp(dir, 'gate').stage, '1');
  makeOld('gate');
  assert.equal(readStamp(dir, 'gate'), null);
});

test('an approval holds for its own hash and does not expire', () => {
  assert.equal(isApproved(dir, 'abc'), false);
  writeStamp(dir, 'approval', { hash: 'abc' });
  makeOld('approval');
  assert.equal(isApproved(dir, 'abc'), true);
  assert.equal(isApproved(dir, 'abd'), false);
});

test('a damaged stamp counts as missing', () => {
  writeFileSync(join(dir, 'gate.json'), '{');
  assert.equal(readStamp(dir, 'gate'), null);
});
