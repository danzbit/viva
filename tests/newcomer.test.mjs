// Problems that a simulated new user ran into.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readText } from '../plugin/scripts/lib/io.mjs';
import { validatePlan } from '../plugin/scripts/lib/plan.mjs';
import { scoreText } from '../plugin/scripts/lib/progress.mjs';
import { validateConfig } from '../plugin/scripts/lib/project.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';
import { approve, cli, exam, examinerStops, expand, report } from './run.mjs';

const skill = (name) => readText(new URL(`../plugin/skills/${name}/SKILL.md`, import.meta.url));
const evidence = [{ type: 'file', path: 'learning/config.json', message: 'x' }];

function project(t, options) {
  const p = makeProject(options);
  t.after(p.cleanup);
  return p;
}

test('the first approve message does not look like an error', (t) => {
  const { reason } = expand(project(t), 'approve').json;
  assert.match(reason, /^This is not an error\. Read your plan, then type the last command/);
});

test('a closed gate does not look like an error either', (t) => {
  const p = project(t);
  approve(p);
  assert.match(expand(p, 'next').json.reason, /^This is not an error\. The gate for stage 1 is closed/);
});

test('the learner sees where the points were lost', (t) => {
  const p = project(t, { plan: plan(stage('1', { labs: 0, evidence }), stage('2')) });
  approve(p);
  expand(p, 'next');
  examinerStops(p, report(exam({ scores: [2, 2, 2, 2, 1] })));
  assert.match(cli(p, ['record', '--kind', 'defence']).out, /9 of 10[^]*Decision 2, Rationale 2, Trade-off 2, Alternative 2, Failure 1/);
});

test('a theory plan names its own criteria', (t) => {
  assert.equal(scoreText([2, 1, 2, 0, 2], 'theory'), 'Correctness 2, Own words 1, Example 2, Limits 0, Links 2');
  const p = project(t, { config: config({ format: 'theory', checks: [] }), plan: plan(stage('1', { labs: 0, mocks: 0, notes: 1 })) });
  approve(p);
  examinerStops(p, report(exam({ kind: 'mock', level: 'middle' })));
  assert.match(cli(p, ['record', '--kind', 'mock', '--topic', 'x']).out, /Decision 2/);
  examinerStops(p, report(exam({ kind: 'debt' })));
  assert.match(cli(p, ['record', '--kind', 'debt', '--stage', '1']).out, /No open debt/);
});

test('the plan keeps to the length the learner asked for', (t) => {
  const p = project(t);
  const check = (maxWeeks) => validatePlan(plan(), config({ maxWeeks }), null, p.root).join('\n');
  assert.match(check(1), /The plan takes 2 weeks, the learner asked for 1 at most/);
  assert.equal(check(2), '');
  assert.equal(check(null), '');
  assert.equal(check(undefined), '');
  assert.match(validateConfig(config({ maxWeeks: 0 })).join(), /maxWeeks/);
  assert.match(skill('setup'), /How long should the whole plan be/);
});

test('a guide left over from an earlier draft is reported', (t) => {
  const p = project(t, { files: { 'learning/stages/03.md': '- [ ] x\n' } });
  assert.match(cli(p, ['validate']).out, /learning\/stages\/03\.md belongs to no module/);
});

test('the skills avoid what annoyed the new user', () => {
  assert.match(skill('setup'), /Do not repeat a warning/);
  assert.match(skill('stage'), /Look at the file before you remind/);
  assert.match(skill('stage'), /with the date and `\/viva:drill`/);
  assert.match(skill('next'), /never word for word/);
  assert.match(skill('next'), /how would you notice/);
  assert.match(skill('next'), /where the points were lost/);
  assert.match(skill('plan'), /shows a short code/);
});
