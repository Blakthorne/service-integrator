import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { formatCopyrightText } from "@/lib/copyright";
import { writeSettings } from "@/lib/db/settings";
import { finishSyncRun, startSyncRun } from "@/lib/db/syncRuns";
import {
    openTestDb,
    seedBook,
    seedEntry,
    seedHistoryPlan,
    seedHymn,
    seedOccurrence,
    seedPcoSong,
    seedPcoSongTag,
    seedPcoTag,
    seedPcoTagGroup,
    seedSong,
    seedTune,
} from "@/lib/db/testing";
import { PCO_BASE, calledUrls, json, songResource, stubFetchRoutes, stubPcoCredentials, stubPcoPacer } from "@/lib/pco/testing";

// vi.hoisted: vi.mock factories run before the module's own declarations.
const { getDb } = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@/lib/db", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/db")>()),
    getDb,
}));

import { getPcoSongLabel, getSongPage } from "./songPage";

const NOW = new Date("2026-12-06T12:00:00.000Z");
const PLAN = { serviceTypeId: "1405391", planId: "81234567" };
const NO_PLAN = { plan: null };
const songUrl = (id: string) => `${PCO_BASE}/songs/${id}`;

let db: DatabaseSync;

beforeEach(() => {
    db = openTestDb();
    getDb.mockReturnValue(db);
    stubPcoCredentials();
    stubPcoPacer();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    db.close();
    getDb.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

/** Amazing Grace (catalog 1, linked to 1001), a catalog song with no link (2), and mirrored songs 1050 (unmatched) and 1060 (left out). */
function seed() {
    const book = seedBook(db, { code: "R", name: "Rejoice Hymns" });
    const grace = seedSong(db, {
        hymnId: seedHymn(db, { title: "Amazing Grace" }),
        tuneId: seedTune(db, { name: "NEW BRITAIN", meter: "CM" }),
        pcoSongId: "1001",
        linkedAt: "2026-12-01T00:00:00.000Z",
        linkedBy: "manual",
    });
    seedEntry(db, { songId: grace, bookId: book, number: 396 });
    const unlinked = seedSong(db, { hymnId: seedHymn(db, { title: "Be Thou My Vision" }) });
    seedPcoSong(db, { id: "1001", title: "Amazing Grace", author: "John Newton" });
    seedPcoSong(db, { id: "1050", title: "Amazing Grace (NEW BRITAIN)" });
    seedPcoSong(db, { id: "1060", title: "Left Out", ignoredAt: "2026-12-02T00:00:00.000Z" });
    return { grace, unlinked };
}

describe("getSongPage by a Planning Center address", () => {
    test("redirects a linked song to its catalog address, keeping the plan, and never to a Planning Center address", async () => {
        const { grace } = seed();
        const fetchMock = stubFetchRoutes({});
        await expect(getSongPage({ kind: "pco", pcoSongId: "1001" }, NO_PLAN, NOW)).resolves.toEqual({
            kind: "redirect",
            href: `/catalog/songs/${grace}`,
        });
        await expect(getSongPage({ kind: "pco", pcoSongId: "1001" }, { plan: PLAN }, NOW)).resolves.toEqual({
            kind: "redirect",
            href: `/catalog/songs/${grace}?plan=1405391-81234567`,
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("redirects a song linked to one the mirror lacks, without asking Planning Center", async () => {
        const song = seedSong(db, { pcoSongId: "1500", linkedAt: "2026-12-01T00:00:00.000Z", linkedBy: "auto" });
        const fetchMock = stubFetchRoutes({});
        const result = await getSongPage({ kind: "pco", pcoSongId: "1500" }, NO_PLAN, NOW);
        expect(result).toEqual({ kind: "redirect", href: `/catalog/songs/${song}` });
        expect(fetchMock).not.toHaveBeenCalled();
        // The catalog address it lands on never redirects.
        const landed = await getSongPage({ kind: "catalog", songId: song }, NO_PLAN, NOW);
        expect(landed).toMatchObject({ kind: "page", model: { pco: { kind: "missing", pcoSongId: "1500" } } });
    });

    test("shows a mirrored, unmatched song from the database alone, with suggestions and the search list", async () => {
        const { grace } = seed();
        const fetchMock = stubFetchRoutes({});
        // Free the catalog song so that it is a suggestion that can be linked.
        db.prepare("UPDATE songs SET pco_song_id = NULL WHERE id = ?").run(grace);
        db.prepare("DELETE FROM pco_songs WHERE id = '1001'").run();
        const result = await getSongPage({ kind: "pco", pcoSongId: "1050" }, { plan: PLAN }, NOW);
        expect(result).toMatchObject({
            kind: "page",
            model: {
                title: "Amazing Grace (NEW BRITAIN)",
                subtitle: "Not in the catalog",
                pcoSongId: "1050",
                plan: PLAN,
                catalog: { kind: "unmatched", linkable: true },
                pco: { kind: "mirrored", link: null },
            },
            books: [],
        });
        if (result.kind !== "page" || result.model.catalog.kind !== "unmatched") {
            throw new Error("expected an unmatched page");
        }
        expect(result.model.catalog.suggestions.map(({ songId }) => songId)).toEqual([grace]);
        expect(result.model.catalog.catalogSongs).toHaveLength(2);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("shows a song left out of the catalog, with when, and no suggestions read", async () => {
        seed();
        const result = await getSongPage({ kind: "pco", pcoSongId: "1060" }, NO_PLAN, NOW);
        expect(result).toMatchObject({
            kind: "page",
            model: { catalog: { kind: "left-out", leftOutAt: "2026-12-02T00:00:00.000Z" } },
        });
    });

    test("reads a song the mirror lacks from Planning Center, writing nothing", async () => {
        seed();
        const fetchMock = stubFetchRoutes({
            [songUrl("1500")]: { data: songResource("1500", { title: "Be Thou My Vision" }) },
        });
        const result = await getSongPage({ kind: "pco", pcoSongId: "1500" }, NO_PLAN, NOW);
        expect(result).toMatchObject({
            kind: "page",
            model: {
                title: "Be Thou My Vision",
                pcoSongId: "1500",
                readAt: null,
                catalog: { kind: "unmatched" },
                pco: { kind: "live", song: { id: "1500" } },
            },
        });
        expect(calledUrls(fetchMock)).toEqual([songUrl("1500")]);
        expect(db.prepare("SELECT 1 FROM pco_songs WHERE id = '1500'").get()).toBeUndefined();
    });

    test("is not found for a bad id and for a song Planning Center does not have", async () => {
        seed();
        const fetchMock = stubFetchRoutes({
            [songUrl("404")]: () => json({ errors: [] }, { status: 404 }),
        });
        for (const bad of ["x", "0", "01", "../1", ""]) {
            await expect(getSongPage({ kind: "pco", pcoSongId: bad }, NO_PLAN, NOW)).resolves.toEqual({
                kind: "not-found",
            });
        }
        expect(fetchMock).not.toHaveBeenCalled();
        await expect(getSongPage({ kind: "pco", pcoSongId: "404" }, NO_PLAN, NOW)).resolves.toEqual({
            kind: "not-found",
        });
    });

    test("is unavailable when Planning Center fails", async () => {
        stubFetchRoutes({ [songUrl("1500")]: () => json({ errors: [] }, { status: 500 }) });
        await expect(getSongPage({ kind: "pco", pcoSongId: "1500" }, NO_PLAN, NOW)).resolves.toMatchObject({
            kind: "unavailable",
            message: expect.stringContaining("Planning Center did not answer"),
        });
    });

    test("is unavailable, not a 404, when Planning Center hangs past the deadline", async () => {
        stubFetchRoutes({ [songUrl("1500")]: () => new Promise<Response>(() => {}) });
        await expect(
            getSongPage({ kind: "pco", pcoSongId: "1500" }, { plan: null, waitMs: 20 }, NOW)
        ).resolves.toMatchObject({ kind: "unavailable" });
    });
});

describe("getSongPage by a catalog address", () => {
    test("is not found for an unknown song, without asking Planning Center", async () => {
        seed();
        const fetchMock = stubFetchRoutes({});
        await expect(getSongPage({ kind: "catalog", songId: 999 }, NO_PLAN, NOW)).resolves.toEqual({
            kind: "not-found",
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("shows a catalog song with no link, with the title Create in Planning Center starts with", async () => {
        const { unlinked } = seed();
        const fetchMock = stubFetchRoutes({});
        const result = await getSongPage({ kind: "catalog", songId: unlinked }, NO_PLAN, NOW);
        expect(result).toMatchObject({
            kind: "page",
            model: {
                title: "Be Thou My Vision",
                subtitle: "Tune not recorded",
                pcoSongId: null,
                catalog: { kind: "in-catalog" },
                pco: { kind: "none", newPcoSongTitle: "Be Thou My Vision" },
            },
            tagGroups: [],
            songTags: [],
            history: null,
        });
        if (result.kind === "page") {
            expect(result.books.map(({ code }) => code)).toEqual(["R"]);
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("shows a linked song with its credits settings, tags, history and when the history was read", async () => {
        const { grace } = seed();
        const group = seedPcoTagGroup(db, { id: "7", name: "Type" });
        seedPcoTag(db, { id: "71", groupId: group, name: "Hymn" });
        seedPcoSongTag(db, "1001", "71");
        const plan = seedHistoryPlan(db, { planDate: "2026-09-27" });
        seedOccurrence(db, { pcoSongId: "1001", planId: plan });
        const run = startSyncRun(db, "history", new Date("2026-12-05T03:00:00.000Z"));
        finishSyncRun(db, run, { ok: true }, new Date("2026-12-05T03:01:00.000Z"));
        const fetchMock = stubFetchRoutes({});

        const result = await getSongPage({ kind: "catalog", songId: grace }, { plan: PLAN }, NOW);
        expect(result).toMatchObject({
            kind: "page",
            model: {
                title: "Amazing Grace",
                subtitle: "NEW BRITAIN · CM",
                pcoSongId: "1001",
                plan: PLAN,
                pco: { kind: "mirrored", link: { linkedBy: "manual", linkedAt: "2026-12-01T00:00:00.000Z" } },
                credits: { offered: true, editable: true },
            },
            creditSettings: { creditRoles: expect.any(Array), creditPhrases: expect.anything() },
            copyrightSettings: {
                ccliLicenseNumber: expect.any(String),
                creditRoles: expect.any(Array),
                creditPhrases: expect.anything(),
            },
            history: { historyRead: true, asOf: "2026-12-05T03:01:00.000Z", history: { times: 1 } },
        });
        if (result.kind !== "page") {
            throw new Error("expected a page");
        }
        expect(result.tagGroups.map(({ name }) => name)).toEqual(["Type"]);
        expect(result.songTags.map(({ id }) => id)).toEqual(["71"]);
        expect(result.books).toHaveLength(1);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("prints the copyright block with the saved credit roles and phrases, not the defaults", async () => {
        const faithful = seedSong(db, {
            hymnId: seedHymn(db, { title: "O Come, All Ye Faithful" }),
            pcoSongId: "1070",
            linkedAt: "2026-12-01T00:00:00.000Z",
            linkedBy: "manual",
        });
        seedPcoSong(db, {
            id: "1070",
            title: "O Come, All Ye Faithful",
            author: "Words & Music: John F. Wade; Translator: Frederick Oakeley",
            copyright: "Public Domain",
        });
        writeSettings(db, {
            ccliLicenseNumber: "7654321",
            creditRoles: ["Words", "Music", "Arranger", "Translator"],
            creditPhrases: {
                Words: "Words by",
                Music: "Music by",
                "Words & Music": "Words and Music by",
                Arranger: "Arr. by",
                Translator: "Translated by",
            },
        });
        stubFetchRoutes({});

        const result = await getSongPage({ kind: "catalog", songId: faithful }, NO_PLAN, NOW);
        if (result.kind !== "page" || result.model.pco.kind !== "mirrored") {
            throw new Error("expected the page of a mirrored song");
        }
        expect(result.copyrightSettings).toEqual({
            ccliLicenseNumber: "7654321",
            ...result.creditSettings,
        });
        expect(formatCopyrightText(result.model.pco.song, result.copyrightSettings)).toBe(
            '"O Come, All Ye Faithful" Words and Music by John F. Wade. Translated by Frederick Oakeley.\n' +
                "Public Domain.\n" +
                "Used by permission. CCLI Streaming License 7654321."
        );
    });

    test("says the history was never read before the first sync", async () => {
        const { grace } = seed();
        const result = await getSongPage({ kind: "catalog", songId: grace }, NO_PLAN, NOW);
        expect(result).toMatchObject({ kind: "page", history: { historyRead: false, asOf: null } });
    });
});

describe("getPcoSongLabel", () => {
    test("is the mirror's title, or Song for an id that is invalid or unknown", () => {
        seed();
        expect(getPcoSongLabel("1050")).toBe("Amazing Grace (NEW BRITAIN)");
        expect(getPcoSongLabel("2000")).toBe("Song");
        expect(getPcoSongLabel("../1")).toBe("Song");
    });

    test("never throws", () => {
        getDb.mockImplementation(() => {
            throw new Error("no database");
        });
        expect(getPcoSongLabel("1050")).toBe("Song");
    });
});

describe("getSongPage at the address of a catalog song with no link", () => {
    test("suggests the Planning Center songs it may be, and offers those that can be linked, left-out ones included", async () => {
        const { unlinked, grace } = seed();
        seedPcoSong(db, { id: "1071", title: "Be Thou My Vision", author: "Ancient Irish" });
        seedPcoSong(db, { id: "1072", title: "Be Thou My Vision", removedAt: "2026-12-05T00:00:00.000Z" });
        seedPcoSong(db, { id: "1073", title: "Be Thou My Vision (Descant)", ignoredAt: "2026-12-02T00:00:00.000Z" });
        const result = await getSongPage({ kind: "catalog", songId: unlinked }, NO_PLAN, NOW);
        if (result.kind !== "page" || result.model.pco.kind !== "none") {
            throw new Error("expected a page with no Planning Center song");
        }
        expect(result.model.pco.suggestions).toEqual([
            { id: "1071", title: "Be Thou My Vision", author: "Ancient Irish", leftOut: false, reason: "exact" },
            { id: "1073", title: "Be Thou My Vision (Descant)", author: null, leftOut: true, reason: "near" },
        ]);
        // Not 1001 (linked), not 1072 (removed); 1060 is left out, so it is offered.
        expect(result.model.pco.pcoSongs.map(({ id }) => id).sort()).toEqual(["1050", "1060", "1071", "1073"]);
        expect(Object.keys(result.model.pco.pcoSongs[0]).sort()).toEqual(["author", "id", "leftOut", "title"]);
        // A catalog song with a link is offered none of it.
        const linked = await getSongPage({ kind: "catalog", songId: grace }, NO_PLAN, NOW);
        expect(linked).toMatchObject({ kind: "page", model: { pco: { kind: "mirrored" } } });
    });
});

describe("getSongPage's database queries", () => {
    /** Measured: a catalog song with no link (settings, catalog read, the Planning Center songs it can be linked to, books, history). A new read changes it on purpose. */
    const CATALOG_QUERIES = 8;
    /** Measured: an unmatched mirrored song (link, mirror, suggestions' catalog read, settings, tags, history). */
    const PCO_QUERIES = 15;

    /** How many statements a call prepares. */
    async function queriesFor(address: Parameters<typeof getSongPage>[0]): Promise<number> {
        const prepare = vi.spyOn(db, "prepare");
        await getSongPage(address, NO_PLAN, NOW);
        const count = prepare.mock.calls.length;
        prepare.mockRestore();
        return count;
    }

    test("asks the same number of queries however many songs there are, at a catalog address", async () => {
        const { unlinked } = seed();
        stubFetchRoutes({});
        const before = await queriesFor({ kind: "catalog", songId: unlinked });
        for (let index = 0; index < 5; index++) {
            seedSong(db, { hymnId: seedHymn(db, { title: `Another Hymn ${index}` }) });
            seedPcoSong(db, { title: `Another Song ${index}` });
        }
        expect(await queriesFor({ kind: "catalog", songId: unlinked })).toBe(before);
        expect(before).toBe(CATALOG_QUERIES);
    });

    test("asks the same number of queries however many songs there are, at a Planning Center address", async () => {
        seed();
        stubFetchRoutes({});
        const before = await queriesFor({ kind: "pco", pcoSongId: "1050" });
        for (let index = 0; index < 5; index++) {
            seedSong(db, { hymnId: seedHymn(db, { title: `Another Hymn ${index}` }) });
            seedPcoSong(db, { title: `Another Song ${index}` });
        }
        expect(await queriesFor({ kind: "pco", pcoSongId: "1050" })).toBe(before);
        expect(before).toBe(PCO_QUERIES);
    });
});

