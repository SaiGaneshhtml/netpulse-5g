#!/bin/sh
# Runs when the container starts. Writes config.js so the app knows where the API is.
# API_URL stays empty here because nginx passes /api to the backend on the same address.
set -eu
# LIVE_SITE_NAME is set only when real Open5GS data is connected. Quotes, backslashes and < are removed so the file stays valid.
LIVE_SITE=$(printf '%s' "${LIVE_SITE_NAME:-}" | tr -d '"\\<\n')
printf 'window.__NETPULSE__ = { apiUrl: "%s", liveSite: "%s" };\n' "${API_URL:-}" "$LIVE_SITE" > /usr/share/nginx/html/config.js
