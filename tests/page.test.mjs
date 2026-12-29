import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { decide } from '../plugin/scripts/lib/guard.mjs';
import { readText } from '../plugin/scripts/lib/io.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';
import { approve, cli, exam, examinerStops, expand, report } from './run.mjs';

const evidence = [{ type: 'file', path: 'learning/config.json', message: 'x' }];
const easy = (id, changes) => stage(id, { labs: 0, evidence, ...changes });
const env = { VIVA_TODAY: '2027-01-05' };

function project(t, options) {
  const p = makeProject(options);
  t.after(p.cleanup);
  return { ...p, page: () => readFileSync(join(p.root, 'learning/README.md'), 'utf8') };
}
function defend(p, changes) {
  assert.match(expand(p, 'next').json.hookSpecificOutput?.additionalContext ?? '', /passed/);
  examinerStops(p, report(exam(changes)));
  return cli(p, ['record', '--kind', 'defence'], env);
}

test('the page exists after setup and names the first step', (t) => {
  const p = project(t, { plan: null });
  cli(p, ['status']);
  assert.match(p.page(), /Learn Go[^]*Next step[^]*\/viva:assess/);
});

test('approval fills the page with the modules', (t) => {
  const p = project(t, { plan: plan(easy('1'), easy('2')) });
  cli(p, ['status']);
  assert.match(p.page(), /Next step[^]*\/viva:approve/);
  approve(p);
  const page = p.page();
  assert.match(page, /0 of 2 modules/);
  assert.match(page, /\| ▶ \| \[1\. Stage 1\]\(stages\/1\.md\) \| 6 \| 2027-01-11 \| In progress \|/);
  assert.match(page, /\| ⬜ \| \[2\. Stage 2\]\(stages\/2\.md\) \| 6 \| 2027-01-18 \| Planned \|/);
  assert.match(page, /Next step[^]*\/viva:stage/);
});

test('a passed defence moves the page to the next module', (t) => {
  const p = project(t, { plan: plan(easy('1'), easy('2')) });
  approve(p);
  defend(p);
  assert.match(p.page(), /1 of 2 modules[^]*\| ✅ \| \[1\. Stage 1\][^\n]*8 of 10[^]*\| ▶ \| \[2\. Stage 2\]/);
});

test('the page shows debts, topics to repeat and the end of the plan', (t) => {
  const p = project(t, { plan: plan(easy('1'), easy('2', { gate: 'none' })) });
  approve(p);
  defend(p, { scores: [1, 1, 1, 1, 1], weak: ['What is a | pipe?'] });
  assert.match(p.page(), /\| ⚠ \| \[1\. Stage 1\][^\n]*5 of 10, debt[^]*## Topics to repeat[^]*What is a \\\| pipe\?[^\n]*2027-01-06/);
  examinerStops(p, report(exam({ kind: 'debt' })));
  cli(p, ['record', '--kind', 'debt', '--stage', '1'], env);
  defend(p, { stage: '2' });
  assert.match(p.page(), /Next step[^]*complete/);
});

test('the status names the next step at every point', (t) => {
  const p = project(t, { plan: plan(easy('1'), easy('2')) });
  assert.match(cli(p, ['status'], env).out, /Next step: .*\/viva:approve/);
  approve(p);
  assert.match(cli(p, ['status'], env).out, /Next step: .*\/viva:stage/);
  cli(p, ['review', '--weak', 'select'], env);
  assert.match(cli(p, ['status'], { VIVA_TODAY: '2027-01-06' }).out, /Next step: .*\/viva:drill/);
});

test('the page is written only when it changes, and a broken file does not stop an action', (t) => {
  const p = project(t, { plan: null });
  cli(p, ['status']);
  const { mtimeMs } = statSync(join(p.root, 'learning/README.md'));
  cli(p, ['status']);
  assert.equal(statSync(join(p.root, 'learning/README.md')).mtimeMs, mtimeMs);
  p.write('learning/gaps.json', '{');
  assert.equal(cli(p, ['validate']).out.includes('README'), false);
});

test('Claude cannot edit the page, and the archive takes it along', (t) => {
  const p = project(t, { plan: plan(easy('1')) });
  approve(p);
  const verdict = decide({ tool_name: 'Write', tool_input: { file_path: join(p.root, 'learning/README.md'), content: 'x' }, cwd: p.root }, { root: p.root, config: config(), approved: true, dataBase: resolve('/data') });
  assert.equal(verdict.decision, 'deny');
  cli(p, ['archive'], { VIVA_TODAY: '2027-03-01' });
  assert.equal(existsSync(join(p.root, 'learning/README.md')), false);
  assert.equal(existsSync(join(p.root, 'learning/archive/2027-03-01/README.md')), true);
});

test('setup agrees on a folder before it saves anything', () => {
  const text = readText(new URL('../plugin/skills/setup/SKILL.md', import.meta.url));
  assert.match(text, /## 2\. Choose the folder/);
  assert.match(text, /never in the plugin/);
  assert.match(text, /learning\/README\.md/);
});
