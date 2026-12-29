import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { tidyGlob } from './glob.mjs';
import { readJson } from './io.mjs';

export const FILES = {
  config: 'learning/config.json',
  plan: 'learning/stages.json',
  gaps: 'learning/gaps.json',
  progress: 'learning/progress.json',
  page: 'learning/README.md',
  log: 'learning/.last-check.log',
};

const CHOICES = {
  goalType: ['level', 'technology', 'gaps', 'refresh', 'interview'],
  level: ['junior', 'middle', 'senior', 'other', 'none'],
  format: ['theory', 'mixed', 'practice'],
  strictness: ['hard', 'soft', 'none'],
};
const PROJECT_KINDS = ['own', 'existing', 'suggested', 'exercises', 'none'];

/** Looks for a Viva project from a folder up to its Git root. */
export function findRoot(start) {
  let folder = resolve(start);
  for (;;) {
    if (existsSync(join(folder, FILES.config))) return folder;
    const parent = dirname(folder);
    if (existsSync(join(folder, '.git')) || parent === folder) return null;
    folder = parent;
  }
}

/** The position the learner wants, as text. */
export const targetOf = (config) => (config.level === 'other' ? config.role : config.level === 'none' ? 'no position' : config.level);

export function loadConfig(root) {
  return readJson(join(root, FILES.config));
}

export const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** True for a relative path that stays in the project. */
export function staysInside(path) {
  const plain = String(path).replaceAll('\\', '/');
  return !/^(\/|~|[A-Za-z]:)/.test(plain) && !/^\.\.(\/|$)/.test(posix.normalize(plain));
}

export function validateConfig(config) {
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(`config.json: ${message}`); };
  for (const field of ['goal', 'area']) need(isText(config[field]), `${field} is missing`);
  for (const [field, values] of Object.entries(CHOICES)) {
    need(values.includes(config[field]), `${field} must be one of: ${values.join(', ')}`);
  }
  need(config.level !== 'other' || isText(config.role), 'role must name the position when level is "other", for example "Team lead"');
  need(Number.isFinite(config.hoursPerWeek) && config.hoursPerWeek > 0, 'hoursPerWeek must be above 0');
  need(config.maxWeeks == null || (Number.isInteger(config.maxWeeks) && config.maxWeeks > 0), 'maxWeeks must be null or a whole number above 0');
  need(config.chatLanguage === undefined || isText(config.chatLanguage), 'chatLanguage must be a language code, for example en');
  need(isDate(config.startDate), 'startDate must look like 2027-01-04');
  need(config.deadline === null || isDate(config.deadline), 'deadline must be null or look like 2027-01-04');
  need(PROJECT_KINDS.includes(config.project?.kind), `project.kind must be one of: ${PROJECT_KINDS.join(', ')}`);
  need(Array.isArray(config.checks) && config.checks.every((c) => isText(c?.name) && isText(c?.command)), 'checks must be a list of { name, command, cwd }');
  for (const c of Array.isArray(config.checks) ? config.checks : []) {
    need(c?.cwd === undefined || (isText(c.cwd) && staysInside(c.cwd)), `the cwd of a check must be a folder inside the project: ${c?.cwd}`);
  }
  const isGlob = (g) => isText(g) && !g.startsWith('!') && tidyGlob(g) !== '' && staysInside(tidyGlob(g));
  need(Array.isArray(config.protectedPaths) && config.protectedPaths.every(isGlob), 'protectedPaths must be a list of globs inside the project, for example src/domain/**');
  return problems;
}

/** Stamps live outside the repository, so a shared programme cannot bring its own approval. */
export function dataDir(base, root) {
  let key = resolve(root);
  if (process.platform === 'win32') key = key.toLowerCase();
  return join(base, createHash('sha256').update(key).digest('hex').slice(0, 16));
}
