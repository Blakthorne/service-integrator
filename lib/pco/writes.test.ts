import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PcoValidationError } from "./client";
import { InvalidPcoIdError } from "./ids";
import { toPcoLibrarySong } from "./mappers";
import {
    PCO_AUTH,
    PCO_BASE,
    calledRequests,
    itemResource,
    json,
    songResource,
    stubFetchRoutes,
    stubPcoCredentials,
    stubPcoPacer,
} from "./testing";
import {
    assignSongTags,
    createSong,
    createSongItem,
    reorderPlanItems,
    updateSong,
    type NewPcoSong,
} from "./writes";

const ST = "1405391";
const PLAN = "81234567";

beforeEach(() => {
    stubPcoCredentials();
    stubPcoPacer();
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

const SONG = "1001";
const songsUrl = `${PCO_BASE}/songs`;
const songUrl = `${songsUrl}/${SONG}`;

describe("createSong", () => {
    test("POSTs the song's fields to /songs and returns the song Planning Center created", async () => {
        const created = songResource(SONG, {
            title: "O God, Our Help (ST. ANNE)",
            author: "Words: Isaac Watts; Music: William Croft",
            copyright: "Public Domain",
            ccli_number: null,
        });
        const fetchMock = stubFetchRoutes({ [`POST ${songsUrl}`]: () => json({ data: created }, { status: 201 }) });

        await expect(
            createSong({
                title: "O God, Our Help (ST. ANNE)",
                author: "Words: Isaac Watts; Music: William Croft",
                copyright: "Public Domain",
            })
        ).resolves.toEqual(toPcoLibrarySong(created));
        expect(calledRequests(fetchMock)).toEqual([
            {
                method: "POST",
                url: songsUrl,
                body: {
                    data: {
                        type: "Song",
                        attributes: {
                            title: "O God, Our Help (ST. ANNE)",
                            author: "Words: Isaac Watts; Music: William Croft",
                            copyright: "Public Domain",
                        },
                    },
                },
            },
        ]);
        expect(fetchMock.mock.calls[0][1]).toMatchObject({
            cache: "no-store",
            redirect: "error",
            headers: { Authorization: PCO_AUTH, "Content-Type": "application/json" },
        });
    });

    test("sends every field it takes, null ones included, under Planning Center's names", async () => {
        const fetchMock = stubFetchRoutes({
            [`POST ${songsUrl}`]: () => json({ data: songResource(SONG) }, { status: 201 }),
        });
        await createSong({
            title: "T",
            author: null,
            copyright: "2001 Y",
            admin: "Admin Co",
            themes: "Grace",
            hidden: false,
        });
        expect(calledRequests(fetchMock)[0].body).toEqual({
            data: {
                type: "Song",
                attributes: {
                    title: "T",
                    author: null,
                    copyright: "2001 Y",
                    admin: "Admin Co",
                    themes: "Grace",
                    hidden: false,
                },
            },
        });
    });

    test("never sends a CCLI number, whatever it is given", async () => {
        const fetchMock = stubFetchRoutes({
            [`POST ${songsUrl}`]: () => json({ data: songResource(SONG) }, { status: 201 }),
        });
        const withCcli = { title: "Amazing Grace", ccliNumber: 22025, ccli_number: 22025 } as NewPcoSong;
        await createSong(withCcli);
        expect(calledRequests(fetchMock)[0].body).toEqual({
            data: { type: "Song", attributes: { title: "Amazing Grace" } },
        });
    });

    test("throws PcoValidationError with Planning Center's reasons when it refuses", async () => {
        stubFetchRoutes({
            [`POST ${songsUrl}`]: () =>
                json(
                    { errors: [{ title: "Validation Error", detail: "can't be blank", source: { parameter: "title" } }] },
                    { status: 422 }
                ),
        });
        const error = await createSong({ title: "" }).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(PcoValidationError);
        expect(error).toMatchObject({ status: 422, details: ["title: can't be blank"] });
    });

    test("throws when Planning Center sends no song back", async () => {
        stubFetchRoutes({ [`POST ${songsUrl}`]: () => new Response(null, { status: 204 }) });
        await expect(createSong({ title: "T" })).rejects.toThrow(
            "Planning Center sent no song back (/songs)"
        );
    });
});

describe("updateSong", () => {
    test("PATCHes only the fields given, with no data.id, and returns the song as it is now", async () => {
        const updated = songResource(SONG, { author: "Words: John Newton" });
        const fetchMock = stubFetchRoutes({ [`PATCH ${songUrl}`]: () => json({ data: updated }) });

        await expect(updateSong(SONG, { author: "Words: John Newton" })).resolves.toEqual(
            toPcoLibrarySong(updated)
        );
        expect(calledRequests(fetchMock)).toEqual([
            {
                method: "PATCH",
                url: songUrl,
                body: { data: { type: "Song", attributes: { author: "Words: John Newton" } } },
            },
        ]);
    });

    test("sends a CCLI number as ccli_number, and a null as null", async () => {
        const fetchMock = stubFetchRoutes({ [`PATCH ${songUrl}`]: () => json({ data: songResource(SONG) }) });
        await updateSong(SONG, { ccliNumber: 22025, admin: null, title: "Amazing Grace", hidden: true });
        expect(calledRequests(fetchMock)[0].body).toEqual({
            data: {
                type: "Song",
                attributes: { title: "Amazing Grace", ccli_number: 22025, admin: null, hidden: true },
            },
        });
    });

    test("refuses, sending nothing, when there is nothing to change", async () => {
        const fetchMock = stubFetchRoutes({});
        await expect(updateSong(SONG, {})).rejects.toThrow(`Nothing to change of the song (/songs/${SONG})`);
        await expect(updateSong(SONG, { author: undefined })).rejects.toThrow("Nothing to change");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("lets a song that is gone fail with its PcoError", async () => {
        stubFetchRoutes({ [`PATCH ${songUrl}`]: () => json({ errors: [] }, { status: 404 }) });
        await expect(updateSong(SONG, { title: "T" })).rejects.toMatchObject({ name: "PcoError", status: 404 });
    });

    test("is unpaced, unless asked to wait its turn at the pacer", async () => {
        const acquire = vi.spyOn(stubPcoPacer(), "acquire");
        stubFetchRoutes({ [`PATCH ${songUrl}`]: () => json({ data: songResource(SONG) }) });
        await updateSong(SONG, { title: "T" });
        expect(acquire).not.toHaveBeenCalled();
        await updateSong(SONG, { title: "T" }, { paced: true });
        expect(acquire).toHaveBeenCalledOnce();
    });
});

describe("createSongItem", () => {
    const itemsUrl = `${PCO_BASE}/service_types/${ST}/plans/${PLAN}/items`;

    test("POSTs the item's title, song and arrangement, and no sequence, so it is appended", async () => {
        const created = itemResource("950", { title: "O God, Our Help", sequence: 18 }, {
            song: { data: { type: "Song", id: SONG } },
        });
        const fetchMock = stubFetchRoutes({ [`POST ${itemsUrl}`]: () => json({ data: created }, { status: 201 }) });

        await expect(
            createSongItem(ST, PLAN, { songId: SONG, arrangementId: "5001", title: "O God, Our Help" })
        ).resolves.toMatchObject({ id: "950", title: "O God, Our Help", sequence: 18, songId: SONG });
        expect(calledRequests(fetchMock)).toEqual([
            {
                method: "POST",
                url: itemsUrl,
                body: {
                    data: {
                        type: "Item",
                        attributes: { title: "O God, Our Help", song_id: SONG, arrangement_id: "5001" },
                    },
                },
            },
        ]);
    });

    test("takes the song it sent when the response does not name one", async () => {
        stubFetchRoutes({ [`POST ${itemsUrl}`]: () => json({ data: itemResource("950") }, { status: 201 }) });
        const item = await createSongItem(ST, PLAN, { songId: SONG, arrangementId: "5001", title: "T" });
        expect(item.songId).toBe(SONG);
    });

    test("throws when Planning Center sends no item back", async () => {
        stubFetchRoutes({ [`POST ${itemsUrl}`]: () => new Response(null, { status: 204 }) });
        await expect(
            createSongItem(ST, PLAN, { songId: SONG, arrangementId: "5001", title: "T" })
        ).rejects.toThrow(`Planning Center sent no item back (/service_types/${ST}/plans/${PLAN}/items)`);
    });
});

describe("assignSongTags", () => {
    const assignUrl = `${songUrl}/assign_tags`;

    test("POSTs the whole set of tags, each once, as Tag relationships, and returns it", async () => {
        const fetchMock = stubFetchRoutes({ [`POST ${assignUrl}`]: () => new Response(null, { status: 204 }) });

        await expect(assignSongTags(SONG, ["71", "72", "71"])).resolves.toEqual({
            songId: SONG,
            tagIds: ["71", "72"],
        });
        expect(calledRequests(fetchMock)).toEqual([
            {
                method: "POST",
                url: assignUrl,
                body: {
                    data: {
                        type: "TagAssignment",
                        attributes: {},
                        relationships: {
                            tags: {
                                data: [
                                    { type: "Tag", id: "71" },
                                    { type: "Tag", id: "72" },
                                ],
                            },
                        },
                    },
                },
            },
        ]);
    });

    test("sends an empty set to clear the song's tags", async () => {
        const fetchMock = stubFetchRoutes({ [`POST ${assignUrl}`]: () => new Response(null, { status: 204 }) });
        await expect(assignSongTags(SONG, [])).resolves.toEqual({ songId: SONG, tagIds: [] });
        expect(calledRequests(fetchMock)[0].body).toEqual({
            data: { type: "TagAssignment", attributes: {}, relationships: { tags: { data: [] } } },
        });
    });

    test("checks every tag id before it sends anything", async () => {
        const fetchMock = stubFetchRoutes({});
        await expect(assignSongTags(SONG, ["71", "x"])).rejects.toBeInstanceOf(InvalidPcoIdError);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("reorderPlanItems", () => {
    const reorderUrl = `${PCO_BASE}/service_types/${ST}/plans/${PLAN}/item_reorder`;

    test("POSTs a PlanItemReorder whose sequence is every id in the new order, and returns that order", async () => {
        const fetchMock = stubFetchRoutes({ [`POST ${reorderUrl}`]: () => new Response(null, { status: 204 }) });

        await expect(reorderPlanItems(ST, PLAN, ["903", "901", "902"])).resolves.toEqual({
            planId: PLAN,
            itemIds: ["903", "901", "902"],
        });

        expect(calledRequests(fetchMock)).toEqual([
            {
                method: "POST",
                url: reorderUrl,
                body: { data: { type: "PlanItemReorder", attributes: { sequence: ["903", "901", "902"] } } },
            },
        ]);
        expect(fetchMock.mock.calls[0][1]).toMatchObject({
            cache: "no-store",
            headers: { Authorization: PCO_AUTH },
        });
    });

    test("checks every id before it sends anything", async () => {
        const fetchMock = stubFetchRoutes({});
        for (const attempt of [
            () => reorderPlanItems("x", PLAN, ["901"]),
            () => reorderPlanItems(ST, "01", ["901"]),
            () => reorderPlanItems(ST, PLAN, ["901", "../1"]),
            () => reorderPlanItems(ST, PLAN, ["901", ""]),
            () => reorderPlanItems(ST, PLAN, ["901", "1 "]),
        ]) {
            await expect(attempt()).rejects.toBeInstanceOf(InvalidPcoIdError);
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("sends nothing for no items, or an item named twice, which would not be an order", async () => {
        const fetchMock = stubFetchRoutes({});
        await expect(reorderPlanItems(ST, PLAN, [])).rejects.toThrow("No items to put in order");
        await expect(reorderPlanItems(ST, PLAN, ["901", "902", "901"])).rejects.toThrow(
            "An item is named twice in the new order"
        );
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test("throws PcoValidationError, with its reasons, for a 422", async () => {
        stubFetchRoutes({
            [`POST ${reorderUrl}`]: () =>
                json(
                    {
                        errors: [
                            { status: "422", title: "Validation Error", detail: "is invalid", source: { parameter: "sequence" } },
                        ],
                    },
                    { status: 422 }
                ),
        });
        const error = await reorderPlanItems(ST, PLAN, ["901"]).catch((thrown: unknown) => thrown);
        expect(error).toBeInstanceOf(PcoValidationError);
        expect(error).toMatchObject({ status: 422, details: ["sequence: is invalid"] });
    });

    test("throws a PcoError for any other failure, a missing plan's 404 included", async () => {
        stubFetchRoutes({ [`POST ${reorderUrl}`]: () => json({ errors: [] }, { status: 404 }) });
        await expect(reorderPlanItems(ST, PLAN, ["901"])).rejects.toMatchObject({
            name: "PcoError",
            status: 404,
        });
    });
});

describe("every write", () => {
    test("is not paced: someone is waiting", async () => {
        const pacer = stubPcoPacer();
        const acquire = vi.spyOn(pacer, "acquire");
        stubFetchRoutes({
            [`POST ${songsUrl}`]: () => json({ data: songResource(SONG) }, { status: 201 }),
            [`PATCH ${songUrl}`]: () => json({ data: songResource(SONG) }),
            [`POST ${PCO_BASE}/service_types/${ST}/plans/${PLAN}/items`]: () =>
                json({ data: itemResource("950") }, { status: 201 }),
            [`POST ${songUrl}/assign_tags`]: () => new Response(null, { status: 204 }),
            [`POST ${PCO_BASE}/service_types/${ST}/plans/${PLAN}/item_reorder`]: () =>
                new Response(null, { status: 204 }),
        });
        await createSong({ title: "T" });
        await updateSong(SONG, { title: "T" });
        await createSongItem(ST, PLAN, { songId: SONG, arrangementId: "5001", title: "T" });
        await assignSongTags(SONG, ["71"]);
        await reorderPlanItems(ST, PLAN, ["901", "902"]);
        expect(acquire).not.toHaveBeenCalled();
    });

    test("the song, item and tag writes check every id before they send anything", async () => {
        const fetchMock = stubFetchRoutes({});
        const attempts = [
            () => updateSong("x", { title: "T" }),
            () => updateSong("01", { title: "T" }),
            () => createSongItem("x", PLAN, { songId: SONG, arrangementId: "5001", title: "T" }),
            () => createSongItem(ST, "../1", { songId: SONG, arrangementId: "5001", title: "T" }),
            () => createSongItem(ST, PLAN, { songId: "1 ", arrangementId: "5001", title: "T" }),
            () => createSongItem(ST, PLAN, { songId: SONG, arrangementId: "", title: "T" }),
            () => assignSongTags("-1", ["71"]),
        ];
        for (const attempt of attempts) {
            await expect(attempt()).rejects.toBeInstanceOf(InvalidPcoIdError);
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
