import { describe, expect, test } from "vitest";
import {
    listed,
    musicText,
    notShownText,
    sentText,
    shepherdsRows,
    streamLabel,
    suggestField,
    suggestService,
} from "./shepherdsText";

const ref = (name: string) => ({ id: name.toLowerCase().replace(/\W+/g, "-"), name });

describe("suggestService", () => {
    const services = ["Sunday Morning", "Sunday Evening", "Wednesday Prayer Meeting"].map(ref);

    test.each([
        ["Sunday Morning", "Sunday Morning"],
        ["sunday morning service", "Sunday Morning"],
        ["Sunday AM", "Sunday Morning"],
        ["Sunday P.M. Worship", "Sunday Evening"],
        ["Sun Night", "Sunday Evening"],
        ["Wednesday Night", null],
        ["Wednesday Prayer Meeting", "Wednesday Prayer Meeting"],
        ["Sunday", null],
        ["Youth Group", null],
        ["Weddings", null],
    ])("%s is %s", (type, expected) => {
        expect(suggestService(type, services)?.name ?? null).toBe(expected);
    });

    test("never guesses between two", () => {
        const two = ["Sunday Morning Early", "Sunday Morning Late"].map(ref);
        expect(suggestService("Sunday Morning", two)).toBeNull();
    });
});

describe("suggestField", () => {
    test("takes the one named for music, the plainest name first", () => {
        expect(suggestField(["Reader", "Music"].map(ref))?.name).toBe("Music");
        expect(suggestField(["Songs we sing", "Reader"].map(ref))?.name).toBe("Songs we sing");
        expect(suggestField(["Special music", "Music"].map(ref))?.name).toBe("Music");
        expect(suggestField(["Morning songs", "Evening songs"].map(ref))).toBeNull();
        expect(suggestField([])).toBeNull();
    });
});

describe("shepherdsRows", () => {
    const there = {
        serviceTypes: [
            { id: "1", name: "Sunday Morning" },
            { id: "2", name: "Youth" },
        ],
        services: [{ id: "am", name: "Morning Worship" }, { id: "pm", name: "Sunday Morning" }],
        fields: [{ id: "f", name: "Songs" }],
    };

    test("opens on suggestions, marked as such, until something is saved", () => {
        const view = shepherdsRows({ ...there, savedField: null, savedServices: {} });
        expect(view).toMatchObject({ field: { id: "f" }, fieldSuggested: true });
        expect(view.rows).toMatchObject([
            { suggested: true, services: [{ id: "pm" }] },
            { suggested: false, services: [] },
        ]);
        const saved = shepherdsRows({ ...there, savedField: { id: "f", name: "Music" }, savedServices: {} });
        expect(saved.rows[0]).toMatchObject({ suggested: false, services: [] });
    });

    test("shows what is saved by the name it has now, and keeps one that is not there", () => {
        const saved = {
            savedField: { id: "f", name: "Music" },
            savedServices: { "1": [{ id: "am", name: "Sunday Morning" }, { id: "x", name: "Early" }] },
        };
        const view = shepherdsRows({ ...there, ...saved });
        expect(view.field).toEqual({ id: "f", name: "Songs" });
        expect(view.rows[0].services).toEqual([
            { id: "am", name: "Morning Worship" },
            { id: "x", name: "Early", gone: true },
        ]);
        const offline = shepherdsRows({ ...there, services: [], fields: [], ...saved });
        expect(offline.field).toEqual({ id: "f", name: "Music", gone: true });
        expect(offline.rows[0].services).toHaveLength(2);
    });
});

describe("the words", () => {
    test("name a stream by its date, the same in every time zone", () => {
        expect(streamLabel({ name: "Sunday Morning", date: "2027-01-03" })).toBe(
            "Sunday Morning, January 3"
        );
        expect(streamLabel({ name: "Sunday Morning", date: "soon" })).toBe("Sunday Morning");
    });

    test("say what a send did", () => {
        const am = { name: "AM", date: "2027-01-03", changed: true };
        const same = { name: "PM", date: "2027-01-03", changed: false };
        expect(sentText({ streams: [am], cleared: [], left: [] })).toBe("Sent to AM, January 3.");
        expect(sentText({ streams: [same], cleared: [], left: [] })).toBe("Already there: PM, January 3.");
        expect(sentText({ streams: [am, same], cleared: [], left: [] })).toBe("Sent to AM, January 3.");
        expect(listed(["a", "b", "c"])).toBe("a, b and c");
        expect(notShownText("too_long")).toContain("longer than YouTube allows");
        expect(notShownText("something_new" as never)).toBe("YouTube won't show all of it.");
        expect(musicText(" a\r\nb \n")).toBe("a\nb");
    });
});
