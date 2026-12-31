#!/bin/sh
# Copy the static site into dist/ so `wrangler pages dev dist` / `wrangler pages deploy` can serve it.
set -e
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp -R *.html css js assets robots.txt sitemap.xml _redirects _headers dist/
# Minified CSS for faster loading (source stays readable).
NPM_CONFIG_CACHE="${NPM_CONFIG_CACHE:-/tmp/npmcache-buffy}" npx --yes esbuild@0.24.0 css/site.css --minify --outfile=dist/css/site.css --log-level=error
