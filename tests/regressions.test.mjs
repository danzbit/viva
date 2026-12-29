import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { globToRegExp } from '../plugin/scripts/lib/glob.mjs';
import { readText } from '../plugin/scripts/lib/io.mjs';
import { validatePlan } from '../plugin/scripts/lib/plan.mjs';
import { newProgress } from '../plugin/scripts/lib/progress.mjs';
import { validateConfig } from '../plugin/scripts/lib/project.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';
import { approve, cli, expand } from './run.mjs';

function project(t, options) {
  const p = makeProject(options);
  t.after(p.cleanup);
  return p;
}

test('an open box keeps the gate closed in every list style', (t) => {
  for (const mark of ['*', '-', '+', '1.']) {
    const p = project(t, { plan: plan(stage('1', { labs: 0, notes: 0, evidence: [{ type: 'file', path: 'learning/config.json', message: 'x' }] })) });
    p.write('learning/stages/1.md', `## Done when\n\n${mark} [ ] It works\n`);
    approve(p);
    assert.match(expand(p, 'next').json.reason ?? '', /Criterion not ticked: It works/, mark);
  }
});

test('english only does not lock out a learner who answers in another language', (t) => {
  const p = project(t, {
    config: config({ englishOnly: true }),
    plan: plan(stage('1', { labs: 0, evidence: [{ type: 'file', path: 'learning/config.json', message: 'x' }] })),
    files: { 'learning/defence/1.md': '\u043a\u043e\u0434' },
  });
  approve(p);
  assert.match(expand(p, 'next').json.hookSpecificOutput?.additionalContext ?? '', /passed/);
});

test('the archive takes the documents of the old plan and leaves others', (t) => {
  const p = project(t, {
    plan: plan(stage('1', { adrs: [{ number: '001', topic: 'pool' }] })),
    files: { 'docs/adr/001-pool.md': '#', 'docs/adr/050-older.md': '#', 'docs/experiments/s01-01-kill.md': '#', 'docs/notes/ideas.md': '#', 'learning/defence/1-2027-01-10.md': '#' },
  });
  approve(p);
  assert.equal(cli(p, ['archive'], { VIVA_TODAY: '2027-03-01' }).code, 0);
  const has = (path) => existsSync(join(p.root, path));
  const old = 'learning/archive/2027-03-01';
  for (const path of ['adr/001-pool.md', 'experiments/s01-01-kill.md']) {
    assert.equal(has(`docs/${path}`), false, path);
    assert.equal(has(`docs/archive/2027-03-01/${path}`), true, path);
  }
  assert.equal(has(`${old}/defence/1-2027-01-10.md`), true);
  assert.equal(has('docs/adr/050-older.md'), true);
  assert.equal(has('docs/notes/ideas.md'), true);
});

test('the deadline check counts what is left from today', (t) => {
  const p = project(t);
  const stages = plan(stage('1'), stage('2'), stage('3'));
  p.write('learning/stages/3.md', '- [ ] x\n');
  const c = config({ deadline: '2027-01-25' });
  const check = (day, progress = null) => {
    process.env.VIVA_TODAY = day;
    try { return validatePlan(stages, c, null, p.root, progress).join('\n'); } finally { delete process.env.VIVA_TODAY; }
  };
  assert.equal(check('2027-01-04'), '');
  assert.match(check('2027-01-23'), /18 hours.*1 .*deadline/);
  assert.equal(check('2027-01-18', { ...newProgress('3') }), '');
  assert.match(check('2027-01-23', { ...newProgress('3') }), /6 hours/);
  assert.equal(check('2027-01-23', { ...newProgress('3'), finished: true }), '');
});

test('approval shows the folder of a command and refuses one outside the project', (t) => {
  const p = project(t, { config: config({ checks: [{ name: 'tests', command: 'npm test', cwd: 'server' }] }) });
  assert.match(expand(p, 'approve').json.reason, /npm test \(in server\)/);
  for (const cwd of ['../elsewhere', 'a/../../b', '/etc', 'C:\\Windows']) {
    assert.match(validateConfig(config({ checks: [{ name: 'x', command: 'x', cwd }] })).join(), /inside the project/, cwd);
  }
});

test('protected paths outside the project are refused', () => {
  assert.match(validateConfig(config({ protectedPaths: ['../other/**'] })).join(), /protectedPaths/);
  assert.match(validateConfig(config({ protectedPaths: ['!src/**'] })).join(), /protectedPaths/);
});

test('globs understand braces', () => {
  assert.ok(globToRegExp('**/*.{ts,tsx}').test('src/a.tsx'));
  assert.equal(globToRegExp('**/*.{ts,tsx}').test('src/a.js'), false);
});

test('the guard also sees searches', () => {
  assert.match(readText(new URL('../plugin/hooks/hooks.json', import.meta.url)), /"Read\|Grep\|/);
});

test('the plan skill explains how to reach an example', () => {
  const text = readText(new URL('../plugin/skills/plan/SKILL.md', import.meta.url));
  assert.match(text, /raw\.githubusercontent\.com\/danzbit\/viva\/main\/examples\//);
});
