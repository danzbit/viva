import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProgress, newProgress } from '../plugin/scripts/lib/progress.mjs';
import { dataDir } from '../plugin/scripts/lib/project.mjs';
import { readStamp } from '../plugin/scripts/lib/stamps.mjs';
import { config, makeProject, plan, stage } from './helpers.mjs';
import { approve, exam, examinerStops, expand, hook, report } from './run.mjs';

function project(t, options) {
  const p = makeProject(options);
  t.after(p.cleanup);
  return p;
}
const stamp = (p, kind) => readStamp(dataDir(p.data, p.root), kind);
const open = plan(stage('1', { labs: 0, evidence: [{ type: 'file', path: 'done.txt', message: 'No done.txt' }] }), stage('2'));

test('hooks are silent without a config', (t) => {
  const p = project(t, { config: null });
  const inputs = {
    'session-start': {},
    guard: { tool_name: 'Write', tool_input: { file_path: join(p.root, 'docs/adr/1.md'), content: 'x' } },
    expand: { command_name: 'viva:next' },
    examiner: { agent_type: 'viva:examiner', last_assistant_message: report(exam()) },
  };
  for (const [name, input] of Object.entries(inputs)) {
    const { code, stdout, stderr } = hook(name, p, input);
    assert.deepEqual({ name, code, stdout, stderr }, { name, code: 0, stdout: '', stderr: '' });
  }
  assert.equal(hook('guard', p, '{').stdout, '');
});

test('the session starts with the stage', (t) => {
  const p = project(t);
  approve(p);
  const { additionalContext, hookEventName } = hook('session-start', p, {}).json.hookSpecificOutput;
  assert.equal(hookEventName, 'SessionStart');
  assert.match(additionalContext, /Current stage: 1\. Stage 1/);
  assert.match(additionalContext, /Goal: Learn Go/);
});

test('before a plan the session says what comes next', (t) => {
  const p = project(t, { plan: null });
  assert.match(hook('session-start', p, {}).json.hookSpecificOutput.additionalContext, /\/viva:assess/);
});

test('a path with spaces and non-ASCII letters works', (t) => {
  const p = project(t, { name: 'my pr\u00fcfung \u043a\u043e\u0434' });
  assert.match(approve(p).json.hookSpecificOutput.additionalContext, /approved/);
  assert.match(hook('session-start', p, {}).json.hookSpecificOutput.additionalContext, /Current stage/);
});

test('a session in a subfolder keeps the rules', (t) => {
  const p = project(t, { files: { 'src/a.txt': '' } });
  const result = hook('guard', p, { tool_name: 'Write', tool_input: { file_path: join(p.root, 'docs/adr/1.md'), content: 'x' } }, { CLAUDE_PROJECT_DIR: join(p.root, 'src') });
  assert.equal(result.json.hookSpecificOutput.permissionDecision, 'deny');
});

test('broken progress is reported at the start', (t) => {
  const p = project(t, { progress: '{' });
  assert.match(hook('session-start', p, {}).json.hookSpecificOutput.additionalContext, /progress\.json\.bak/);
});

test('broken input makes the guard ask', (t) => {
  const p = project(t);
  const output = hook('guard', p, '{').json.hookSpecificOutput;
  assert.deepEqual([output.hookEventName, output.permissionDecision], ['PreToolUse', 'ask']);
});

test('a broken config does not block reading', (t) => {
  const p = project(t, { config: '{' });
  assert.equal(hook('guard', p, { tool_name: 'Read', tool_input: { file_path: join(p.root, 'a.md') } }).stdout, '');
  assert.equal(hook('guard', p, { tool_name: 'Write', tool_input: { file_path: join(p.root, 'a.md') } }).json.hookSpecificOutput.permissionDecision, 'ask');
});

test('approve shows modules and commands and does not approve', (t) => {
  const p = project(t);
  const { decision, reason } = expand(p, 'approve').json;
  assert.equal(decision, 'block');
  assert.match(reason, /Stage 1[^]*node --version[^]*\/viva:approve [0-9a-f]{6}/);
  assert.equal(stamp(p, 'approval'), null);
  assert.equal(existsSync(join(p.root, 'learning/progress.json')), false);
});

test('approve lists the problems of a bad plan', (t) => {
  const p = project(t, { plan: plan(stage('1', { sources: [] })) });
  const { reason } = expand(p, 'approve').json;
  assert.match(reason, /source/);
  assert.doesNotMatch(reason, /\/viva:approve [0-9a-f]{6}/);
});

test('approve with the code opens stage 1', (t) => {
  const p = project(t);
  assert.equal(approve(p).json.decision, undefined);
  assert.equal(loadProgress(p.root).currentStage, '1');
  assert.equal(expand(p, 'stage').json, null);
});

test('an old code is rejected', (t) => {
  const p = project(t);
  const { json } = expand(p, 'approve', '000000');
  assert.equal(json.decision, 'block');
  assert.equal(stamp(p, 'approval'), null);
});

test('approve again keeps the progress', (t) => {
  const p = project(t, { progress: { ...newProgress('1'), currentStage: '2' } });
  approve(p);
  assert.equal(loadProgress(p.root).currentStage, '2');
});

test('approve refuses a plan without the current stage', (t) => {
  const p = project(t, { progress: { ...newProgress('1'), currentStage: '9' } });
  assert.match(expand(p, 'approve').json.reason, /stage 9/i);
});

test('stage and next need an approved plan', (t) => {
  const p = project(t);
  for (const command of ['stage', 'next']) assert.match(expand(p, command).json.reason, /\/viva:approve/);
});

test('next is blocked after a command changes', (t) => {
  const p = project(t);
  approve(p);
  p.write('learning/config.json', config({ checks: [{ name: 'x', command: 'echo changed', cwd: '.' }] }));
  assert.match(expand(p, 'next').json.reason, /\/viva:approve/);
});

test('next lists what is missing, then opens the defence', (t) => {
  const p = project(t, { plan: open });
  approve(p);
  assert.match(expand(p, 'next').json.reason, /No done\.txt/);
  assert.equal(stamp(p, 'gate'), null);
  p.write('done.txt', '');
  assert.match(expand(p, 'next').json.hookSpecificOutput.additionalContext, /Gate for stage 1 passed/);
  assert.equal(stamp(p, 'gate').stage, '1');
});

test('next says when the plan is complete', (t) => {
  const p = project(t, { progress: { ...newProgress('1'), finished: true } });
  approve(p);
  assert.match(expand(p, 'next').json.reason, /complete/);
});

test('the report is read from SubagentStop', (t) => {
  const p = project(t);
  assert.equal(examinerStops(p, report(exam())).stdout, '');
  assert.deepEqual(stamp(p, 'exam').scores, [2, 2, 2, 1, 1]);
});

test('the report is read from SubagentHandback, and the closing text keeps it', (t) => {
  const p = project(t);
  hook('examiner', p, { hook_event_name: 'PostToolUse', tool_name: 'SubagentHandback', agent_type: 'viva:examiner', agent_id: 'a1', tool_input: { message: report(exam()) } });
  assert.equal(examinerStops(p, 'Done.').stdout, '');
  assert.equal(stamp(p, 'exam').scores.length, 5);
});

test('a handback from another agent is ignored', (t) => {
  const p = project(t);
  hook('examiner', p, { hook_event_name: 'PostToolUse', agent_type: 'Explore', tool_input: { message: report(exam()) } });
  assert.equal(stamp(p, 'exam'), null);
});

test('an invalid report is not stamped and is asked for once', (t) => {
  const p = project(t);
  for (const bad of [exam({ scores: [3, 2, 2, 2, 2] }), exam({ scores: [2, 2] }), exam({ quotes: ['a'] }), exam({ kind: 'party' })]) {
    assert.equal(examinerStops(p, report(bad)).json.decision, 'block');
    assert.equal(stamp(p, 'exam'), null);
  }
  const again = hook('examiner', p, { hook_event_name: 'SubagentStop', agent_type: 'viva:examiner', stop_hook_active: true, last_assistant_message: 'no' });
  assert.equal(again.stdout, '');
});

test('the last report counts', (t) => {
  const p = project(t);
  examinerStops(p, report(exam({ scores: [0, 0, 0, 0, 0] })) + report(exam()));
  assert.equal(stamp(p, 'exam').scores[0], 2);
});

test('an old Node.js gives a clear message', (t) => {
  const p = project(t);
  const env = { VIVA_NODE_VERSION: '18.19.0' };
  assert.match(expand(p, 'next', '', env).json.reason, /Node\.js 22/);
  assert.match(hook('session-start', p, {}, env).json.hookSpecificOutput.additionalContext, /Node\.js 22/);
});
