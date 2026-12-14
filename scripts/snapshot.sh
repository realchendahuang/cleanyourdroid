#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SNAP_DIR="$ROOT_DIR/local-snapshots"
mkdir -p "$SNAP_DIR"

run_adb() {
  if [[ -n "${ADB_SERIAL:-}" ]]; then
    adb -s "$ADB_SERIAL" "$@"
  else
    adb "$@"
  fi
}

# Verify single online device (unless ADB_SERIAL is specified)
if [[ -z "${ADB_SERIAL:-}" ]]; then
  DEV_COUNT=$(adb devices | awk 'NR>1 && $2=="device" {c++} END {print c+0}')
  if [[ "$DEV_COUNT" -ne 1 ]]; then
    echo "Error: expected exactly 1 authorized ADB device, found $DEV_COUNT. Set ADB_SERIAL=<serial> if multiple devices are attached." >&2
    adb devices -l >&2
    exit 1
  fi
fi

MODEL=$(run_adb shell getprop ro.product.model | tr -d '\r')
COLOROS=$(run_adb shell getprop ro.build.version.oplusrom | tr -d '\r')
TS=$(date +%Y%m%d-%H%M%S)
PREFIX="$SNAP_DIR/snapshot-${MODEL}-${TS}"

# Always scope to --user 0 to prevent work profile / clone space pollution
run_adb shell "pm list packages --user 0 -f" | tr -d '\r' | sort > "${PREFIX}-all-packages.txt"
run_adb shell "pm list packages --user 0 -s" | sed 's/^package://' | tr -d '\r' | sort > "${PREFIX}-system.txt"
run_adb shell "pm list packages --user 0 -3" | sed 's/^package://' | tr -d '\r' | sort > "${PREFIX}-thirdparty.txt"
run_adb shell "pm list packages --user 0 -e" | sed 's/^package://' | tr -d '\r' | sort > "${PREFIX}-enabled.txt"
run_adb shell "pm list packages --user 0 -d" | sed 's/^package://' | tr -d '\r' | sort > "${PREFIX}-disabled.txt"

echo "Snapshot saved for ${MODEL} (ColorOS ${COLOROS}, user 0):"
echo "  - ${PREFIX}-all-packages.txt ($(wc -l < "${PREFIX}-all-packages.txt" | tr -d ' ') total)"
echo "  - ${PREFIX}-system.txt       ($(wc -l < "${PREFIX}-system.txt" | tr -d ' ') system)"
echo "  - ${PREFIX}-thirdparty.txt   ($(wc -l < "${PREFIX}-thirdparty.txt" | tr -d ' ') third-party)"
echo "  - ${PREFIX}-enabled.txt      ($(wc -l < "${PREFIX}-enabled.txt" | tr -d ' ') enabled)"
echo "  - ${PREFIX}-disabled.txt     ($(wc -l < "${PREFIX}-disabled.txt" | tr -d ' ') disabled)"
