import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { KINDS, createFromTemplate, findAdr, stageDocuments } from './lib/documents.mjs';
import { runGate } from './lib/gate.mjs';
import { readJson, today, writeJson } from './lib/io.mjs';
import { loadGaps, loadPlan, validatePlan } from './lib/plan.mjs';
import { addMock, addReview, answerReview, closeDebt, loadProgress, recordDefence, saveProgress, scoreText, total } from './lib/progress.mjs';
import { FILES, dataDir, findRoot, loadConfig, targetOf, validateConfig } from './lib/project.mjs';
import { updatePage } from './lib/page.mjs';
import { nodeProblem } from './lib/runtime.mjs';
import { readStamp, takeStamp } from './lib/stamps.mjs';
import { NOT_APPROVED, isPlanApproved, statusText } from './lib/status.mjs';

const print = (text) => process.stdout.write(`${text}\n`);
const list = (items) => items.map((i) => `- ${i}`).join('\n');
const topicsOf = (text) => (text ?? '').split(';').map((t) => t.trim()).filter(Boolean);

function required(options, name) {
  if (!options[name]) throw new Error(`--${name} is missing`);
  return options[name];
}

function requireApproval({ root, dir }) {
  if (!isPlanApproved(root, dir)) throw new Error(NOT_APPROVED);
}

function readExam(dir, kind, stage) {
  const exam = readStamp(dir, 'exam');
  if (!exam) throw new Error('There is no fresh report from the examiner. Start the viva:examiner agent, then record.');
  if (exam.kind !== kind) throw new Error(`The last report of the examiner is for "${exam.kind}", not for "${kind}"`);
  if (stage && exam.stage !== stage) throw new Error(`The last report of the examiner is for stage ${exam.stage}, not for stage ${stage}`);
  return exam;
}

const VERDICTS = {
  passed: 'passed',
  debt: 'not passed. The plan moves on with a debt, close it by the end of the next stage',
  open: 'not passed. The stage stays open, work on the weak topics',
  moved: 'recorded as feedback. The plan moves on',
};

const RECORDS = {
  assessment({ root, dir }) {
    const { current, topics } = readExam(dir, 'assessment');
    const earlier = loadGaps(root);
    const before = new Map((earlier?.topics ?? []).map((t) => [t.id, t.level]));
    writeJson(join(root, FILES.gaps), { version: 1, date: today(), current, topics });
    const was = earlier?.current ? ` (was: ${earlier.current.level})` : '';
    const line = (t) => `${t.topic}: ${before.has(t.id) ? `${before.get(t.id)} -> ` : ''}${t.level} of 3, priority: ${t.priority}`;
    print([
      `Current level: ${current.level}${was}. Target: ${targetOf(loadConfig(root))}`,
      `Why: ${current.reason}`,
      ...(current.missing.length ? [`Missing for the target:\n${list(current.missing)}`] : []),
      `\nTopics:\n${list(topics.map(line))}\n\nSaved to ${FILES.gaps}`,
    ].join('\n'));
  },
  defence(context) {
    const { root, dir } = context;
    requireApproval(context);
    const progress = loadProgress(root);
    const stage = progress.currentStage;
    if (readStamp(dir, 'gate')?.stage !== stage) throw new Error('The gate is not open. The learner has to run /viva:next');
    const exam = readExam(dir, 'defence', stage);
    const result = recordDefence(progress, loadPlan(root).stages, exam);
    saveProgress(root, progress);
    takeStamp(dir, 'gate');
    print(`Stage ${stage}: ${total(exam.scores)} of 10, ${VERDICTS[result]}\nPoints, 0 to 2 each: ${scoreText(exam.scores, loadConfig(root).format)}\n\n${statusText(root, dir)}`);
  },
  debt({ root, dir, options }) {
    const stage = required(options, 'stage');
    const exam = readExam(dir, 'debt', stage);
    const progress = loadProgress(root);
    const closed = closeDebt(progress, stage, exam.scores);
    addReview(progress, exam.weak, stage);
    saveProgress(root, progress);
    print(`Debt for stage ${stage}: ${total(exam.scores)} of 10, ${closed ? 'closed' : 'it stays, 8 or more and no zeros are needed'}\nPoints, 0 to 2 each: ${scoreText(exam.scores, loadConfig(root).format)}`);
  },
  mock({ root, dir, options }) {
    const topic = required(options, 'topic');
    const exam = readExam(dir, 'mock');
    const progress = loadProgress(root);
    addMock(progress, { topic, scores: exam.scores, weak: exam.weak, level: exam.level });
    saveProgress(root, progress);
    print(`Mock interview recorded: ${topic}, ${total(exam.scores)} of 10. These answers show the level: ${exam.level}\nPoints, 0 to 2 each: ${scoreText(exam.scores)}`);
  },
};

/** The documents of the current plan. Without progress nothing was written for it yet. */
function planDocuments(root) {
  if (!existsSync(join(root, FILES.progress)) || !existsSync(join(root, FILES.plan))) return [];
  const { stages } = loadPlan(root);
  const kinds = Object.keys(KINDS).filter((k) => k !== 'adr');
  return [
    ...stages.flatMap((s) => s.adrs.map((a) => findAdr(root, a.number))),
    ...stages.flatMap((s) => kinds.flatMap((k) => stageDocuments(root, k, s.id))),
  ].filter(Boolean).map((path) => relative(join(root, 'docs'), path));
}

/** Every action with the options it accepts, besides --root and --data. */
export const ACTIONS = {
  status: { options: [], run: ({ root, dir }) => print(statusText(root, dir)) },
  validate: {
    options: ['dir'],
    run({ root, options }) {
      const folder = options.dir && resolve(options.dir);
      const config = folder ? readJson(join(folder, 'config.json')) : loadConfig(root);
      const plan = folder ? readJson(join(folder, 'stages.json')) : loadPlan(root);
      const problems = validateConfig(config);
      const progress = !folder && existsSync(join(root, FILES.progress)) ? loadProgress(root) : null;
      if (!problems.length) problems.push(...validatePlan(plan, config, folder ? null : loadGaps(root), folder ?? root, progress));
      if (problems.length) throw new Error(`The plan has problems:\n${list(problems)}`);
      print('The plan is valid');
    },
  },
  check: {
    options: ['skip-commands'],
    async run(context) {
      const runCommands = !context.options['skip-commands'];
      if (runCommands) requireApproval(context);
      const { stage, problems, checks } = await runGate(context.root, { runCommands });
      print(`Stage ${stage}, checks: ${checks}\n${problems.length ? `Left to do:\n${list(problems)}` : 'Everything is in place. The learner can run /viva:next'}`);
    },
  },
  new: {
    options: ['kind', 'slug', 'title', 'number'],
    run({ root, options }) {
      print(`Created ${createFromTemplate(root, options.kind, { ...options, stage: loadProgress(root).currentStage })}`);
    },
  },
  review: {
    options: ['weak'],
    run({ root, options }) {
      const topics = topicsOf(required(options, 'weak'));
      const progress = loadProgress(root);
      addReview(progress, topics, progress.currentStage);
      saveProgress(root, progress);
      print(`Added to review: ${topics.join('; ')}`);
    },
  },
  answer: {
    options: ['id', 'correct'],
    run({ root, options }) {
      if (!['yes', 'no'].includes(options.correct)) throw new Error('--correct takes yes or no');
      const progress = loadProgress(root);
      const message = answerReview(progress, Number(options.id), options.correct === 'yes');
      saveProgress(root, progress);
      print(message);
    },
  },
  archive: {
    options: [],
    run({ root }) {
      const documents = new Set(planDocuments(root));
      let name = today();
      for (let n = 2; ['learning', 'docs'].some((f) => existsSync(join(root, f, 'archive', name))); n += 1) name = `${today()}-${n}`;
      const folder = `learning/archive/${name}`;
      const move = (from, to) => { mkdirSync(dirname(to), { recursive: true }); renameSync(from, to); };
      // Old documents must not count for the next plan. They stay under docs, because learning/archive is often not in Git.
      for (const path of documents) move(join(root, 'docs', path), join(root, 'docs/archive', name, path));
      mkdirSync(join(root, folder), { recursive: true });
      // The config goes last: until then the project stays protected.
      for (const file of ['defence', 'assessment', 'stages', 'stages.json', 'README.md', 'progress.json', 'progress.json.bak', 'gaps.json', 'config.json']) {
        if (existsSync(join(root, 'learning', file))) renameSync(join(root, 'learning', file), join(root, folder, file));
      }
      print(`Moved the old plan and progress to ${folder}${documents.size ? ` and its documents to docs/archive/${name}` : ''}. The learner can run /viva:setup`);
    },
  },
  record: {
    options: ['kind', 'stage', 'topic'],
    run(context) {
      const record = RECORDS[context.options.kind];
      if (!record) throw new Error(`--kind takes one of: ${Object.keys(RECORDS).join(', ')}`);
      record(context);
      // The report is used up only after everything above has worked.
      takeStamp(context.dir, 'exam');
    },
  },
};

const FLAGS = ['skip-commands'];

function parse([name, ...args]) {
  const action = ACTIONS[name];
  if (!action) throw new Error(`Unknown action: ${name ?? 'none'}. Use one of: ${Object.keys(ACTIONS).join(', ')}`);
  const options = {};
  while (args.length) {
    const option = args.shift();
    const key = option.replace(/^--/, '');
    if (!option.startsWith('--') || !['root', 'data', ...action.options].includes(key)) throw new Error(`Unknown option ${option} for ${name}`);
    options[key] = FLAGS.includes(key) ? true : args.shift();
  }
  return { action, options };
}

async function main() {
  const problem = nodeProblem();
  if (problem) throw new Error(problem);
  const { action, options } = parse(process.argv.slice(2));
  const root = findRoot(options.root ?? process.cwd());
  if (!root && !options.dir) throw new Error('This project has no learning/config.json. The learner runs /viva:setup first.');
  if (root && !options.data && !options.dir) throw new Error('--data is missing');
  const dir = root && options.data ? dataDir(options.data, root) : null;
  await action.run({ root, options, dir });
  if (dir && !options.dir && action !== ACTIONS.archive) updatePage(root, dir);
}

if (process.argv[1]?.endsWith('viva.mjs')) {
  main().catch((error) => {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
