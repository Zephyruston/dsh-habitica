# Contributing

This document describes how to develop, test, and release `dsh-habitica`.

## Requirements

- Node.js 24.9 or newer
- pnpm 12.31.0
- DeepSeek Harness CLI for sandbox or profile testing; the plugin supports the `0.3.0` and `0.4.0` lines
- Optional: DeepSeek Harness Desktop (needed to verify the desktop entry point; install its `dsh` command from the **Manage dsh Command…** menu)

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

Use `pnpm run sandbox` for local debugging; it installs into an isolated `DSH_HOME` (`.tmp/dsh-home`) and never touches `~/.dsh`. Only use `pnpm run register web` + `pnpm run web` when verifying against the daily web profile. For Desktop, use `pnpm run register desktop` or the Desktop plugin page; it writes to the real `desktop` profile (quit Desktop first) and has no isolated sandbox.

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
pnpm run register web  # dsh plugin --profile web remove ... ; dsh plugin --profile web add .
pnpm run web           # open the tokenized URL printed in the terminal
```

These commands modify the local web profile. Use `pnpm run sandbox` unless the real profile is explicitly required.

Uninstall with `pnpm run unregister web`. It removes the dependency and bundle selection through `dsh plugin --profile web remove`, then cleans residual node_modules/lockfile state, plugin overrides in the profile and home `cordis.patch.yml`, compatibility exemptions, and `allowBuilds` entries; it is idempotent and exits nonzero when any residue remains.

## Desktop (DeepSeek Harness Desktop)

The plugin works on both surfaces: Desktop is an Electron shell around the same web app and client plugins, so the manifest keeps `dsh.client.platform: "web"` and no separate desktop build is needed.

Prerequisites:

- DeepSeek Harness Desktop has been installed and opened at least once (initializing `$DSH_HOME/profiles/desktop`)
- Desktop is fully quit (⌘Q / Exit) and not running during installation
- `dsh` comes from Desktop's **Manage dsh Command… → Install** menu (the Linux AppImage "Add dsh command to terminal" prompt installs it to `~/.local/bin/dsh`; if PATH also has an npm-installed `dsh`, the script prefers `~/.local/bin/dsh`; override with `DSH_DESKTOP_BIN`); the npm-installed `dsh` refuses `--profile desktop`

```sh
pnpm build
pnpm run register desktop     # dsh plugin --profile desktop remove ... ; add .
# reopen DeepSeek Harness Desktop
```

Uninstall with `pnpm run unregister desktop` (after fully quitting Desktop; same cleanup as `unregister web`), or remove it from Desktop's plugin page.

Alternatively, use Desktop's **Plugins → Add plugin** with the absolute repository path (after `pnpm build`) or a packed tgz path. After code changes, rebuild with `pnpm build` and reopen Desktop (or restart the App and Host) to load the new artifacts. The desktop profile is owned by Desktop; there is no isolated sandbox, and `pnpm run sandbox`, `pnpm run register web`, `pnpm run web`, and `dev.patch.yml` are web-only.

## Commits and releases

- Use Conventional Commits with one concern per commit.
- Run `pnpm run check` before committing.
- Releases are tag-driven: bump the version, commit it, then push the matching `v<version>` tag.
- CI packs a `.tgz` asset and creates a GitHub Release; npm is not used.
- Prerelease tags create GitHub prereleases.
- `pnpm run release` packs a local tarball under `.tmp/release` for manual upload.

## License

MIT
