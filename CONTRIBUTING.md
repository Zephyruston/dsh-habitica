# Contributing

This document describes how to develop, test, and release `dsh-habitica`.

## Requirements

- Node.js 24.9 or newer
- pnpm 12.18.0
- DeepSeek Harness CLI for sandbox or profile testing; the plugin supports the `0.2.2` and `0.3.0` lines

## Architecture

| Path | Role |
| --- | --- |
| `src/host/` | Cordis plugin entry, Habitica client, model tools, proxy routes, and config schema. |
| `src/client/` | Locale dictionaries, Habitica panel, sidebar entry, and styles. |
| `src/shared/` | Shared constants, types, and runtime validation. |
| `cordis.patch.yml` | Bundle patch that loads the package host entry. |
| `locale/*.json` | Plugin marketplace metadata. |

The browser never imports host packages. It calls the authenticated `/dsh-habitica/api` proxy, which adds Habitica credentials on the host.

## Development loop

1. Edit `src/`.
2. Run `pnpm run build`.
3. Run `pnpm run sandbox`.
4. Open the URL printed by the sandbox.

Code changes require a sandbox restart. Configuration changes may hot-reload depending on the field.

For an isolated source-loading smoke test, write a temporary patch under `.tmp/` with an absolute path to `src/host/index.ts`, then start dsh with an isolated `DSH_HOME`.

## Tests

```sh
pnpm test
pnpm run lint
pnpm run typecheck
pnpm run duplication
pnpm run check
pnpm run publint
pnpm run template:check -- --template <模板仓库路径>
```

Host tests use a real Cordis `Context` with fake tool and web-server services. Client tests use jsdom and the local React harness. Coverage is enforced at 100% per source file.

`tests/compat/manifest.spec.ts` is the publication lockstep: exact `@deepseek-ai/*` pins, `engines.dsh` equality with the `compatibility.json` union, peer/pin agreement, probe admission/refusal, per-line source markers in `src/host/route.ts`, and files-whitelist coverage. When a dsh line changes, follow [UPGRADING.md](UPGRADING.md); `pnpm run template:check` reports template-managed drift without writing.

## Registration

```sh
pnpm run register
pnpm run web
```

These commands modify the local web profile. Use `pnpm run sandbox` unless the real profile is explicitly required.

## Commits and releases

- Use Conventional Commits with one concern per commit.
- Run `pnpm run check` before committing.
- Releases are tag-driven: bump the version, commit it, then push the matching `v<version>` tag.
- CI packs a `.tgz` asset and creates a GitHub Release; npm is not used.
- Prerelease tags create GitHub prereleases.
- `pnpm run release` packs a local tarball under `.tmp/release` for manual upload.

## License

MIT
