import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { openTestDb, seedWriteLog } from "./testing";
import {
    WRITE_LOG_KINDS,
    isWriteLogKind,
    recentWrites,
    recordWrite,
} from "./writeLog";

const T0 = new Date("2026-10-04T12:00:00.000Z");
const T1 = new Date("2026-10-04T12:00:01.000Z");

let db: DatabaseSync;

beforeEach(() => {
    db = openTestDb();
});

afterEach(() => {
    db.close();
});

describe("isWriteLogKind", () => {
    test("accepts the known kinds only", () => {
        expect(WRITE_LOG_KINDS).toEqual(["song", "item", "tags", "email", "shepherds"]);
        for (const kind of WRITE_LOG_KINDS) {
            expect(isWriteLogKind(kind)).toBe(true);
        }
        for (const value of ["newer-kind", "Song", "", null]) {
            expect(isWriteLogKind(value)).toBe(false);
        }
    });
});

describe("recordWrite", () => {
    test("records a write and returns its id", () => {
        const id = recordWrite(
            db,
            {
                kind: "item",
                target: "plan 10 item 1",
                ok: true,
                payload: { action: "reorder", itemIds: ["2", "1"] },
                result: { reordered: 2 },
            },
            T0
        );
        expect(recentWrites(db)).toEqual([
            {
                id,
                at: T0.toISOString(),
                kind: "item",
                target: "plan 10 item 1",
                ok: true,
                payload: { action: "reorder", itemIds: ["2", "1"] },
                result: { reordered: 2 },
            },
        ]);
    });

    test("records a refused write with Planning Center's error", () => {
        recordWrite(
            db,
            {
                kind: "item",
                target: "plan 10 item 1",
                ok: false,
                payload: { action: "reorder", itemIds: ["2", "1"] },
                result: { error: "item: must exist", status: 422 },
            },
            T0
        );
        expect(recentWrites(db)[0]).toMatchObject({
            ok: false,
            result: { error: "item: must exist", status: 422 },
        });
    });

    test("refuses a kind it does not know, and a payload or result JSON cannot hold", () => {
        const entry = { kind: "item" as const, target: "t", ok: true, payload: {}, result: {} };
        expect(() => recordWrite(db, { ...entry, kind: "newer-kind" as "item" })).toThrow(
            'Unknown write log kind: "newer-kind"'
        );
        expect(() => recordWrite(db, { ...entry, payload: undefined })).toThrow(
            "A write log entry's payload must be JSON-serializable"
        );
        expect(() => recordWrite(db, { ...entry, result: () => 1 })).toThrow(
            "A write log entry's result must be JSON-serializable"
        );
        expect(recentWrites(db)).toEqual([]);
    });

    test("stores a payload or result that is null or a bare value", () => {
        recordWrite(db, { kind: "item", target: "t", ok: true, payload: null, result: "done" }, T0);
        expect(recentWrites(db)[0]).toMatchObject({ payload: null, result: "done" });
    });
});

describe("recentWrites", () => {
    test("gives the most recent writes first, at most `limit` of them", () => {
        const ids = [1, 2, 3].map((n) => seedWriteLog(db, { target: `plan 10 item ${n}` }));
        expect(recentWrites(db).map(({ id }) => id)).toEqual([...ids].reverse());
        expect(recentWrites(db, 2).map(({ id }) => id)).toEqual([ids[2], ids[1]]);
    });

    test("leaves out the kinds a newer build wrote", () => {
        const known = seedWriteLog(db, { kind: "item", at: T0.toISOString() });
        seedWriteLog(db, { kind: "newer-kind", at: T1.toISOString() });
        expect(recentWrites(db).map(({ id }) => id)).toEqual([known]);
    });

    test("is empty before the first write", () => {
        expect(recentWrites(db)).toEqual([]);
    });
});
