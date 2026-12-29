import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { approvalHash, listCommands, validatePlan } from '../plugin/scripts/lib/plan.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';

let project;
before(() => { project = makeProject(); process.env.VIVA_TODAY = '2027-01-04'; });
after(() => { project.cleanup(); delete process.env.VIVA_TODAY; });

const check = (p, c = config(), gaps = null) => validatePlan(p, c, gaps, project.root).join('\n');
const gaps = (changes) => ({ version: 1, date: '', topics: [{ id: 'g1', topic: 'Channels', level: 0, priority: 'high', quote: '', ...changes }] });

test('a valid plan has no problems', () => {
  assert.equal(check(plan(stage('1', { covers: ['g1'] }), stage('2', { requires: ['1'] })), config(), gaps()), '');
});

test('a high gap needs a module', () => assert.match(check(plan(), config(), gaps()), /Channels/));
test('a high topic the learner knows needs none', () => assert.equal(check(plan(), config(), gaps({ level: 2 })), ''));
test('a low gap needs none', () => assert.equal(check(plan(), config(), gaps({ priority: 'low' })), ''));
test('every stage needs something to check', () => assert.match(check(plan(stage('1', { labs: 0 }))), /nothing that can be checked/));

test('the hours must fit the weeks', () => assert.match(check(plan(stage('1', { hours: 7 }))), /7 hours.*6/));
test('the hours must fit the deadline', () => {
  assert.match(check(plan(), config({ deadline: '2027-01-11' })), /deadline/);
  assert.equal(check(plan(), config({ deadline: '2027-01-18' })), '');
});

test('a prerequisite must come earlier', () => {
  assert.match(check(plan(stage('1', { requires: ['2'] }), stage('2'))), /comes later/);
  assert.match(check(plan(stage('1', { requires: ['9'] }))), /unknown stage 9/);
});

test('every stage needs an https source', () => {
  assert.match(check(plan(stage('1', { sources: [] }))), /source/);
  assert.match(check(plan(stage('1', { sources: [{ title: 'x', url: 'http://example.com' }] }))), /https/);
});

test('theory has no check commands', () => {
  const theory = config({ format: 'theory' });
  assert.match(check(plan(stage('1', { notes: 1 })), theory), /check commands/);
  assert.match(check(plan(stage('1')), { ...theory, checks: [] }), /notes or a mock/);
  assert.equal(check(plan(stage('1', { labs: 0, notes: 1 }), stage('2', { labs: 0, notes: 1 })), { ...theory, checks: [] }), '');
});

test('theory has no command evidence either', () => {
  const evidence = [{ type: 'command', command: 'go test', message: 'x' }];
  assert.match(check(plan(stage('1', { notes: 1, evidence })), config({ format: 'theory', checks: [] })), /commands/);
});

test('practice needs check commands', () => assert.match(check(plan(), config({ checks: [] })), /check command/));

test('the structure is checked', () => {
  assert.match(check(plan(stage('1'), stage('1'))), /used twice/);
  assert.match(check(plan(stage('1', { gate: 'strict' }))), /gate/);
  assert.match(check(plan(stage('1', { evidence: [{ type: 'magic' }] }))), /evidence/);
  assert.match(check(plan(stage('../1'))), /id/);
  assert.match(check({ version: 1, stages: [] }), /no stages/);
  assert.match(check({}), /no stages/);
  rmSync(join(project.root, 'learning/stages/2.md'));
  assert.match(check(plan()), /learning\/stages\/2\.md/);
  project.write('learning/stages/2.md', '# Two\n');
});

test('a stage with missing fields gives messages, not a crash', () => {
  assert.match(check({ version: 1, stages: [{ id: '1' }] }), /title/);
});

test('all commands are listed', () => {
  const p = plan(stage('1', { evidence: [{ type: 'command', command: 'go test -run Pool', message: 'x' }] }));
  assert.deepEqual(listCommands(p, config()), ['node --version', 'go test -run Pool']);
});

test('key order does not change the hash', () => {
  const c = config();
  const reordered = Object.fromEntries(Object.entries(c).reverse());
  assert.equal(approvalHash(plan(), c), approvalHash(plan(), reordered));
});

test('a changed command changes the hash', () => {
  const other = config({ checks: [{ name: 'tests', command: 'rm -rf .', cwd: '.' }] });
  assert.notEqual(approvalHash(plan(), config()), approvalHash(plan(), other));
});

test('a guide without criteria to tick is refused', () => {
  project.write('guide-without-boxes.md', '# Stage 1\n\n## Done when\n\nThe tests pass.\n');
  assert.match(check(plan(stage('1', { file: 'guide-without-boxes.md' }))), /Stage 1: the guide has no criteria/);
});
