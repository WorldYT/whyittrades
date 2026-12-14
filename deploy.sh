#!/usr/bin/env bash
# Rebuild all site data on the box and stage the files to publish.
# Publishing has no git credentials on this box: push the listed files through the GitHub connector
# to (a) WorldYT/whyittrades (source, main) and (b) WorldYT/WorldYT.github.io under whyittrades/ ONLY.
set -euo pipefail
cd "$(dirname "$0")"
python3 scripts/fetch_live.py
python3 scripts/build_site.py
echo "Publish these (live subfolder): index.html styles.css app.js 404.html assets/* data/site.json data/live.json data/charts.json data/posts.json"
