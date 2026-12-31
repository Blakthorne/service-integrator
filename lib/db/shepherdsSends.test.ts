import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { dropShepherdsSend, saveShepherdsSend, shepherdsSendsOf } from "./shepherdsSends";
import { openTestDb } from "./testing";

let db: DatabaseSync;

beforeEach(() => {
    db = openTestDb();
});

afterEach(() => {
    db.close();
});

const AT = new Date("2026-10-03T12:00:00.000Z");
const send = (streamId: string, over = {}) => ({
    streamId,
    streamName: "Sunday Morning",
    streamDate: "2026-10-04",
    fieldId: "fld_music",
    text: "Songs",
    version: "v1",
    ...over,
});

describe("shepherds_sends", () => {
    test("keeps one send for each stream of a plan, the last one", () => {
        saveShepherdsSend(db, "1", send("pm", { streamDate: "2026-10-05" }), AT);
        saveShepherdsSend(db, "1", send("am"), AT);
        saveShepherdsSend(db, "2", send("am"), AT);
        const later = new Date("2026-10-04T12:00:00.000Z");
        saveShepherdsSend(db, "1", send("am", { text: "Other songs", version: "v2" }), later);
        expect(shepherdsSendsOf(db, "1")).toEqual([
            { ...send("am", { text: "Other songs", version: "v2" }), sentAt: later.toISOString() },
            { ...send("pm", { streamDate: "2026-10-05" }), sentAt: AT.toISOString() },
        ]);
    });

    test("forgets one stream's and no other", () => {
        saveShepherdsSend(db, "1", send("am"), AT);
        saveShepherdsSend(db, "1", send("pm"), AT);
        saveShepherdsSend(db, "2", send("am"), AT);
        dropShepherdsSend(db, "1", "am");
        expect(shepherdsSendsOf(db, "1").map(({ streamId }) => streamId)).toEqual(["pm"]);
        expect(shepherdsSendsOf(db, "2")).toHaveLength(1);
    });

    test("refuses a plan id that is not one, and a send with no version", () => {
        expect(() => saveShepherdsSend(db, "1 OR 1", send("am"), AT)).toThrow();
        expect(() => saveShepherdsSend(db, "1", send("am", { version: "" }), AT)).toThrow();
    });
});
