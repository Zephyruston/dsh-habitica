# dsh-habitica

A DeepSeek Harness plugin for Habitica task management and character stats, with host-side model tools, authenticated proxy routes, and a browser panel.

## Background

- DeepSeek Harness (dsh): an open-source agent harness by DeepSeek AI, built on the Cordis framework.
  - GitHub: https://github.com/deepseek-ai/deepseek-harness ; npm: `@deepseek-ai/dsh`
  - When a dsh behavior is unclear, verify it against the actual dsh source or its published docs before coding; never guess APIs.
- The plugin registers five Habitica model tools, exposes authenticated `/dsh-habitica/api` proxy routes, and mounts a Habitica panel on the `main` surface.

## Coding standard

### Priorities

- User experience, data accuracy, and data integrity come first. Nothing outranks them.
- Make the smallest change that fully solves the problem. Keep code and tests small, modular, and loosely coupled.
- Verify every change against reality with real tests. No assumptions.

### Language

- English only: code, comments, tests, docs, commit messages. Commits follow Conventional Commits, one concern per commit, no emoji.

### Source rules

- No explanatory comments in source or tests; public contracts are self-describing via types and schema `.description()`. Tooling directives (`/// <reference types="node" />`, `v8 ignore`) are exempt.
- Every source and test file stays under 1000 lines.
- Temporary files go to `./.tmp` and are deleted after use.
- All registrations are effects: route the disposer returned by `ctx.tools.register` / `ctx.webServer.register` / `ctx.on` through `ctx.effect`, so unloading unwinds everything. No dangling timers, child processes, or listeners.
- Misconfiguration fails loud at load. Optional services are consumed through shape guards (`typeof` checks): without the capability the feature stays off — no throw, no pending fiber.
- Do not add `as unknown` assertions; narrow with concrete types. Read `.volatile()` config through `.get()` at call time, never cache it.
- Client code must not value-import host packages (`@deepseek-ai/*`): collaborate through cordis services and duck-typed faces. The build's purity gate enforces this.
- No hardcoded tunables: deployment-dependent choices are validated `Config` fields, and user-editable live settings are `.volatile()` fields.

### UI

- The plugin pane is the shell's center column, not the viewport; drive responsive layout with container queries, not viewport media queries. Fold, never crush: no horizontal scrollbars on the narrowest pane.

### I18n

- zh and en are the source languages; every locale shares the same key set (enforced by `tests/client/i18n.spec.ts`). Reuse terms the harness itself uses. Drop unused keys.

### Compatibility

- The plugin must install and work on every supported `@deepseek-ai/dsh` release. `compatibility.json` is the source of truth for the supported lines; `engines.dsh`, dsh peer ranges and exact devDependency pins mirror it. Ranges are closed per line, never open-ended. Follow `UPGRADING.md` when a dsh line lands.
- `@deepseek-ai/*` packages are pinned exactly in devDependencies (their npm `latest` dist-tag is a placeholder — never install it).

## Commands

- `pnpm run check` — the pre-commit gate: lint (oxlint, type-aware) + typecheck (tsc strict) + duplication (jscpd) + coverage (vitest, per-file 100%), concurrent, logs in `.tmp/check-logs/`. A green run stamps the worktree tree hash into `.tmp/check.stamp` (60-minute TTL); unchanged content skips the gate, `--full` forces a rerun, and a worktree edited mid-run refuses the stamp.
- `pnpm build` — tsdown: host ESM `lib/index.js` + client CJS `lib/client.js` (`window.__ModuleLoader__.load` protocol), then `scripts/check-artifacts.mjs` asserts the banner prefix and `node --check`s both artifacts. `prepack` reruns it, so a packed tarball can never drift from the source.
- `pnpm run publint` — validates the exact npm publication view (run after build; CI runs it).
- `pnpm run template:check` — read-only drift report against a template checkout: `UPGRADING.md`, skills, newer `compatibility.json` lines, and local engines/pins/peers/source markers. Pass `--template <path>` or set `DSH_TEMPLATE_HOME`; it never writes.
- `pnpm run watch` / `pnpm run web` / `pnpm run register web` / `pnpm run sandbox` via `scripts/dev-sandbox.sh` — local web dev loop against a dsh profile, or an isolated `DSH_HOME` sandbox that never touches `~/.dsh`. `pnpm run register desktop` installs the same package into DeepSeek Harness Desktop's managed `desktop` profile; the app must be fully quit, `dsh` must be the Desktop-installed command, and there is no isolated sandbox for it (see CONTRIBUTING.md).
- `pnpm run unregister web` / `pnpm run unregister desktop` — remove this package from the profile through `dsh plugin remove`, then clean residual state: dependency fields, `dsh.profile.bundles`, `node_modules`, `pnpm-lock.yaml`, plugin overrides in the profile and home `cordis.patch.yml`, `compatibility.json` exemptions, and `pnpm-workspace.yaml` `allowBuilds` entries. It is idempotent and exits nonzero when any residue remains.
- `pnpm run test` — vitest with per-file 100% coverage thresholds; uncovered locations print as `path:line:col`. Uncovered lines are usually dead code to delete, not missing tests to bolt on.
- `tests/compat/manifest.spec.ts` — the publication lockstep: exact `@deepseek-ai/*` pins, `engines.dsh` equality with the `compatibility.json` union, peer/pin agreement, probe admission/refusal, per-line source markers in `src/host/route.ts`, and files-whitelist coverage of every exports target. It goes red when a dsh line changes; fix via `UPGRADING.md`.

## Pre-commit checks

Complete ALL of these before ANY commit:

1. Close out the todo list; every item is completed, cleaned up, or explicitly closed.
2. Review the full diff independently: every change necessary, correct, and not over-engineered.
3. Remove generated temporary files and leftover debug code.
4. Run `pnpm run check` and fix every finding. The lefthook pre-commit hook re-runs staged lint (fast, `typeAware: false` via `.oxlintrc.staged.json`) and whitespace checks; the pre-push hook runs typecheck. Do not repeat a passing check solely because commit or push follows — CI owns the exhaustive run.

## Git

- Commit mixed changes separately, one purpose per commit. Push after committing.

## Releasing

- Tag-driven: `npm version <bump>` then `git push --follow-tags`; CI builds, verifies the tag matches the manifest, packs a `.tgz`, and creates a GitHub Release. npm is not used (see the dsh-plugin-publish skill).
