import type { Migration } from ".";

/**
 * What each plan's music was sent as to Shepherd's Message
 * (`shepherds_sends`; see lib/queries/shepherds.ts): one row per plan and
 * stream, replaced by the next send and removed once it is cleared there.
 *
 * `stream_id`, `field_id` and `version` are Shepherd's Message's own, kept as
 * given: the stream (a service on its date, or an event), the field the text
 * went in, and which value it was, which the next send names to say what it
 * replaces. `text` is what was sent, so that the plan can say when its songs
 * have changed since. `stream_name` and `stream_date` are only for saying
 * where it went.
 *
 * Timestamps are ISO 8601 UTC text, which sorts by time.
 */
const migration: Migration = {
    id: "0010_shepherds_sends",
    sql: `
        CREATE TABLE shepherds_sends (
            plan_id TEXT NOT NULL CHECK (plan_id <> '' AND plan_id NOT GLOB '*[^0-9]*'),
            stream_id TEXT NOT NULL CHECK (stream_id <> ''),
            stream_name TEXT NOT NULL,
            stream_date TEXT NOT NULL,
            field_id TEXT NOT NULL CHECK (field_id <> ''),
            text TEXT NOT NULL,
            version TEXT NOT NULL CHECK (version <> ''),
            sent_at TEXT NOT NULL,
            PRIMARY KEY (plan_id, stream_id)
        ) STRICT;
    `,
};

export default migration;
