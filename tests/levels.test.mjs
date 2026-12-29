import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readText } from '../plugin/scripts/lib/io.mjs';
import { validateConfig } from '../plugin/scripts/lib/project.mjs';
import { parseReport } from '../plugin/scripts/lib/report.mjs';
import { config, makeProject } from './helpers.mjs';
import { approve, cli, exam, examinerStops, report } from './run.mjs';

const skill = (name) => readText(new URL(`../plugin/skills/${name}/SKILL.md`, import.meta.url));
const topic = { id: 'g1', topic: 'Channels', level: 1, priority: 'high', quote: 'I do not know' };
const assessment = (level, changes) => ({
  kind: 'assessment',
  current: { level, reason: 'Uses channels, cannot say when they block', missing: ['Explain when a send blocks'], ...changes },
  topics: [topic],
});

function project(t, options) {
  const p = makeProject(options);
  t.after(p.cleanup);
  return p;
}
function assess(p, level) {
  examinerStops(p, report(assessment(level)));
  return cli(p, ['record', '--kind', 'assessment'], { VIVA_TODAY: '2027-01-05' });
}

test('setup must ask for the target position', () => {
  const text = skill('setup');
  assert.match(text, /Always ask this question/);
  for (const option of ['junior', 'middle', 'senior', 'another position']) assert.ok(text.includes(option), option);
});

test('the target position is required, and another position needs a name', () => {
  const { level, ...rest } = config();
  assert.match(validateConfig(rest).join(), /level/);
  assert.match(validateConfig(config({ level: 'other' })).join(), /role/);
  assert.deepEqual(validateConfig(config({ level: 'other', role: 'Team lead' })), []);
});

test('the status shows the target and that the current level is unknown before an assessment', (t) => {
  const p = project(t, { config: config({ level: 'other', role: 'Team lead' }), plan: null });
  assert.match(cli(p, ['status']).out, /Target: Team lead\. Current level: not assessed yet/);
});

test('an assessment gives the current level, the reason and what is missing', (t) => {
  const p = project(t, { plan: null });
  assert.match(assess(p, 'junior').out, /Current level: junior\. Target: middle[^]*cannot say when they block[^]*Explain when a send blocks[^]*Channels: 1 of 3/);
  assert.match(cli(p, ['status']).out, /Target: middle\. Current level: junior \(assessed 2027-01-05\)/);
});

test('a repeated assessment shows how the level has changed', (t) => {
  const p = project(t, { plan: null });
  assess(p, 'below junior');
  assert.match(assess(p, 'junior').out, /Current level: junior \(was: below junior\)/);
});

test('gaps from before this feature still work', (t) => {
  const p = project(t, { plan: null, files: { 'learning/gaps.json': { version: 1, date: '2027-01-01', topics: [topic] } } });
  assert.match(cli(p, ['status']).out, /Current level: not assessed yet/);
  assert.match(assess(p, 'junior').out, /Current level: junior\. /);
});

test('a report without a valid level is not accepted', () => {
  assert.ok(parseReport(report(assessment('middle'))));
  assert.ok(parseReport(report(assessment('unclear', { missing: [] }))));
  assert.equal(parseReport(report(assessment('guru'))), null);
  assert.equal(parseReport(report({ ...assessment('middle'), current: undefined })), null);
  assert.equal(parseReport(report(exam({ kind: 'mock' }))), null);
  assert.ok(parseReport(report(exam({ kind: 'mock', level: 'middle' }))));
});

test('a mock interview also ends with a level', (t) => {
  const p = project(t);
  approve(p);
  examinerStops(p, report(exam({ kind: 'mock', level: 'middle' })));
  assert.match(cli(p, ['record', '--kind', 'mock', '--topic', 'Channels']).out, /Channels, 8 of 10\. These answers show the level: middle/);
});

test('the learner always hears the level', () => {
  assert.match(skill('assess'), /Start with the current level/);
  assert.match(skill('mock'), /level from the report/);
});
