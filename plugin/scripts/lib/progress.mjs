import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, daysBetween, readJson, today, writeJson } from './io.mjs';
import { FILES } from './project.mjs';

const INTERVALS = [1, 3, 7, 14, 30];
const LISTS = ['completed', 'attempts', 'debts', 'review', 'mocks'];

export const total = (scores) => scores.reduce((sum, n) => sum + n, 0);
const CRITERIA = {
  practice: ['Decision', 'Rationale', 'Trade-off', 'Alternative', 'Failure'],
  theory: ['Correctness', 'Own words', 'Example', 'Limits', 'Links'],
};
/** Every score with its name, so the learner sees where the points were lost. */
export const scoreText = (scores, format) => (CRITERIA[format] ?? CRITERIA.practice).map((name, i) => `${name} ${scores[i]}`).join(', ');
export const isPass = (scores) => total(scores) >= 8 && !scores.includes(0);

export function newProgress(firstStageId) {
  return { version: 1, currentStage: firstStageId, finished: false, completed: [], attempts: [], debts: [], reviewSeq: 0, review: [], mocks: [] };
}

export function loadProgress(root) {
  const path = join(root, FILES.progress);
  const help = `Fix it by hand or restore ${FILES.progress}.bak`;
  let progress;
  try {
    progress = readJson(path);
  } catch (error) {
    throw new Error(`${error.message}. ${help}`);
  }
  const missing = LISTS.filter((name) => !Array.isArray(progress?.[name]));
  if (missing.length) throw new Error(`${FILES.progress} has no list: ${missing.join(', ')}. ${help}`);
  return progress;
}

export function saveProgress(root, progress) {
  const path = join(root, FILES.progress);
  if (existsSync(path)) copyFileSync(path, `${path}.bak`);
  writeJson(path, progress);
}

export function addReview(progress, topics, stageId) {
  for (const topic of topics) {
    if (progress.review.some((r) => r.topic.toLowerCase() === topic.toLowerCase())) continue;
    progress.reviewSeq += 1;
    progress.review.push({ id: progress.reviewSeq, topic, stage: stageId, level: 0, due: addDays(today(), INTERVALS[0]) });
  }
}

export function answerReview(progress, id, correct) {
  const item = progress.review.find((r) => r.id === id);
  if (!item) throw new Error(`No topic with id ${id}`);
  item.level = correct ? item.level + 1 : 0;
  if (item.level >= INTERVALS.length) {
    progress.review = progress.review.filter((r) => r !== item);
    return `Topic mastered and removed from review: ${item.topic}`;
  }
  item.due = addDays(today(), INTERVALS[item.level]);
  return `Next review ${item.due}: ${item.topic}`;
}

export const dueReviews = (progress) => progress.review.filter((r) => r.due <= today()).sort((a, b) => a.due.localeCompare(b.due));
export const openDebts = (progress) => progress.debts.filter((d) => !d.closed);

export function recordDefence(progress, stages, { scores, weak }) {
  const index = stages.findIndex((s) => s.id === progress.currentStage);
  const stage = stages[index];
  const next = stages[index + 1];
  const passed = isPass(scores);
  // The last soft stage has no next stage to carry a debt to.
  const moves = passed || stage.gate === 'none' || (stage.gate === 'soft' && Boolean(next));

  progress.attempts.push({ stage: stage.id, date: today(), scores, total: total(scores), passed, weak });
  addReview(progress, weak, stage.id);
  if (!moves) return 'open';

  progress.completed.push({ id: stage.id, date: today(), total: total(scores) });
  if (next) progress.currentStage = next.id;
  else progress.finished = true;
  if (passed) return 'passed';
  if (stage.gate === 'none') return 'moved';
  progress.debts.push({ stage: stage.id, dueStage: next.id, topics: weak.length ? weak : [stage.title], closed: false });
  return 'debt';
}

export function closeDebt(progress, stageId, scores) {
  const debt = openDebts(progress).find((d) => d.stage === stageId);
  if (!debt) throw new Error(`No open debt for stage ${stageId}`);
  if (!isPass(scores)) return false;
  debt.closed = true;
  return true;
}

export function addMock(progress, { topic, scores, weak, level }) {
  progress.mocks.push({ stage: progress.currentStage, date: today(), topic, total: total(scores), level, weak });
  addReview(progress, weak, progress.currentStage);
}

/** Whole weeks after the planned end of the current stage. */
export function scheduleLag(progress, stages, config) {
  if (progress.finished) return 0;
  const index = stages.findIndex((s) => s.id === progress.currentStage);
  const weeks = stages.slice(0, index + 1).reduce((sum, s) => sum + s.weeks, 0);
  return Math.max(0, Math.floor((daysBetween(config.startDate, today()) - weeks * 7) / 7));
}
