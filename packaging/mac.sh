#!/bin/bash
set -euo pipefail
arch=${ORBIT_TARGET_ARCH:-$(node -p process.arch)}
app="build/Orbit-darwin-$arch/Orbit.app"
helper="$app/Contents/Resources/app.asar.unpacked/node_modules/node-pty/prebuilds/darwin-$arch/spawn-helper"
cpu=$arch
if [[ "$arch" == x64 ]]; then cpu=x86_64; fi
for binary in "$helper" "$(dirname "$helper")/pty.node" "$app/Contents/MacOS/Orbit" "$app/Contents/Frameworks/Electron Framework.framework/Electron Framework"; do
  lipo "$binary" -verify_arch "$cpu"
done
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
codesign --verify --deep --strict "$RUNNER_TEMP/Orbit.app"
if [[ "$arch" == "$(node -p process.arch)" ]]; then
  node packaging/smoke.mjs "$RUNNER_TEMP/Orbit.app/Contents/MacOS/Orbit"
else
  echo "::notice::Cross-built for $arch. Verified architecture, bundle signature and disk image. No native launch test."
fi
