import { existsSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { addDays, readText } from './io.mjs';
import { loadGaps, loadPlan } from './plan.mjs';
import { loadProgress, openDebts } from './progress.mjs';
import { FILES, loadConfig, targetOf, validateConfig } from './project.mjs';
import { currentLevel, nextStep } from './status.mjs';

const cell = (text) => String(text).replaceAll('|', '\\|').replace(/\s+/g, ' ');

function moduleRows(config, stages, progress) {
  let weeks = 0;
  return stages.map((s) => {
    weeks += s.weeks;
    const done = progress?.completed.find((c) => c.id === s.id);
    const debt = progress && openDebts(progress).some((d) => d.stage === s.id);
    const active = !done && progress?.currentStage === s.id;
    const tries = progress?.attempts.filter((a) => a.stage === s.id).length ?? 0;
    const [mark, result] = done
      ? [debt ? '⚠' : '✅', `${done.total} of 10${debt ? ', debt' : ''}, ${done.date}`]
      : active ? ['▶', `In progress${tries ? `, defences so far: ${tries}` : ''}`] : ['⬜', 'Planned'];
    const link = posix.relative('learning', s.file.replaceAll('\\', '/'));
    return `| ${mark} | [${cell(`${s.id}. ${s.title}`)}](${encodeURI(link)}) | ${s.hours} | ${addDays(config.startDate, weeks * 7)} | ${result} |`;
  });
}

/** The page that the learner opens to see the plan, the progress and the next step. */
function pageText(root, dir) {
  const config = loadConfig(root);
  if (validateConfig(config).length) return null;
  const stages = existsSync(join(root, FILES.plan)) ? loadPlan(root).stages : [];
  const progress = existsSync(join(root, FILES.progress)) ? loadProgress(root) : null;
  const lines = [
    '# My learning progress', '',
    '> Viva updates this page. Changes made by hand are lost.', '',
    `**Goal:** ${config.goal}`, '',
    `**Target:** ${targetOf(config)}. **Current level:** ${currentLevel(loadGaps(root))}.`, '',
    `**Next step:** ${nextStep(root, dir, { today: false })}`, '',
    '## Modules', '',
  ];
  if (stages.length) {
    lines.push(`${progress?.completed.length ?? 0} of ${stages.length} modules done.`, '',
      '| | Module | Hours | Planned end | Result |', '| --- | --- | --- | --- | --- |', ...moduleRows(config, stages, progress), '');
  } else {
    lines.push('There is no plan yet.', '');
  }
  if (progress?.review.length) {
    const rows = [...progress.review].sort((a, b) => a.due.localeCompare(b.due)).map((r) => `| ${cell(r.topic)} | ${r.stage} | ${r.due} |`);
    lines.push('## Topics to repeat', '', '`/viva:drill` asks them when they are due.', '', '| Topic | Module | Due |', '| --- | --- | --- |', ...rows, '');
  }
  lines.push(
    '## Where things are', '',
    '- `learning/stages/`: the guide of each module, with the boxes that you tick',
    '- `docs/`: your notes, decisions, experiments and reports',
    '- `learning/assessment/`, `learning/defence/`: your answers',
    '- `learning/progress.json`: the data behind this page', '',
    '## Commands', '',
    '| Command | When |', '| --- | --- |',
    '| `/viva:stage` | Work on the current module |',
    '| `/viva:drill` | Start a session with a short review |',
    '| `/viva:progress` | See what is missing for the current module |',
    '| `/viva:next` | Defend the module when it is ready |',
    '| `/viva:plan` | Change the plan or the dates |', '',
  );
  return lines.join('\n');
}

/** Writes the page when it has changed. A page that cannot be made never stops the action before it. */
export function updatePage(root, dir) {
  try {
    const path = join(root, FILES.page);
    const text = pageText(root, dir);
    if (text && (!existsSync(path) || readText(path) !== text)) writeFileSync(path, text);
  } catch { /* the action itself has already reported what is wrong with the files */ }
}
