import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const SKIPPED = new Set(['.git', 'node_modules', 'bin', 'obj', 'dist', 'target', 'vendor', '.venv']);

/** The usual disks of Windows and macOS do not tell Docs from docs. */
export const IGNORES_CASE = ['win32', 'darwin'].includes(process.platform);

/** Turns "./a/", "/a" and "a\\" into "a". */
export const tidyGlob = (glob) => glob.trim().replaceAll('\\', '/').replace(/^(\.?\/)+/, '').replace(/\/+$/, '');

/** Turns "a/{b,c}" into "a/b" and "a/c". */
export function expandBraces(glob) {
  const [whole, before, options, after] = glob.match(/^([^]*?)\{([^{}]*,[^{}]*)\}([^]*)$/) ?? [];
  return whole === undefined ? [glob] : options.split(',').flatMap((option) => expandBraces(before + option + after));
}

/** Supports `**`, `*`, `?` and `{a,b}`. Paths use forward slashes. */
export function globToRegExp(glob) {
  const sources = expandBraces(tidyGlob(glob)).map((g) => g.replace(/\*\*\/|\*\*|[*?]|[.+^${}()|[\]]/g, (part) => {
    if (part === '**/') return '(?:.*/)?';
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    if (part === '?') return '[^/]';
    return `\\${part}`;
  }));
  return new RegExp(`^(?:${sources.join('|')})$`, IGNORES_CASE ? 'i' : '');
}

/** Lists files under a folder as relative paths, without build output and dependencies. */
export function listFiles(folder, prefix = '') {
  let entries;
  try {
    entries = readdirSync(join(folder, prefix), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return SKIPPED.has(entry.name) ? [] : listFiles(folder, path);
    return entry.isFile() ? [path] : [];
  });
}
