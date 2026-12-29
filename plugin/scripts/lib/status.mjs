import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { approvalHash, loadGaps, loadPlan } from './plan.mjs';
import { dueReviews, loadProgress, openDebts, scheduleLag } from './progress.mjs';
import { FILES, loadConfig, targetOf, validateConfig } from './project.mjs';
import { isApproved } from './stamps.mjs';

export const NOT_APPROVED = 'The plan is not approved, or it has changed since the approval. The learner runs /viva:approve.';

export function isPlanApproved(root, dir) {
  if (!existsSync(join(root, FILES.plan))) return false;
  return isApproved(dir, approvalHash(loadPlan(root), loadConfig(root)));
}

export const currentLevel = (gaps) => (gaps?.current ? `${gaps.current.level} (assessed ${gaps.date})` : 'not assessed yet');

/** One sentence that tells the learner what to do now. Without `today` it does not depend on the date. */
export function nextStep(root, dir, { today = true } = {}) {
  if (!existsSync(join(root, FILES.plan))) {
    return existsSync(join(root, FILES.gaps)) ? 'run `/viva:plan` to make your plan' : 'run `/viva:assess` to find your level and gaps, or `/viva:plan` to skip it';
  }
  if (!isPlanApproved(root, dir)) return 'read your plan, then run `/viva:approve`';
  const progress = loadProgress(root);
  if (progress.finished) return 'the plan is complete. Run `/viva:assess` to see your new level, or `/viva:setup` for a new goal';
  if (openDebts(progress).some((d) => d.dueStage === progress.currentStage)) return 'run `/viva:drill debt` to close your debt, then `/viva:stage`';
  const work = 'run `/viva:stage` to work on the module. When every box in its guide is ticked, run `/viva:next`';
  return today && dueReviews(progress).length ? `start with \`/viva:drill\` for the topics due today, then ${work}` : work;
}

export function statusText(root, dir) {
  const config = loadConfig(root);
  const mistakes = validateConfig(config);
  if (mistakes.length) return `Fix ${FILES.config} first:\n${mistakes.map((m) => `- ${m}`).join('\n')}`;
  const gaps = loadGaps(root);
  const lines = [
    `Goal: ${config.goal}`,
    `Target: ${targetOf(config)}. Current level: ${currentLevel(gaps)}.`,
    `Area: ${config.area}. Format: ${config.format}. Hours a week: ${config.hoursPerWeek}.`,
    `Project: ${config.project.description || config.project.kind}`,
    `Chat language: ${config.chatLanguage ?? 'en'}. Files: ${config.englishOnly ? 'English only' : 'any language'}.`,
  ];
  if (!existsSync(join(root, FILES.plan))) {
    return [...lines, 'There is no plan yet.', `Next step: ${nextStep(root, dir)}`].join('\n');
  }
  const approved = isPlanApproved(root, dir);
  if (!approved) lines.push(NOT_APPROVED);
  if (!existsSync(join(root, FILES.progress))) return [...lines, `Next step: ${nextStep(root, dir)}`].join('\n');

  const { stages } = loadPlan(root);
  const progress = loadProgress(root);
  const stage = stages.find((s) => s.id === progress.currentStage);
  if (progress.finished) lines.push('The whole plan is complete.');
  else if (stage) lines.push(`Current stage: ${stage.id}. ${stage.title} (gate: ${stage.gate}). Guide: ${stage.file}`);
  else lines.push(`Stage ${progress.currentStage} is not in the plan`);
  lines.push(`Completed: ${progress.completed.map((c) => c.id).join(', ') || 'none yet'} of ${stages.length} stages`);
  const lag = stage ? scheduleLag(progress, stages, config) : 0;
  if (lag) lines.push(`Behind the schedule: ${lag} week(s). /viva:plan can reschedule.`);
  for (const d of openDebts(progress)) lines.push(`Debt from stage ${d.stage}, due by the end of stage ${d.dueStage}: ${d.topics.join('; ')}`);
  const due = dueReviews(progress);
  lines.push(`Topics to review today: ${due.length}`, ...due.map((r) => `  - [${r.id}] ${r.topic} (stage ${r.stage})`), `Next step: ${nextStep(root, dir)}`, `The page for the learner: ${FILES.page}`);
  return lines.join('\n');
}
