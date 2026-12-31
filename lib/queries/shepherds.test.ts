import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { shepherdsSendsOf } from "@/lib/db/shepherdsSends";
import { openTestDb, seedSetting } from "@/lib/db/testing";
import { recentWrites } from "@/lib/db/writeLog";
import {
    PCO_BASE,
    itemResource,
    json,
    listPage,
    planResource,
    serviceTypeResource,
    songResource,
    stubPcoCredentials,
} from "@/lib/pco/testing";
import { SHEPHERDS_BASE, SHEPHERDS_KEY, fakeShepherds, refusal, type FakeShepherds } from "@/lib/shepherdsTesting";

const { getDb } = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@/lib/db", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/db")>()),
    getDb,
}));

import { readPlanShepherds } from "./planShepherds";
import {
    MUSIC_SEND_IN_PROGRESS_MESSAGE,
    NO_SONGS_MESSAGE,
    readShepherdsChoices,
    sendPlanMusic,
    type SendMusicResult,
} from "./shepherds";

const MORNING = "1405391";
const PLAN = "81234567";
const AM = "service:am:2026-10-04";
const PM = "service:pm:2026-10-04";
const NEXT = "service:am:2026-10-11";
const MUSIC = "fld_music";

const TEXT = [
    '"Amazing Grace" Words and Music by John Newton.',
    "Public Domain.",
    "Used by permission. CCLI Streaming License 1564484.",
].join("\n");
const CHANGED = TEXT.replace("Amazing Grace", "Be Thou My Vision");

let db: DatabaseSync;
let fake: FakeShepherds;
/** The plan as Planning Center has it: its date and its one song's title, or none. */
let plan: { sortDate: string; song: string | null };

beforeEach(() => {
    db = openTestDb();
    getDb.mockReturnValue(db);
    stubPcoCredentials();
    vi.stubEnv("SHEPHERDS_MESSAGE_KEY", SHEPHERDS_KEY);
    vi.stubEnv("SHEPHERDS_MESSAGE_URL", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    seedSetting(db, "shepherdsField", { id: MUSIC, name: "Music" });
    pair({ id: "am", name: "Sunday Morning" });
    plan = { sortDate: "2026-10-04T08:00:00Z", song: "Amazing Grace" };
    fake = fakeShepherds();
    fake.streams = [
        { id: AM, name: "Sunday Morning", service: "am", date: "2026-10-04" },
        { id: PM, name: "Sunday Evening", service: "pm", date: "2026-10-04" },
        { id: NEXT, name: "Sunday Morning", service: "am", date: "2026-10-11" },
    ];
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: string, init?: RequestInit) => {
            const url = new URL(input);
            if (url.origin === SHEPHERDS_BASE) {
                return fake.handle(url, init);
            }
            const path = input.slice(PCO_BASE.length);
            if (path === `/service_types/${MORNING}`) {
                return json({ data: serviceTypeResource({ name: "Sunday Morning" }, MORNING) });
            }
            if (path === `/service_types/${MORNING}/plans/${PLAN}`) {
                return json({ data: planResource({ id: PLAN }, { sort_date: plan.sortDate }) });
            }
            if (path.startsWith(`/service_types/${MORNING}/plans/${PLAN}/items`)) {
                return json(
                    plan.song === null
                        ? listPage([])
                        : listPage(
                              [
                                  itemResource("1", { title: plan.song, sequence: 1 }, {
                                      song: { data: { type: "Song", id: "1001" } },
                                  }),
                              ],
                              {
                                  included: [
                                      songResource("1001", {
                                          title: plan.song,
                                          author: "John Newton",
                                          copyright: "Public Domain",
                                          admin: null,
                                      }),
                                  ],
                              }
                          )
                );
            }
            throw new Error(`Unexpected fetch: ${input}`);
        })
    );
});

afterEach(() => {
    db.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

/** Pair the plan's service type with these. */
function pair(...services: { id: string; name: string }[]) {
    db.prepare("DELETE FROM settings WHERE key = 'shepherdsServices'").run();
    seedSetting(db, "shepherdsServices", { [MORNING]: services });
}
const send = (choice?: Parameters<typeof sendPlanMusic>[2]) => sendPlanMusic(MORNING, PLAN, choice);
const sends = () => shepherdsSendsOf(db, PLAN);
const writes = () => fake.calls.filter((call) => call.startsWith("PATCH"));
const stream = (id: string) => {
    const found = fake.streams.find((one) => one.id === id);
    if (found === undefined) {
        throw new Error(`No stream ${id}`);
    }
    return found;
};
const typeByHand = (id: string, text: string) => {
    stream(id).fields = { ...stream(id).fields, [MUSIC]: text };
};
type Conflict = Extract<SendMusicResult, { kind: "conflict" }>;

describe("a first send", () => {
    test("puts the Copy All text on the plan's own service and date, and says where", async () => {
        expect(await send()).toEqual({
            ok: true,
            message: "Sent to Sunday Morning, October 4.",
            notes: [],
        });
        expect(fake.text(AM, MUSIC)).toBe(TEXT);
        expect(fake.text(PM, MUSIC)).toBeNull();
        expect(fake.text(NEXT, MUSIC)).toBeNull();
        expect(sends()).toMatchObject([{ streamId: AM, streamDate: "2026-10-04", text: TEXT }]);
    });

    test("writes the one field and names nothing else", async () => {
        stream(AM).fields = { title: "Typed there" };
        await send();
        expect(stream(AM).fields).toEqual({ title: "Typed there", [MUSIC]: TEXT });
    });

    test("is logged without its text", async () => {
        await send();
        const [write] = recentWrites(db);
        expect(write).toMatchObject({
            kind: "shepherds",
            target: `plan ${PLAN}`,
            ok: true,
            payload: { stream: AM, name: "Sunday Morning", field: "Music" },
        });
        expect(JSON.stringify(write)).not.toContain("Amazing Grace");
    });

    test("takes the day from the date as written, however late in the evening it is", async () => {
        plan.sortDate = "2026-10-04T23:30:00Z";
        expect((await send()).ok).toBe(true);
        expect(fake.text(AM, MUSIC)).toBe(TEXT);
    });

    test("goes to both services of a plan used twice in its day", async () => {
        pair({ id: "am", name: "Sunday Morning" }, { id: "pm", name: "Sunday Evening" });
        expect(await send()).toMatchObject({
            message: "Sent to Sunday Morning, October 4 and Sunday Evening, October 4.",
        });
        expect([fake.text(AM, MUSIC), fake.text(PM, MUSIC)]).toEqual([TEXT, TEXT]);
    });

    test("says when YouTube will not show it", async () => {
        stream(AM).notShown = [{ field: MUSIC, reason: "own_words" }];
        const result = await send();
        expect(result.ok && result.notes[0]).toContain("written by hand");
    });
});

describe("another send", () => {
    test("of the same songs changes nothing there", async () => {
        const first = new Date("2026-10-01T12:00:00.000Z");
        await sendPlanMusic(MORNING, PLAN, {}, first);
        const log = recentWrites(db).length;
        expect(await send()).toMatchObject({
            ok: true,
            message: "Already there: Sunday Morning, October 4.",
        });
        expect(recentWrites(db)).toHaveLength(log);
        expect(sends()[0].sentAt).toBe(first.toISOString());
    });

    test("of changed songs replaces what this plan sent, with nothing to confirm", async () => {
        await send();
        plan.song = "Be Thou My Vision";
        expect((await send()).ok).toBe(true);
        expect(fake.text(AM, MUSIC)).toBe(CHANGED);
    });
});

describe("text somebody else put there", () => {
    test("is never written over: both are shown, and nothing goes anywhere", async () => {
        pair({ id: "am", name: "Sunday Morning" }, { id: "pm", name: "Sunday Evening" });
        await send();
        typeByHand(PM, "Typed by hand");
        plan.song = "Be Thou My Vision";
        const before = writes().length;
        const result = (await send()) as Conflict;
        expect(result).toMatchObject({ ok: false, kind: "conflict", field: "Music", text: CHANGED });
        expect(result.conflicts).toMatchObject([
            { streamId: PM, label: "Sunday Evening, October 4", theirs: "Typed by hand" },
        ]);
        // The morning's was ours to replace, and waits too.
        expect(writes()).toHaveLength(before);
        expect(fake.text(AM, MUSIC)).toBe(TEXT);
    });

    test("is asked about on a first send as well", async () => {
        typeByHand(AM, "Pasted last week");
        expect(await send()).toMatchObject({ kind: "conflict" });
        expect(fake.text(AM, MUSIC)).toBe("Pasted last week");
    });

    test("is replaced on the person's word, and only the text they were shown", async () => {
        typeByHand(AM, "First");
        const { conflicts } = (await send()) as Conflict;
        const replace = { [AM]: conflicts[0].version };
        typeByHand(AM, "Second");
        expect(await send({ replace })).toMatchObject({
            kind: "conflict",
            conflicts: [{ theirs: "Second" }],
        });
        const again = (await send()) as Conflict;
        expect(await send({ replace: { [AM]: again.conflicts[0].version } })).toMatchObject({
            ok: true,
        });
        expect(fake.text(AM, MUSIC)).toBe(TEXT);
    });

    test("cleared there is a change like another", async () => {
        await send();
        stream(AM).fields = {};
        plan.song = "Be Thou My Vision";
        expect(await send()).toMatchObject({
            kind: "conflict",
            conflicts: [{ theirs: "", version: null }],
        });
        expect((await send({ replace: { [AM]: null } })).ok).toBe(true);
    });

    test("typed between the check and the write still stops it", async () => {
        fake.beforeWrite = () => {
            fake.beforeWrite = undefined;
            typeByHand(AM, "Just now");
        };
        expect(await send()).toMatchObject({
            kind: "conflict",
            conflicts: [{ theirs: "Just now" }],
        });
        expect(fake.text(AM, MUSIC)).toBe("Just now");
        expect(recentWrites(db)[0]).toMatchObject({ ok: false, result: { code: "details_changed" } });
        expect(sends()).toEqual([]);
    });

    test("that already says the same is taken as sent", async () => {
        typeByHand(AM, TEXT);
        expect(await send()).toMatchObject({ ok: true });
        expect(sends()).toHaveLength(1);
    });
});

describe("a plan whose date changed", () => {
    beforeEach(async () => {
        await send();
        plan.sortDate = "2026-10-11T08:00:00Z";
    });

    test("goes to the new date and is cleared from the old one", async () => {
        expect(await send()).toMatchObject({
            message: "Sent to Sunday Morning, October 11. Cleared from Sunday Morning, October 4.",
        });
        expect([fake.text(AM, MUSIC), fake.text(NEXT, MUSIC)]).toEqual([null, TEXT]);
        expect(sends().map(({ streamId }) => streamId)).toEqual([NEXT]);
    });

    test("leaves the old one where somebody has changed it since", async () => {
        typeByHand(AM, "Another plan's songs");
        expect(await send()).toMatchObject({
            message:
                "Sent to Sunday Morning, October 11. Left as it is on Sunday Morning, October 4, where somebody has changed it.",
        });
        expect(fake.text(AM, MUSIC)).toBe("Another plan's songs");
        expect(sends()).toHaveLength(1);
    });

    test("has nothing to clear where the old one is over", async () => {
        fake.streams = fake.streams.filter(({ id }) => id !== AM);
        expect(await send()).toMatchObject({ message: "Sent to Sunday Morning, October 11.", notes: [] });
        expect(sends()).toHaveLength(1);
    });

    test("tries again next time where it could not be cleared", async () => {
        const usual = fake.handle;
        fake.handle = async (url, init) =>
            url.pathname.includes("2026-10-04") ? refusal(500, "api_error") : usual(url, init);
        const result = await send();
        expect(result.ok && result.notes[0]).toContain("The next send tries again");
        expect(sends()).toHaveLength(2);
        fake.handle = usual;
        await send();
        expect(fake.text(AM, MUSIC)).toBeNull();
        expect(sends()).toHaveLength(1);
    });
});

describe("a day without the plan's own service", () => {
    beforeEach(() => {
        plan.sortDate = "2026-12-24T18:00:00Z";
        fake.streams.push({ id: "oneoff:eve", kind: "event", name: "Christmas Eve", date: "2026-12-24" });
    });

    test("offers the event there is, and sends to it once chosen", async () => {
        expect(await send()).toMatchObject({
            kind: "events",
            message: "Shepherd's Message has no Sunday Morning, December 24, but it has an event that day.",
            events: [{ id: "oneoff:eve", name: "Christmas Eve" }],
        });
        expect(writes()).toEqual([]);
        expect(await send({ events: ["oneoff:eve"] })).toMatchObject({
            message: "Sent to Christmas Eve, December 24.",
        });
        // And goes there again by itself.
        plan.song = "Be Thou My Vision";
        expect((await send()).ok).toBe(true);
        expect(fake.text("oneoff:eve", MUSIC)).toBe(CHANGED);
    });

    test("offers it too where the service is skipped", async () => {
        fake.streams.push({
            id: "service:am:2026-12-24",
            name: "Sunday Morning",
            service: "am",
            date: "2026-12-24",
            status: "skipped",
        });
        expect(await send()).toMatchObject({ kind: "events" });
    });

    test("says so where there is nothing at all", async () => {
        plan.sortDate = "2026-12-25T18:00:00Z";
        const result = await send();
        expect(result).toMatchObject({ ok: false, kind: "failed" });
        expect(!result.ok && result.message).toContain("no Sunday Morning, December 25");
    });
});

describe("what stops a send", () => {
    test("a service merged into another there still goes to the one that took over", async () => {
        pair({ id: "early", name: "Early" });
        fake.merged = { early: "am" };
        expect((await send()).ok).toBe(true);
        expect(fake.text(AM, MUSIC)).toBe(TEXT);
    });

    test("a service, or a field, that is gone asks for a new choice in Settings", async () => {
        pair({ id: "noon", name: "Noon" });
        expect(await send()).toMatchObject({ kind: "settings" });
        pair({ id: "am", name: "Sunday Morning" });
        fake.fields = fake.fields.filter(({ id }) => id !== MUSIC);
        expect(await send()).toMatchObject({ kind: "settings" });
        expect(writes()).toEqual([]);
    });

    test("nothing chosen yet, or no key on the server, asks nobody", async () => {
        pair();
        expect(await send()).toMatchObject({ kind: "settings" });
        vi.stubEnv("SHEPHERDS_MESSAGE_KEY", "");
        expect(await send()).toMatchObject({ kind: "settings" });
        expect(fake.calls).toEqual([]);
    });

    test("a plan with no songs clears nothing", async () => {
        await send();
        plan.song = null;
        expect(await send()).toEqual({ ok: false, kind: "failed", message: NO_SONGS_MESSAGE });
        expect(fake.text(AM, MUSIC)).toBe(TEXT);
    });

    test("one under way for the same plan", async () => {
        const first = send();
        expect(await send()).toEqual({
            ok: false,
            kind: "busy",
            message: MUSIC_SEND_IN_PROGRESS_MESSAGE,
        });
        expect((await first).ok).toBe(true);
        expect((await send()).ok).toBe(true);
    });

    test("Shepherd's Message not answering, which never shows the key", async () => {
        fake.next = [() => Promise.reject(new Error("ECONNREFUSED"))];
        const result = await send();
        expect(result).toMatchObject({ ok: false, kind: "failed" });
        expect(JSON.stringify([result, recentWrites(db)])).not.toContain(SHEPHERDS_KEY);
        expect((await send()).ok).toBe(true);
    });
});

describe("what the pages read", () => {
    test("Settings gets the services in the order they come, and the church's own fields", async () => {
        expect(await readShepherdsChoices()).toEqual({
            ok: true,
            services: [
                { id: "am", name: "Sunday Morning" },
                { id: "pm", name: "Sunday Evening" },
            ],
            fields: [{ id: MUSIC, name: "Music" }],
        });
        fake.next = [() => refusal(403, "missing_scope"), () => refusal(403, "missing_scope")];
        expect(await readShepherdsChoices()).toMatchObject({
            ok: false,
            error: expect.stringContaining("Change live stream details"),
        });
    });

    test("a plan is ready once its service type is paired, and shows nothing without a key", async () => {
        const settings = {
            shepherdsField: { id: MUSIC, name: "Music" },
            shepherdsServices: { [MORNING]: [{ id: "am", name: "Sunday Morning" }] },
        };
        await send();
        expect(readPlanShepherds(PLAN, MORNING, settings)).toMatchObject({
            configured: true,
            ready: true,
            sends: [{ streamId: AM }],
        });
        expect(readPlanShepherds(PLAN, "99", settings).ready).toBe(false);
        vi.stubEnv("SHEPHERDS_MESSAGE_KEY", "");
        expect(readPlanShepherds(PLAN, MORNING, settings)).toEqual({
            configured: false,
            ready: false,
            sends: [],
        });
    });
});
