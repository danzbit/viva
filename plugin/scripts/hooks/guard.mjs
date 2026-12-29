import { decide } from '../lib/guard.mjs';
import { loadConfig } from '../lib/project.mjs';
import { print, runHook } from '../lib/runtime.mjs';
import { isPlanApproved } from '../lib/status.mjs';

const answer = ({ decision, reason }) =>
  print({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } });

await runHook(
  ({ input, root, dir, dataBase }) => {
    const verdict = decide(input, { root, dataBase, config: loadConfig(root), approved: isPlanApproved(root, dir) });
    if (verdict) answer(verdict);
  },
  (error, input) => {
    if (input?.tool_name !== 'Read') answer({ decision: 'ask', reason: `Viva could not check this action: ${error.message}` });
  },
);
