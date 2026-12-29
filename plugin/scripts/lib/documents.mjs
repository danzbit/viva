import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readText, today } from './io.mjs';

const TEMPLATES = fileURLToPath(new URL('../../templates/', import.meta.url));

export const KINDS = {
  adr: {
    folder: 'docs/adr', minimum: 60,
    sections: ['Context', 'Decision', 'Rationale', 'Alternatives', 'Trade-offs', 'Risks', 'Verification results', 'Revisit when'],
  },
  experiment: { folder: 'docs/experiments', minimum: 20, sections: ['Question', 'Expected', 'Method', 'Observed', 'Conclusion'] },
  report: { folder: 'docs/reports', minimum: 40, sections: ['Goal', 'Method', 'Before', 'Change', 'After', 'Conclusion'] },
  note: { folder: 'docs/notes', minimum: 60, sections: ['In my own words', 'Example', 'Limits', 'Links to other topics', 'Open questions'] },
};

/** True when every letter is Latin. Greek stays allowed for units and formulas. */
export const isEnglish = (text) => !/(?![\p{Script=Latin}\p{Script=Greek}])\p{L}/u.test(text);

/** The boxes of a guide: { text, done }, in every list style of Markdown. */
export const criteria = (text) => [...text.matchAll(/^[ \t>]*(?:[-*+]|\d+[.)])[ \t]+\[([ xX])\][ \t]+(\S.*)$/gm)]
  .map(([, mark, name]) => ({ text: name.trim(), done: mark !== ' ' }));

export const stagePrefix = (id) => (/^\d+$/.test(id) ? `s${id.padStart(2, '0')}` : id.toLowerCase());

export function sections(text) {
  const result = new Map();
  for (const part of text.replace(/<!--[^]*?-->/g, '').split(/^## +/m).slice(1)) {
    const [name, ...body] = part.split('\n');
    result.set(name.trim(), body.join('\n').trim());
  }
  return result;
}

export function checkDocument(path, required, minimum) {
  const found = sections(readText(path));
  return required.flatMap((name) => {
    if (!found.has(name)) return [`${basename(path)}: section "${name}" is missing`];
    const length = found.get(name).replace(/\s+/g, ' ').length;
    return length < minimum ? [`${basename(path)}: section "${name}" is almost empty (${length} of ${minimum} characters)`] : [];
  });
}

const filesIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.md')).sort() : []);

/** Documents of one stage: s01-01-name.md. */
export function stageDocuments(root, kind, stageId) {
  const folder = join(root, KINDS[kind].folder);
  const own = new RegExp(`^${stagePrefix(stageId)}-\\d{2}-`);
  return filesIn(folder).filter((f) => own.test(f)).map((f) => join(folder, f));
}

export function findAdr(root, number) {
  const folder = join(root, KINDS.adr.folder);
  const file = filesIn(folder).find((f) => f.startsWith(`${number}-`));
  return file ? join(folder, file) : null;
}

export function createFromTemplate(root, kind, { stage, number, slug, title }) {
  if (!KINDS[kind]) throw new Error(`Unknown kind: ${kind}. Use one of: ${Object.keys(KINDS).join(', ')}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) throw new Error('--slug takes lowercase letters, digits and hyphens, for example worker-pool');
  if (!title) throw new Error('--title is missing');
  let name;
  if (kind === 'adr') {
    if (!/^\d{3}$/.test(number ?? '')) throw new Error('--number takes three digits, for example 003');
    if (findAdr(root, number)) throw new Error(`ADR-${number} already exists`);
    name = `${number}-${slug}.md`;
  } else {
    const last = stageDocuments(root, kind, stage).map((p) => Number(basename(p).slice(stagePrefix(stage).length + 1).slice(0, 2)));
    name = `${stagePrefix(stage)}-${String(Math.max(0, ...last) + 1).padStart(2, '0')}-${slug}.md`;
  }
  const values = { title, number, date: today() };
  const text = readText(join(TEMPLATES, `${kind}.md`)).replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '');
  const path = `${KINDS[kind].folder}/${name}`;
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, { flag: 'wx' });
  return path;
}
