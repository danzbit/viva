import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readJson, today, writeJson } from '../plugin/scripts/lib/io.mjs';
import { dataDir, findRoot, loadConfig, validateConfig } from '../plugin/scripts/lib/project.mjs';
import { config, makeProject } from './helpers.mjs';

test('finds the root from a subfolder', (t) => {
  const p = makeProject();
  t.after(p.cleanup);
  mkdirSync(join(p.root, 'src/deep'), { recursive: true });
  assert.equal(findRoot(join(p.root, 'src/deep')), p.root);
});

test('does not search above the Git root', (t) => {
  const p = makeProject();
  t.after(p.cleanup);
  mkdirSync(join(p.root, 'nested/.git'), { recursive: true });
  assert.equal(findRoot(join(p.root, 'nested')), null);
});

test('returns null without a config', (t) => {
  const p = makeProject({ config: null });
  t.after(p.cleanup);
  assert.equal(findRoot(p.root), null);
});

test('reads JSON with a BOM and CRLF', (t) => {
  const text = '\uFEFF' + JSON.stringify(config(), null, 2).replaceAll('\n', '\r\n');
  const p = makeProject({ config: text });
  t.after(p.cleanup);
  assert.equal(loadConfig(p.root).goal, 'Learn Go');
});

test('names the file when JSON is broken', (t) => {
  const p = makeProject({ config: '{ "goal": ' });
  t.after(p.cleanup);
  assert.throws(() => loadConfig(p.root), /config\.json/);
});

test('a valid config has no problems', () => assert.deepEqual(validateConfig(config()), []));

test('rejects an unknown format', () => assert.match(validateConfig(config({ format: 'video' }))[0], /format/));

test('rejects zero hours', () => assert.match(validateConfig(config({ hoursPerWeek: 0 }))[0], /hoursPerWeek/));

test('names a missing field', () => {
  const { goal, ...rest } = config();
  assert.match(validateConfig(rest)[0], /goal/);
});

test('rejects a malformed check and a bad date', () => {
  assert.match(validateConfig(config({ checks: ['go test'] }))[0], /checks/);
  assert.match(validateConfig(config({ startDate: 'soon' }))[0], /startDate/);
});

test('theory needs no project', () => {
  assert.deepEqual(validateConfig(config({ format: 'theory', project: { kind: 'none', description: '' }, checks: [], protectedPaths: [] })), []);
});

test('writing leaves no temporary file', (t) => {
  const p = makeProject();
  t.after(p.cleanup);
  const path = join(p.root, 'new/dir/a.json');
  writeJson(path, { a: 1 });
  assert.deepEqual(readJson(path), { a: 1 });
  assert.deepEqual(readdirSync(join(p.root, 'new/dir')), ['a.json']);
  assert.ok(existsSync(path));
});

test('two projects have different data folders', () => {
  assert.notEqual(dataDir('/data', '/work/a'), dataDir('/data', '/work/b'));
  assert.equal(dataDir('/data', '/work/a'), dataDir('/data', '/work/a'));
});

test('VIVA_TODAY replaces the date', (t) => {
  process.env.VIVA_TODAY = '2027-02-01';
  t.after(() => delete process.env.VIVA_TODAY);
  assert.equal(today(), '2027-02-01');
});
