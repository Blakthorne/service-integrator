import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// vi.hoisted is required: vi.mock is hoisted above const declarations.
const {
    auth,
    revalidatePath,
    linkCatalogSong,
    undoAutoLink,
    leaveOutOfCatalog,
    putBackInCatalog,
    unlinkCatalogSong,
    refreshPcoSong,
} = vi.hoisted(() => ({
    auth: vi.fn(),
    revalidatePath: vi.fn(),
    linkCatalogSong: vi.fn(),
    undoAutoLink: vi.fn(),
    leaveOutOfCatalog: vi.fn(),
    putBackInCatalog: vi.fn(),
    unlinkCatalogSong: vi.fn(),
    refreshPcoSong: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/queries/reconcile", () => ({
    linkCatalogSong,
    undoAutoLink,
    leaveOutOfCatalog,
    putBackInCatalog,
}));
vi.mock("@/lib/queries/catalogEdit", () => ({ unlinkCatalogSong }));
vi.mock("@/lib/queries/pcoSongs", () => ({ refreshPcoSong }));

import { FORM_FAILURE_MESSAGE } from "@/lib/forms";
import {
    leaveOutAction,
    linkSongAction,
    putBackAction,
    refreshPcoSongAction,
    undoAutoLinkAction,
    unlinkSongAction,
} from "./linkActions";

const SESSION = {
    user: { email: "someone@example.com" },
    expires: "2026-11-03T12:00:00.000Z",
};

const QUERIES = [
    linkCatalogSong,
    undoAutoLink,
    leaveOutOfCatalog,
    putBackInCatalog,
    unlinkCatalogSong,
    refreshPcoSong,
];

const NOT_AN_ID = "This page asked for a change that cannot be made. Reload it and try again.";

beforeEach(() => {
    for (const mock of [auth, revalidatePath, ...QUERIES]) {
        mock.mockReset();
    }
    auth.mockResolvedValue(SESSION);
    linkCatalogSong.mockResolvedValue({ ok: true, changed: true });
    undoAutoLink.mockReturnValue({ ok: true, pcoSongId: "1001" });
    unlinkCatalogSong.mockReturnValue({ ok: true, pcoSongId: "1001" });
    leaveOutOfCatalog.mockResolvedValue({ ok: true });
    putBackInCatalog.mockResolvedValue({ ok: true });
    refreshPcoSong.mockResolvedValue({ ok: true, song: { id: "1001" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** The pages a change to a link revalidates. */
const LINK_PAGES = [
    ["/catalog", "layout"],
    ["/plans", "layout"],
    ["/"],
];

const PAIR_ACTIONS = [
    ["linkSongAction", (songId: unknown, pcoId: unknown) => linkSongAction(pcoId as string, songId as number), linkCatalogSong, "Linked."],
    ["undoAutoLinkAction", (songId: unknown, pcoId: unknown) => undoAutoLinkAction(songId as number, pcoId as string), undoAutoLink, "Unlinked. The next sync will not link them again."],
    ["unlinkSongAction", (songId: unknown, pcoId: unknown) => unlinkSongAction(songId as number, pcoId as string), unlinkCatalogSong, "Unlinked from Planning Center."],
] as const;

const PCO_ACTIONS = [
    ["leaveOutAction", leaveOutAction, leaveOutOfCatalog, "Left out of the catalog."],
    ["putBackAction", putBackAction, putBackInCatalog, "Put back."],
] as const;

describe("every link action", () => {
    const all = [
        ...PAIR_ACTIONS.map(([name, run]) => [name, () => run(42, "1001")] as const),
        ...PCO_ACTIONS.map(([name, run]) => [name, () => run("1001")] as const),
        ["refreshPcoSongAction", () => refreshPcoSongAction("1001")] as const,
    ];

    test.each(all)("%s throws without a session, before it changes anything", async (_name, run) => {
        auth.mockResolvedValue(null);

        await expect(run()).rejects.toThrow("Not signed in");
        for (const query of QUERIES) {
            expect(query).not.toHaveBeenCalled();
        }
        expect(revalidatePath).not.toHaveBeenCalled();
    });
});

describe.each(PAIR_ACTIONS)("%s", (_name, run, query, done) => {
    test("changes the link, then revalidates every page that shows links", async () => {
        await expect(run(42, "1001")).resolves.toMatchObject({ ok: true, message: done });
        expect(query).toHaveBeenCalledWith(42, "1001");
        expect(revalidatePath.mock.calls).toEqual(LINK_PAGES);
    });

    test.each([
        ["a song id that is not one", 0, "1001"],
        ["a fractional song id", 4.5, "1001"],
        ["a song id that is text", "042", "1001"],
        ["no song id", undefined, "1001"],
        ["a Planning Center id that is not one", 42, "../1001"],
        ["no Planning Center id", 42, undefined],
    ])("refuses %s without changing anything", async (_case, songId, pcoId) => {
        await expect(run(songId, pcoId)).resolves.toEqual({ ok: false, message: NOT_AN_ID });
        expect(query).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("passes a refusal's message through, and changes no page", async () => {
        const refusal = { ok: false, reason: "song-linked", message: "Undo that link first." };
        query.mockReturnValue(refusal);
        query.mockResolvedValue(refusal);

        await expect(run(42, "1001")).resolves.toEqual({ ok: false, message: refusal.message });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("returns a message, and logs the cause, when the change throws", async () => {
        const cause = new Error("database is locked");
        query.mockImplementation(() => {
            throw cause;
        });

        await expect(run(42, "1001")).resolves.toEqual({ ok: false, message: FORM_FAILURE_MESSAGE });
        expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/^Failed to /), cause);
        expect(revalidatePath).not.toHaveBeenCalled();
    });
});

test("linkSongAction's success names the catalog song", async () => {
    await expect(linkSongAction("1001", 42)).resolves.toEqual({
        ok: true,
        message: "Linked.",
        songId: 42,
    });
});

describe.each(PCO_ACTIONS)("%s", (_name, run, query, done) => {
    test("changes the Planning Center song, then revalidates every page that shows links", async () => {
        await expect(run("1001")).resolves.toEqual({ ok: true, message: done });
        expect(query).toHaveBeenCalledWith("1001");
        expect(revalidatePath.mock.calls).toEqual(LINK_PAGES);
    });

    test.each([["0"], ["../1"], [undefined], [1001]])(
        "refuses the id %s without changing anything",
        async (id) => {
            await expect(run(id as string)).resolves.toEqual({ ok: false, message: NOT_AN_ID });
            expect(query).not.toHaveBeenCalled();
        }
    );

    test("passes a refusal's message through, and changes no page", async () => {
        query.mockResolvedValue({ ok: false, reason: "pco-song-linked", message: "It is linked." });

        await expect(run("1001")).resolves.toEqual({ ok: false, message: "It is linked." });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("returns a message, and logs the cause, when the change throws", async () => {
        const cause = new Error("Planning Center is down");
        query.mockRejectedValue(cause);

        await expect(run("1001")).resolves.toEqual({ ok: false, message: FORM_FAILURE_MESSAGE });
        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining("Planning Center song 1001"),
            cause
        );
        expect(revalidatePath).not.toHaveBeenCalled();
    });
});

describe("refreshPcoSongAction", () => {
    test("refreshes the song and revalidates only the catalog", async () => {
        await expect(refreshPcoSongAction("1001")).resolves.toEqual({
            ok: true,
            message: "Refreshed from Planning Center.",
        });
        expect(refreshPcoSong).toHaveBeenCalledWith("1001");
        expect(revalidatePath.mock.calls).toEqual([["/catalog", "layout"]]);
    });

    test("refuses an id that is not one", async () => {
        await expect(refreshPcoSongAction("x")).resolves.toEqual({ ok: false, message: NOT_AN_ID });
        expect(refreshPcoSong).not.toHaveBeenCalled();
    });

    test("passes a refusal through", async () => {
        refreshPcoSong.mockResolvedValue({ ok: false, reason: "not-found", message: "Gone." });
        await expect(refreshPcoSongAction("1001")).resolves.toEqual({ ok: false, message: "Gone." });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("returns a message, and logs the cause, when it throws", async () => {
        const cause = new Error("timeout");
        refreshPcoSong.mockRejectedValue(cause);
        await expect(refreshPcoSongAction("1001")).resolves.toEqual({
            ok: false,
            message: FORM_FAILURE_MESSAGE,
        });
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining("1001"), cause);
    });
});
