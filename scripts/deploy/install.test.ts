import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

/**
 * scripts/deploy/install.sh, run with bash against a server folder made up
 * in a temporary directory, with pm2 and curl stubbed: pm2 logs its calls and
 * exits with the codes queued for it, curl answers with the HTTP codes queued
 * for it (200 once the queue is empty).
 */

const SCRIPT = path.join(__dirname, "install.sh");

let root: string;
let home: string;
let app: string;
let bin: string;
let pkg: string;

/** Every file under `dir`, as "relative/path: contents", sorted. */
function snapshot(dir: string): string[] {
    const files: string[] = [];
    const walk = (current: string) => {
        for (const name of readdirSync(current)) {
            const full = path.join(current, name);
            if (statSync(full).isDirectory()) {
                walk(full);
            } else {
                files.push(`${path.relative(dir, full)}: ${readFileSync(full, "utf8")}`);
            }
        }
    };
    walk(dir);
    return files.sort();
}

/** The names the last deploy recorded as its build, sorted. */
function manifest(): string[] {
    return readFileSync(path.join(app, ".deploy-manifest"), "utf8").trim().split("\n").sort();
}

/** The app folder's files, leaving out the manifest. */
function appFiles(): string[] {
    return snapshot(app).filter((line) => !line.startsWith(".deploy-manifest: "));
}

const PACKAGE_NAMES = [".next", "next.config.mjs", "node_modules", "package-lock.json", "package.json", "public"];

function writeFiles(dir: string, files: Record<string, string>): void {
    for (const [name, contents] of Object.entries(files)) {
        const file = path.join(dir, name);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, contents);
    }
}

function stub(name: string, body: string): void {
    const file = path.join(bin, name);
    writeFileSync(file, `#!/bin/sh\n${body}\n`);
    chmodSync(file, 0o755);
}

/** Queue `values` for a stub, one per call. */
function queue(name: string, values: (string | number)[]): void {
    writeFileSync(path.join(root, `${name}.queue`), values.map(String).join("\n") + (values.length ? "\n" : ""));
}

/** The package the deploy would ship, as a .tar.gz of `files`. */
function makePackage(files: Record<string, string>): void {
    const dir = path.join(root, "package");
    writeFiles(dir, files);
    const tar = spawnSync("tar", ["-czf", pkg, "-C", dir, "."]);
    expect(tar.status).toBe(0);
}

function run(env: Record<string, string> = {}, cwd?: string) {
    const result = spawnSync("bash", [SCRIPT], {
        cwd,
        encoding: "utf8",
        env: {
            ...process.env,
            HOME: home,
            PATH: `${bin}:${process.env.PATH}`,
            DEPLOY_PACKAGE: pkg,
            HEALTH_URL: "http://127.0.0.1:3000/auth/signin",
            HEALTH_TRIES: "3",
            HEALTH_INTERVAL_SECONDS: "0",
            ...env,
        },
    });
    const pm2Calls = existsSync(path.join(root, "pm2.log"))
        ? readFileSync(path.join(root, "pm2.log"), "utf8").trim().split("\n")
        : [];
    return { ...result, pm2Calls };
}

const OLD_BUILD = {
    ".next/BUILD_ID": "old",
    ".next/server/chunks/old.js": "a chunk only the old build has",
    "node_modules/gone/index.js": "a package the new build dropped",
    "node_modules/kept/index.js": "old",
    "public/icon.svg": "old",
    "package.json": "old",
    "package-lock.json": "old",
    "next.config.mjs": "old",
};
const NOT_THE_BUILD = {
    ".env.production": "AUTH_SECRET=kept",
    "hymns.json": "an old file the package does not hold",
};
const NEW_BUILD = {
    ".next/BUILD_ID": "new",
    ".next/server/chunks/new.js": "new",
    "node_modules/kept/index.js": "new",
    "public/icon.svg": "new",
    "package.json": "new",
    "package-lock.json": "new",
    "next.config.mjs": "new",
};

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "install-sh-"));
    home = path.join(root, "home");
    app = path.join(home, "service-integrator");
    bin = path.join(root, "bin");
    pkg = path.join(root, "deploy.tar.gz");
    mkdirSync(bin, { recursive: true });
    writeFiles(app, { ...OLD_BUILD, ...NOT_THE_BUILD });
    queue("pm2", []);
    queue("curl", []);
    // pm2: `jlist` prints $PM2_JLIST (none: "[]"); anything else is logged and
    // exits with the next queued code (none: 0).
    stub(
        "pm2",
        `if [ "$1" = jlist ]; then printf '%s' "\${PM2_JLIST:-[]}"; exit 0; fi
echo "$*" >> "${root}/pm2.log"
code="$(head -n 1 "${root}/pm2.queue")"
tail -n +2 "${root}/pm2.queue" > "${root}/pm2.queue.next"; mv "${root}/pm2.queue.next" "${root}/pm2.queue"
exit "\${code:-0}"`
    );
    // curl: prints the next queued HTTP code (none: 200), as -w '%{http_code}' would.
    stub(
        "curl",
        `code="$(head -n 1 "${root}/curl.queue")"
tail -n +2 "${root}/curl.queue" > "${root}/curl.queue.next"; mv "${root}/curl.queue.next" "${root}/curl.queue"
printf '%s' "\${code:-200}"`
    );
    makePackage(NEW_BUILD);
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe("install.sh", () => {
    test("replaces the build whole, keeps the rest of the folder, and leaves nothing behind", () => {
        const result = run();

        expect(result.status, result.stderr).toBe(0);
        expect(appFiles()).toEqual(
            snapshot(path.join(root, "package"))
                .concat([".env.production: AUTH_SECRET=kept", "hymns.json: an old file the package does not hold"])
                .sort()
        );
        expect(manifest()).toEqual(PACKAGE_NAMES);
        expect(result.pm2Calls).toEqual(["restart service-integrator"]);
        expect(readdirSync(home)).toEqual(["service-integrator"]);
        expect(existsSync(pkg)).toBe(false);
        expect(result.stdout).toContain("Deployed: http://127.0.0.1:3000/auth/signin answers 200.");
    });

    test("before deploys recorded a manifest, clears every name a package has held, such as next.config.ts", () => {
        writeFiles(app, { "next.config.ts": "the config before it was plain JavaScript" });

        const result = run();

        expect(result.status, result.stderr).toBe(0);
        expect(existsSync(path.join(app, "next.config.ts"))).toBe(false);
        expect(existsSync(path.join(app, "hymns.json"))).toBe(true);
        expect(manifest()).toEqual(PACKAGE_NAMES);
    });

    test("clears what the recorded build held and the new package does not, and keeps the rest", () => {
        writeFiles(app, {
            ".deploy-manifest": [...PACKAGE_NAMES, "dropped-later"].join("\n") + "\n",
            "dropped-later/file.js": "a top-level entry a later package dropped",
            "next.config.ts": "not in the recorded build, so not the build's to clear",
        });

        const result = run();

        expect(result.status, result.stderr).toBe(0);
        expect(existsSync(path.join(app, "dropped-later"))).toBe(false);
        expect(existsSync(path.join(app, "next.config.ts"))).toBe(true);
        expect(manifest()).toEqual(PACKAGE_NAMES);
    });

    test("puts back what only the recorded build held, and its manifest, when it rolls back", () => {
        writeFiles(app, {
            ".deploy-manifest": [...PACKAGE_NAMES, "dropped-later"].join("\n") + "\n",
            "dropped-later/file.js": "a top-level entry a later package dropped",
        });
        const before = snapshot(app);
        queue("curl", ["000", "000", "000"]);

        const result = run();

        expect(result.status).toBe(1);
        expect(snapshot(app)).toEqual(before);
    });

    test("never takes a path or an env file in the manifest for the build", () => {
        writeFiles(home, { "outside.txt": "outside the app folder" });
        writeFiles(app, {
            ".deploy-manifest": ["../outside.txt", ".env.production", "hymns.json"].join("\n") + "\n",
        });

        const result = run();

        expect(result.status, result.stderr).toBe(0);
        expect(existsSync(path.join(home, "outside.txt"))).toBe(true);
        expect(readFileSync(path.join(app, ".env.production"), "utf8")).toBe("AUTH_SECRET=kept");
        expect(existsSync(path.join(app, "hymns.json"))).toBe(false);
        expect(readdirSync(home).sort()).toEqual(["outside.txt", "service-integrator"]);
    });

    test("never expands a pattern in the manifest, even run from the app folder", () => {
        writeFiles(app, { ".deploy-manifest": "*\n" });

        const result = run({}, app);

        expect(result.status, result.stderr).toBe(0);
        expect(existsSync(path.join(app, "hymns.json"))).toBe(true);
    });

    test("waits for the app to answer after the restart", () => {
        queue("curl", ["000", "000"]);
        const result = run();
        expect(result.status, result.stderr).toBe(0);
        expect(readFileSync(path.join(app, ".next/BUILD_ID"), "utf8")).toBe("new");
    });

    test("starts the app when PM2 does not know it yet", () => {
        queue("pm2", [1, 0]);
        const result = run();
        expect(result.status, result.stderr).toBe(0);
        expect(result.pm2Calls).toEqual(["restart service-integrator", "start npm --name service-integrator -- start"]);
    });

    test("leaves the running build alone when the package does not unpack", () => {
        writeFileSync(pkg, "not a tarball");
        const before = snapshot(app);

        const result = run();

        expect(result.status).not.toBe(0);
        expect(snapshot(app)).toEqual(before);
        expect(result.pm2Calls).toEqual([]);
    });

    test("leaves the running build alone when PM2 runs the app on a Node without node:sqlite", () => {
        const before = snapshot(app);
        const result = run({
            PM2_JLIST: JSON.stringify([{ name: "service-integrator", pm2_env: { node_version: "20.11.1" } }]),
        });
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("PM2 runs service-integrator on Node 20.11.1");
        expect(snapshot(app)).toEqual(before);
        expect(result.pm2Calls).toEqual([]);
    });

    test("puts the previous build back and fails when the new one does not answer", () => {
        const before = snapshot(app);
        queue("curl", ["000", "502", "000"]);

        const result = run();

        expect(result.status).toBe(1);
        expect(result.stderr).toContain("The new build did not answer 200 at http://127.0.0.1:3000/auth/signin.");
        expect(result.stderr).toContain("The previous build is running again.");
        expect(snapshot(app)).toEqual(before);
        expect(result.pm2Calls).toEqual(["restart service-integrator", "restart service-integrator"]);
        expect(readdirSync(home)).toEqual(["service-integrator"]);
    });

    test("puts the previous build back and fails when the app does not restart", () => {
        const before = snapshot(app);
        queue("pm2", [1, 1, 0]);

        const result = run();

        expect(result.status).toBe(1);
        expect(result.stderr).toContain("The app did not restart.");
        expect(result.stderr).toContain("The previous build is running again.");
        expect(snapshot(app)).toEqual(before);
    });

    test("says so when the previous build does not answer either", () => {
        queue("curl", ["000", "000", "000", "000", "000", "000"]);
        const result = run();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("The previous build did not answer at http://127.0.0.1:3000/auth/signin either");
    });

    test("removes what only the new build had when it puts the previous one back", () => {
        rmSync(path.join(app, "public"), { recursive: true });
        const before = snapshot(app);
        queue("curl", ["000", "000", "000"]);

        const result = run();

        expect(result.status).toBe(1);
        expect(snapshot(app)).toEqual(before);
        expect(existsSync(path.join(app, "public"))).toBe(false);
    });
});
