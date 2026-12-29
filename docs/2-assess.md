# 2. Assess

**Run:** `/viva:assess`, before the plan and again after a few modules.

Claude asks one question at a time about the topics that matter for your goal. For a job goal it feels like an interview, for a refresh like a short check. There is no fixed number of questions, and you can stop at any time.

You get no hints and no comments during the assessment, because they would change your next answers. "I do not know" is a useful answer.

A separate examiner then gives you:

- **your current level:** below junior, junior, middle or senior, with the reason;
- **what is missing** for the position you want;
- **every topic** from 0 to 3, with the answer behind each rating.

The level is an estimate from your answers in this area. When there are too few answers, the examiner says "unclear" instead of guessing. After a repeat you see how the level has changed. `/viva:progress` shows it at any time.

**You get:** `learning/assessment/<date>.md` with your answers and `learning/gaps.json` with your level and gaps.

**Can I skip it?** Yes. The plan then relies on what you said in setup.

**Next:** [3. Plan](3-plan.md)
