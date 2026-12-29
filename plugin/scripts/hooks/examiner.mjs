import { parseReport } from '../lib/report.mjs';
import { print, runHook } from '../lib/runtime.mjs';
import { readStamp, writeStamp } from '../lib/stamps.mjs';

const REPEAT = 'Viva could not read your report. Repeat it as your final message, with one complete json block in the format from your instructions.';

// The report arrives in the closing message or, in some permission modes, through the SubagentHandback tool.
await runHook(
  ({ input, dir }) => {
    if (input.agent_type !== 'viva:examiner') return;
    const report = parseReport(input.tool_input?.message ?? input.last_assistant_message);
    if (report) return writeStamp(dir, 'exam', { ...report, agent: input.agent_id });
    if (input.hook_event_name !== 'SubagentStop' || input.stop_hook_active) return;
    const delivered = readStamp(dir, 'exam');
    if (!delivered || delivered.agent !== input.agent_id) print({ decision: 'block', reason: REPEAT });
  },
  (error) => { process.stderr.write(`Viva could not read the examiner's report: ${error.message}`); process.exitCode = 1; },
);
