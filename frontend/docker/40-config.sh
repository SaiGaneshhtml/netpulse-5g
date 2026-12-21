#!/bin/sh
# Runs when the container starts. Writes config.js so the app knows where the API is.
# API_URL stays empty here because nginx passes /api to the backend on the same address.
set -eu
printf 'window.__NETPULSE__ = { apiUrl: "%s" };\n' "${API_URL:-}" > /usr/share/nginx/html/config.js
