import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { openDatabase } from "../connection";
import { migrate } from "../migrate";
import { seedSong } from "../testing";
import { MIGRATIONS } from ".";

let db: DatabaseSync;

beforeEach(() => {
    db = openDatabase(":memory:");
});

afterEach(() => {
    db.close();
});

/** The schema objects named `name`: a table or index that is there. */
function schemaObjects(name: string): unknown[] {
    return db.prepare("SELECT type, name FROM sqlite_schema WHERE name = ?").all(name);
}

describe("0009_drop_song_marks", () => {
    test("drops song_marks and its index from a database that has marks", () => {
        const through0008 = MIGRATIONS.slice(0, MIGRATIONS.findIndex(({ id }) => id === "0009_drop_song_marks"));
        migrate(db, through0008);
        const song = seedSong(db);
        db.prepare(
            "INSERT INTO song_marks (song_id, mark, note, created_at) VALUES (?, 'to-learn', 'For Advent', '2026-10-04T12:00:00.000Z')"
        ).run(song);

        expect(migrate(db).applied).toContain("0009_drop_song_marks");
        expect(schemaObjects("song_marks")).toEqual([]);
        expect(schemaObjects("song_marks_mark")).toEqual([]);
        expect(db.prepare("SELECT id FROM songs").all()).toEqual([{ id: song }]);
    });

    test("leaves 0006_marks's position index on entries", () => {
        migrate(db);
        expect(schemaObjects("entries_book_position")).toEqual([{ type: "index", name: "entries_book_position" }]);
    });
});
