#!/bin/sh
# Copy the static site into dist/ so `wrangler pages dev dist` / `wrangler pages deploy` can serve it.
set -e
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp -R *.html assets robots.txt sitemap.xml _redirects _headers manifest.webmanifest sw.js dist/
# Minified CSS and JS for the smallest, fastest files (source stays readable).
NPM_CONFIG_CACHE="${NPM_CONFIG_CACHE:-/tmp/npmcache-buffy}" npx --yes esbuild@0.24.0 css/site.css --minify --outfile=dist/css/site.css --log-level=error
NPM_CONFIG_CACHE="${NPM_CONFIG_CACHE:-/tmp/npmcache-buffy}" npx --yes esbuild@0.24.0 js/*.js js/games/*.js --minify --outdir=dist/js --log-level=error
