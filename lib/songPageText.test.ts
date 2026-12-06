import { describe, expect, test } from "vitest";
import { TAGS_READ_ONLY_TEXT, describeAge, describeRead, leftOutNotice, noTagsText } from "./songPageText";

const NOW = new Date("2026-12-06T12:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe("describeAge", () => {
    test.each([
        [0, "just now"],
        [59_000, "just now"],
        [60_000, "1 minute ago"],
        [14 * 60_000 + 5_000, "14 minutes ago"],
        [60 * 60_000, "1 hour ago"],
        [3 * 3_600_000, "3 hours ago"],
        [24 * 3_600_000, "1 day ago"],
        [50 * 3_600_000, "2 days ago"],
        [-5_000, "just now"],
    ])("%i ms is %s", (ms, text) => {
        expect(describeAge(ago(ms), NOW)).toBe(text);
    });

    test("does not break on a time that does not parse", () => {
        expect(describeAge("later", NOW)).toBe("a while ago");
    });
});

describe("describeRead", () => {
    test("says when a copied song was read", () => {
        expect(describeRead(ago(14 * 60_000), NOW)).toBe("Read from Planning Center 14 minutes ago.");
    });

    test("says a live song was read just now, and why the app lacks it", () => {
        expect(describeRead(null, NOW)).toBe(
            "Read from Planning Center just now: the app copies new songs every 15 minutes."
        );
    });
});

test("leftOutNotice names the song", () => {
    expect(leftOutNotice("Abba, Father")).toBe('Left "Abba, Father" out of the catalog.');
});

test("the read-only Tags card says why, and a live song's says Refresh reads its tags", () => {
    expect(TAGS_READ_ONLY_TEXT.deleted).toMatch(/deleted from Planning Center/);
    expect(TAGS_READ_ONLY_TEXT.live).toMatch(/Refresh reads them from Planning Center/);
});

describe("noTagsText", () => {
    test("says a live song's tags are not read yet, never that it has none", () => {
        expect(noTagsText("live")).toBe("Its tags have not been read yet.");
    });

    test("says a song the app has copied has no tags", () => {
        expect(noTagsText(null)).toBe("No tags in Planning Center.");
        expect(noTagsText("deleted")).toBe("No tags in Planning Center.");
    });
});
