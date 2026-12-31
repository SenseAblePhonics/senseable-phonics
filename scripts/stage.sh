#!/bin/sh
# Copy the static site into dist/ so `wrangler pages dev dist` / `wrangler pages deploy` can serve it.
set -e
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp -R index.html letter-a-game.html member.html css js assets dist/
