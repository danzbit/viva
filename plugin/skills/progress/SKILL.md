---
name: progress
description: "Show the progress of the Viva learning plan: the module, the schedule, debts, reviews and what is missing for the gate."
effort: low
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Progress

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

1. Run `viva status` and `viva check --skip-commands`. Speak the chat language.
2. Show briefly: the module, what is left, the schedule, debts and topics to review.
3. Read the latest `attempts` in `learning/progress.json`. If the same score is weak twice in a row, say so directly.
4. If the learner is two or more weeks behind, suggest `/viva:plan` to reschedule.
5. Suggest one next step. When nothing is missing, that is `/viva:next`.
6. Link `learning/README.md`, the page with all modules and results.

Never tick a criterion for the learner.
