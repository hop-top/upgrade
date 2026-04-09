#!/usr/bin/env bash
# Regression test for T-0198 — ensure @hop/upgrade-ts resolves under
# legacy `moduleResolution: node` (pre-node16) from both the root and
# the `./commander` subpath. Legacy resolution ignores the exports
# map, so this relies on the `typesVersions` field in package.json.
#
# Run: bash ts/test/legacy-resolution.test.sh

set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
PKG_ROOT=$(cd "$HERE/.." && pwd)
TMP=$(mktemp -d 2>/dev/null || mktemp -d -t legacy-resolution.XXXXXX)
trap 'rm -rf "$TMP"' EXIT

cd "$TMP"
npm init -y >/dev/null
npm install --silent typescript@5 @types/node@20 commander@11

# Build the real package into TMP using a clean tsc that shares
# the tmp node_modules (so @types/node + commander are resolvable).
BUILD=$TMP/build
mkdir -p "$BUILD"
cp -R "$PKG_ROOT/src" "$PKG_ROOT/package.json" "$BUILD/"
cat > "$BUILD/tsconfig.json" <<EOF
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "node",
    "lib": ["ES2022", "DOM"],
    "outDir": "./dist",
    "rootDir": "./src",
    "declaration": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "typeRoots": ["$TMP/node_modules/@types"],
    "baseUrl": ".",
    "paths": { "commander": ["$TMP/node_modules/commander"] }
  },
  "include": ["src"]
}
EOF
(cd "$BUILD" && "$TMP/node_modules/.bin/tsc") || {
  echo "FAIL: tsc build of @hop/upgrade-ts failed"
  exit 1
}

# Stage the built package under a fake consumer's node_modules
mkdir -p "$TMP/node_modules/@hop/upgrade-ts"
cp -R "$BUILD/package.json" "$BUILD/dist" "$TMP/node_modules/@hop/upgrade-ts/"

# Legacy resolution tsconfig + consumer importing both entrypoints
cat > tsconfig.json <<'EOF'
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "CommonJS",
    "moduleResolution": "node",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true
  }
}
EOF

cat > index.ts <<'EOF'
import { createUpgradeCommand } from "@hop/upgrade-ts/commander";
import { checkForUpdate } from "@hop/upgrade-ts";
void createUpgradeCommand;
void checkForUpdate;
EOF

if ./node_modules/.bin/tsc; then
  echo "PASS: legacy moduleResolution=node resolves both entrypoints"
else
  echo "FAIL: legacy moduleResolution=node could not resolve entrypoints"
  exit 1
fi
