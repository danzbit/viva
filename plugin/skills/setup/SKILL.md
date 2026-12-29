---
name: setup
description: "Set up Viva for one learner: check the computer, find out the goal, the format and the project, and save the settings."
disable-model-invocation: true
allowed-tools: Bash(node --version), Bash(git --version), Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" *)
---

# Set up

This is a personal conversation, not a form. Speak English by default, even if the learner writes in another language. Mention once that another chat language is possible, and switch only when they choose it. Ask **one question at a time**, skip what is already clear, and react to the answers.

`viva <action>` below means: `node "${CLAUDE_PLUGIN_ROOT}/scripts/viva.mjs" <action> --root "${CLAUDE_PROJECT_DIR}" --data "${CLAUDE_PLUGIN_DATA}"`. Run it on its own, never in a chain with other commands.

## 1. Check the computer

Do this first, with plain shell commands: `node --version` and `git --version`. Viva needs Node.js 22 or later, because its hooks and checks are Node.js scripts, and Git.

If one is missing or old:

1. Say in one sentence what it is for.
2. Offer the command for this system and ask before running it:
   - Windows: `winget install OpenJS.NodeJS.LTS`, `winget install Git.Git`
   - macOS: `brew install node`, `brew install git`
   - Linux: the package manager of the distribution. If its Node.js is older than 22, point to https://nodejs.org/en/download.
3. After a yes, install and check the version again. A new program is often visible only after Claude Code restarts: ask the learner to restart it and to run `/viva:setup` again.
4. Stop here without Node.js 22. Nothing below would be enforced.

## 2. Choose the folder

Everything that belongs to the learner is saved in one project folder, never in the plugin: the settings, modules and progress in `learning/`, their notes and decisions in `docs/`, and their code. Say this in one or two sentences, name the current folder and look at what is in it. Then agree on one of these:

- **This folder.** Right when it is empty, when it is the project they want to learn on, or when it has `learning/config.json`.
- **A new folder.** Suggest it when the current one is a home, desktop or download folder, holds something unrelated, belongs to an employer, or is the source code of Viva. Suggest a short name such as `learn-go`, next to their other projects and not inside another Git repository. After a yes, create the folder and run `git init` in it.

Claude Code keeps working in the folder where it was started, so a new folder needs a new session. Give the exact steps for their system and stop here, without saving any settings:

1. close this session;
2. open the new folder: `cd <full path>`, then `claude`, or open it in the app or editor they use;
3. run `/viva:setup` again. Say that the check of the computer will be quick.

If they stay and the folder is not a Git repository, offer `git init`.

Do not repeat a warning or a question. An empty Git repository is usually the folder that the last session made: name it, say that it fits and go on.

## 3. Look for earlier work

If `learning/config.json` exists, run `viva status` and ask what the learner wants: to change some settings, or to start a new goal. For a new goal, say that the old plan and progress move to `learning/archive/` and the documents of that plan to `docs/archive/`, and run `viva archive` after a yes.

## 4. Understand the learner

Find out:

- what they want, in their own words. Any goal is fine: grow to a new level, learn a technology, close gaps, refresh something, prepare for an interview. Any area of software and IT is fine;
- the target position. **Always ask this question**, even when the goal seems to answer it: "Which position do you want your skills to match: junior, middle, senior or another position, such as team lead, architect or SRE?" The position decides how deep the questions and modules go. Use `none` only when the learner says that no position matters, never because you did not ask;
- why, and by when. "No deadline" is a good answer;
- what they do now and what feels weak;
- the format: theory only, theory with practice, or practice only;
- hours a week they can really keep. If the goal does not fit the time, say so and suggest a smaller goal or a later date;
- the length: "How long should the whole plan be: about two weeks, two months, or as long as the goal needs?" Save the answer in `maxWeeks`, or `null` for no limit. If the goal does not fit, say now what can be reached in that time;
- how strict it should be. `hard`: no way forward without passing. `soft`: move on with a debt. `none`: scores are only feedback.

A vague goal, such as "get better at backend", needs more questions: what would they do differently in three months? Stop when you can say the goal in one sentence. Say it and ask the learner to confirm it.

## 5. Choose the project

Skip this for theory only. Ask first whether they have an idea of their own.

- **Own idea**: check whether it covers the goal. If a part is missing, suggest a small extension.
- **An existing repository**: look at it and say which parts fit the goal.
- **No idea**: offer three projects that differ from each other. For each one: what it is, what it teaches, its size, and why it fits this goal, level and time. Prefer the learner's interests to another to-do list.
- **No project wanted**: separate small exercises.

## 6. Technical settings

Suggest values and ask for one confirmation of all of them. Say in plain words what each one does for the learner, for example "I may not write in this folder, because that is where you practise":

- `checks`: commands that prove the work, such as tests, a linter or a build. Empty for theory. For a project that does not exist yet, use the commands it will have;
- `protectedPaths`: folders or globs in the project, such as `src/domain` or `src/**/*.{ts,tsx}`, for the code the learner must write alone, the part that teaches the goal. Setup code, configuration and scripts stay free for you;
- `chatLanguage`: `en`, unless the learner chose another language;
- `englishOnly`: true only if the learner wants to practise English in files. The folder `learning/` is not checked, so answers may be in the chat language.

## 7. Save

Write `learning/config.json`:

```json
{
  "version": 1,
  "goal": "one sentence, confirmed by the learner",
  "goalType": "level | technology | gaps | refresh | interview",
  "area": "Go backend",
  "level": "junior | middle | senior | other | none",
  "role": null,
  "format": "theory | mixed | practice",
  "strictness": "hard | soft | none",
  "hoursPerWeek": 6,
  "startDate": "2027-01-04",
  "deadline": null,
  "maxWeeks": null,
  "project": { "kind": "own | existing | suggested | exercises | none", "description": "" },
  "chatLanguage": "en",
  "englishOnly": false,
  "checks": [{ "name": "tests", "command": "go test ./...", "cwd": "." }],
  "protectedPaths": ["internal/domain/**"]
}
```

`level` is the answer about the target position. For another position, write `other` and its name in `role`, for example `"Team lead"`.

Assessments show weak places, so ask whether to keep them out of Git. The default is yes: add `learning/assessment/`, `learning/defence/`, `learning/gaps.json`, `learning/README.md` and `learning/archive/` to `.gitignore`. Always add `learning/.last-check.log` and `learning/progress.json.bak`.

Run `viva status` and fix what it reports. Then show the settings in a few lines. Say that `learning/README.md` now shows the plan, the progress and the next step, and that they can open it at any time. Name the next step: `/viva:assess`, or `/viva:plan` if they do not want an assessment.
