#!/usr/bin/env bash
# Rebuild market data and validate files. Live hosting is the whyittrades/ folder
# of WorldYT/WorldYT.github.io. The pages.yml workflow publishes that folder when
# PAGES_DEPLOY_TOKEN is set. Never touch the root or other folders of that repo.
set -euo pipefail
cd "$(dirname "$0")"
python3 scripts/fetch_live.py
python3 scripts/fetch_editorial.py
python3 scripts/test_editorial.py
python3 scripts/test_prop_data.py
echo "Publish the site root except scripts/, .github/, deploy.sh, and README.md into WorldYT.github.io/whyittrades/ only."
