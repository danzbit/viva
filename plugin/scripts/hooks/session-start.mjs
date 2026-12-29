import { nodeProblem, print, runHook } from '../lib/runtime.mjs';
import { statusText } from '../lib/status.mjs';

const say = (text) => print({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } });

await runHook(
  ({ root, dir }) => say(nodeProblem() ?? `Viva learning progress. Viva commands start with "/viva:". When the learner only greets you or asks what to do, name the next step.\n${statusText(root, dir)}`),
  (error) => say(`Viva could not read the progress: ${error.message}. Tell the learner.`),
);
