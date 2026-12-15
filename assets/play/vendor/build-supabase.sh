#!/bin/sh
# Rebuilds supabase.min.js: @supabase/supabase-js v2 (Auth, Postgres REST, Realtime, Functions) as one
# self-hosted ES module that exports `createClient`, minified with esbuild. The page CSP allows only
# same-origin scripts, so the client is served from this folder; neonrift/online.js imports it lazily
# and only when online play is configured (online.json + the CSP connect-src). MIT (SUPABASE-LICENSE.txt).
# Needs Node 18+ and the npm registry.
#
#   ./build-supabase.sh            # from this folder
set -eu
VERSION=2.120.0
ESBUILD=0.28.2
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
npm init -y >/dev/null
npm install --no-audit --no-fund "@supabase/supabase-js@$VERSION" "esbuild@$ESBUILD" >/dev/null
echo "export { createClient } from '@supabase/supabase-js';" > entry.js
# --legal-comments=eof keeps the licence banners; the Realtime worker (blob: URL) is never enabled by online.js
npx esbuild entry.js --bundle --format=esm --minify --target=es2020 --platform=browser --legal-comments=eof --outfile="$here/supabase.min.js"
cp node_modules/@supabase/supabase-js/LICENSE "$here/SUPABASE-LICENSE.txt"
bytes=$(wc -c < "$here/supabase.min.js" | tr -d ' ')
sha=$(sha256sum "$here/supabase.min.js" | cut -d' ' -f1)
cat > "$here/SUPABASE-SOURCE.json" <<JSON
{
  "note": "supabase.min.js is @supabase/supabase-js $VERSION (npm) bundled with its dependencies into one ES module exporting createClient, minified with esbuild $ESBUILD. Rebuild with build-supabase.sh rather than editing by hand.",
  "supabase-js": "$VERSION",
  "esbuild": "$ESBUILD",
  "file": { "name": "supabase.min.js", "bytes": $bytes, "sha256": "$sha" }
}
JSON
echo "supabase.min.js: $bytes bytes, sha256 $sha"
