#!/bin/sh
# Applies pending Prisma migrations, then runs the container command (the API by default).
set -eu

prisma migrate deploy

exec "$@"
