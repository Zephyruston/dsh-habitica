#!/usr/bin/env bash
# Sandbox dev loop: installs the plugin into an isolated DSH_HOME under .tmp so the
# developer profile (~/.dsh) is never touched. Requires the dsh CLI on PATH.
set -euo pipefail
cd "$(dirname "$0")/.."

ROOT="$PWD"
SANDBOX="$ROOT/.tmp/dsh-home"
mkdir -p "$SANDBOX"

if command -v dsh >/dev/null 2>&1; then
  DSH=dsh
elif command -v bunx >/dev/null 2>&1; then
  DSH="bunx @deepseek-ai/dsh"
else
  echo "dsh CLI not found; install @deepseek-ai/dsh first" >&2
  exit 1
fi

export DSH_HOME="$SANDBOX"
unset DSH_SESSION_ID DSH_PROFILE >/dev/null 2>&1 || true

$DSH plugin --profile web remove dsh-plugin-template >/dev/null 2>&1 || true
$DSH plugin --profile web add "$ROOT"
# `dsh web` IS the web-profile shorthand; passing --profile again is rejected ("select a profile only once").
# --port 0 lets the OS pick a free port, so the sandbox never fights a running dev instance on the default port.
exec $DSH web --no-open --port 0
