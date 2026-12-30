#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
APP="${1:-$PWD/outputs/Mica.app}"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/Web" .build
export CLANG_MODULE_CACHE_PATH="$PWD/.build/swift-cache"
for source in Mac/*.swift; do
  if [[ ! -x .build/Mica || "$source" -nt .build/Mica ]]; then
    swiftc -swift-version 5 -O Mac/*.swift -framework WebKit -framework AppKit -o .build/Mica
    break
  fi
done
cp .build/Mica "$APP/Contents/MacOS/Mica"
if [[ ! -f .build/Mica.icns || Scripts/Icon.swift -nt .build/Mica.icns ]]; then
  swiftc Scripts/Icon.swift -o .build/icon
  .build/icon .build/Mica.iconset
  if [[ ! -f .build/Mica.icns ]]; then iconutil -c icns .build/Mica.iconset; fi
fi
cp .build/Mica.icns "$APP/Contents/Resources/Mica.icns"
cp Mac/Info.plist "$APP/Contents/Info.plist"
cp Web/* "$APP/Contents/Resources/Web/"
codesign --force --sign - "$APP"
codesign --verify --deep --strict "$APP"
echo "Built $APP"
