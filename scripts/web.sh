#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if command -v dsh >/dev/null 2>&1; then
  exec dsh web --no-open
fi
if command -v npx >/dev/null 2>&1; then
  exec npx @deepseek-ai/dsh web --no-open
fi
echo "dsh CLI not found; install @deepseek-ai/dsh first" >&2
exit 1
