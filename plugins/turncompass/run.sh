#!/bin/sh
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
entry=server.mjs
if [ "${1:-}" = "--hook" ]; then entry=hooks/dispatch.mjs; shift; fi
for node in "/Applications/ChatGPT.app/Contents/Resources/node" "$HOME/Applications/ChatGPT.app/Contents/Resources/node" /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -x "$node" ]; then exec "$node" "$here/$entry" "$@"; fi
done
echo "TurnCompass needs ChatGPT Desktop or Node.js 22+" >&2
exit 1
