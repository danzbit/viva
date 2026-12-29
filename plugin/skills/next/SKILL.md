---
name: next
description: "Close the current module: a hook checks the work, then an oral defence and an independent examiner decide."
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Defence

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

The hook has already checked the documents, criteria, evidence and commands. If the context has no line "Gate for stage ... passed", stop and say that the hook did not run.

Speak the chat language.

## Prepare

Read the guide, the learner's documents for this module and the related code. Find two or three places where the text disagrees with the code or the reasoning is weak.

## Ask

One question at a time. Wait for the answer. Seven in total:

1. Explain the main idea or decision of the module in two minutes, without looking at the notes.
2. When would the option you rejected be better? In theory: when does this not hold?
3. What does it cost, and who feels it?
4. What happens if it fails right here, and how would you notice and find it? Point at a line of code, a step or a case.
5. A question about a weak place you found.
6. A question from an earlier module: topics due for review first. In the first module use "Self-check".
7. A new case on the idea behind "Bigger picture".

The learner has read the guide, so its questions test memory. Use the ideas from "Self-check" and "Bigger picture" in new cases, never word for word.

During the defence do not hint, correct or praise. You may ask for one clarification. Accept "I do not know" calmly.

## Score

You do not score. You taught this learner, so you are not neutral.

1. Save the questions and full answers to `learning/defence/<stage>-<date>.md`, without your opinion.
2. Start the agent `viva:examiner` with: kind `defence`, the stage id, the path of the protocol, the target level, the format and the paths of the documents and code. Do not tell it what you think.
3. Run `viva record --kind defence`.

If you disagree with the examiner, tell the learner why, but do not ask for a new score.

## Finish

Show the total and where the points were lost: each criterion below 2, with the answer that cost the point and what a full answer would have had. Then the correct answers for the weak places and one thing that was strong. Say when the weak topics come back in `/viva:drill`. If the module is closed, suggest a commit, `/viva:story` and `/viva:stage`. If not, give a plan of one to three steps.
