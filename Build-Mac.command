#!/bin/zsh
set -eu
cd "$(dirname "$0")"
if ! command -v npm >/dev/null; then
  echo "Install Node.js 24 with npm before building Orbit."
  exit 1
fi
npm ci
chmod +x node_modules/node-pty/prebuilds/darwin-*/spawn-helper
npm test
npm run package
open -R build/Orbit-darwin-*/Orbit.app
