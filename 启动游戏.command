#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/coast"
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null; then
  echo '本地运行需要 Node.js 22.13 或更高版本，正在打开线上版。'
  exec open 'https://vorojar.github.io/redline-road-rash/'
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
exec npm run dev -- --open
