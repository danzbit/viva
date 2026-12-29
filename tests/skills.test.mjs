import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { readText } from '../plugin/scripts/lib/io.mjs';
import { parseReport } from '../plugin/scripts/lib/report.mjs';
import { ACTIONS } from '../plugin/scripts/viva.mjs';

const plugin = fileURLToPath(new URL('../plugin/', import.meta.url));
const NAMES = ['setup', 'assess', 'plan', 'approve', 'stage', 'drill', 'adr', 'lab', 'progress', 'next', 'mock', 'story'];
const LEARNER_ONLY = ['setup', 'assess', 'approve', 'next'];
const COMMAND = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"';

const frontmatter = (text) => Object.fromEntries(text.split('---\n')[1].trim().split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
const skills = readdirSync(`${plugin}skills`).map((name) => ({ name, text: readText(`${plugin}skills/${name}/SKILL.md`) }));

test('all twelve skills exist', () => assert.deepEqual(skills.map((s) => s.name).sort(), [...NAMES].sort()));

for (const { name, text } of skills) {
  test(`${name}: the header is complete`, () => {
    const head = frontmatter(text);
    assert.equal(head.name, name);
    assert.ok(head.description.length > 30);
    assert.equal(head['disable-model-invocation'] === 'true', LEARNER_ONLY.includes(name));
  });

  test(`${name}: every command exists`, () => {
    const calls = [...text.matchAll(/`viva ([a-z]+)([^`]*)`/g)];
    if (calls.length) {
      assert.ok(text.includes(COMMAND), 'the full command is missing');
      assert.match(text, /allowed-tools: .*viva\.mjs/);
    }
    for (const [, action, rest] of calls) {
      assert.ok(ACTIONS[action], `unknown action ${action}`);
      for (const [, option] of rest.matchAll(/--([a-z-]+)/g)) assert.ok(ACTIONS[action].options.includes(option), `${action} has no --${option}`);
    }
    for (const [, other] of text.matchAll(/\/viva:([a-z]+)/g)) assert.ok(NAMES.includes(other), `unknown skill ${other}`);
  });

  test(`${name}: nothing is tied to one stack or person`, () => {
    assert.doesNotMatch(text, /powershell\.exe|dotnet|kafka|orderplatform|russian/i);
    assert.doesNotMatch(text, /--scores/);
  });
}

test('the examiner only reads', () => {
  const head = frontmatter(readText(`${plugin}agents/examiner.md`));
  assert.equal(head.name, 'examiner');
  assert.equal(head.tools, 'Read, Glob, Grep');
});

test('the plan reviewer reads files and sources and changes nothing', () => {
  const text = readText(`${plugin}agents/plan-reviewer.md`);
  const head = frontmatter(text);
  assert.equal(head.name, 'plan-reviewer');
  assert.equal(head.tools, 'Read, Glob, Grep, WebFetch');
  for (const part of ['## Goal and gaps', '## Sources', '## Time and order', '## Checks and commands', '## Report']) assert.ok(text.includes(part), part);
});

test('a new plan is reviewed after validation and before the learner sees it', () => {
  const { text } = skills.find((s) => s.name === 'plan');
  const order = ['Run `viva validate`', '`viva:plan-reviewer`', '## Agree'].map((part) => text.indexOf(part));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? 0)), order.join());
});

test('every agent named in a skill exists', () => {
  const agents = readdirSync(`${plugin}agents`).map((f) => f.replace('.md', ''));
  for (const { name, text } of skills) {
    for (const [, agent] of text.matchAll(/`viva:([a-z-]+)`/g)) assert.ok(agents.includes(agent), `${name}: ${agent}`);
  }
});

test("the formats in the examiner's instructions are accepted by the parser", () => {
  const examples = readText(`${plugin}agents/examiner.md`).match(/```json\n[^]*?\n```/g);
  assert.deepEqual(examples.map((e) => parseReport(e)?.kind), ['defence', 'assessment']);
});

test('files named in the skills exist in the plugin', () => {
  for (const { text } of skills) {
    for (const [, path] of text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)) assert.ok(existsSync(plugin + path), path);
  }
});

test('a skill never sends Claude to read a file outside the project', () => {
  for (const { name, text } of skills) assert.doesNotMatch(text, /\$\{CLAUDE_PLUGIN_ROOT\}\/(?!scripts\/viva\.mjs)/, name);
});

test('the plan skill holds every section of a guide', () => {
  const { text } = skills.find((s) => s.name === 'plan');
  for (const part of ['## Study', '## Do', '## Experiments', '## Self-check', '## Bigger picture', '## Done when', '- [ ] ']) assert.ok(text.includes(part), part);
});

test('setup speaks English by default and offers other languages as an option', () => {
  const { text } = skills.find((s) => s.name === 'setup');
  assert.match(text, /Speak English by default/);
  for (const skill of skills) assert.doesNotMatch(skill.text, /the learner's language/, skill.name);
});

test('models and effort are set only where they last for the whole job', () => {
  const settings = (path) => { const { model, effort } = frontmatter(readText(`${plugin}${path}`)); return { model, effort }; };
  for (const agent of ['examiner', 'plan-reviewer']) assert.deepEqual(settings(`agents/${agent}.md`), { model: 'opus', effort: 'high' });
  const expected = { plan: { model: 'opus', effort: 'high' }, progress: { model: undefined, effort: 'low' }, approve: { model: undefined, effort: 'low' } };
  // In a conversation of many turns the settings of a skill end with the first turn.
  for (const name of NAMES) assert.deepEqual(settings(`skills/${name}/SKILL.md`), expected[name] ?? { model: undefined, effort: undefined }, name);
});

test('the documentation names every model and effort setting', () => {
  const docs = readText(new URL('../docs/how-it-works.md', import.meta.url));
  for (const part of ['## Models and effort', '`viva:examiner`, `viva:plan-reviewer`', '`/viva:plan`', '`/viva:progress`, `/viva:approve`', 'CLAUDE_CODE_SUBAGENT_MODEL_FORCE', 'CLAUDE_CODE_EFFORT_LEVEL']) assert.ok(docs.includes(part), part);
});
