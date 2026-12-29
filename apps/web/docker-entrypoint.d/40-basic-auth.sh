#!/bin/sh
# Writes the HTTP basic auth credentials file nginx requires for the whole site (web and /api).
# Runs from the nginx image entrypoint before nginx starts; a missing variable aborts the start,
# so the app is never served without a password.
set -eu

: "${BASIC_AUTH_USER:?BASIC_AUTH_USER is required}"
: "${BASIC_AUTH_PASSWORD:?BASIC_AUTH_PASSWORD is required}"

hash=$(printf '%s' "$BASIC_AUTH_PASSWORD" | openssl passwd -apr1 -stdin)
printf '%s:%s\n' "$BASIC_AUTH_USER" "$hash" > /tmp/htpasswd
