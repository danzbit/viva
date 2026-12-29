import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const config = (changes = {}) => ({
  version: 1,
  goal: 'Learn Go',
  goalType: 'level',
  area: 'Go backend',
  level: 'middle',
  format: 'mixed',
  strictness: 'soft',
  hoursPerWeek: 6,
  startDate: '2027-01-04',
  deadline: null,
  project: { kind: 'suggested', description: 'A link checker' },
  chatLanguage: 'en',
  englishOnly: false,
  checks: [{ name: 'tests', command: 'node --version', cwd: '.' }],
  protectedPaths: ['internal/domain/**'],
  ...changes,
});

export const stage = (id, changes = {}) => ({
  id,
  title: `Stage ${id}`,
  hours: 6,
  weeks: 1,
  gate: 'soft',
  file: `learning/stages/${id}.md`,
  requires: [],
  covers: [],
  sources: [{ title: 'Go memory model', url: 'https://go.dev/ref/mem' }],
  adrs: [],
  labs: 1,
  notes: 0,
  report: null,
  mocks: 0,
  evidence: [],
  ...changes,
});

export const plan = (...stages) => ({ version: 1, stages: stages.length ? stages : [stage('1'), stage('2')] });

/** Creates a throwaway project. Pass null to leave a file out. */
export function makeProject({ config: c = config(), plan: p = plan(), progress = null, files = {}, name = 'project' } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'viva-')));
  const root = join(base, name);
  const write = (path, text) => {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, typeof text === 'string' ? text : JSON.stringify(text, null, 2));
  };
  mkdirSync(join(root, '.git'), { recursive: true });
  if (c) write('learning/config.json', c);
  if (p) {
    write('learning/stages.json', p);
    for (const s of p.stages) write(s.file, `# ${s.title}\n\n## Done when\n\n- [x] It works\n`);
  }
  if (progress) write('learning/progress.json', progress);
  for (const [path, text] of Object.entries(files)) write(path, text);
  return { root, data: join(base, 'data'), write, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}
