#!/usr/bin/env sh
# Runs every verification step (§11, 7 -> 1). Exits non-zero on any failure.
# The real logic lives in scripts/verify.mjs so it also runs on Windows (pnpm verify).
set -e
cd "$(dirname "$0")/.."
exec node scripts/verify.mjs "$@"
