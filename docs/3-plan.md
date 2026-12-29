# 3. Plan

**Run:** `/viva:plan`, then `/viva:approve`.

Claude designs modules for your goal, gaps, format, hours and project. Each one has topics with primary sources, tasks, self-check questions and criteria for "done". Ask for changes until it fits: remove a module, reorder, make it shorter.

A validator rejects a plan when an important gap has no module, a module has nothing to check, or the hours do not fit your calendar.

Then a second agent, which did not write the plan, reviews it before you see it. It opens the sources and checks that the plan leads to your goal, fits your hours and runs only safe commands. Claude tells you what the review found and what changed. The review can miss mistakes, so still read the plan yourself.

## Approve

Only you can approve, in two steps. First `/viva:approve` shows the modules and **every command that the checks will run on your computer**, with a short code. Claude Code calls this message "blocked by hook": that is normal, the plan waits for you. Read the commands, then type `/viva:approve <code>`.

Any later change to the modules, their checks or the commands needs a new approval. If Claude wants to edit a guide after that, Claude Code asks you first.

## Falling behind

Run `/viva:plan` again. Claude asks what happened, then offers other dates, smaller modules or cuts. It does not remove a hard module on its own.

**You get:** `learning/stages.json` and one guide for each module in `learning/stages/`.

**Next:** [4. Learn](4-learn.md)
