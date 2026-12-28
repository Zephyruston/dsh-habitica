#!/usr/bin/env bash
# Install the current package into a dsh profile: "web" or "desktop".
# Desktop must have been opened once (initializing $DSH_HOME/profiles/desktop)
# and fully quit. Its `dsh` command must come from Desktop's "Manage dsh
# Command..." menu; the npm-installed dsh CLI cannot manage the desktop profile.
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:-}"
if [[ "$TARGET" != "web" && "$TARGET" != "desktop" ]]; then
  echo "usage: pnpm run register <web|desktop>" >&2
  exit 1
fi
if [[ $# -gt 1 ]]; then
  echo "usage: pnpm run register <web|desktop>" >&2
  exit 1
fi

ROOT="$PWD"
PKG_NAME="$(node -p "require('./package.json').name")"

if [[ "$TARGET" == "web" ]]; then
  if command -v dsh >/dev/null 2>&1; then
    DSH=dsh
  elif command -v bunx >/dev/null 2>&1; then
    DSH="bunx @deepseek-ai/dsh"
  else
    echo "dsh CLI not found; install @deepseek-ai/dsh first" >&2
    exit 1
  fi

  $DSH plugin --profile web remove "$PKG_NAME" >/dev/null 2>&1 || true
  $DSH plugin --profile web add "$ROOT"
  echo "registered $PKG_NAME into the web profile; restart dsh web to load it"
  exit 0
fi

DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
DSH_HOME="${DSH_HOME/#\~/$HOME}"
PROFILE_DIR="$DSH_HOME/profiles/desktop"

if [[ ! -f "$PROFILE_DIR/package.json" ]]; then
  cat >&2 <<EOF
error: DeepSeek Harness Desktop profile not initialized at $PROFILE_DIR
Open DeepSeek Harness Desktop once, fully quit it, then rerun this script.
EOF
  exit 1
fi

resolve_desktop_dsh() {
  local candidate
  for candidate in "${DSH_DESKTOP_BIN:-}" "$HOME/.local/bin/dsh" "/usr/local/bin/dsh"; do
    if [[ -n "$candidate" && -x "$candidate" ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  command -v dsh
}

if ! DESKTOP_DSH="$(resolve_desktop_dsh)"; then
  cat >&2 <<EOF
error: Desktop's dsh command not found
On Linux the DeepSeek Harness AppImage installs it to $HOME/.local/bin/dsh from the
"Add dsh command to terminal" dialog (or Desktop's "Manage dsh Command..." menu).
Install it, fully quit Desktop, then rerun this script.
Alternatively set DSH_DESKTOP_BIN to a Desktop-built dsh executable.
The npm-installed dsh CLI cannot manage the desktop profile.
EOF
  exit 1
fi

"$DESKTOP_DSH" plugin --profile desktop remove "$PKG_NAME" >/dev/null 2>&1 || true

if ! "$DESKTOP_DSH" plugin --profile desktop add "$ROOT"; then
  cat >&2 <<EOF

error: could not install $PKG_NAME into the desktop profile.
Make sure Desktop is fully quit, and that $DESKTOP_DSH is the command installed
by Desktop's "Manage dsh Command..." dialog (the npm-installed dsh CLI rejects
--profile desktop). On Linux AppImage the expected path is $HOME/.local/bin/dsh;
set DSH_DESKTOP_BIN to override. Alternatively, run "pnpm build", then open
Plugins -> Add plugin in Desktop and enter the absolute path:
  $ROOT
EOF
  exit 1
fi

echo "registered $PKG_NAME in the desktop profile; reopen DeepSeek Harness Desktop to load it"
