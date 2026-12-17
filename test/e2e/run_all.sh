#!/usr/bin/env bash
# Build the app, serve dist/ on :8765 and run e2e tests.
# usage: bash test/e2e/run_all.sh [test_name ...]   (no names = every test_*.py in this folder)
set -u
cd "$(dirname "$0")/../.."
ROOTDIR="$(pwd)"
node build.mjs > /tmp/ut_build.log 2>&1 || { cat /tmp/ut_build.log; exit 1; }
if ! pgrep -f "http.server 8765 --directory $ROOTDIR/dist" > /dev/null; then
  pkill -f "http.server 8765" 2> /dev/null
  nohup python3 -m http.server 8765 --directory "$ROOTDIR/dist" > /tmp/ut_http.log 2>&1 &
  sleep 1
fi
if [ $# -eq 0 ]; then set -- $(cd test/e2e && ls test_*.py | sed 's/\.py$//'); fi
rc=0
for t in "$@"; do
  f="test/e2e/$t.py"
  [ -f "$f" ] || { echo "missing $f"; rc=1; continue; }
  echo "== $t"
  timeout 2400 python3 -u "$f" || rc=1
done
exit $rc
