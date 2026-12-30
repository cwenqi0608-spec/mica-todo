#!/bin/zsh
# The default suite uses synthetic data. Pass --ui in a Mac GUI session for WebKit.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .build
export CLANG_MODULE_CACHE_PATH="$PWD/.build/swift-cache"
node Tests/Model.cjs
node Tests/SliderEvents.cjs
function run_mica_test {
  local name="$1"
  shift
  swiftc -swift-version 5 "$@" "Tests/${name}Tests.swift" -o ".build/test-$name"
  ".build/test-$name"
}
run_mica_test Inbox Mac/Inbox.swift
run_mica_test TaskState Mac/TaskState.swift
run_mica_test OrbGeometry Mac/OrbGeometry.swift
run_mica_test OrbFlight Mac/OrbGeometry.swift Mac/OrbFlight.swift
run_mica_test Tennis Mac/TennisBall.swift Mac/TennisMotion.swift
if [[ "${1:-}" == "--ui" ]]; then
  run_mica_test StateBridge Mac/TaskState.swift
  run_mica_test OrbGesture Mac/TennisBall.swift Mac/TennisMotion.swift Mac/OrbFlight.swift Mac/OrbGeometry.swift Mac/DesktopControls.swift
  swiftc Tests/Render.swift -o .build/render
  for test in UI LongText Palette Fan Green Switch DateMotion Periods Slider Settings; do
    .build/render Web ".build/$test.png" 354 395 "Tests/$test.js"
  done
  .build/render Web .build/Small.png 280 140 Tests/Resize.js
  .build/render Web .build/SmallGreen.png 280 395 Tests/Green.js
fi
