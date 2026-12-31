#!/bin/sh
# Copy the static site into dist/ so `wrangler pages dev dist` / `wrangler pages deploy` can serve it.
set -e
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp -R *.html css js assets robots.txt sitemap.xml _redirects _headers dist/
