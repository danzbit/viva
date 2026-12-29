import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { globToRegExp } from '../plugin/scripts/lib/glob.mjs';
import { CLI_PATH, decide } from '../plugin/scripts/lib/guard.mjs';
import { config } from './helpers.mjs';

const root = resolve('/work/shop');
const dataBase = resolve('/home/me/.claude/plugins/data/viva');
const context = (changes) => ({ root, config: config(changes), approved: true, dataBase });

const verdict = (tool_name, tool_input, ctx = context()) => decide({ tool_name, tool_input, cwd: root }, ctx)?.decision ?? null;
const write = (path, content = 'x', ctx) => verdict('Write', { file_path: resolve(root, path), content }, ctx);
const read = (path) => verdict('Read', { file_path: resolve(root, path) });
const bash = (command, ctx) => verdict('Bash', { command }, ctx);

test('globs', () => {
  assert.ok(globToRegExp('src/**/Domain/**').test('src/Domain/Order.cs'));
  assert.ok(globToRegExp('src/**/Domain/**').test('src/a/b/Domain/x/Order.cs'));
  assert.ok(globToRegExp('**/*.go').test('main.go'));
  assert.ok(globToRegExp('src/*Outbox*').test('src/MyOutboxSender'));
  assert.equal(globToRegExp('src/*.go').test('src/a/b.go'), false);
  assert.equal(globToRegExp('a.b').test('axb'), false);
});

test("the learner's documents and code are denied", () => {
  for (const path of ['docs/adr/001-x.md', 'docs/experiments/s01-01-x.md', 'docs/reports/x.md', 'docs/notes/x.md', 'internal/domain/order.go']) {
    assert.equal(write(path), 'deny', path);
  }
  assert.equal(verdict('Edit', { file_path: join(root, 'internal/domain/a.go'), new_string: 'x' }), 'deny');
  assert.equal(verdict('NotebookEdit', { notebook_path: join(root, 'docs/notes/a.ipynb'), new_source: 'x' }), 'deny');
});

test('ordinary files are free', () => {
  assert.equal(write('cmd/main.go'), null);
  assert.equal(write('docs/readme.md'), null);
  assert.equal(write('learning/defence/1-2027-01-10.md'), null);
  assert.equal(read('internal/domain/order.go'), null);
});

test('progress, gaps and stamps are denied', () => {
  assert.equal(write('learning/progress.json'), 'deny');
  assert.equal(write('learning/gaps.json'), 'deny');
  assert.equal(write(join(dataBase, 'abc/approval.json')), 'deny');
});

test('the plan needs a yes after approval only', () => {
  for (const path of ['learning/config.json', 'learning/stages.json', 'learning/stages/01.md']) {
    assert.equal(write(path), 'ask', path);
    assert.equal(write(path, 'x', { ...context(), approved: false }), null, path);
  }
});

test('secrets are neither read nor written', () => {
  for (const path of ['.env', 'api/.env.local', 'secrets.json', 'key.pem', '.ssh/id_rsa', 'Microsoft/UserSecrets/1/x.json']) {
    assert.equal(read(path), 'deny', path);
    assert.equal(write(path), 'deny', path);
  }
  assert.equal(read('.env.example'), null);
  assert.equal(bash('cat .env'), 'deny');
  assert.equal(bash('cat ../other/.env'), 'deny');
  assert.equal(bash('dotnet user-secrets list'), 'deny');
  assert.equal(bash('git commit -m "Ignore .env files"'), null);
});

test('english only checks new text', () => {
  const english = context({ englishOnly: true });
  assert.equal(write('a.md', '\u043a\u043e\u0434', english), 'deny');
  assert.equal(write('a.md', 'caf\u00e9', english), null);
  assert.equal(write('a.md', '\u043a\u043e\u0434'), null);
  assert.equal(verdict('MultiEdit', { file_path: join(root, 'a.md'), edits: [{ new_string: '\u043a\u043e\u0434' }] }, english), 'deny');
});

test('shell writes to protected files are denied', () => {
  for (const command of [
    'echo x > docs/adr/001-x.md',
    'rm learning/progress.json',
    'rm -rf learning',
    'cp a.md "docs/notes/a.md"',
    "sed -i 's/a/b/' internal/domain/order.go",
    'cd learning && rm progress.json',
    'git checkout -- internal/domain/order.go',
    'python -c "open(\'learning/progress.json\',\'w\')"',
    'Set-Content learning\\progress.json x',
    `rm "${dataBase}/abc/exam.json"`,
  ]) assert.equal(bash(command), 'deny', command);
  assert.equal(verdict('PowerShell', { command: 'Remove-Item docs\\adr\\001-x.md' }), 'deny');
});

test('a shell write to the approved plan asks', () => assert.equal(bash('echo x > learning/stages.json'), 'ask'));

test('ordinary shell commands are free', () => {
  for (const command of [
    'git commit -m "Add domain"',
    'git add internal/domain/order.go docs/adr/001-x.md',
    'cat docs/adr/001-x.md',
    'cat docs/adr/001-x.md 2>/dev/null',
    'go test ./internal/domain/... 2>&1',
    'grep -r "a => b" internal/domain',
    'rm -rf dist',
    'cp a.txt .',
    'node --test internal/domain',
    'npm install',
  ]) assert.equal(bash(command), null, command);
});

test('the command line of the plugin is left to the normal permissions, and only on its own', () => {
  const cli = `node "${CLI_PATH}" new --kind adr --root "${root}" --data "${dataBase}" --title "Pool > queue (draft)"`;
  assert.equal(bash(cli), null);
  assert.equal(verdict('PowerShell', { command: cli }), null);
  for (const extra of [
    '; rm learning/progress.json',
    ' --slug "$(rm learning/progress.json)"',
    ' \\"; rm learning/progress.json; \\"',
    ' (rm learning/progress.json)',
    '\nrm learning/progress.json',
  ]) assert.equal(bash(cli + extra), 'deny', extra);
  // PowerShell reads a curly quote as a quote, Bash does not.
  assert.equal(verdict('PowerShell', { command: `${cli} \u201c"; rm learning/progress.json; "\u201d` }), 'deny');
});

test('moving the plan to the archive needs a yes', () => {
  assert.equal(bash(`node "${CLI_PATH}" archive --root "${root}" --data "${dataBase}"`), 'ask');
});

test('a script with the same name elsewhere is not trusted', () => {
  assert.equal(bash(`node "${join(root, 'viva.mjs')}" status`), null);
});

test('hook scripts cannot be started by hand', () => {
  assert.equal(bash(`echo '{}' | node "${join(CLI_PATH, '../hooks/examiner.mjs')}"`), 'deny');
});

test('paths from Windows are understood', { skip: process.platform !== 'win32' }, () => {
  assert.equal(verdict('Write', { file_path: `${root}\\DOCS\\ADR\\001-x.md`, content: '' }), 'deny');
  assert.equal(bash('rm Learning\\Progress.json'), 'deny');
});

test('a file outside the project is free', () => assert.equal(write('../other/docs/adr/001-x.md'), null));
test('other input is ignored', () => assert.equal(decide({ tool_name: 'Write', tool_input: {} }, context()), null));
