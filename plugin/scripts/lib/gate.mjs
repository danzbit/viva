import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, openSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { KINDS, checkDocument, criteria, findAdr, isEnglish, sections, stageDocuments } from './documents.mjs';
import { globToRegExp, listFiles } from './glob.mjs';
import { readText } from './io.mjs';
import { loadPlan } from './plan.mjs';
import { loadProgress, openDebts } from './progress.mjs';
import { FILES, loadConfig } from './project.mjs';

// Stays below the 900-second timeout of the hook.
const TIME_LIMIT = 840_000;

function adrProblems(root, { number, topic }) {
  const path = findAdr(root, number);
  if (!path) return [`ADR-${number} is missing: ${topic}`];
  const problems = checkDocument(path, KINDS.adr.sections, KINDS.adr.minimum);
  const text = readText(path);
  const options = (sections(text).get('Alternatives') ?? '').match(/^\s*(?:[-*]|\d+\.)\s+\S/gm) ?? [];
  if (options.length < 2) problems.push(`${basename(path)}: list at least 2 alternatives`);
  if (!/^Status:\s*Accepted/m.test(text)) problems.push(`${basename(path)}: set "Status: Accepted" once the decision is verified`);
  return problems;
}

function documentProblems(root, stage, kind, label, needed) {
  const results = stageDocuments(root, kind, stage.id).map((path) => checkDocument(path, KINDS[kind].sections, KINDS[kind].minimum));
  const done = results.filter((r) => !r.length).length;
  return [...results.flat(), ...(done < needed ? [`${label}: ${done} of ${needed}`] : [])];
}

function evidenceProblems(root, stage) {
  return stage.evidence.filter((e) => {
    if (e.type === 'file') return !existsSync(join(root, e.path));
    if (e.type !== 'pattern') return false;
    const [glob, pattern] = [globToRegExp(e.glob), new RegExp(e.pattern, 'm')];
    return !listFiles(join(root, e.folder)).some((f) => glob.test(f) && pattern.test(readText(join(root, e.folder, f))));
  }).map((e) => e.message);
}

function languageProblems(root) {
  const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  let files;
  try {
    files = git(['ls-files', '-coz', '--exclude-standard']).split('\0').filter(Boolean);
  } catch {
    files = listFiles(root);
  }
  // The folder "learning" holds the learner's own answers, in any language.
  return files.filter((f) => {
    if (f.startsWith('learning/')) return false;
    if (!isEnglish(f)) return true;
    if (!existsSync(join(root, f))) return false;
    try {
      const text = readText(join(root, f));
      return !text.includes('\0') && !text.includes('\uFFFD') && !isEnglish(text);
    } catch {
      return false;
    }
  }).map((f) => `Not in English: ${f}`);
}

function stopTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it has already ended */ }
}

/** Output goes to a file: a background process that keeps a pipe open would hang the hook. */
function runCommand(root, { command, cwd = '.' }, deadline) {
  const log = join(root, FILES.log);
  appendFileSync(log, `\n$ ${command}\n`);
  const output = openSync(log, 'a');
  return new Promise((done) => {
    let expired = false;
    const child = spawn(command, { cwd: join(root, cwd), shell: true, stdio: ['ignore', output, output], detached: process.platform !== 'win32', windowsHide: true });
    const timer = setTimeout(() => { expired = true; stopTree(child); }, Math.max(1, deadline - Date.now()));
    const finish = (result) => { clearTimeout(timer); closeSync(output); done(result); };
    child.once('error', (error) => finish(`could not start: ${error.message}`));
    child.once('exit', (code) => finish(expired ? 'timed out' : code === 0 ? null : `exit code ${code}`));
  });
}

async function commandProblems(root, stage, config) {
  const evidence = stage.evidence.filter((e) => e.type === 'command').map((e) => ({ ...e, name: e.message }));
  const deadline = Date.now() + Number(process.env.VIVA_CHECK_TIMEOUT_MS || TIME_LIMIT);
  writeFileSync(join(root, FILES.log), '');
  const problems = [];
  for (const check of [...config.checks, ...evidence]) {
    const failure = await runCommand(root, check, deadline);
    if (failure) problems.push(`${check.name}: "${check.command}" ${failure}. Log: ${FILES.log}`);
  }
  return problems;
}

export async function runGate(root, { runCommands }) {
  const [config, plan, progress] = [loadConfig(root), loadPlan(root), loadProgress(root)];
  const order = plan.stages.map((s) => s.id);
  const stage = plan.stages.find((s) => s.id === progress.currentStage);
  if (!stage) throw new Error(`Stage ${progress.currentStage} from ${FILES.progress} is not in the plan`);

  const problems = openDebts(progress)
    .filter((d) => order.indexOf(d.dueStage) <= order.indexOf(stage.id))
    .map((d) => `Open debt from stage ${d.stage}: ${d.topics.join('; ')}. Close it with /viva:drill debt`);
  problems.push(...stage.adrs.flatMap((a) => adrProblems(root, a)));
  problems.push(...documentProblems(root, stage, 'experiment', 'Experiments', stage.labs));
  problems.push(...documentProblems(root, stage, 'note', 'Notes', stage.notes));
  problems.push(...documentProblems(root, stage, 'report', stage.report ? `Report (${stage.report})` : 'Reports', stage.report ? 1 : 0));
  const mocks = progress.mocks.filter((m) => m.stage === stage.id).length;
  if (mocks < stage.mocks) problems.push(`Mock interviews: ${mocks} of ${stage.mocks}. Run /viva:mock`);
  problems.push(...criteria(readText(join(root, stage.file))).filter((c) => !c.done).map((c) => `Criterion not ticked: ${c.text}`));
  problems.push(...evidenceProblems(root, stage));
  if (config.englishOnly) problems.push(...languageProblems(root));

  // Commands are the slowest part, so they run only when everything else is in place.
  let checks = 'not run';
  if (runCommands && !problems.length) {
    problems.push(...await commandProblems(root, stage, config));
    checks = problems.length ? 'failed' : 'passed';
  }
  return { stage: stage.id, problems, checks };
}
