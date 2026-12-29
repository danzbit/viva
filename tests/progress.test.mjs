import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import {
  addMock, addReview, answerReview, closeDebt, dueReviews, isPass, loadProgress, newProgress, openDebts, recordDefence, saveProgress, scheduleLag,
} from '../plugin/scripts/lib/progress.mjs';
import { config, makeProject, stage } from './helpers.mjs';

const pass = { scores: [2, 2, 2, 1, 1], weak: [] };
const fail = { scores: [2, 1, 1, 1, 0], weak: ['channels'] };
const stages = (gate) => [stage('1', { gate }), stage('2', { gate })];

beforeEach(() => { process.env.VIVA_TODAY = '2027-01-10'; });

test('8 without zeros passes', () => assert.equal(isPass([2, 2, 2, 1, 1]), true));
test('7 fails', () => assert.equal(isPass([2, 2, 1, 1, 1]), false));
test('a zero fails even with 8', () => assert.equal(isPass([2, 2, 2, 2, 0]), false));

test('a pass opens the next stage', () => {
  const p = newProgress('1');
  assert.equal(recordDefence(p, stages('hard'), pass), 'passed');
  assert.equal(p.currentStage, '2');
  assert.deepEqual(p.completed.map((c) => c.id), ['1']);
});

test('passing the last stage finishes the plan', () => {
  const p = newProgress('2');
  recordDefence(p, stages('hard'), pass);
  assert.equal(p.finished, true);
});

test('a failed soft gate moves on with a debt due in the next stage', () => {
  const p = newProgress('1');
  assert.equal(recordDefence(p, stages('soft'), fail), 'debt');
  assert.equal(p.currentStage, '2');
  assert.deepEqual(openDebts(p), [{ stage: '1', dueStage: '2', topics: ['channels'], closed: false }]);
});

test('a failed hard gate stays open and queues the weak topics', () => {
  const p = newProgress('1');
  assert.equal(recordDefence(p, stages('hard'), fail), 'open');
  assert.equal(p.currentStage, '1');
  assert.equal(p.review[0].topic, 'channels');
  assert.equal(p.review[0].due, '2027-01-11');
});

test('a failed last soft stage stays open', () => {
  const p = newProgress('2');
  assert.equal(recordDefence(p, stages('soft'), fail), 'open');
  assert.equal(p.finished, false);
});

test('without gates a low score still moves on and leaves no debt', () => {
  const p = newProgress('1');
  assert.equal(recordDefence(p, stages('none'), fail), 'moved');
  assert.equal(openDebts(p).length, 0);
  assert.equal(recordDefence(p, stages('none'), fail), 'moved');
  assert.equal(p.finished, true);
});

test('a debt without named topics still says what to repeat', () => {
  const p = newProgress('1');
  recordDefence(p, stages('soft'), { ...fail, weak: [] });
  assert.deepEqual(openDebts(p)[0].topics, ['Stage 1']);
});

test('only a passing score closes a debt', () => {
  const p = newProgress('1');
  recordDefence(p, stages('soft'), fail);
  assert.equal(closeDebt(p, '1', fail.scores), false);
  assert.equal(closeDebt(p, '1', pass.scores), true);
  assert.equal(openDebts(p).length, 0);
  assert.throws(() => closeDebt(p, '1', pass.scores), /No open debt/);
});

test('intervals are 1, 3, 7, 14, 30 days, then the topic is mastered', () => {
  const p = newProgress('1');
  addReview(p, ['channels'], '1');
  const intervals = [];
  let day = process.env.VIVA_TODAY;
  while (p.review.length) {
    const { due, id } = p.review[0];
    intervals.push((Date.parse(due) - Date.parse(day)) / 86_400_000);
    day = process.env.VIVA_TODAY = due;
    assert.equal(dueReviews(p).length, 1);
    answerReview(p, id, true);
  }
  assert.deepEqual(intervals, [1, 3, 7, 14, 30]);
});

test('a wrong answer returns the topic to level 0', () => {
  const p = newProgress('1');
  addReview(p, ['channels'], '1');
  answerReview(p, 1, true);
  answerReview(p, 1, false);
  assert.equal(p.review[0].level, 0);
  assert.equal(p.review[0].due, '2027-01-11');
});

test('a topic is queued once', () => {
  const p = newProgress('1');
  addReview(p, ['channels', 'Channels'], '1');
  assert.equal(p.review.length, 1);
});

test('a mock is recorded with its weak topics', () => {
  const p = newProgress('1');
  addMock(p, { topic: 'Go', scores: pass.scores, weak: ['select'], level: 'middle' });
  assert.deepEqual(p.mocks[0], { stage: '1', date: '2027-01-10', topic: 'Go', total: 8, level: 'middle', weak: ['select'] });
  assert.equal(p.review[0].topic, 'select');
});

test('the lag counts whole weeks after the planned end of the stage', () => {
  const p = newProgress('1');
  process.env.VIVA_TODAY = '2027-01-10';
  assert.equal(scheduleLag(p, stages('soft'), config()), 0);
  process.env.VIVA_TODAY = '2027-01-25';
  assert.equal(scheduleLag(p, stages('soft'), config()), 2);
});

test('progress survives a save and keeps a backup', (t) => {
  const project = makeProject({ progress: newProgress('1') });
  t.after(project.cleanup);
  saveProgress(project.root, { ...newProgress('1'), currentStage: '2' });
  assert.equal(loadProgress(project.root).currentStage, '2');
  assert.equal(JSON.parse(readFileSync(join(project.root, 'learning/progress.json.bak'), 'utf8')).currentStage, '1');
});

test('broken JSON names the backup and is not overwritten', (t) => {
  const broken = '{ "currentStage": ';
  const project = makeProject({ progress: broken });
  t.after(project.cleanup);
  assert.throws(() => loadProgress(project.root), /progress\.json\.bak/);
  assert.equal(readFileSync(join(project.root, 'learning/progress.json'), 'utf8'), broken);
});

test('a hand edit that removes a list is reported', (t) => {
  const { review, ...rest } = newProgress('1');
  const project = makeProject({ progress: rest });
  t.after(project.cleanup);
  assert.throws(() => loadProgress(project.root), /review.*progress\.json\.bak/s);
});
