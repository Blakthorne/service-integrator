import "server-only";
import type { DatabaseSync } from "node:sqlite";

/**
 * What each plan's music was last sent as to Shepherd's Message
 * (`shepherds_sends`): one row per plan and stream. Callers check the plan's
 * id with `parsePcoId` first; the stream's and the field's are Shepherd's
 * Message's own.
 */

/** A row of `shepherds_sends`. */
export interface ShepherdsSend {
    /** The stream it went to: a service on its date, or an event. */
    streamId: string;
    streamName: string;
    /** The stream's date, `YYYY-MM-DD`. */
    streamDate: string;
    /** The field it went in. */
    fieldId: string;
    /** What was sent. */
    text: string;
    /** Which value that was, in Shepherd's Message's terms. */
    version: string;
    /** When it was sent, ISO 8601 UTC. */
    sentAt: string;
}

/** Plan `planId`'s sends, the earliest stream first. One query. */
export function shepherdsSendsOf(db: DatabaseSync, planId: string): ShepherdsSend[] {
    return db
        .prepare(
            `SELECT stream_id, stream_name, stream_date, field_id, text, version, sent_at
             FROM shepherds_sends
             WHERE plan_id = ?
             ORDER BY stream_date, stream_id`
        )
        .all(planId)
        .map((row) => ({
            streamId: String(row.stream_id),
            streamName: String(row.stream_name),
            streamDate: String(row.stream_date),
            fieldId: String(row.field_id),
            text: String(row.text),
            version: String(row.version),
            sentAt: String(row.sent_at),
        }));
}

/** Keep a send of plan `planId`, replacing its last one to the same stream. */
export function saveShepherdsSend(
    db: DatabaseSync,
    planId: string,
    send: Omit<ShepherdsSend, "sentAt">,
    now: Date = new Date()
): void {
    db.prepare(
        `INSERT INTO shepherds_sends
             (plan_id, stream_id, stream_name, stream_date, field_id, text, version, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (plan_id, stream_id) DO UPDATE SET
             stream_name = excluded.stream_name,
             stream_date = excluded.stream_date,
             field_id = excluded.field_id,
             text = excluded.text,
             version = excluded.version,
             sent_at = excluded.sent_at`
    ).run(
        planId,
        send.streamId,
        send.streamName,
        send.streamDate,
        send.fieldId,
        send.text,
        send.version,
        now.toISOString()
    );
}

/** Forget plan `planId`'s send to one stream: it is not there any more. */
export function dropShepherdsSend(db: DatabaseSync, planId: string, streamId: string): void {
    db.prepare("DELETE FROM shepherds_sends WHERE plan_id = ? AND stream_id = ?").run(
        planId,
        streamId
    );
}
