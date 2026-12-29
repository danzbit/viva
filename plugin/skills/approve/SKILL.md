---
name: approve
description: Approve the learning plan. Only the learner runs it, after reading the modules and the commands.
argument-hint: "[code]"
disable-model-invocation: true
effort: low
---

# Approve

The hook does the work: it checks the plan, shows the modules and commands, and accepts the code.

- If the context has the line "The plan is approved", confirm it in the chat language (English by default), name the first module and its goal, link `learning/README.md` as the page with the plan and progress, and suggest `/viva:stage`.
- If it has no such line, the hook did not run and nothing is approved. Say so, and suggest `/viva:setup` to check Node.js.

Never say that a plan is approved for any other reason.
