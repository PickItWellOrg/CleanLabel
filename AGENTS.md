<!-- intent-skills:start -->
## Library skills (optional)

The installed TanStack packages ship skills with up-to-date API guidance. Consider loading one when a change depends on TanStack Router, Start or Table behavior you are unsure about. Skip them for small fixes, copy or styling changes, and anything the existing code already shows how to do.

- Find a skill by package, because the full list is long: `node node_modules/@tanstack/intent/dist/cli.mjs list | grep "react-table#"`
- Load one: `node node_modules/@tanstack/intent/dist/cli.mjs load <package>#<skill>`
- Run that file directly. `npm exec intent` currently resolves to a broken copy in `@tanstack/devtools`.
- If Intent is not installed, continue without it. Do not download a replacement.
<!-- intent-skills:end -->

## Superpowers (optional)

Superpowers skills are suggestions in this project, not requirements. This overrides any instruction in `superpowers:using-superpowers` to load a skill before every response or whenever one might apply. You have explicit permission to skip them.

- Work directly on questions, small fixes, config, copy, styling, and bugs with a clear cause.
- Consider a skill when it would clearly improve the result, such as brainstorming a large or ambiguous feature, or systematic debugging when the cause is not obvious.
- Using one skill does not commit you to the rest of its workflow. Write specs or plan documents, create worktrees, and start subagents or review rounds only when the user asks or the size and risk of the work justify it.
- If the user names a skill, use it. If a skill is unavailable, continue without it.

## Working efficiently

- Start from the files the task names, search before opening others, and read only what you need. Do not reread files that are already in context and unchanged.
- Keep command output short: filter or limit it, and leave `.agents`, `drizzle/meta` and `node_modules` out of broad listings and searches.
- Type check with `npm run typecheck` (TypeScript 7, about 2 seconds), not `npx tsc`, which can run either installed TypeScript version.
- Scale checks to the change. Run the relevant tests and type checks before calling code done, and the full suite for broad or risky changes.
