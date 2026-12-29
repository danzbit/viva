import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { readText } from '../plugin/scripts/lib/io.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const NAMES = readdirSync(join(root, 'plugin/skills'));
const PAGES = ['1-set-up', '2-assess', '3-plan', '4-learn', '5-defend', '6-interview', 'create-a-programme', 'how-it-works'];
const files = ['README.md', 'CONTRIBUTING.md', 'CHANGELOG.md', ...PAGES.map((p) => `docs/${p}.md`)];

test('all pages exist', () => assert.deepEqual(files.filter((f) => !existsSync(join(root, f))), []));

test('relative links lead to a file', () => {
  for (const file of files) {
    for (const [, target] of readText(join(root, file)).matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)) {
      assert.ok(existsSync(join(root, dirname(file), target)), `${file} links to ${target}`);
    }
  }
});

test('the docs name only commands that exist', () => {
  for (const file of files) {
    for (const [, name] of readText(join(root, file)).matchAll(/\/viva:([a-z]+)/g)) assert.ok(NAMES.includes(name), `${file}: ${name}`);
  }
});

test('the README shows every command and every step', () => {
  const readme = readText(join(root, 'README.md'));
  for (const name of NAMES) assert.ok(readme.includes(`/viva:${name}`), name);
  for (const page of PAGES) assert.ok(readme.includes(`docs/${page}.md`), page);
});
