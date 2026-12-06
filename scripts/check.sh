#!/usr/bin/env bash
# The pre-commit gate: lint, typecheck, duplication and coverage in parallel (logs in .tmp/check-logs). A green run
# fingerprints the worktree into .tmp/check.stamp so unchanged content skips the gate; the stamp expires after
# STAMP_TTL_MIN because gitignored inputs (lib/, node_modules) can drift un-fingerprinted. `--full` always re-runs.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

STAMP="$ROOT/.tmp/check.stamp"
LOGS="$ROOT/.tmp/check-logs"
INDEX="$ROOT/.tmp/check-index"
STAMP_TTL_MIN=60

# The fingerprint is the worktree's tree object, built through a THROWAWAY index: staged, unstaged and untracked files
# all count; gitignored outputs (lib/, coverage/, .tmp/) do not.
fingerprint() {
  local tree
  mkdir -p "$ROOT/.tmp"
  rm -f "$INDEX"
  if ! GIT_INDEX_FILE="$INDEX" git add -A -- . >/dev/null; then
    rm -f "$INDEX"
    return 1
  fi
  tree="$(GIT_INDEX_FILE="$INDEX" git write-tree)" || tree=""
  rm -f "$INDEX"
  [[ -n "$tree" ]] || return 1
  printf '%s\n' "$tree"
}

FULL=0
[[ "${1:-}" == "--full" ]] && FULL=1

BEFORE="$(fingerprint)" || { echo "==> check: cannot fingerprint the worktree" >&2; exit 1; }
if (( FULL == 0 )) && [[ -f "$STAMP" ]] && [[ "$(cat "$STAMP")" == "$BEFORE" ]] \
  && [[ -n "$(find "$STAMP" -mmin "-$STAMP_TTL_MIN" 2>/dev/null)" ]]; then
  echo "==> check: worktree unchanged since the last green gate — skipping. Run 'pnpm run check --full' to force a full run."
  exit 0
fi

rm -rf "$LOGS"
mkdir -p "$LOGS"

echo "==> check: lint, typecheck, duplication and coverage in parallel"
pnpm run lint >"$LOGS/lint.log" 2>&1 & LINT=$!
pnpm run typecheck >"$LOGS/typecheck.log" 2>&1 & TYPECHECK=$!
pnpm run duplication >"$LOGS/duplication.log" 2>&1 & DUPLICATION=$!
pnpm run test >"$LOGS/coverage.log" 2>&1 & COVERAGE=$!

FAILED=""
wait "$LINT" || FAILED="$FAILED lint"
wait "$TYPECHECK" || FAILED="$FAILED typecheck"
wait "$DUPLICATION" || FAILED="$FAILED duplication"
wait "$COVERAGE" || FAILED="$FAILED coverage"

if [[ -n "$FAILED" ]]; then
  for name in lint typecheck duplication coverage; do
    echo "===== $name ====="
    cat "$LOGS/$name.log"
  done
  echo "==> check FAILED:$FAILED (logs in $LOGS)" >&2
  exit 1
fi

# A gate run over a moving worktree proves nothing: an edit during the run must not be stamped as verified.
AFTER="$(fingerprint)" || { echo "==> check: cannot fingerprint the worktree" >&2; exit 1; }
if [[ "$BEFORE" != "$AFTER" ]]; then
  echo "==> check: the worktree changed while the gate ran — re-run before committing." >&2
  exit 1
fi

printf '%s\n' "$BEFORE" > "$STAMP"
echo "==> check passed: lint, typecheck, duplication and 100% per-file coverage (logs in $LOGS)"
