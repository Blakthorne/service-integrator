import { describe, expect, test } from "vitest";
import type {
    CatalogSongDetail,
    CatalogSongOption,
    LinkSuggestion,
    MirroredPcoSong,
    PcoLibrarySong,
} from "@/lib/domain";
import { formatPlanRef, parsePlanRef, songPageModel, type SongPageInput } from "./songPage";

describe("parsePlanRef", () => {
    test("accepts exactly {serviceTypeId}-{planId}", () => {
        expect(parsePlanRef("1405391-81234567")).toEqual({
            serviceTypeId: "1405391",
            planId: "81234567",
        });
    });

    test.each([
        undefined,
        null,
        "",
        "1405391",
        "1405391-",
        "-81234567",
        "1-2-3",
        "01-2",
        "1-02",
        "a-2",
        "1-b",
        " 1-2",
        "1_2",
        "1405391-81234567x",
        ["1-2"],
        ["1-2", "3-4"],
        12,
        {},
    ])("rejects %j", (raw) => {
        expect(parsePlanRef(raw)).toBeNull();
    });

    test("formatPlanRef is its inverse", () => {
        const plan = { serviceTypeId: "1", planId: "2" };
        expect(formatPlanRef(plan)).toBe("1-2");
        expect(parsePlanRef(formatPlanRef(plan))).toEqual(plan);
    });
});

const PLAN = { serviceTypeId: "1405391", planId: "81234567" };

function catalogSong(overrides: Partial<CatalogSongDetail> = {}): CatalogSongDetail {
    return {
        id: 5,
        hymnId: 1,
        tuneId: 2,
        pcoSongId: null,
        linkedAt: null,
        linkedBy: null,
        notes: null,
        hymn: { id: 1, title: "Amazing Grace", firstLine: null, notes: null, aliases: [] },
        tune: { id: 2, name: "NEW BRITAIN", meter: "CM", notes: null, aliases: [] },
        entries: [],
        otherTunes: [],
        otherHymns: [],
        marks: [],
        ...overrides,
    };
}

function pcoSong(overrides: Partial<MirroredPcoSong> = {}): MirroredPcoSong {
    return {
        id: "1001",
        title: "Amazing Grace (PCO)",
        author: null,
        copyright: null,
        ccliNumber: null,
        admin: null,
        themes: null,
        hidden: false,
        lastScheduledAt: null,
        createdAt: null,
        updatedAt: null,
        syncedAt: "2026-12-06T10:00:00.000Z",
        removedAt: null,
        ignoredAt: null,
        autoLinkBlockedAt: null,
        ...overrides,
    };
}

const suggestion = { songId: 5, title: "Amazing Grace", reason: "exact" } as LinkSuggestion;
const option = { songId: 5, title: "Amazing Grace" } as CatalogSongOption;

const pcoOption = { id: "1050", title: "Amazing Grace (NEW BRITAIN)", author: null, leftOut: false };
const pcoSuggestion = { ...pcoOption, reason: "tune-hint" as const };

function input(overrides: Partial<SongPageInput>): SongPageInput {
    return {
        catalogSong: null,
        mirrored: null,
        live: null,
        suggestions: [suggestion],
        catalogSongs: [option],
        pcoSuggestions: [],
        pcoSongs: [],
        newPcoSongTitle: "Amazing Grace (NEW BRITAIN)",
        plan: null,
        ...overrides,
    };
}

describe("songPageModel", () => {
    test("a catalog song with no link: Create in Planning Center, nothing of Planning Center's", () => {
        const model = songPageModel(
            input({
                catalogSong: catalogSong(),
                pcoSuggestions: [pcoSuggestion],
                pcoSongs: [pcoOption],
                plan: PLAN,
            })
        );
        expect(model).toMatchObject({
            title: "Amazing Grace",
            subtitle: "NEW BRITAIN · CM",
            pcoSongId: null,
            catalog: { kind: "in-catalog" },
            pco: {
                kind: "none",
                newPcoSongTitle: "Amazing Grace (NEW BRITAIN)",
                suggestions: [pcoSuggestion],
                pcoSongs: [pcoOption],
            },
            credits: { offered: false, editable: false },
            tags: { offered: false, editable: false },
            history: { offered: false },
            addToPlan: { offered: false },
            readAt: null,
            plan: PLAN,
        });
    });

    test("subtitles: the tune alone without a meter, 'Tune not recorded' without a tune", () => {
        const noMeter = catalogSong({ tune: { id: 2, name: "ST. ANNE", meter: null, notes: null, aliases: [] } });
        expect(songPageModel(input({ catalogSong: noMeter })).subtitle).toBe("ST. ANNE");
        const noTune = catalogSong({ tuneId: null, tune: null });
        expect(songPageModel(input({ catalogSong: noTune })).subtitle).toBe("Tune not recorded");
    });

    test.each(["auto", "manual", "import"] as const)(
        "a catalog song linked (%s) to a mirrored song: every Planning Center card, editable",
        (linkedBy) => {
            const model = songPageModel(
                input({
                    catalogSong: catalogSong({
                        pcoSongId: "1001",
                        linkedBy,
                        linkedAt: "2026-12-01T00:00:00.000Z",
                    }),
                    mirrored: pcoSong(),
                })
            );
            expect(model.title).toBe("Amazing Grace");
            expect(model.pcoSongId).toBe("1001");
            expect(model.pco).toMatchObject({
                kind: "mirrored",
                link: { linkedBy, linkedAt: "2026-12-01T00:00:00.000Z" },
            });
            expect(model.credits).toEqual({ offered: true, editable: true });
            expect(model.tags).toEqual({ offered: true, editable: true });
            expect(model.history).toEqual({ offered: true });
            expect(model.addToPlan).toEqual({ offered: true });
            expect(model.readAt).toBe("2026-12-06T10:00:00.000Z");
        }
    );

    test("a catalog song linked to a song Deleted from Planning Center is read-only", () => {
        const model = songPageModel(
            input({
                catalogSong: catalogSong({
                    pcoSongId: "1001",
                    linkedBy: "manual",
                    linkedAt: "2026-12-01T00:00:00.000Z",
                }),
                mirrored: pcoSong({ removedAt: "2026-12-05T00:00:00.000Z" }),
            })
        );
        expect(model.credits).toEqual({ offered: true, editable: false });
        expect(model.tags).toEqual({ offered: true, editable: false, reason: "deleted" });
        expect(model.addToPlan).toEqual({ offered: false });
        expect(model.history).toEqual({ offered: true });
    });

    test("a catalog song linked to a song the mirror lacks: missing, history and Add to a plan only", () => {
        const model = songPageModel(
            input({
                catalogSong: catalogSong({
                    pcoSongId: "1500",
                    linkedBy: "manual",
                    linkedAt: "2026-12-01T00:00:00.000Z",
                }),
            })
        );
        expect(model.pco).toEqual({ kind: "missing", pcoSongId: "1500" });
        expect(model.pcoSongId).toBe("1500");
        expect(model.credits.offered).toBe(false);
        expect(model.tags.offered).toBe(false);
        expect(model.history).toEqual({ offered: true });
        expect(model.addToPlan).toEqual({ offered: true });
        expect(model.readAt).toBeNull();
    });

    test("a mirrored song with no catalog song: unmatched, with its suggestions and the search", () => {
        const model = songPageModel(input({ mirrored: pcoSong() }));
        expect(model).toMatchObject({
            title: "Amazing Grace (PCO)",
            subtitle: "Not in the catalog",
            pcoSongId: "1001",
            catalog: {
                kind: "unmatched",
                suggestions: [suggestion],
                catalogSongs: [option],
                linkable: true,
            },
            pco: { kind: "mirrored", link: null },
            credits: { offered: true, editable: true },
            tags: { offered: true, editable: true },
            history: { offered: true },
            addToPlan: { offered: true },
            readAt: "2026-12-06T10:00:00.000Z",
        });
    });

    test("a mirrored song left out of the catalog says when", () => {
        const model = songPageModel(
            input({ mirrored: pcoSong({ ignoredAt: "2026-12-02T00:00:00.000Z" }) })
        );
        expect(model.catalog).toEqual({ kind: "left-out", leftOutAt: "2026-12-02T00:00:00.000Z" });
        expect(model.subtitle).toBe("Not in the catalog");
        expect(model.credits.editable).toBe(true);
    });

    test("an unmatched song Deleted from Planning Center is read-only and cannot be linked", () => {
        const model = songPageModel(
            input({ mirrored: pcoSong({ removedAt: "2026-12-05T00:00:00.000Z" }) })
        );
        expect(model.catalog).toMatchObject({ kind: "unmatched", linkable: false });
        expect(model.credits).toEqual({ offered: true, editable: false });
        expect(model.tags).toEqual({ offered: true, editable: false, reason: "deleted" });
        expect(model.addToPlan).toEqual({ offered: false });
    });

    test("a song the mirror lacks, read live: unmatched, credits editable, tags shown but read-only, with no read time", () => {
        const { syncedAt, removedAt, ignoredAt, autoLinkBlockedAt, ...live }: PcoLibrarySong &
            Partial<MirroredPcoSong> = pcoSong({ id: "1500", title: "Be Thou My Vision" });
        void [syncedAt, removedAt, ignoredAt, autoLinkBlockedAt];
        const model = songPageModel(input({ live, plan: PLAN }));
        expect(model).toMatchObject({
            title: "Be Thou My Vision",
            subtitle: "Not in the catalog",
            pcoSongId: "1500",
            catalog: { kind: "unmatched", linkable: true },
            pco: { kind: "live", song: { id: "1500" } },
            credits: { offered: true, editable: true },
            tags: { offered: true, editable: false, reason: "live" },
            history: { offered: true },
            addToPlan: { offered: true },
            readAt: null,
            plan: PLAN,
        });
    });

    test("the catalog song wins when both are given, and a page needs one of them", () => {
        const model = songPageModel(
            input({
                catalogSong: catalogSong({ pcoSongId: "1001", linkedAt: null }),
                mirrored: pcoSong(),
            })
        );
        expect(model.catalog.kind).toBe("in-catalog");
        expect(model.pco).toMatchObject({ kind: "mirrored", link: null });
        expect(() => songPageModel(input({}))).toThrow();
    });
});
