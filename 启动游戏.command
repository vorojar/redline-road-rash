#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/coast"
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null; then
  echo 'Local play requires Node.js 22.13 or later. Opening the online version.'
  exec open 'https://vorojar.github.io/redline-road-rash/'
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
exec npm run dev -- --open
