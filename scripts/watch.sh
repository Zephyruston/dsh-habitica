#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

export DSH_PLUGIN_WATCH=1
pnpm exec tsdown --watch
