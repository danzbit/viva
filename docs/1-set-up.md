# 1. Set up

**Run:** `/viva:setup`, once for each goal. Run it again to change a setting.

Setup is a conversation with one question at a time. It covers:

1. **Your computer.** Node.js 22 or later and Git. If something is missing, Claude offers the install command and waits for your yes.
2. **Your folder.** Everything is saved there, not in the plugin. Claude suggests a new folder when the current one does not fit. You then open Claude Code in the new folder and run `/viva:setup` once more.
3. **Your goal,** in your own words, and the date if there is one.
4. **Your target position:** junior, middle, senior or another one, such as team lead or SRE. Claude always asks this, because it decides how deep the questions go.
5. **Your format:** theory, practice or both.
6. **Your time:** the hours a week you can really keep, and how long the whole plan may be.
7. **How strict** Viva should be:

   | Setting | A failed defence means |
   | --- | --- |
   | `hard` | The next module stays closed |
   | `soft` | You may move on with a debt, one at a time |
   | `none` | Nothing. Scores are only feedback |

8. **Your project:** your own idea, a repository you have, one of three suggestions, or small exercises.
9. **Files only you may write,** and the commands that check your work.

**You get:** `learning/config.json` with your settings, and `learning/README.md`, the page that shows your plan, progress and next step. Claude asks whether to keep your assessments out of Git.

**Example answers:** "I want to refresh web security, theory only, three hours a week." "I am a support engineer and want to move into DevOps. I learn by doing."

**Next:** [2. Assess](2-assess.md)
