import { describe, expect, test } from "vitest";
import { rowOffsets } from "./rowMotion";

describe("rowOffsets", () => {
    test("is how far each row was from its new place when two rows change places", () => {
        expect(
            rowOffsets({ keys: ["a", "b", "c"], tops: [0, 46, 92] }, { keys: ["b", "a", "c"], tops: [0, 46, 92] })
        ).toEqual([46, -46, 0]);
    });

    test("follows rows of different heights", () => {
        // "a" is 80 tall and "b" 40, so "a" moves down by less than its own height.
        expect(rowOffsets({ keys: [1, 2], tops: [0, 80] }, { keys: [2, 1], tops: [0, 40] })).toEqual([80, -40]);
    });

    test("is null when the order is the same, however the rows' heights changed", () => {
        expect(rowOffsets({ keys: ["a", "b"], tops: [0, 46] }, { keys: ["a", "b"], tops: [0, 70] })).toBeNull();
        expect(rowOffsets({ keys: [], tops: [] }, { keys: [], tops: [] })).toBeNull();
    });

    test("is null when a row came or went", () => {
        const before = { keys: ["a", "b"], tops: [0, 46] };
        expect(rowOffsets(before, { keys: ["a"], tops: [0] })).toBeNull();
        expect(rowOffsets(before, { keys: ["a", "b", "c"], tops: [0, 46, 92] })).toBeNull();
        expect(rowOffsets(before, { keys: ["b", "c"], tops: [0, 46] })).toBeNull();
    });
});
