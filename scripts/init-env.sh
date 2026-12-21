#!/usr/bin/env bash
# Creates .env for docker compose. You choose the admin password; the token secret is made for you.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo ".env already exists. Delete it first if you want to start again."
  exit 0
fi

while true; do
  read -rsp "Choose an admin password (12 or more characters, no spaces, quotes, # or \$): " password; echo
  if [ "${#password}" -lt 12 ]; then echo "Too short. Use at least 12 characters."; continue; fi
  if [[ "$password" =~ [[:space:]\"\'\#\$\\\`] ]]; then echo "Please avoid spaces, quotes, # and \$."; continue; fi
  read -rsp "Type it again: " again; echo
  [ "$password" = "$again" ] && break
  echo "They did not match. Try again."
done

secret="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
umask 077
{
  echo "ADMIN_PASSWORD=$password"
  echo "JWT_SECRET=$secret"
  echo "ADMIN_USERNAME=admin"
  echo "WEB_PORT=8080"
  echo "AUTO_FAULTS=true"
} > .env
echo "Saved .env. Next: docker compose up --build"
