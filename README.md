# Viva

**A mentor that does not write your code, and an examiner that does not go easy on you.**

![A closed gate, a defence question that finds a bug, and a failed defence](docs/assets/gate.svg)

Viva is a [Claude Code](https://code.claude.com/docs) plugin for developers. It finds your gaps, builds a personal plan with you, and lets you move on only when you have built something and defended it. A *viva* is an oral defence.

- **Any goal:** reach middle or senior, learn a technology, close gaps, refresh a topic, prepare for interviews.
- **Any area of software:** Go, security, DevOps, data, frontend, architecture.
- **Your format:** theory only, theory with practice, or practice only.
- **Your project:** your own idea, a repository you have, a suggested one, or none.

## Install

You need Claude Code 2.1.295 or later, Node.js 22 or later, and Git. Create an empty folder for your learning project, or take a project you already have. Open Claude Code in it and run:

```text
/plugin marketplace add danzbit/viva
/plugin install viva@viva
/viva:setup
```

If Node.js or Git is missing, setup explains why it is needed and offers to install it. If the last command is unknown, restart Claude Code.

Your project can use any language. Only the plugin itself needs Node.js.

The tests run on Linux and Windows. Viva has not been tested on macOS yet: if you use a Mac, please [tell us](https://github.com/danzbit/viva/issues) how it went.

## Where your work is saved

In your project folder, never in the plugin. You can open, commit and move it like any other project:

```text
learn-go/                  # your project
|-- learning/
|   |-- README.md          # your progress and the next step: start here
|   |-- stages/            # one guide for each module
|   |-- config.json        # your goal and settings
|   |-- progress.json      # results, debts and topics to repeat
|   `-- defence/           # your answers
|-- docs/                  # your notes, decisions and experiments
`-- ...                    # your code
```

One project holds one goal at a time. For a second goal, use a second folder, or run `/viva:setup` again to archive the first.

## Six steps

| Step | You run | What happens |
| --- | --- | --- |
| [1. Set up](docs/1-set-up.md) | `/viva:setup` | A conversation about your goal, the position you want, time, format and project |
| [2. Assess](docs/2-assess.md) | `/viva:assess` | A mock interview or a short check shows your current level and your gaps |
| [3. Plan](docs/3-plan.md) | `/viva:plan`, then `/viva:approve` | Modules made for you and reviewed by a second agent. Nothing starts until you approve them |
| [4. Learn](docs/4-learn.md) | `/viva:stage` | You work on a module. Claude asks and hints, you write |
| | `/viva:drill` | A ten-minute review of weak topics |
| | `/viva:adr`, `/viva:lab` | Record a decision, run an experiment |
| [5. Defend](docs/5-defend.md) | `/viva:progress` | See what is still missing |
| | `/viva:next` | Checks run, you answer questions, a separate examiner scores you |
| [6. Interview](docs/6-interview.md) | `/viva:mock`, `/viva:story` | A mock interview, and stories from your own work |

**Not sure what to run?** Use `/viva:stage` to learn and `/viva:progress` to see where you are.

## What is different

The important rules are in code, not only in prompts:

- Claude cannot edit the files you marked as yours, or your progress.
- `/viva:next` stays closed while your tests, documents or criteria are not ready.
- The mentor who taught you does not score you. A separate examiner does, and a hook takes the scores from its report.
- Weak topics come back after 1, 3, 7, 14 and 30 days.

These rules keep honest people honest. They are not a lock: see [how it works and where it ends](docs/how-it-works.md).

## Examples

[`examples/`](examples) holds complete plans. Use one as a starting point or [create and share your own](docs/create-a-programme.md).

## Good to know

- Viva uses your Claude plan. Assessments and defences are long conversations, and separate agents on Opus review your plan and score you. See [models and effort](docs/how-it-works.md#models-and-effort).
- Claude can be wrong. Every module links to primary sources: trust them more.
- Viva speaks English by default. Choose another language in `/viva:setup`.
- Viva does nothing in a project without `learning/config.json`.

## Contributing

The most useful contribution is a plan for your area. See [CONTRIBUTING.md](CONTRIBUTING.md).

[MIT](LICENSE)
