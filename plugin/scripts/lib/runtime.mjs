import { readStdin } from './io.mjs';
import { dataDir, findRoot } from './project.mjs';

/** Returns a message when Node.js is too old, or null. */
export function nodeProblem() {
  const version = process.env.VIVA_NODE_VERSION || process.versions.node;
  return Number(version.split('.')[0]) >= 22 ? null : `Viva needs Node.js 22 or later, this is ${version}. Run /viva:setup for help with the update.`;
}

export const print = (value) => process.stdout.write(JSON.stringify(value));

/**
 * Runs a hook inside a Viva project and stays silent everywhere else.
 * onError receives the error and the input, which is null when it could not be read.
 */
export async function runHook(action, onError) {
  const text = await readStdin();
  let input = null;
  let parseError = null;
  try { input = JSON.parse(text); } catch (error) { parseError = error; }
  const root = findRoot(process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd());
  if (!root) return;
  try {
    if (parseError) throw parseError;
    const dataBase = process.env.CLAUDE_PLUGIN_DATA;
    if (!dataBase) throw new Error('CLAUDE_PLUGIN_DATA is not set');
    await action({ input, root, dataBase, dir: dataDir(dataBase, root) });
  } catch (error) {
    onError(error, input);
  }
}
