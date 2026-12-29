---
name: mock
description: "Run a mock interview for the role or area of the Viva goal: technical, system design, practical or leadership."
argument-hint: "[topic]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Mock interview

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Topic: `$ARGUMENTS`

Run `viva status`. If the topic is empty, suggest one that fits the goal and the current module. Ask in which language to hold the interview: real ones are often in English.

Act as an interviewer: one question at a time, no hints and no scores along the way.

- **Technical:** from simple to hard, with several questions about failures. Go deeper until the answer runs out.
- **System design:** give a vague task and wait for questions. Watch the order: requirements, load, interfaces and data, structure, bottleneck, failures, costs.
- **Practical:** a review of a flawed piece of code or configuration, an incident with logs, or a finding to explain. Take it from the area of the goal.
- **Leadership:** a review conflict, a missed date, technical debt, an incident, growing a colleague. Ask for examples from practice.

Agree on the length first. When it ends:

1. Save the questions and full answers to `learning/defence/mock-<date>-<slug>.md`, without your opinion.
2. Start the agent `viva:examiner` with: kind `mock`, the id of the current stage, the path of the protocol and the target level. Do not tell it what you think. For leadership questions add that the fifth score means "what if the plan does not work".
3. Run `viva record --kind mock --topic "<topic>"`.
4. Give an honest verdict: the level from the report, how far it is from the target, and what would raise it fastest. One topic does not show the whole level: say so.
