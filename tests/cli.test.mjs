import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProgress } from '../plugin/scripts/lib/progress.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';
import { approve, cli, exam, examinerStops, expand, report } from './run.mjs';

const free = plan(stage('1', { labs: 0, notes: 0, evidence: [{ type: 'file', path: 'learning/config.json', message: 'x' }] }), stage('2'));

function project(t, options) {
  const p = makeProject(options);
  t.after(p.cleanup);
  return p;
}
function ready(t, stagePlan = free) {
  const p = project(t, { plan: stagePlan });
  approve(p);
  return p;
}
const topics = (level) => ({ kind: 'assessment', current: { level: 'junior', reason: 'x', missing: [] }, topics: [{ id: 'g1', topic: 'Channels', level, priority: 'high', quote: 'I do not know' }] });

test('status shows the goal, the level and the language', (t) => {
  const { code, out } = cli(ready(t), ['status']);
  assert.equal(code, 0);
  assert.match(out, /Goal: Learn Go[^]*middle[^]*Chat language: en[^]*Current stage: 1/);
});

test('status before approval names the next step', (t) => {
  assert.match(cli(project(t), ['status']).out, /not approved[^]*\/viva:approve/);
});

test('without setup every action names it', (t) => {
  const { code, out } = cli(project(t, { config: null }), ['status']);
  assert.equal(code, 1);
  assert.match(out, /\/viva:setup/);
});

test('an unknown action or option lists the valid ones', (t) => {
  const p = project(t);
  assert.match(cli(p, ['fly']).out, /status, validate/);
  assert.match(cli(p, ['record', '--scores', '2,2,2,2,2']).out, /Unknown option --scores/);
});

test('validate fails on a bad plan and passes a good one', (t) => {
  assert.equal(cli(project(t), ['validate']).code, 0);
  const bad = cli(project(t, { plan: plan(stage('1', { sources: [] })) }), ['validate']);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /source/);
});

test('validate checks an example folder', (t) => {
  const p = project(t, { files: { 'ex/config.json': config(), 'ex/stages.json': plan(stage('1', { file: 'stages/1.md' })), 'ex/stages/1.md': '- [ ] It works\n' } });
  assert.equal(cli(p, ['validate', '--dir', join(p.root, 'ex')]).code, 0);
});

test('check reports without running commands when asked', (t) => {
  const { out } = cli(ready(t), ['check', '--skip-commands']);
  assert.match(out, /Stage 1[^]*not run/);
});

test('check does not run commands of a plan that is not approved', (t) => {
  const p = project(t, { plan: free, config: config({ checks: [{ name: 'x', command: 'node -e "require(\'fs\').writeFileSync(\'ran\',\'\')"' }] }) });
  assert.equal(cli(p, ['check']).code, 1);
  assert.equal(existsSync(join(p.root, 'ran')), false);
});

test('new creates a document for the current stage', (t) => {
  const p = ready(t);
  assert.match(cli(p, ['new', '--kind', 'note', '--slug', 'select', '--title', 'Select']).out, /docs\/notes\/s01-01-select\.md/);
});

test('review and answer keep the topics', (t) => {
  const p = ready(t);
  cli(p, ['review', '--weak', 'channels; select']);
  assert.deepEqual(loadProgress(p.root).review.map((r) => r.topic), ['channels', 'select']);
  assert.match(cli(p, ['answer', '--id', '1', '--correct', 'yes']).out, /Next review/);
  assert.equal(cli(p, ['answer', '--id', '1', '--correct', 'maybe']).code, 1);
});

test('a defence moves the plan on once', (t) => {
  const p = ready(t);
  expand(p, 'next');
  examinerStops(p, report(exam()));
  assert.match(cli(p, ['record', '--kind', 'defence']).out, /8 of 10[^]*passed/);
  assert.equal(loadProgress(p.root).currentStage, '2');
  assert.equal(cli(p, ['record', '--kind', 'defence']).code, 1);
});

test('a defence without an exam is not recorded', (t) => {
  const p = ready(t);
  expand(p, 'next');
  const { code, out } = cli(p, ['record', '--kind', 'defence']);
  assert.equal(code, 1);
  assert.match(out, /examiner/);
});

test('a defence needs an open gate too', (t) => {
  const p = ready(t);
  examinerStops(p, report(exam()));
  assert.match(cli(p, ['record', '--kind', 'defence']).out, /viva:next/);
});

test('an exam for another stage or kind is rejected and kept', (t) => {
  const p = ready(t);
  expand(p, 'next');
  examinerStops(p, report(exam({ stage: '2' })));
  assert.equal(cli(p, ['record', '--kind', 'defence']).code, 1);
  examinerStops(p, report(exam({ kind: 'mock', level: 'middle' })));
  assert.equal(cli(p, ['record', '--kind', 'defence']).code, 1);
  assert.equal(cli(p, ['record', '--kind', 'mock', '--topic', 'Go']).code, 0);
  assert.equal(loadProgress(p.root).mocks.length, 1);
});

test('a debt is closed by its own exam', (t) => {
  const p = ready(t);
  expand(p, 'next');
  examinerStops(p, report(exam({ scores: [1, 1, 1, 1, 1], weak: ['select'] })));
  assert.match(cli(p, ['record', '--kind', 'defence']).out, /debt/);
  examinerStops(p, report(exam({ kind: 'debt' })));
  assert.match(cli(p, ['record', '--kind', 'debt', '--stage', '1']).out, /closed/);
});

test('an assessment is saved, and a repeat shows the change', (t) => {
  const p = project(t, { plan: null });
  examinerStops(p, report(topics(0)));
  assert.match(cli(p, ['record', '--kind', 'assessment']).out, /Channels: 0/);
  assert.equal(JSON.parse(readFileSync(join(p.root, 'learning/gaps.json'), 'utf8')).topics[0].id, 'g1');
  examinerStops(p, report(topics(2)));
  assert.match(cli(p, ['record', '--kind', 'assessment']).out, /Channels: 0 -> 2/);
});

test('broken progress is never overwritten', (t) => {
  const p = ready(t);
  p.write('learning/progress.json', '{');
  assert.match(cli(p, ['review', '--weak', 'x']).out, /progress\.json\.bak/);
  assert.equal(readFileSync(join(p.root, 'learning/progress.json'), 'utf8'), '{');
});

test('an old Node.js gives a clear message', (t) => {
  assert.match(cli(project(t), ['status'], { VIVA_NODE_VERSION: '18.0.0' }).out, /Node\.js 22/);
});

test('status shows mistakes in the config', (t) => {
  assert.match(cli(project(t, { config: config({ format: 'video' }), plan: null }), ['status']).out, /format must be one of/);
});

test('archive makes room for a new goal and keeps the old files', (t) => {
  const p = ready(t);
  const env = { VIVA_TODAY: '2027-03-01' };
  assert.match(cli(p, ['archive'], env).out, /learning\/archive\/2027-03-01/);
  assert.equal(existsSync(join(p.root, 'learning/config.json')), false);
  assert.equal(existsSync(join(p.root, 'learning/archive/2027-03-01/progress.json')), true);
  assert.equal(existsSync(join(p.root, 'learning/archive/2027-03-01/stages/1.md')), true);
  p.write('learning/config.json', config());
  assert.match(cli(p, ['archive'], env).out, /2027-03-01-2/);
});

test('the chat language is English unless the learner chooses another', (t) => {
  const { chatLanguage, ...rest } = config();
  assert.match(cli(project(t, { config: rest, plan: null }), ['status']).out, /Chat language: en\b/);
  assert.match(cli(project(t, { config: config({ chatLanguage: 'de' }), plan: null }), ['status']).out, /Chat language: de\b/);
});
