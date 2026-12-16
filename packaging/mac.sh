#!/bin/bash
set -euo pipefail
arch=$(node -p process.arch)
app="build/Orbit-darwin-$arch/Orbit.app"
helper="$app/Contents/Resources/app.asar.unpacked/node_modules/node-pty/prebuilds/darwin-$arch/spawn-helper"
test -f "$helper"
chmod +x "$helper"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict --verbose=2 "$app"
mkdir -p release disk
ditto "$app" disk/Orbit.app
ln -s /Applications disk/Applications
file="release/Orbit-macOS-$arch.dmg"
hdiutil create -volname Orbit -srcfolder disk -format UDZO -ov "$file"
hdiutil verify "$file"
mount=$(mktemp -d)
hdiutil attach -readonly -nobrowse -mountpoint "$mount" "$file"
trap 'hdiutil detach "$mount"' EXIT
ditto "$mount/Orbit.app" "$RUNNER_TEMP/Orbit.app"
node packaging/smoke.mjs "$RUNNER_TEMP/Orbit.app/Contents/MacOS/Orbit"
