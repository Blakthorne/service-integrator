import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { openTestDb, seedBook, seedEntry, seedSong } from "../testing";

let db: DatabaseSync;

beforeEach(() => {
    db = openTestDb();
});

afterEach(() => {
    db.close();
});

function count(table: string): number {
    return Number(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n);
}

describe("0006_marks: entries_book_position", () => {
    test("holds each position of a book once", () => {
        const chorus = seedBook(db, { numbered: false });
        const other = seedBook(db, { numbered: false });
        seedEntry(db, { bookId: chorus, songId: seedSong(db), position: 1 });
        expect(() => seedEntry(db, { bookId: chorus, songId: seedSong(db), position: 1 })).toThrow(
            /UNIQUE constraint failed: entries.book_id, entries.position/
        );
        seedEntry(db, { bookId: other, songId: seedSong(db), position: 1 });
    });

    test("leaves entries without a position alone", () => {
        const book = seedBook(db);
        seedEntry(db, { bookId: book, songId: seedSong(db), number: 1 });
        seedEntry(db, { bookId: book, songId: seedSong(db), number: 2 });
        seedEntry(db, { bookId: book, songId: seedSong(db), locationLabel: "front cover" });
        expect(count("entries")).toBe(3);
    });
});
