import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createFromTemplate } from '../plugin/scripts/lib/documents.mjs';
import { runGate } from '../plugin/scripts/lib/gate.mjs';
import { newProgress } from '../plugin/scripts/lib/progress.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';

const off = { runCommands: false };
const on = { runCommands: true };
const long = 'A sentence that is long enough to count as a real answer from the learner. ';
const doc = (sections, head = '') => `# Title\n\n${head}\n\n` + sections.map((s) => `## ${s}\n${long}\n`).join('\n');
const lab = doc(['Question', 'Expected', 'Method', 'Observed', 'Conclusion']);
const note = doc(['In my own words', 'Example', 'Limits', 'Links to other topics', 'Open questions']);
const adr = doc(['Context', 'Decision', 'Rationale', 'Trade-offs', 'Risks', 'Verification results', 'Revisit when'], 'Status: Accepted')
  + `\n## Alternatives\n- ${long}\n- ${long}\n`;
const node = (code) => `node -e "${code}"`;

function project(t, stageChanges, { files, checks = [{ name: 'tests', command: 'node --version' }], ...rest } = {}) {
  const p = makeProject({
    config: config({ checks, ...rest.config }),
    plan: plan(stage('1', stageChanges), stage('2')),
    progress: { ...newProgress('1'), ...rest.progress },
    files,
  });
  t.after(p.cleanup);
  return p.root;
}

test('an empty stage lists every missing artefact', async (t) => {
  const root = project(t, { adrs: [{ number: '001', topic: 'pool' }], evidence: [{ type: 'file', path: 'a.md', message: 'No diagram' }] }, {
    files: { 'learning/stages/1.md': '- [ ] It works\n' },
  });
  const { problems, checks } = await runGate(root, on);
  assert.equal(problems.length, 4, problems.join('\n'));
  assert.equal(checks, 'not run');
});

test('a complete stage opens the gate', async (t) => {
  const root = project(t, { adrs: [{ number: '001', topic: 'pool' }] }, { files: { 'docs/adr/001-pool.md': adr, 'docs/experiments/s01-01-kill.md': lab } });
  assert.deepEqual(await runGate(root, on), { stage: '1', problems: [], checks: 'passed' });
});

test('a theory stage needs its notes', async (t) => {
  const root = project(t, { labs: 0, notes: 1 });
  assert.match((await runGate(root, off)).problems[0], /Notes: 0 of 1/);
});

test('documents of another stage do not count', async (t) => {
  const root = project(t, {}, { files: { 'docs/experiments/s02-01-kill.md': lab } });
  assert.match((await runGate(root, off)).problems[0], /Experiments: 0 of 1/);
});

test('comments do not count as text', async (t) => {
  const root = project(t, {}, { files: { 'docs/experiments/s01-01-kill.md': lab.replaceAll(long, `<!-- ${long} -->`) } });
  assert.match((await runGate(root, off)).problems[0], /almost empty/);
});

test('an ADR needs two alternatives and an accepted status', async (t) => {
  const text = adr.replace(`- ${long}\n- ${long}`, `- ${long}`).replace('Accepted', 'Draft');
  const root = project(t, { labs: 0, adrs: [{ number: '001', topic: 'pool' }] }, { files: { 'docs/adr/001-pool.md': text } });
  assert.match((await runGate(root, off)).problems.join('\n'), /2 alternatives[^]*Status: Accepted/);
});

test('CRLF documents with a BOM and checkboxes are read', async (t) => {
  const crlf = (text) => '\uFEFF' + text.replaceAll('\n', '\r\n');
  const root = project(t, {}, { files: { 'docs/experiments/s01-01-kill.md': crlf(lab), 'learning/stages/1.md': crlf('- [x] Done\n') } });
  assert.deepEqual((await runGate(root, off)).problems, []);
  const open = project(t, { labs: 0, notes: 0, mocks: 0 }, { files: { 'learning/stages/1.md': crlf('- [ ] Done\n') } });
  assert.deepEqual((await runGate(open, off)).problems, ['Criterion not ticked: Done']);
});

test('pattern evidence is searched in the chosen files', async (t) => {
  const evidence = [{ type: 'pattern', folder: 'src', glob: '**/*.go', pattern: 'errgroup', message: 'No errgroup' }];
  const missing = project(t, { labs: 0, evidence }, { files: { 'src/a.txt': 'errgroup' } });
  assert.deepEqual((await runGate(missing, off)).problems, ['No errgroup']);
  const found = project(t, { labs: 0, evidence }, { files: { 'src/deep/a.go': 'errgroup', 'src/b.go': '' } });
  assert.deepEqual((await runGate(found, off)).problems, []);
});

test('a failed check keeps the gate closed and its output is logged', async (t) => {
  const root = project(t, { labs: 0 }, { checks: [{ name: 'unit tests', command: node('console.log(41+1);process.exit(3)') }] });
  const { problems, checks } = await runGate(root, on);
  assert.equal(checks, 'failed');
  assert.match(problems[0], /unit tests.*exit code 3/);
  assert.match(readFileSync(join(root, 'learning/.last-check.log'), 'utf8'), /42/);
});

test('failed command evidence shows its message', async (t) => {
  const root = project(t, { labs: 0, evidence: [{ type: 'command', command: node('process.exit(1)'), message: 'No passing pool test' }] });
  assert.match((await runGate(root, on)).problems[0], /No passing pool test/);
});

test('a check runs in its own folder', async (t) => {
  const root = project(t, { labs: 0 }, { checks: [{ name: 'a', cwd: 'sub', command: node("require('fs').writeFileSync('here.txt','')") }], files: { 'sub/x': '' } });
  await runGate(root, on);
  assert.ok(existsSync(join(root, 'sub/here.txt')));
});

test('commands do not run while artefacts are missing', async (t) => {
  const root = project(t, { labs: 1 }, { checks: [{ name: 'a', command: node("require('fs').writeFileSync('ran.txt','')") }] });
  await runGate(root, on);
  assert.equal(existsSync(join(root, 'ran.txt')), false);
});

test('a hanging command stops at its timeout', async (t) => {
  process.env.VIVA_CHECK_TIMEOUT_MS = '1500';
  t.after(() => delete process.env.VIVA_CHECK_TIMEOUT_MS);
  const root = project(t, { labs: 0 }, { checks: [{ name: 'slow', command: node('setInterval(()=>{},1000)') }] });
  const started = Date.now();
  assert.match((await runGate(root, on)).problems[0], /timed out/);
  assert.ok(Date.now() - started < 10_000);
});

test('an open debt due now closes the gate', async (t) => {
  const debts = [{ stage: '0', dueStage: '1', topics: ['select'], closed: false }];
  const root = project(t, { labs: 0 }, { progress: { debts } });
  assert.match((await runGate(root, off)).problems[0], /debt.*select/i);
});

test('an overdue debt still closes the gate', async (t) => {
  const debts = [{ stage: '0', dueStage: '1', topics: ['select'], closed: false }];
  const root = project(t, {}, { progress: { debts, currentStage: '2' } });
  assert.match((await runGate(root, off)).problems[0], /debt.*select/i);
});

test('mocks of the stage are counted', async (t) => {
  const root = project(t, { labs: 0, mocks: 1 });
  assert.match((await runGate(root, off)).problems[0], /Mock interviews: 0 of 1/);
});

test('english only finds other scripts and allows accents', async (t) => {
  const files = { 'src/a.md': 'caf\u00e9 \u03bcs', 'src/b.md': '\u043a\u043e\u0434' };
  const root = project(t, { labs: 0 }, { files, config: { englishOnly: true } });
  assert.deepEqual((await runGate(root, off)).problems, ['Not in English: src/b.md']);
});

test('templates create numbered documents and never overwrite', (t) => {
  const root = project(t, {});
  const title = 'Kill the worker';
  assert.equal(createFromTemplate(root, 'experiment', { stage: '1', slug: 'kill', title }), 'docs/experiments/s01-01-kill.md');
  assert.equal(createFromTemplate(root, 'experiment', { stage: '1', slug: 'kill', title }), 'docs/experiments/s01-02-kill.md');
  assert.match(readFileSync(join(root, 'docs/experiments/s01-01-kill.md'), 'utf8'), /^# Kill the worker\n/);
  assert.equal(createFromTemplate(root, 'adr', { stage: '1', number: '001', slug: 'pool', title: 'Pool' }), 'docs/adr/001-pool.md');
  assert.throws(() => createFromTemplate(root, 'adr', { stage: '1', number: '001', slug: 'other', title: 'x' }), /already exists/);
  assert.throws(() => createFromTemplate(root, 'note', { stage: '1', slug: '../x', title: 'x' }), /slug/);
  assert.throws(() => createFromTemplate(root, 'poem', { stage: '1', slug: 'x', title: 'x' }), /kind/);
});

test('an untouched template does not pass', async (t) => {
  const root = project(t, {});
  createFromTemplate(root, 'experiment', { stage: '1', slug: 'kill', title: 'Kill' });
  assert.match((await runGate(root, off)).problems[0], /almost empty/);
});
