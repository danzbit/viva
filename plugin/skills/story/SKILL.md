---
name: story
description: Turn a completed module of the Viva plan into a STAR story for an interview and one line for a CV, from facts only.
argument-hint: "[stage]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Interview story

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Argument: `$ARGUMENTS`

1. Run `viva status`. Take the given module, or the last completed one. If none is completed, say so and stop.
2. Read its documents, the protocol of the defence and the related code. Collect facts: the problem, the choice, what broke, what was measured.
3. Ask the learner for what is missing, one question at a time: what was hardest, what they would do differently.
4. Write `learning/stories/<stage>.md`:
   - **Situation, Task, Action, Result**: 150-200 words, first person, in the language of their interviews;
   - **Follow-up questions**: three an interviewer would ask next;
   - **CV line**: one sentence with a verb and a result.
5. Let the learner tell it aloud or in the chat without reading. Say what is missing or unclear.

Use only facts from the work and from the learner. Never invent numbers, users, a team or production use. A learning project is called a learning project. If there is no measured result, say what was proved instead.
