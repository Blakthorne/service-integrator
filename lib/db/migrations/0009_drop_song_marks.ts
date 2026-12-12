import type { Migration } from ".";

/**
 * The "to learn" shelf is gone: drop `song_marks` (`0006_marks`), and its
 * index with it. Nothing reads or writes the marks any more, so whatever a
 * database still holds of them goes too. `0006_marks`'s other change, the
 * unique position of an entry in a book without numbers, stays.
 */
const migration: Migration = {
    id: "0009_drop_song_marks",
    sql: `
        DROP TABLE song_marks;
    `,
};

export default migration;
