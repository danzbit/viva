import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { criteria } from './documents.mjs';
import { listFiles } from './glob.mjs';
import { daysBetween, readJson, readText, today } from './io.mjs';
import { FILES, isDate, staysInside } from './project.mjs';

const GATES = ['hard', 'soft', 'none'];
const LISTS = ['requires', 'covers', 'sources', 'adrs', 'evidence'];
const COUNTS = ['labs', 'notes', 'mocks'];
const EVIDENCE = { command: ['command', 'message'], pattern: ['folder', 'glob', 'pattern', 'message'], file: ['path', 'message'] };

export function loadPlan(root) {
  return readJson(join(root, FILES.plan));
}

export function loadGaps(root) {
  return existsSync(join(root, FILES.gaps)) ? readJson(join(root, FILES.gaps)) : null;
}

function structureProblems(stage, baseDir) {
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(`Stage ${stage.id}: ${message}`); };
  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  need(/^[A-Za-z0-9-]+$/.test(stage.id ?? ''), 'id may hold only letters, digits and hyphens');
  need(isText(stage.title), 'title is missing');
  need(stage.hours > 0 && stage.weeks > 0, 'hours and weeks must be above 0');
  need(GATES.includes(stage.gate), `gate must be one of: ${GATES.join(', ')}`);
  for (const name of LISTS) need(Array.isArray(stage[name]), `${name} must be a list`);
  for (const name of COUNTS) need(Number.isInteger(stage[name]) && stage[name] >= 0, `${name} must be a whole number`);
  need(isText(stage.file) && existsSync(join(baseDir, stage.file)), `guide file not found: ${stage.file}`);
  if (!problems.length) need(criteria(readText(join(baseDir, stage.file))).length > 0, "the guide has no criteria to tick: add '- [ ] ...' lines under 'Done when'");
  if (problems.length) return problems;

  for (const item of stage.evidence) {
    const fields = EVIDENCE[item?.type];
    need(fields?.every((f) => isText(item[f])), `evidence needs a type (${Object.keys(EVIDENCE).join(', ')}) and its fields`);
    need(item?.cwd === undefined || staysInside(item.cwd), `the cwd of a command must be a folder inside the project: ${item?.cwd}`);
    if (item?.type === 'pattern' && isText(item.pattern)) {
      try { new RegExp(item.pattern); } catch { need(false, `evidence pattern is not a valid expression: ${item.pattern}`); }
    }
  }
  need(stage.adrs.every((a) => /^\d{3}$/.test(a?.number) && isText(a?.topic)), 'every ADR needs a three-digit number and a topic');
  need(stage.sources.length > 0, 'add at least one source');
  need(stage.sources.every((s) => String(s?.url).startsWith('https://')), 'every source needs an https:// address');
  return problems;
}

function timeProblems(stages, config, progress) {
  const problems = [];
  const sum = (field) => stages.reduce((n, s) => n + s[field], 0);
  const hours = sum('hours');
  const available = config.hoursPerWeek * sum('weeks');
  if (hours > available) problems.push(`The plan needs ${hours} hours, the weeks in it hold ${available}`);
  if (config.maxWeeks && sum('weeks') > config.maxWeeks) problems.push(`The plan takes ${sum('weeks')} weeks, the learner asked for ${config.maxWeeks} at most`);
  if (isDate(config.deadline)) {
    // Finished stages need no more time, and past weeks give none.
    const start = config.startDate > today() ? config.startDate : today();
    const current = Math.max(0, stages.findIndex((s) => s.id === progress?.currentStage));
    const needed = progress?.finished ? 0 : stages.slice(current).reduce((n, s) => n + s.hours, 0);
    const left = Math.max(0, Math.floor(config.hoursPerWeek * daysBetween(start, config.deadline) / 7));
    if (needed > left) problems.push(`The plan needs ${needed} hours, ${left} are left until the deadline`);
  }
  return problems;
}

function formatProblems(stages, config) {
  const problems = [];
  if (config.format !== 'theory') {
    if (!config.checks.length) problems.push('A plan with practice needs at least one check command in config.json');
    return problems;
  }
  if (config.checks.length) problems.push('A theory plan has no check commands: empty "checks" in config.json');
  for (const s of stages) {
    if (!s.notes && !s.mocks) problems.push(`Stage ${s.id}: a theory stage needs notes or a mock`);
    if (s.evidence.some((e) => e.type === 'command')) problems.push(`Stage ${s.id}: a theory stage has no commands as evidence`);
  }
  return problems;
}

/** Guides from an earlier draft would confuse the learner. */
function leftoverProblems(stages, baseDir) {
  const used = new Set(stages.map((s) => posix.normalize(s.file.replaceAll('\\', '/')).toLowerCase()));
  return listFiles(join(baseDir, 'learning/stages')).map((f) => `learning/stages/${f}`)
    .filter((f) => f.endsWith('.md') && !used.has(f.toLowerCase()))
    .map((f) => `${f} belongs to no module: delete it or add the module`);
}

/** Returns every reason why the plan cannot be approved. */
export function validatePlan(plan, config, gaps, baseDir, progress = null) {
  const stages = plan?.stages;
  if (!Array.isArray(stages) || !stages.length) return ['The plan has no stages'];
  const broken = stages.flatMap((s) => structureProblems(s ?? {}, baseDir));
  if (broken.length) return broken;

  const problems = [];
  const ids = stages.map((s) => s.id);
  stages.forEach((s, i) => {
    if (ids.indexOf(s.id) !== i) problems.push(`Stage id ${s.id} is used twice`);
    for (const id of s.requires) {
      if (!ids.includes(id)) problems.push(`Stage ${s.id} requires an unknown stage ${id}`);
      else if (ids.indexOf(id) >= i) problems.push(`Stage ${s.id} requires stage ${id}, which comes later`);
    }
    if (!(s.adrs.length || s.labs || s.notes || s.mocks || s.report || s.evidence.length)) {
      problems.push(`Stage ${s.id} has nothing that can be checked`);
    }
  });
  const covered = new Set(stages.flatMap((s) => s.covers));
  for (const t of gaps?.topics ?? []) {
    if (t.priority === 'high' && t.level < 2 && !covered.has(t.id)) problems.push(`No stage covers the important gap "${t.topic}" (${t.id})`);
  }
  return [...problems, ...timeProblems(stages, config, progress), ...formatProblems(stages, config), ...leftoverProblems(stages, baseDir)];
}

/** The commands of a plan as the learner reads them, with the folder when it is not the root. */
export function listCommands(plan, config) {
  const evidence = plan.stages.flatMap((s) => s.evidence).filter((e) => e.type === 'command');
  return [...new Set([...config.checks, ...evidence].map((c) => (posix.normalize(c.cwd ?? '.') === '.' ? c.command : `${c.command} (in ${c.cwd})`)))];
}

const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]));
};

export function approvalHash(plan, config) {
  return createHash('sha256').update(JSON.stringify([sorted(plan), sorted(config)])).digest('hex');
}
