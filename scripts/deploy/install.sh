#!/usr/bin/env bash
# Install the deploy package on the server and restart the app on it. The
# deploy workflow copies the package and this script to the server's /tmp,
# then runs it over ssh.
#
# 1. Check the server's Node can run the app (node:sqlite), before touching
#    anything.
# 2. Unpack the package beside the app, so a broken one leaves the running
#    build alone.
# 3. Swap in each entry the package holds (.next, node_modules, public,
#    package.json, package-lock.json, next.config.mjs) by renaming: the old one
#    aside into service-integrator-previous, the new one in. Renames are
#    instant, so the running app is never left without its files, and the
#    build is replaced whole, so nothing an earlier build left behind piles up.
#    What the build in place held and the new package does not (a file a later
#    package dropped, such as next.config.ts) goes aside with it: each deploy
#    records the names it installed in .deploy-manifest, and before the first
#    one did, the build in place is taken to hold every name a package has
#    held. The rest of the folder (.env.production) stays.
# 4. Restart the app and wait for its sign-in page to answer 200. Then the
#    previous build is deleted. If the app does not restart or does not
#    answer, the previous build is put back and restarted, and the deploy
#    fails, so the site stays up on the build it had. (A migration the new
#    build ran stays applied: migrations only add, so the previous build
#    normally runs on it, but check the server after a rollback.)
#
# The paths and the health check can be overridden for tests
# (scripts/deploy/install.test.ts).
set -e

PACKAGE="${DEPLOY_PACKAGE:-/tmp/deploy.tar.gz}"
APP_DIR="${APP_DIR:-$HOME/service-integrator}"
STAGING="$APP_DIR-staging"
PREVIOUS="$APP_DIR-previous"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/auth/signin}"
HEALTH_TRIES="${HEALTH_TRIES:-45}"
HEALTH_INTERVAL_SECONDS="${HEALTH_INTERVAL_SECONDS:-2}"
MANIFEST_NAME=".deploy-manifest"
# Every name a deploy package held before deploys recorded a manifest.
UNRECORDED_BUILD=".next node_modules public package.json package-lock.json next.config.ts next.config.mjs"

# nvm guards ~/.bashrc with an interactive-shell check, so nvm is
# never initialised in non-interactive SSH sessions even with bash -l.
# Source it explicitly here so pm2 is on PATH regardless.
export NVM_DIR="${HOME}/.nvm"
[ -s "${NVM_DIR}/nvm.sh" ] && \. "${NVM_DIR}/nvm.sh"

# The catalog database needs node:sqlite (Node 22.13+). Check
# before extracting, so a server still on an older Node keeps
# running the current build instead of a broken one.
if ! node -e "require('node:sqlite')" 2>/dev/null; then
    echo "Node $(node --version) on the server has no node:sqlite." >&2
    echo "Install Node 22 with nvm, make it the default, then run 'pm2 update'." >&2
    exit 1
fi
# pm2 restart keeps the Node that PM2 started the app with, so
# the default above is not enough: check the app's own Node too
# (skipped when PM2 does not know the app yet).
PM2_NODE="$(pm2 jlist 2>/dev/null </dev/null | node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
        try {
            const app = JSON.parse(s).find((p) => p.name === "service-integrator");
            process.stdout.write(String(app?.pm2_env?.node_version ?? ""));
        } catch {}
    });' 2>/dev/null || true)"
if [ -n "$PM2_NODE" ] && [ "${PM2_NODE%%.*}" -lt 22 ] 2>/dev/null; then
    echo "PM2 runs service-integrator on Node $PM2_NODE, which has no node:sqlite." >&2
    echo "Run 'pm2 update' so PM2 and the app move to the default Node." >&2
    exit 1
fi

# The names the build in place holds, as the last deploy recorded them.
if [ -f "$APP_DIR/$MANIFEST_NAME" ]; then
    BUILD_IN_PLACE="$(cat "$APP_DIR/$MANIFEST_NAME")"
else
    BUILD_IN_PLACE="$UNRECORDED_BUILD"
fi

rm -rf "$STAGING" "$PREVIOUS"
mkdir -p "$STAGING" "$PREVIOUS" "$APP_DIR"
tar -xzf "$PACKAGE" -C "$STAGING"
rm -f "$PACKAGE"

INSTALLED=""
for entry in "$STAGING"/* "$STAGING"/.[!.]*; do
    [ -e "$entry" ] || continue
    name="${entry##*/}"
    if [ -e "$APP_DIR/$name" ]; then
        mv "$APP_DIR/$name" "$PREVIOUS/"
    fi
    mv "$entry" "$APP_DIR/$name"
    INSTALLED="$INSTALLED $name"
done
rmdir "$STAGING"
# The names are split on whitespace but never expanded as patterns, and a
# path, the manifest itself and an env file are never taken for the build.
set -f
for name in $BUILD_IN_PLACE; do
    case "$name" in
        */* | . | .. | "$MANIFEST_NAME" | .env*) continue ;;
    esac
    case " $INSTALLED " in
        *" $name "*) continue ;;
    esac
    if [ -e "$APP_DIR/$name" ]; then
        mv "$APP_DIR/$name" "$PREVIOUS/"
    fi
done
if [ -e "$APP_DIR/$MANIFEST_NAME" ]; then
    mv "$APP_DIR/$MANIFEST_NAME" "$PREVIOUS/"
fi
printf '%s\n' $INSTALLED > "$APP_DIR/$MANIFEST_NAME"
set +f
INSTALLED="$INSTALLED $MANIFEST_NAME"

cd "$APP_DIR"

restart() {
    pm2 restart service-integrator </dev/null || pm2 start npm --name service-integrator -- start </dev/null
}

# Whether the app's sign-in page answers 200 within the tries.
answers() {
    for _ in $(seq 1 "$HEALTH_TRIES"); do
        code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL" </dev/null || true)"
        if [ "$code" = "200" ]; then
            return 0
        fi
        sleep "$HEALTH_INTERVAL_SECONDS"
    done
    return 1
}

roll_back() {
    echo "$1 Putting the previous build back." >&2
    for name in $INSTALLED; do
        rm -rf "${APP_DIR:?}/$name"
    done
    for entry in "$PREVIOUS"/* "$PREVIOUS"/.[!.]*; do
        [ -e "$entry" ] || continue
        mv "$entry" "$APP_DIR/${entry##*/}"
    done
    rmdir "$PREVIOUS"
    if restart && answers; then
        echo "The previous build is running again." >&2
    else
        echo "The previous build did not answer at $HEALTH_URL either: check the server (pm2 logs service-integrator)." >&2
    fi
    exit 1
}

restart || roll_back "The app did not restart."
answers || roll_back "The new build did not answer 200 at $HEALTH_URL."
rm -rf "$PREVIOUS"
echo "Deployed: $HEALTH_URL answers 200."
