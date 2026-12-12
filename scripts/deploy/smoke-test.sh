#!/usr/bin/env bash
# Start the deploy package as the server will, before it is shipped, and fail
# if it does not come up on its own.
#
#     bash scripts/deploy/smoke-test.sh deploy.tar.gz
#
# The package is unpacked into a fresh folder (so this tests exactly what is
# shipped, and nothing the run writes ends up in it) and started with
# `npm start`, as PM2 starts it, against a throwaway database. It passes when
# the sign-in page, which the app server renders itself, answers 200. It fails
# when the server exits or does not answer in time, and when it installs
# anything as it starts (Next does that for a package it needs that the
# package left out, such as TypeScript for a next.config.ts): the server has
# production dependencies only, and should never need the network to start.
# The background jobs first run a minute after boot, so they never start here.
set -euo pipefail

PACKAGE="${1:?usage: smoke-test.sh <package.tar.gz>}"
PORT="${SMOKE_PORT:-3999}"
TIMEOUT_SECONDS="${SMOKE_TIMEOUT_SECONDS:-90}"
URL="http://127.0.0.1:$PORT/auth/signin"

WORK="$(mktemp -d)"
SERVER_PID=""
cleanup() {
    if [ -n "$SERVER_PID" ]; then
        # The server runs in its own process group (set -m below): end npm and
        # the next process it started together.
        kill -TERM -- "-$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" 2>/dev/null || true
    fi
    rm -rf "$WORK"
}
trap cleanup EXIT

fail() {
    echo "Smoke test failed: $1" >&2
    echo "--- server log" >&2
    cat "$WORK/server.log" >&2 || true
    exit 1
}

mkdir -p "$WORK/app" "$WORK/data"
tar -xzf "$PACKAGE" -C "$WORK/app"
manifest_before="$(cd "$WORK/app" && cat package.json package-lock.json | cksum)"

set -m
(
    cd "$WORK/app"
    export NODE_ENV=production
    export PORT
    export DATABASE_PATH="$WORK/data/smoke.sqlite"
    export DATABASE_BACKUP_DIR="$WORK/data/backups"
    export AUTH_SECRET="smoke-test-secret-not-used-anywhere-else"
    export AUTH_URL="http://127.0.0.1:$PORT"
    exec npm start
) > "$WORK/server.log" 2>&1 &
SERVER_PID=$!
set +m

answered=""
for _ in $(seq 1 "$TIMEOUT_SECONDS"); do
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        fail "the server exited before it answered."
    fi
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$URL" || true)"
    if [ "$code" = "200" ]; then
        answered="yes"
        break
    fi
    sleep 1
done
[ -n "$answered" ] || fail "$URL did not answer 200 within ${TIMEOUT_SECONDS}s."

if grep -Eqi "installing|not found while loading" "$WORK/server.log"; then
    fail "the server installed packages as it started: the deploy package lacks something it needs to start."
fi
manifest_after="$(cd "$WORK/app" && cat package.json package-lock.json | cksum)"
[ "$manifest_before" = "$manifest_after" ] || fail "the server changed package.json or package-lock.json as it started."

echo "Smoke test passed: the package started on its own and $URL answered 200."
