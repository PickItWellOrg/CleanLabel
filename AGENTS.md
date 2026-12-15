<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `npm exec --no -- intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `npm exec --no -- intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

## Superpowers

At the start of each Codex conversation in this project, load `superpowers:using-superpowers` and follow it to select and use relevant skills throughout the conversation, even when the user does not name a skill.

If a Superpowers skill is missing from the catalog, read its `SKILL.md` directly from `${CODEX_HOME:-$HOME/.codex}/plugins/cache/openai-curated-remote/superpowers/<version>/skills/<skill-name>/`. Use the latest installed version and the unprefixed skill name (for example, `using-superpowers`). If unavailable, mention the missing skill and continue with the other project instructions.
