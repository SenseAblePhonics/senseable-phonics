#!/bin/sh
# Copy the static site into dist/ so `wrangler pages dev dist` / `wrangler pages deploy` can serve it.
set -e
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp -R *.html blog assets robots.txt sitemap.xml _redirects _headers manifest.webmanifest sw.js dist/
# Minified CSS and JS for the smallest, fastest files (source stays readable).
NPM_CONFIG_CACHE="${NPM_CONFIG_CACHE:-/tmp/npmcache-buffy}" npx --yes esbuild@0.24.0 css/site.css --minify --outfile=dist/css/site.css --log-level=error
NPM_CONFIG_CACHE="${NPM_CONFIG_CACHE:-/tmp/npmcache-buffy}" npx --yes esbuild@0.24.0 js/*.js js/games/*.js --minify --outdir=dist/js --log-level=error
# Fill lesson counts and lesson names from db/lessons.sql, and keep CSP hashes in step.
node scripts/sync-lessons.mjs dist
# Stamp the service worker cache with a hash of the built files. Scripts and styles
# are cache-first offline, so a new hash makes every deploy refresh the offline cache.
VER="v-$(cat dist/*.html dist/css/*.css dist/js/*.js dist/js/games/*.js | shasum -a 256 | cut -c1-12)"
perl -pi -e "s/const VERSION = 'v1';/const VERSION = '$VER';/" dist/sw.js
if ! grep -q "const VERSION = '$VER';" dist/sw.js; then
  echo "stage.sh: could not stamp the service worker version" >&2
  exit 1
fi
