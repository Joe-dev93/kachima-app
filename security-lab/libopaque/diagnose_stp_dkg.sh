#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TEST_DIR="$ROOT/security-lab/vendor/liboprf/src/tests"

echo "Rebuild STP-DKG test with AddressSanitizer."
make -C "$TEST_DIR" clean
make -C "$TEST_DIR" stp-dkg CFLAGS="-O1 -g -Wall -Wextra -fsanitize=address -fno-omit-frame-pointer"

run_case() {
  local n="$1"
  local t="$2"
  local status=0

  echo
  echo "===== STP-DKG diagnostic: n=$n, t=$t ====="
  (
    ulimit -s 1966000
    ASAN_OPTIONS="abort_on_error=1:detect_leaks=0:handle_segv=1" \
      "$TEST_DIR/stp-dkg" "$n" "$t"
  ) || status=$?

  echo "===== STP-DKG exit status: n=$n, t=$t, status=$status ====="
}

# 5/2 is the failing configuration reported by the KACHIMA lab.
run_case 5 2

# 9/4 is the upstream configuration already exercised by its test suite.
run_case 9 4
