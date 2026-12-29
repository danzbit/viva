import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { runGate } from '../lib/gate.mjs';
import { approvalHash, listCommands, loadGaps, loadPlan, validatePlan } from '../lib/plan.mjs';
import { loadProgress, newProgress, saveProgress } from '../lib/progress.mjs';
import { FILES, loadConfig, validateConfig } from '../lib/project.mjs';
import { updatePage } from '../lib/page.mjs';
import { nodeProblem, print, runHook } from '../lib/runtime.mjs';
import { writeStamp } from '../lib/stamps.mjs';
import { NOT_APPROVED, isPlanApproved, statusText } from '../lib/status.mjs';

const block = (reason) => print({ decision: 'block', reason });
const pass = (text) => print({ hookSpecificOutput: { hookEventName: 'UserPromptExpansion', additionalContext: text } });
const list = (items) => items.map((i) => `- ${i}`).join('\n');

function approve({ input, root, dir }) {
  if (!existsSync(join(root, FILES.plan))) return block('There is no plan yet. Run /viva:plan first.');
  const [config, plan] = [loadConfig(root), loadPlan(root)];
  const problems = validateConfig(config);
  const started = existsSync(join(root, FILES.progress)) ? loadProgress(root) : null;
  if (!problems.length) problems.push(...validatePlan(plan, config, loadGaps(root), root, started));
  if (started && !problems.length && !plan.stages.some((s) => s.id === started.currentStage)) {
    problems.push(`You are on stage ${started.currentStage}, and the new plan does not have it`);
  }
  if (problems.length) return block(`The plan is not ready. Ask Claude to fix it:\n${list(problems)}`);

  const hash = approvalHash(plan, config);
  const code = hash.slice(0, 6);
  const typed = (input.command_args ?? '').trim();
  if (typed === code) {
    writeStamp(dir, 'approval', { hash });
    if (!started) saveProgress(root, newProgress(plan.stages[0].id));
    updatePage(root, dir);
    return pass(`The plan is approved.\n${statusText(root, dir)}`);
  }
  const stages = plan.stages.map((s) => `${s.id}. ${s.title}: ${s.hours} h, ${s.weeks} week(s), gate: ${s.gate}`);
  const commands = listCommands(plan, config);
  return block([
    ...(typed ? [`The code ${typed} does not match this plan.\n`] : []),
    `This is not an error. Read your plan, then type the last command to approve it.\n\nYour plan for "${config.goal}":\n${list(stages)}`,
    commands.length ? `\nCommands that /viva:next will run on your computer. Read them:\n${list(commands)}` : '\nThe plan runs no commands.',
    config.protectedPaths.length ? `\nFiles that only you write:\n${list(config.protectedPaths)}` : '',
    `\nTo approve, type: /viva:approve ${code}`,
    'To change something, tell Claude what to change.',
  ].join('\n'));
}

async function next({ root, dir }) {
  if (loadProgress(root).finished) return block('The whole plan is complete. Set a new goal with /viva:setup.');
  const gate = await runGate(root, { runCommands: true });
  if (gate.problems.length) return block(`This is not an error. The gate for stage ${gate.stage} is closed. Left to do:\n${list(gate.problems)}`);
  writeStamp(dir, 'gate', { stage: gate.stage });
  return pass(`Gate for stage ${gate.stage} passed, checks: ${gate.checks}. The defence can start.\n${statusText(root, dir)}`);
}

await runHook(async (context) => {
  const problem = nodeProblem();
  if (problem) return block(problem);
  const command = context.input.command_name;
  if (command === 'viva:approve') return approve(context);
  if (!isPlanApproved(context.root, context.dir)) return block(NOT_APPROVED);
  if (command === 'viva:next') return next(context);
}, (error) => block(`Viva could not check this command: ${error.message}`));
