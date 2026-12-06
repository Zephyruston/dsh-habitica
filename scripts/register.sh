#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if command -v dsh >/dev/null 2>&1; then
  DSH=dsh
elif command -v bunx >/dev/null 2>&1; then
  DSH="bunx @deepseek-ai/dsh"
else
  echo "dsh CLI not found; install @deepseek-ai/dsh first" >&2
  exit 1
fi

$DSH plugin --profile web remove dsh-plugin-template >/dev/null 2>&1 || true
$DSH plugin --profile web add .
echo "registered dsh-plugin-template into the web profile; restart dsh web to load it"
