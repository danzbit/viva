---
name: drill
description: A ten-minute review of weak topics that are due today, or closing a debt from an earlier module. A good start of a session.
argument-hint: "[debt]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Review

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Argument: `$ARGUMENTS`

Run `viva status`. Speak the chat language.

## No argument: warm-up

1. Take up to five topics due today.
2. Ask one question for each, worded differently from last time. Wait for the answer.
3. Explain briefly and record it: `viva answer --id <id> --correct yes` or `no`. A partly correct answer counts as `no`.
4. If nothing is due, say so and ask one question from a completed module.

## Argument `debt`: closing a debt

1. Take the debt from the status. Ask five questions on its topics, one at a time, without hints or comments.
2. Save the questions and full answers to `learning/defence/<stage>-debt-<date>.md`, without your opinion.
3. Start the agent `viva:examiner` with: kind `debt`, the stage id, the path of the protocol, the target level, the format and the paths of related work. Do not tell it what you think.
4. Run `viva record --kind debt --stage <stage>`.
5. Show the scores and explain the weak answers.
