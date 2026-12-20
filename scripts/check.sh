#!/bin/bash
# Runs every automatic check for Fiever: the helper (TypeScript), the panel page (TypeScript) and the app (Swift).
# They don't depend on each other, so they run at the same time. Fails if any one of them fails.
set -u
cd "$(dirname "$0")/.."
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT

(cd helper && npm test) >"$logs/helper-tests" 2>&1 & helper_tests=$!
(cd helper && npm run typecheck) >"$logs/helper-types" 2>&1 & helper_types=$!
(cd panel && npm test) >"$logs/panel-tests" 2>&1 & panel_tests=$!
(cd panel && npm run typecheck) >"$logs/panel-types" 2>&1 & panel_types=$!
(cd app && swift build && swift test) >"$logs/app" 2>&1 & app=$!

failed=0
report() { # name, process id, log file
  if wait "$2"; then echo "PASS  $1"; else echo "FAIL  $1"; failed=1; cat "$3"; fi
}
report "helper tests" "$helper_tests" "$logs/helper-tests"
report "helper types" "$helper_types" "$logs/helper-types"
report "panel tests" "$panel_tests" "$logs/panel-tests"
report "panel types" "$panel_types" "$logs/panel-types"
report "app build and tests" "$app" "$logs/app"
grep -hE 'Tests +[0-9]+ passed|Test run with' "$logs"/* || true
exit "$failed"
