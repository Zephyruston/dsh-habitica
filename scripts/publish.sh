#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p .tmp/release
pnpm pack --pack-destination .tmp/release
echo "packed dsh-habitica into .tmp/release; upload the .tgz asset to a GitHub Release"
