#!/bin/sh
# Builds this version and an earlier one, then runs the browser tests. Needs Chrome and Python with Playwright.
# Usage: tests/browser/run.sh [commit of the earlier version]
set -e
cd "$(dirname "$0")/../.."
before=${1:-20a155d}
work=$(mktemp -d)
export YAGMI_TEST_OUT=${YAGMI_TEST_OUT:-$work/out} YAGMI_OLD_DIST=$work/old/dist
git worktree add -q --detach "$work/old" "$before"
trap 'git worktree remove --force "$work/old"' EXIT
ln -s "$PWD/node_modules" "$work/old/node_modules"
(cd "$work/old" && npx vite build >/dev/null 2>&1)
npm run build >/dev/null
echo "Screenshots go to $YAGMI_TEST_OUT"
python3 tests/browser/features.py
python3 tests/browser/older-data.py
