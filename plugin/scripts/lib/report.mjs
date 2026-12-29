const EXAMS = ['defence', 'debt', 'mock'];
// "unclear" means that the answers were too few to tell.
const LEVELS = ['below junior', 'junior', 'middle', 'senior', 'unclear'];
const PRIORITIES = ['high', 'medium', 'low'];

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isTexts = (value) => Array.isArray(value) && value.every(isText);
const isGrade = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;

function isValid(report) {
  if (report?.viva !== 1) return false;
  if (report.kind === 'assessment') {
    return LEVELS.includes(report.current?.level) && isText(report.current.reason) && isTexts(report.current.missing)
      && Array.isArray(report.topics) && report.topics.length > 0
      && report.topics.every((t) => isText(t?.id) && isText(t.topic) && isGrade(t.level, 3) && PRIORITIES.includes(t.priority) && isText(t.quote));
  }
  return EXAMS.includes(report.kind) && isText(report.stage) && (report.kind !== 'mock' || LEVELS.includes(report.level))
    && Array.isArray(report.scores) && report.scores.length === 5 && report.scores.every((s) => isGrade(s, 2))
    && isTexts(report.quotes) && report.quotes.length === 5 && isTexts(report.weak);
}

/** Reads the last JSON block of the examiner's message. Returns null when it is not a complete report. */
export function parseReport(message) {
  const blocks = [...String(message ?? '').replaceAll('\r\n', '\n').matchAll(/```json\s*\n([^]*?)\n\s*```/g)];
  if (!blocks.length) return null;
  try {
    const report = JSON.parse(blocks.at(-1)[1]);
    return isValid(report) ? report : null;
  } catch {
    return null;
  }
}
