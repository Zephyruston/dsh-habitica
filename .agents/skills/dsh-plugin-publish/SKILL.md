---
name: dsh-plugin-publish
description: Publish a dsh plugin through GitHub Releases with a built tarball, including versioning, compatibility declarations, tag-driven automation, and post-release verification. Use when releasing a version, publishing a prerelease, adapting to a new dsh line, or asking about the release process.
---

# dsh-plugin-publish

Publishing means attaching a built `.tgz` to a GitHub Release. Users install the tarball without running build scripts. Never instruct users to install from a `github:` source or a source checkout.

## Pre-release checks

1. `pnpm run check` is green (lint, typecheck, duplication, and coverage; see dsh-plugin-quality).
2. `pnpm run build` succeeds and its artifact sentinels pass: `lib/client.js` starts with `window.__ModuleLoader__.load(` and both artifacts parse as standalone JavaScript.
3. `package.json` `files` contains only publication artifacts, not source, tests, or `node_modules`.
4. Update the README installation commands and `locale/*.json` `meta.description`.

## Version and compatibility

- Use `X.Y.Z`; prereleases use `-rc.N` or `-beta.N`.
- `engines.dsh` is the host admission gate, for example `">=0.2.2-rc.1 <0.3.0"`.
- Semver ranges do not cross prerelease tuples by default: `>=0.2.2-rc.1` does not match `0.2.3-rc.1`. When adding a dsh line, use union floors such as `">=0.2.2-rc.1 || >=0.2.3-rc.1"`.
- Keep every `@deepseek-ai/*` devDependency pinned to the exact lowest floor and assert the lockstep in `tests/compat/manifest.spec.ts`.
- Detect unsupported host versions at runtime, degrade to a zero-value fallback, and prompt the user to upgrade instead of crashing.

## Tag-driven release flow

For this single-package repository:

```sh
pnpm run check
npm version patch        # or minor / prerelease --preid=rc
git push --follow-tags   # pushes the v* tag and triggers .github/workflows/release.yml
```

CI runs typecheck, build, lint, tests, and publint; verifies that the tag matches `package.json`; packs the plugin with `pnpm pack`; verifies that the tarball contains `lib/index.js`; and creates a GitHub Release with the `.tgz` asset. Prerelease tags are marked as GitHub prereleases. npm is not used.

For a local tarball without publishing:

```sh
pnpm run release
```

The command writes the `.tgz` under `.tmp/release/` for manual upload to a GitHub Release.

## Post-release verification

1. Confirm the GitHub Release has the expected `.tgz` asset and prerelease state.
2. Install the downloaded tarball in a clean profile with an absolute path: `dsh plugin --profile test add /absolute/path/to/dsh-habitica-<version>.tgz`.
3. Run `dsh --profile test web --no-open` and confirm the plugin loads and its panel and tools work.
4. Use `dsh --profile test --dump-config` to confirm the bundle patch is inserted correctly.
5. Structure GitHub Release notes as Install / What's New (Features, Fixes, Changes) / Commits, and link resolved issues.
6. Optionally submit the plugin to a third-party plugin index and add the `dsh-plugin` topic to the repository.

## Boundaries

- The release workflow uses the built-in `GITHUB_TOKEN` with `contents: write`; no npm token is needed.
- CI rejects a tag that does not match the package version; fix the version instead of bypassing the check.
- Keep each release to one concern and verify it before starting another.
