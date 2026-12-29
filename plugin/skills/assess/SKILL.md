---
name: assess
description: Find out what the learner knows before the plan is made, as a mock interview or a short knowledge check, and save the gaps.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Assess

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Run `viva status`. Without settings, stop and name `/viva:setup`. Speak the chat language from the settings.

## Prepare

List the topics that matter for the goal, the area and the target position, most important first. If `learning/gaps.json` exists, this is a repeat: include its topics.

Choose the style:

- a role or an interview: a mock interview;
- a refresh or gaps: a short knowledge check;
- a technology that is new to the learner: a few questions about the basics it builds on.

Tell the learner the style, the topics and these rules: there is no fixed number of questions, "I do not know" is a useful answer, and they can stop at any time.

## Ask

- One question at a time. Wait for the answer.
- Start in the middle and move up or down. Prefer "what happens when..." and "why" to definitions.
- Go deeper until the answer runs out, then change the topic.
- Give no hints, no corrections and no praise. They would change the next answers.
- For a position, ask at least one question that separates its level from the one below. Without it the current level cannot be told.
- A topic is done when its level is clear, often after one or two questions. Now and then say how many topics are left.
- Finish when every important topic is clear or the learner stops.

## Score

1. Save the questions and the full answers to `learning/assessment/<date>.md`. Copy the answers as they are, without your opinion.
2. Start the agent `viva:examiner` with: kind `assessment`, stage `none`, the path of the protocol, the goal, the area, the target position and the earlier topic ids if this is a repeat. Do not tell it what you think.
3. Run `viva record --kind assessment`.

## Show the result

Start with the current level, exactly as the command printed it, next to the target. Give the reason and what is missing for the target. Say that it is an estimate from these answers in this area, not a verdict on the person. If it is `unclear`, say which questions would settle it and offer to continue.

Then show what is strong, the gaps in order of importance, and on a repeat what has changed. Explain the correct answers for the two or three most important gaps. Be honest about the distance to the goal. Name the next step: `/viva:plan`.
