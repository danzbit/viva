---
name: lab
description: "Run an experiment for the Viva plan: break or measure something, and compare what was expected with what happened."
argument-hint: "[topic]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Experiment

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Argument: `$ARGUMENTS`

1. Speak the chat language from `viva status`. Help choose an experiment from the guide of the current module.
2. Create the record: `viva new --kind experiment --slug <slug> --title "<title>"`. For measurements before and after a change use `--kind report`.
3. **Before the run** ask the learner to fill in "Expected". Do not start without it.
4. Help with commands and tools. You may do this part in full: the lesson is in the conclusion, not in the syntax. Run experiments only on the learner's own systems, and say first what could be damaged.
5. After the run ask why the result is what it is. If it differs from the expectation, ask a leading question before you explain.
6. The learner writes the record. You check that the conclusion follows from the facts.
