#!/bin/bash
# Starts Architect Council on http://localhost:4317 using Node >= 20.19 (picks nvm's Node 22 if the default is older).
cd "$(dirname "$0")"
need_major=20; need_minor=19
ver=$(node -v 2>/dev/null | tr -d v); major=${ver%%.*}; minor=$(echo "$ver" | cut -d. -f2)
if [ -z "$ver" ] || [ "$major" -lt "$need_major" ] || { [ "$major" -eq "$need_major" ] && [ "$minor" -lt "$need_minor" ]; }; then
  for d in "$HOME"/.nvm/versions/node/v22.* "$HOME"/.nvm/versions/node/v24.*; do [ -x "$d/bin/node" ] && NODEBIN="$d/bin"; done
  [ -n "$NODEBIN" ] && export PATH="$NODEBIN:$PATH" || { echo "Needs Node >= 20.19 (found $ver)"; exit 1; }
fi
[ -d node_modules ] || npm install
[ -f dist/index.html ] || npx vite build
[ "$1" = "dev" ] && exec npm run dev
echo "Opening http://localhost:4317 …"
( sleep 3 && open "http://localhost:4317" >/dev/null 2>&1 ) &
exec npx tsx server/index.ts
