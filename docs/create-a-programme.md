# Create a programme

A programme is a plan that others can start from. The easiest way is to share the one you used.

## Share your plan

1. Create `examples/<area>-<goal>/` with this content:

   ```text
   config.json      # from learning/, without personal details
   stages.json      # from learning/, "file" is relative to this folder
   stages/*.md      # the guides, with all boxes unticked
   README.md        # who it is for, hours, modules
   ```

2. Remove names, dates that matter to you, employers and private links. Set `covers` to `[]`: those ids belong to your own gaps.
3. Run `npm test`. It validates the plan and looks for personal details.
4. Open a pull request.

Do not copy `progress.json`, `gaps.json`, `assessment/`, `defence/` or `stories/`.

## What makes it good

- Every module ends with something that can be checked, best of all with one named test.
- Every module links to a primary source, such as official documentation.
- Experiments break something on purpose.
- Self-check questions ask "why" and "what if", not "what is".
- Commands only read, build and test. They run on other people's computers.

## Use a programme

Run `/viva:setup`, then tell `/viva:plan` which example to start from. Claude downloads it from this repository after your yes and adapts it to your goal and hours. Always read the commands before you approve a plan that someone else wrote.
