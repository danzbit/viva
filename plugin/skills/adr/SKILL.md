---
name: adr
description: Start an architecture decision record for the Viva plan or review a finished one. The learner writes the text.
argument-hint: "[number]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Decision record

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Argument: `$ARGUMENTS`

Speak the chat language from `viva status`. The learner writes the record. Do not write any section for them, even when asked for "just a sketch".

## New record

1. Take the number and the topic from the guide of the current module.
2. Ask the learner to explain the decision: what, why, and what it costs. Ask two or three questions about the unclear parts.
3. Create the file: `viva new --kind adr --number 003 --slug <slug> --title "<title>"`.
4. Say which sections to fill in before coding. "Verification results" comes last.

## Review

Read the record and the related code. Give up to five remarks as questions, most important first:

- does the rationale rest on requirements or on habit?
- are the alternatives real or there for show?
- is there a cost someone will actually feel?
- how would the risk be noticed?
- does "Revisit when" hold a condition that can be checked?
- does the text match the code?
