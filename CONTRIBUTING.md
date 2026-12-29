# Contributing

Thank you for helping.

## Ways to help

- **Share a programme** for your area: see [create a programme](docs/create-a-programme.md).
- **Report a bug.** Say what you ran, what you expected and what happened. Remove personal answers from logs.
- **Improve a skill or the engine.** For a larger change, open an issue first.

## Work on the code

You need Node.js 22 or later. There are no dependencies to install.

```bash
npm test
claude plugin validate ./plugin
claude --plugin-dir ./plugin     # try it in another folder
```

Rules:

- English in every file.
- No dependencies: learners would have to install them.
- Write a failing test before a fix.
- A skill never names a language, a framework or an operating system as the only option.
- A hook does nothing in a project without `learning/config.json`.
- The mentor never sets a score.
