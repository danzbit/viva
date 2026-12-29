import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = (name) => fileURLToPath(new URL(`../plugin/scripts/${name}`, import.meta.url));

/** Starts a real hook script the way Claude Code does. */
export function hook(name, project, input, env = {}) {
  const text = typeof input === 'string' ? input : JSON.stringify({ cwd: project.root, ...input });
  const result = spawnSync(process.execPath, [script(`hooks/${name}.mjs`)], {
    input: text, encoding: 'utf8', cwd: project.root,
    env: { ...process.env, CLAUDE_PROJECT_DIR: project.root, CLAUDE_PLUGIN_DATA: project.data, ...env },
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, json: result.stdout ? JSON.parse(result.stdout) : null };
}

export function cli(project, args, env = {}) {
  const result = spawnSync(process.execPath, [script('viva.mjs'), ...args, '--root', project.root, '--data', project.data], {
    encoding: 'utf8', env: { ...process.env, ...env },
  });
  return { code: result.status, out: result.stdout + result.stderr };
}

export const expand = (project, command, args = '', env) => hook('expand', project, { command_name: `viva:${command}`, command_args: args }, env);

/** Approves the plan of a project like a learner: read the code, then type it. */
export function approve(project) {
  const code = expand(project, 'approve').json.reason.match(/\/viva:approve ([0-9a-f]{6})/)[1];
  return expand(project, 'approve', code);
}

export const report = (value) => `Here is my report.\n\n\`\`\`json\n${JSON.stringify({ viva: 1, ...value }, null, 2)}\n\`\`\`\n`;

export const exam = (changes) => ({ kind: 'defence', stage: '1', scores: [2, 2, 2, 1, 1], quotes: ['a', 'b', 'c', 'd', 'e'], weak: [], ...changes });

export const examinerStops = (project, message) =>
  hook('examiner', project, { hook_event_name: 'SubagentStop', agent_type: 'viva:examiner', agent_id: 'a1', last_assistant_message: message });
