#!/bin/sh
# Builds this version and an earlier one, then uses the whole app in Chrome. Fails if anything differs from what is expected.
# Needs Chrome and Python with Playwright. Usage: tests/browser/run.sh [commit of the earlier version]
# After a change that is meant to look or work differently: YAGMI_TEST_RECORD=1 tests/browser/run.sh, then read what
# changed in tests/browser/expected.
set -e
cd "$(dirname "$0")/../.."
before=${1:-577e708}
work=$(mktemp -d)
export YAGMI_TEST_OUT=${YAGMI_TEST_OUT:-$work/out} YAGMI_OLD_DIST=$work/old/dist
git worktree add -q --detach "$work/old" "$before"
trap 'git worktree remove --force "$work/old"' EXIT
ln -s "$PWD/node_modules" "$work/old/node_modules"
(cd "$work/old" && npx vite build >/dev/null 2>&1)
npm run build >/dev/null
echo "Screenshots go to $YAGMI_TEST_OUT"
failed=0
for test in ${YAGMI_TEST_ONLY:-features journal details stability timers}; do
  [ -f "tests/browser/$test.py" ] || continue
  echo "--- $test"
  python3 "tests/browser/$test.py" || failed=1
done
exit $failed
