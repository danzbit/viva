import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { CLI_PATH, decide } from '../plugin/scripts/lib/guard.mjs';
import { config } from './helpers.mjs';

const dataBase = resolve('/home/me/.claude/plugins/data/viva');
const judge = (root, changes) => (command, tool = 'Bash') =>
  decide({ tool_name: tool, tool_input: { command }, cwd: root }, { root, config: config(changes), approved: true, dataBase })?.decision ?? null;

const root = resolve('/work/shop');
const bash = judge(root);
const powershell = (command) => bash(command, 'PowerShell');
const TRAILER = 'Co-Authored-By: Claude <noreply@anthropic.com>';

test('ordinary work next to protected files is free', () => {
  for (const command of [
    `git add internal/domain/order.go && git commit -m "Add order\n\n${TRAILER}"`,
    `git add docs/adr/001-pool.md && git commit -m "$(cat <<'EOF'\nRemove rm from docs/adr/001-pool.md\n\n${TRAILER}\nEOF\n)"`,
    'git add docs/adr/001-pool.md && git commit -m "Install linter"',
    'git add -A && git commit -m "Ignore .env files"',
    'echo ".env" >> .gitignore',
    "printf 'learning/gaps.json\\nlearning/archive/\\n' >> .gitignore",
    'go test ./internal/domain/... > /tmp/out.txt',
    'git diff internal/domain/a.go > /tmp/d.patch',
    'cp docs/adr/001-pool.md /tmp/copy.md',
    'rm -rf dist && ls docs',
    'git checkout main && ls learning',
    'cat docs/adr/001-pool.md | tee /tmp/copy.md',
    'npm install # rm docs/adr/001-pool.md',
    "sed -n '1,5p' internal/domain/a.go",
    'mv a.txt .',
  ]) assert.equal(bash(command), null, command);
  assert.equal(powershell(`git add internal/domain/a.go; git commit -m @'\nAdd order\n\n${TRAILER}\n'@`), null);
  assert.equal(powershell('Get-Content docs\\adr\\001-x.md | Select-Object -First 3 > C:\\tmp\\x.txt'), null);
});

test('every usual way to change a protected file is denied', () => {
  for (const command of [
    'ls && rm learning/progress.json',
    'true;rm learning/progress.json',
    'echo "$(rm learning/progress.json)"',
    'echo `rm learning/progress.json`',
    '(cd learning && rm progress.json)',
    '(cd /tmp); rm learning/progress.json',
    'bash -c "rm learning/progress.json"',
    'sudo rm learning/progress.json',
    'FORCE=1 rm learning/progress.json',
    'F=learning/progress.json; rm "$F"',
    'for f in learning/progress.json; do rm $f; done',
    'rm $(ls learning/progress.json)',
    'ls learning/progress.json | xargs rm',
    'find learning -name "*.json" -delete',
    'find . -name progress.json -path "./learning/progress.json" -exec rm {} +',
    'rm learning/*.json',
    'rm -rf ./docs',
    'rm -rf .',
    'rm -rf *',
    'rm learning/{progress,gaps}.json',
    'cp a.md docs/adr',
    'cp -t docs/adr a.md',
    'mv internal/domain/a.go /tmp',
    'mv docs /tmp',
    'cat a.md>docs/notes/a.md',
    'echo x &> docs/notes/a.md',
    'echo x >| docs/notes/a.md',
    'cat a.md | tee -a docs/notes/a.md',
    'cat > docs/notes/a.md <<EOF\ntext\nEOF',
    "python - <<'EOF'\nopen('learning/progress.json','w')\nEOF",
    'node -e "require(\'fs\').writeFileSync(\'learning/progress.json\',\'\')"',
    'git rm docs/adr/001-x.md',
    'git -C docs checkout -- adr/001-x.md',
    'dd if=/dev/null of=learning/progress.json',
    'if true; then rm learning/progress.json; fi',
  ]) assert.equal(bash(command), 'deny', command);
  for (const command of [
    'Get-Item x; Remove-Item learning\\progress.json',
    "$p = 'learning/progress.json'; Remove-Item $p",
    "'learning/progress.json' | Remove-Item",
    "foreach ($f in 'learning/progress.json','b') { Remove-Item $f }",
    "[IO.File]::WriteAllText('learning/progress.json', '')",
    'Copy-Item a.md -Destination docs\\adr\\001-x.md',
    'Remove-Item a.txt,learning/progress.json',
    'cmd /c del learning\\progress.json',
    '"x" | Out-File -FilePath docs/notes/a.md',
    '"a" \u201c"; rm learning/progress.json; "\u201d',
  ]) assert.equal(powershell(command), 'deny', command);
});

test('a folder with a space is protected by its full path too', () => {
  const other = resolve('/work/my project \u00e9');
  for (const command of [`rm "${other}/learning/progress.json"`, `echo x > "${other}/internal/domain/a.go"`, `cd "${other}/learning" && rm progress.json`]) {
    assert.equal(judge(other)(command), 'deny', command);
  }
});

test('secrets stay closed', () => {
  for (const command of ['cat .env', 'ls && cat .env', 'source .env; echo ok', 'docker run --env-file=.env x', 'echo x > .env', 'cp .env /tmp/x', 'git add .env', 'python -c "open(\'.env\').read()"']) {
    assert.equal(bash(command), 'deny', command);
  }
  const grep = (input) => decide({ tool_name: 'Grep', tool_input: input, cwd: root }, { root, config: config(), approved: true, dataBase })?.decision ?? null;
  assert.equal(grep({ pattern: 'KEY', path: '.env' }), 'deny');
  assert.equal(grep({ pattern: 'KEY', glob: '.env' }), 'deny');
  assert.equal(grep({ pattern: '.env', path: 'src' }), null);
});

test('the command line works only with the data folder of the plugin', () => {
  const cli = (data) => `node "${CLI_PATH}" record --kind defence --root "${root}" ${data}`;
  const fake = resolve('/tmp/fake');
  assert.equal(bash(cli(`--data "${dataBase}"`)), null);
  for (const data of [`--data "${fake}"`, `--data "${dataBase}" --data "${fake}"`, '--data "$X"', '--data']) {
    assert.equal(bash(cli(data)), 'deny', data);
    assert.equal(bash(`cd /tmp && ${cli(data)}`), 'deny', data);
    assert.equal(powershell(cli(data)), 'deny', data);
  }
  assert.equal(bash(`cd "${dirname(CLI_PATH)}" && node viva.mjs record --data "${fake}"`), 'deny');
  assert.equal(bash(`node /tmp/copy/viva.mjs record --data "${fake}"`), 'deny');
});

test('the archive and the hook scripts are guarded in a chain too', () => {
  assert.equal(bash(`cd /tmp && node "${CLI_PATH}" archive --root "${root}" --data "${dataBase}"`), 'ask');
  assert.equal(bash(`cd "${join(CLI_PATH, '../hooks')}" && node examiner.mjs`), 'deny');
  assert.equal(bash(`node -e "import('${join(CLI_PATH, '../hooks/examiner.mjs').replaceAll('\\', '/')}')"`), 'deny');
});

test('protected paths work in every usual spelling', () => {
  for (const glob of ['internal/domain', 'internal/domain/', './internal/domain/**', '/internal/domain/**', 'internal/{domain,core}/**', 'internal\\domain']) {
    const write = (path) => decide({ tool_name: 'Write', tool_input: { file_path: resolve(root, path), content: 'x' }, cwd: root }, { root, config: config({ protectedPaths: [glob] }), approved: true, dataBase })?.decision ?? null;
    assert.equal(write('internal/domain/a.go'), 'deny', glob);
    assert.equal(write('internal/other/a.go'), null, glob);
    assert.equal(judge(root, { protectedPaths: [glob] })('rm -rf internal'), 'deny', glob);
  }
});

test('english only leaves the answers of the learner alone', () => {
  const write = (path) => decide({ tool_name: 'Write', tool_input: { file_path: resolve(root, path), content: '\u043a\u043e\u0434' }, cwd: root }, { root, config: config({ englishOnly: true }), approved: true, dataBase })?.decision ?? null;
  assert.equal(write('learning/defence/1-2027-01-10.md'), null);
  assert.equal(write('src/a.md'), 'deny');
});
