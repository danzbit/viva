# How it works

Viva is made of skills, which are instructions for Claude, two agents, and hooks, which are Node.js scripts that Claude Code runs.

## Who does what

| Role | Who | When |
| --- | --- | --- |
| Mentor | Claude in your chat | All the time. It asks, hints and explains |
| Plan reviewer | The agent `viva:plan-reviewer` | `/viva:plan` starts it for a new plan |
| Examiner | The agent `viva:examiner` | `/viva:assess`, `/viva:next`, `/viva:mock` and `/viva:drill debt` start it |

You never start the agents yourself. They work apart from the chat, so they judge the result and not the conversation. Neither can change files.

## Models and effort

| What | Model | Effort | Why |
| --- | --- | --- | --- |
| `viva:examiner`, `viva:plan-reviewer` | Opus | high | A fair judgement matters most here |
| `/viva:plan` | Opus | high | One mistake in the plan costs you weeks |
| `/viva:progress`, `/viva:approve` | yours | low | They only show a result |
| Everything else | yours | yours | You choose with `/model` and `/effort` |

Settings of a skill last for one turn, so in `/viva:plan` your later requests run on your own model. Long conversations, such as an assessment, use your model from start to end.

To use another model for the agents, set `CLAUDE_CODE_SUBAGENT_MODEL` to its name and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` to `1`. `CLAUDE_CODE_EFFORT_LEVEL` replaces every effort level above. All three also apply outside Viva.

## Hooks

| When | What the hook does |
| --- | --- |
| A session starts | Shows the module, debts, due reviews and delays |
| Claude reads, writes or runs something | Blocks changes to your protected files, documents and progress, and any access to secrets |
| You type `/viva:approve` | Validates the plan, shows the commands, checks the code |
| You type `/viva:stage` or `/viva:next` | Requires an approved plan. `next` also runs the checks |
| The examiner finishes | Takes the scores from its report |

Without `learning/config.json` in the project the hooks do nothing.

## Files

| Path | Content |
| --- | --- |
| `learning/README.md` | Your modules, results and next step, for reading. Viva rewrites it after every change |
| `learning/config.json` | Your settings |
| `learning/stages.json`, `learning/stages/` | Your plan |
| `learning/progress.json` | Modules, attempts, debts and reviews. Only the engine writes it |
| `learning/defence/`, `learning/assessment/` | Your answers |
| `docs/adr/`, `docs/experiments/`, `docs/reports/`, `docs/notes/` | What you write |
| `learning/archive/`, `docs/archive/` | Earlier plans and their documents |

Commit the plan, the progress and your documents, so another computer can continue. Setup offers to keep assessments and answers out of Git, because they show weak places. Approvals and unused scores stay outside the repository, in the data folder of the plugin. A shared plan can therefore never bring its own approval.

## Permissions

Claude Code may ask before it runs `viva.mjs`, the command line of the plugin. Viva does not approve its own commands. To see fewer questions, allow that command in the prompt.

## Limits

- **It is not a lock.** You can switch off the plugin, edit the files yourself or ask another tool to write the code. Viva helps people who want to learn.
- **The command filter is not complete.** It catches the usual ways to change a protected file from the shell, not every possible one. A script that Claude writes and then runs is not checked.
- **The mentor writes the protocol that the examiner reads.** The protocol stays in your project, so check that it holds your real answers.
- **The examiner is a language model.** Its scores are useful, not objective. They do not predict an interview.
- **A pattern proves only that a word exists.** Prefer plans that check with tests.
- **A second computer needs a new `/viva:approve`,** because approvals are not in the repository.
- **Without Node.js the rules do not hold.** `/viva:stage`, `/viva:next` and `/viva:approve` stay closed when you type them, but files are not protected.

## Remove it

`/plugin uninstall viva@viva`. Your plan, documents and code stay in your project.
