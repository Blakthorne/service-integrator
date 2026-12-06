import { describe, expect, test } from "vitest";
import { describePcoSongOption, searchPcoSongOptions } from "./pcoSongSearch";

const option = (id: string, title: string, author: string | null = null) => ({
    id,
    title,
    author,
    leftOut: false,
});
const OPTIONS = [
    option("1", "Abba, Father (PRITCHARD)", "Anonymous"),
    option("2", "Amazing Grace", "John Newton"),
    option("3", "Grace Alone", "Scott Wesley Brown"),
    option("4", "In Jordan’s Stream"),
    option("5", "Amazing Grace (NEW BRITAIN)"),
];
const ids = (query: string) => searchPcoSongOptions(OPTIONS, query).matches.map(({ id }) => id);

describe("searchPcoSongOptions", () => {
    test("finds by title words in any order, folded", () => {
        expect(ids("grace amazing")).toEqual(["2", "5"]);
        expect(ids("JORDANS")).toEqual(["4"]);
    });

    test("finds by author", () => {
        expect(ids("newton")).toEqual(["2"]);
        expect(ids("wesley grace")).toEqual(["3"]);
    });

    test("ranks the title itself, then titles it starts, then the rest", () => {
        expect(ids("grace")).toEqual(["3", "2", "5"]);
        expect(ids("amazing grace")).toEqual(["2", "5"]);
    });

    test("finds nothing for an empty or symbol-only search, and counts every match beyond the limit", () => {
        expect(searchPcoSongOptions(OPTIONS, "  ")).toEqual({ matches: [], total: 0 });
        expect(searchPcoSongOptions(OPTIONS, "!?")).toEqual({ matches: [], total: 0 });
        expect(searchPcoSongOptions(OPTIONS, "grace", 1)).toMatchObject({ total: 3 });
        expect(searchPcoSongOptions(OPTIONS, "grace", 1).matches).toHaveLength(1);
    });
});

test("describePcoSongOption adds the author when there is one", () => {
    expect(describePcoSongOption(option("2", "Amazing Grace", "John Newton"))).toBe("Amazing Grace (John Newton)");
    expect(describePcoSongOption(option("4", "Doxology"))).toBe("Doxology");
});
