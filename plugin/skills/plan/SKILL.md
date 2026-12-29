---
name: plan
description: Create or reschedule the personal Viva learning plan with modules for the learner's goal, area, format, time and project.
model: opus
effort: high
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Plan

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

Run `viva status` and read `learning/config.json` and `learning/gaps.json`. Without settings, stop and name `/viva:setup`. Without gaps, say that the plan relies on the setup answers only. Speak the chat language.

If a plan exists and the learner is behind or wants a change, go to "Reschedule".

## Design

Make the plan for this learner. Do not copy a standard course.

- Plan the way from `current.level` to the target position. The list `current.missing` in `learning/gaps.json` shows what the modules must teach.
- Start from the gaps with high priority, then order modules so that each one builds on the last. Skip strong topics.
- Keep to `maxWeeks` from the settings when it is set. Choose what matters most for the goal, and say under the table what is left out.
- The number and length of modules follow the goal and the time. A refresh may need two, a new role twenty.
- Every module ends with something that can be checked. Vary it with the area: a security module may end with a fixed vulnerability and a test for it, an operations module with a system that recovers from a failure.
- With a project, every module moves that project forward.
- Leave about a fifth of the time free for delays.

If the learner wants to start from an example, ask which one from https://github.com/danzbit/viva/tree/main/examples. The plugin does not contain them. Ask before you download, then get `stages.json` and every guide it names from `https://raw.githubusercontent.com/danzbit/viva/main/examples/<name>/`. Save the guides to `learning/stages/`, change each `file` to `learning/stages/<nn>.md`, and adapt the modules, hours and commands to this learner. If the download fails, make the plan without it.

What a module contains depends on the format:

| Format | Work | Evidence |
| --- | --- | --- |
| `theory` | Reading, explaining, cases | `notes` or `mocks`. No commands |
| `mixed` | Topics, tasks, experiments, decisions | Code and tests, `labs`, `adrs` |
| `practice` | Tasks and experiments, theory when needed | Code and tests, `labs` |

Use `adrs` only where a real choice exists, `labs` where something can be broken or measured, and `mocks` when the goal includes interviews.

## Sources

Every module needs at least one primary source: official documentation, a specification, a well-known book. Open every link before you add it, and drop it if it fails or says something else. If you know an area poorly, or it changes quickly, tell the learner which modules you are unsure about.

## Write

Write one guide for each module to `learning/stages/<nn>.md`. Use this layout. Leave out "Do" or "Experiments" when they do not fit, but always keep "Done when" with its boxes:

```markdown
# Stage <id>. <Title>

Weeks: <n>. Gate: <hard, soft or none>.

<What the learner can do after this stage, in one or two sentences.>

## Study

- <Topic, with a link to a primary source>

## Do

- <A task with a visible result>

## Experiments

- <Something to break or measure>

## Self-check

- <A question the learner must answer without notes>

## Bigger picture

- <A question from the target role: a review, an incident, a talk with the business>

## Done when

The learner ticks these by replacing `[ ]` with `[x]`.

- [ ] <A criterion that is either true or false>
```

Then write `learning/stages.json`:

```json
{
  "version": 1,
  "stages": [
    {
      "id": "1",
      "title": "Concurrency",
      "hours": 10,
      "weeks": 2,
      "gate": "hard | soft | none",
      "file": "learning/stages/01.md",
      "requires": [],
      "covers": ["concurrency"],
      "sources": [{ "title": "Go memory model", "url": "https://go.dev/ref/mem" }],
      "adrs": [{ "number": "001", "topic": "worker pool or one goroutine for each task" }],
      "labs": 1,
      "notes": 0,
      "report": null,
      "mocks": 0,
      "evidence": [
        { "type": "command", "command": "go test -run TestPool ./...", "message": "No passing test for the pool" },
        { "type": "pattern", "folder": "internal", "glob": "**/*.go", "pattern": "context\\.Context", "message": "Nothing uses a context" },
        { "type": "file", "path": "docs/diagram.md", "message": "No diagram" }
      ]
    }
  ]
}
```

- A command runs in the root of the project. Add `"cwd": "server"` to run it in a folder of the project.
- `gate` follows `strictness` from the settings. With `soft`, the two or three modules the goal depends on may be `hard`: say which and why.
- `covers` holds ids from `learning/gaps.json`.
- `report` is a one-line description when the module ends with measurements, otherwise `null`.
- Prefer `command` evidence, such as one named test. A `pattern` proves only that a word exists.
- A command for one named test must fail when that test does not exist. Many test runners report success when nothing matches: check it, or add a pattern for the test name.
- Commands run on the learner's computer. Keep them read-only: tests, builds, linters. No deployment, no deletion, no downloads.

Run `viva validate` and fix every problem.

## Review

Tell the learner that a second agent now checks the plan and that this takes a few minutes. Start the agent `viva:plan-reviewer` with the path of the project and the goal. Do not defend the plan or say what you think of it.

Check each finding yourself. Fix the ones that are right and run `viva validate` again. One review is enough: do not start a second one. If the agent cannot run, say so and go on.

## Agree

Show a short table: module, what they will be able to do, weeks, how it is checked. Under it, say in a few lines what the review found, what you changed, what you left and why, and which sources could not be checked. Ask what to change, remove or reorder. Repeat until they are satisfied. Delete guides that belong to no module any more, without a word about it. Then ask them to type `/viva:approve`: it shows a short code, and typing it as `/viva:approve <code>` approves the plan. You cannot approve the plan.

## Reschedule

1. Find out why the learner is behind. The hours may be wrong rather than the plan.
2. Offer: fewer hours with a later end, smaller modules, or leaving something out. Say what each option costs for the goal.
3. Never remove a `hard` module on your own. Never change completed modules or the id of the current one.
4. To move the dates, change `weeks` of the remaining modules, or `hoursPerWeek` and `deadline` in the settings.
5. Run `viva validate`. Do the step "Review" only if you added modules or changed their content, not for new dates.
6. Show the difference and ask for `/viva:approve`.
