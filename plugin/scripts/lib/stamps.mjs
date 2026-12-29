import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, writeJson } from './io.mjs';

const LIFETIME = 24 * 60 * 60 * 1000;

const pathOf = (dir, kind) => join(dir, `${kind}.json`);

export function writeStamp(dir, kind, value) {
  writeJson(pathOf(dir, kind), { ...value, at: Date.now() });
}

export function readStamp(dir, kind) {
  try {
    const stamp = readJson(pathOf(dir, kind));
    if (kind !== 'approval' && Date.now() - stamp.at > LIFETIME) return null;
    return stamp;
  } catch {
    // A missing or damaged stamp never opens anything.
    return null;
  }
}

export function takeStamp(dir, kind) {
  const stamp = readStamp(dir, kind);
  rmSync(pathOf(dir, kind), { force: true });
  return stamp;
}

export function isApproved(dir, hash) {
  return readStamp(dir, 'approval')?.hash === hash;
}
