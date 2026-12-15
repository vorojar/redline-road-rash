#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../coast"
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
npm test
npm run build
