import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { readJson, readText } from '../plugin/scripts/lib/io.mjs';
import { validatePlan } from '../plugin/scripts/lib/plan.mjs';
import { validateConfig } from '../plugin/scripts/lib/project.mjs';

const root = fileURLToPath(new URL('../examples/', import.meta.url));
const examples = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const PRIVATE = /[\u0400-\u04ff]|[\w.+-]+@[\w-]+\.\w+|danzbit|claude\.ai\/|[A-Z]:[\\/]Users/i;

test('there is at least one example', () => assert.ok(examples.length > 0));

for (const name of examples) {
  const dir = join(root, name);

  test(`${name}: the plan is valid`, () => {
    const config = readJson(join(dir, 'config.json'));
    assert.deepEqual(validateConfig(config), []);
    assert.deepEqual(validatePlan(readJson(join(dir, 'stages.json')), config, null, dir), []);
  });

  test(`${name}: every guide is complete and not started`, () => {
    assert.ok(existsSync(join(dir, 'README.md')));
    for (const stage of readJson(join(dir, 'stages.json')).stages) {
      const guide = readText(join(dir, stage.file));
      assert.match(guide, /^- \[ \] /m, stage.file);
      assert.doesNotMatch(guide, /^- \[x\]/im, stage.file);
      for (const source of stage.sources) assert.ok(guide.includes(source.url), `${stage.file} does not link ${source.url}`);
    }
  });

  test(`${name}: nothing personal`, () => {
    for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (file.isFile()) assert.doesNotMatch(readText(join(file.parentPath, file.name)), PRIVATE, file.name);
    }
  });
}
