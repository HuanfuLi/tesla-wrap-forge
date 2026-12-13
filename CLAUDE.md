@AGENTS.md

## Claude Code
- The skill `.claude/skills/tesla-wrap-forge` is a copy of `.agents/skills/tesla-wrap-forge`. Edit the `.agents` one, then
  run `node tools/sync-skill.mjs`.
- Browser: Claude in Chrome works in the user's own Chrome, where they are already signed in to AI Studio, Gemini or
  ChatGPT. Load its tools in one ToolSearch call before the first browser step.
