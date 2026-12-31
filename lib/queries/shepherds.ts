import "server-only";
import { buildCopyrightCopyAllText } from "@/lib/copyright";
import { getDb } from "@/lib/db";
import { errorMessage } from "@/lib/db/errors";
import {
    dropShepherdsSend,
    saveShepherdsSend,
    shepherdsSendsOf,
    type ShepherdsSend,
} from "@/lib/db/shepherdsSends";
import { recordWrite, type NewWriteLogEntry } from "@/lib/db/writeLog";
import { planDateFromSortDate } from "@/lib/format";
import { assertPcoId, type PcoId } from "@/lib/pco";
import type { ShepherdsRef } from "@/lib/settings";
import {
    ShepherdsError,
    listStreamFields,
    listStreams,
    readStream,
    shepherdsStatus,
    writeStreamField,
    type ShepherdsStatus,
    type ShepherdsStream,
    type ShepherdsValue,
} from "@/lib/shepherds";
import { listed, musicText, notShownText, sentText, streamLabel } from "@/lib/shepherdsText";
import { getPlanDetail } from "./plans";
import { getSettings } from "./settings";

/**
 * A plan's music in Shepherd's Message: the text of the plan's Copy All
 * button, in one field of the live stream of the plan's own service and date,
 * from one press (`sendPlanMusic`).
 *
 * What it must never do is write over somebody. Shepherd's Message gives each
 * value a version, a send names the one it replaces, and what each plan sent
 * is kept (lib/db/shepherdsSends.ts). So a field that holds anything but what
 * this plan last sent is shown to the person, and replaced only when they say
 * so. Everything is read and checked before anything is written.
 */

export function getShepherdsStatus(): ShepherdsStatus {
    return shepherdsStatus();
}

/** What Settings offers to choose from, or why Shepherd's Message could not say. */
export type ShepherdsChoices =
    | { ok: true; services: ShepherdsRef[]; fields: ShepherdsRef[] }
    | { ok: false; error: string };

/**
 * The services with a stream in the weeks ahead, in the order they come, and
 * the church's own fields. Never rejects. Two requests, and none without a key.
 */
export async function readShepherdsChoices(): Promise<ShepherdsChoices> {
    const status = shepherdsStatus();
    if (!status.configured) {
        return { ok: false, error: status.problem };
    }
    try {
        const [streams, fields] = await Promise.all([
            listStreams({ limit: 100 }),
            listStreamFields(),
        ]);
        const services = new Map<string, ShepherdsRef>();
        for (const { service } of streams) {
            if (service !== null && !services.has(service.id)) {
                services.set(service.id, service);
            }
        }
        return {
            ok: true,
            services: [...services.values()],
            fields: fields.filter(({ own }) => own).map(({ id, name }) => ({ id, name })),
        };
    } catch (error) {
        console.error("Failed to read Shepherd's Message for Settings:", error);
        return { ok: false, error: errorMessage(error) };
    }
}

/** What the person chose where a first press could not go through by itself. */
export interface SendMusicChoice {
    /** The event, or events, it goes to on a day with no service of the plan's own. */
    events?: readonly string[];
    /** What may be replaced: for each stream, the version of the text they were shown. */
    replace?: Readonly<Record<string, string | null>>;
}

/** Text somebody else put where a plan's music goes. */
export interface MusicConflict {
    streamId: string;
    /** "Sunday Morning, January 3". */
    label: string;
    /** What is there now; "" when it was cleared. */
    theirs: string;
    version: string | null;
}

export type SendMusicResult =
    | {
          ok: true;
          message: string;
          /** What YouTube will not show of it, a sentence each. */
          notes: string[];
      }
    /** Nothing was written over: somebody has changed the text there. */
    | {
          ok: false;
          kind: "conflict";
          field: string;
          text: string;
          conflicts: MusicConflict[];
          /** What did go, when another stream was changed only as this one was written. */
          message: string | null;
      }
    /** None of the plan's services is that day, but these events are. */
    | { ok: false; kind: "events"; message: string; events: { id: string; name: string }[] }
    /** Something to put right in Settings first. */
    | { ok: false; kind: "settings"; message: string }
    | { ok: false; kind: "failed" | "busy"; message: string };

const failed = (message: string): SendMusicResult => ({ ok: false, kind: "failed", message });
const inSettings = (message: string): SendMusicResult => ({ ok: false, kind: "settings", message });

export const MUSIC_SEND_IN_PROGRESS_MESSAGE =
    "This plan's music is being sent already. Give it a moment, then look again.";
export const NO_SONGS_MESSAGE = "This plan has no songs yet, so there is nothing to send.";

/**
 * The sends under way, by plan id. On globalThis, because a server action's
 * copy of this module is not the page's (convention 15).
 */
const SENDS_GLOBAL = Symbol.for("service-integrator.shepherdsSends.v1");

function sendsInProgress(): Set<string> {
    const scope = globalThis as unknown as { [SENDS_GLOBAL]?: Set<string> };
    return (scope[SENDS_GLOBAL] ??= new Set());
}

/** Record a write; a failure to record is logged and changes nothing else. */
function logWrite(entry: Omit<NewWriteLogEntry, "kind">): void {
    try {
        recordWrite(getDb(), { kind: "shepherds", ...entry });
    } catch (error) {
        console.error(`Failed to record a write to Shepherd's Message (${entry.target}):`, error);
    }
}

function failure(error: unknown): { error: string; code?: string } {
    return error instanceof ShepherdsError && error.code !== null
        ? { error: error.message, code: error.code }
        : { error: errorMessage(error) };
}

const textOf = (held: ShepherdsValue): string => (typeof held.value === "string" ? held.value : "");

/** One plan's music to one stream, checked and ready to write. */
interface Target {
    stream: ShepherdsStream;
    held: ShepherdsValue;
}

/**
 * Send plan `planId`'s music. One send per plan runs at a time ("busy").
 *
 * It reads the plan afresh, finds the live stream of each service paired with
 * its service type on its date, and puts the text in the chosen field there.
 * A stream that holds something other than what this plan last sent stops all
 * of it ("conflict"), unless `choice.replace` names the very text the person
 * was shown. With none of its services that day it asks about the events there
 * are ("events"). When the plan was sent before to another date, or to a
 * service it no longer goes to, that is cleared, but only while it still holds
 * what was sent.
 *
 * Each write, made or refused, has a `write_log` row, without the text. Invalid
 * ids and a plan that cannot be read throw before anything is written.
 */
export async function sendPlanMusic(
    serviceTypeId: string,
    planId: string,
    choice: SendMusicChoice = {},
    now: Date = new Date()
): Promise<SendMusicResult> {
    const st = assertPcoId(serviceTypeId);
    const plan = assertPcoId(planId);
    const running = sendsInProgress();
    if (running.has(plan)) {
        return { ok: false, kind: "busy", message: MUSIC_SEND_IN_PROGRESS_MESSAGE };
    }
    running.add(plan);
    try {
        return await runSend(st, plan, choice, now);
    } catch (error) {
        if (!(error instanceof ShepherdsError)) {
            throw error;
        }
        // The refusals that a new choice in Settings puts right.
        if (error.code === "no_such_service") {
            return inSettings(
                "Shepherd's Message has no such service any more. Choose this service type's service again in Settings."
            );
        }
        if (error.code === "no_such_field") {
            return inSettings(
                "Shepherd's Message doesn't use that field any more. Choose the field again in Settings."
            );
        }
        return error.code === "not_configured" ? inSettings(error.message) : failed(error.message);
    } finally {
        running.delete(plan);
    }
}

async function runSend(
    st: PcoId,
    planId: PcoId,
    choice: SendMusicChoice,
    now: Date
): Promise<SendMusicResult> {
    const status = shepherdsStatus();
    if (!status.configured) {
        return inSettings(status.problem);
    }
    const { settings, error } = getSettings();
    if (error !== null) {
        return failed(`The settings could not be read, so nothing was sent: ${error}`);
    }
    const field = settings.shepherdsField;
    const services = settings.shepherdsServices[st] ?? [];
    if (field === null || services.length === 0) {
        return inSettings(
            field === null
                ? "Choose the field in Shepherd's Message that music goes in, in Settings."
                : "Choose this service type's service in Shepherd's Message, in Settings."
        );
    }

    const detail = await getPlanDetail(st, planId);
    const date = planDateFromSortDate(detail.plan.sortDate);
    if (date === null) {
        return failed("Planning Center gives this plan no date, so there is no service to send to.");
    }
    const text = musicText(buildCopyrightCopyAllText(detail.items, detail.scheduleSettings));
    if (text === "") {
        return failed(NO_SONGS_MESSAGE);
    }

    const db = getDb();
    const before = shepherdsSendsOf(db, planId);
    const found = await findStreams(services, date, before, choice);
    if (!Array.isArray(found)) {
        return found;
    }

    const sentBefore = new Map(before.map((send) => [send.streamId, send]));
    const targets: Target[] = [];
    const conflicts: MusicConflict[] = [];
    for (const stream of found) {
        const held = Object.hasOwn(stream.fields, field.id) ? stream.fields[field.id] : null;
        if (held === null) {
            return inSettings(
                `Shepherd's Message doesn't use ${field.name} any more. Choose the field again in Settings.`
            );
        }
        const last = sentBefore.get(stream.id);
        const ours = last?.fieldId === field.id ? last.version : null;
        const shown = choice.replace !== undefined && Object.hasOwn(choice.replace, stream.id);
        if (
            textOf(held) === text ||
            held.version === ours ||
            (shown && choice.replace?.[stream.id] === held.version)
        ) {
            targets.push({ stream, held });
        } else {
            conflicts.push(conflictOf(stream, held));
        }
    }
    const conflict = (message: string | null): SendMusicResult => ({
        ok: false,
        kind: "conflict",
        field: field.name,
        text,
        conflicts,
        message,
    });
    if (conflicts.length > 0) {
        return conflict(null);
    }

    const target = `plan ${planId}`;
    const done: { name: string; date: string; changed: boolean }[] = [];
    const notes = new Set<string>();
    for (const { stream, held } of targets) {
        const payload = {
            serviceTypeId: st,
            planId,
            stream: stream.id,
            name: stream.name,
            date: stream.date,
            field: field.name,
            characters: text.length,
        };
        try {
            const written = await writeStreamField(stream.id, field.id, text, held.version);
            const version = written.fields[field.id]?.version ?? null;
            const changed = version !== held.version;
            // What was there already keeps the time it was sent.
            const last = sentBefore.get(stream.id);
            if (version !== null && (changed || last?.version !== version)) {
                saveShepherdsSend(
                    db,
                    planId,
                    {
                        streamId: stream.id,
                        streamName: stream.name,
                        streamDate: stream.date,
                        fieldId: field.id,
                        text,
                        version,
                    },
                    now
                );
            }
            if (changed) {
                logWrite({ target, ok: true, payload, result: { version } });
            }
            done.push({ name: stream.name, date: stream.date, changed });
            const unseen = written.notShown?.find((item) => item.field === field.id);
            if (unseen !== undefined) {
                notes.add(notShownText(unseen.reason));
            }
        } catch (writeError) {
            logWrite({ target, ok: false, payload, result: failure(writeError) });
            // Changed there between the check above and this write.
            if (writeError instanceof ShepherdsError && writeError.code === "details_changed") {
                const held = writeError.now[field.id] ?? { value: null, version: null };
                conflicts.push(conflictOf(stream, held));
                continue;
            }
            if (done.length === 0) {
                throw writeError;
            }
            return failed(
                `${sentText({ streams: done, cleared: [], left: [] })} Not to ${streamLabel(stream)}: ${errorMessage(writeError)}`
            );
        }
    }
    if (conflicts.length > 0) {
        return conflict(
            done.length > 0 ? sentText({ streams: done, cleared: [], left: [] }) : null
        );
    }

    const kept = new Set(targets.map(({ stream }) => stream.id));
    const moved = await clearMoved(
        st,
        planId,
        before.filter((send) => !kept.has(send.streamId))
    );
    notes.forEach((note) => moved.notes.push(note));
    return {
        ok: true,
        message: sentText({ streams: done, cleared: moved.cleared, left: moved.left }),
        notes: moved.notes,
    };
}

function conflictOf(stream: ShepherdsStream, held: ShepherdsValue): MusicConflict {
    return {
        streamId: stream.id,
        label: streamLabel(stream),
        theirs: textOf(held),
        version: held.version,
    };
}

/**
 * The streams a plan of `date` goes to: each paired service's, held that day;
 * else the events chosen, or the ones it went to before; else what to ask.
 */
async function findStreams(
    services: readonly ShepherdsRef[],
    date: string,
    before: readonly ShepherdsSend[],
    choice: SendMusicChoice
): Promise<ShepherdsStream[] | SendMusicResult> {
    const day = { from: date, to: date };
    const held = (stream: ShepherdsStream) => stream.status !== "skipped";
    if (choice.events === undefined) {
        const own = (
            await Promise.all(services.map(({ id }) => listStreams({ service: id, ...day })))
        ).flat();
        const there = own.filter(held);
        if (there.length > 0) {
            // Two paired services merged into one there are one stream.
            return [...new Map(there.map((stream) => [stream.id, stream])).values()];
        }
    }
    const events = (await listStreams(day)).filter(
        (stream) => stream.kind === "event" && held(stream)
    );
    const wanted = choice.events ?? before.map((send) => send.streamId);
    const chosen = events.filter((event) => wanted.includes(event.id));
    if (chosen.length > 0) {
        return chosen;
    }
    const where = streamLabel({ name: listed(services.map(({ name }) => name)), date });
    if (events.length > 0) {
        return {
            ok: false,
            kind: "events",
            message: `Shepherd's Message has no ${where}, but it has ${events.length === 1 ? "an event" : "events"} that day.`,
            events: events.map(({ id, name }) => ({ id, name })),
        };
    }
    return failed(
        `Shepherd's Message has no ${where} to send to. It is over, skipped, more than twelve weeks away, or not on the church's schedule there.`
    );
}

/**
 * Take back what the plan sent where it no longer goes, only while it still
 * holds what was sent. What somebody has changed since is theirs and stays;
 * a stream that is over or gone needs nothing. Either way it is forgotten
 * here. One that cannot be reached is kept, for the next send to clear.
 */
async function clearMoved(
    serviceTypeId: string,
    planId: string,
    sends: readonly ShepherdsSend[]
): Promise<{
    cleared: { name: string; date: string }[];
    left: { name: string; date: string }[];
    notes: string[];
}> {
    const db = getDb();
    const cleared: { name: string; date: string }[] = [];
    const left: { name: string; date: string }[] = [];
    const notes: string[] = [];
    for (const send of sends) {
        const at = { name: send.streamName, date: send.streamDate };
        const payload = { serviceTypeId, planId, stream: send.streamId, ...at, cleared: true };
        try {
            const stream = await readStream(send.streamId);
            const held = stream.fields[send.fieldId];
            if (held?.version === send.version) {
                await writeStreamField(send.streamId, send.fieldId, null, send.version);
                logWrite({ target: `plan ${planId}`, ok: true, payload, result: { version: null } });
                cleared.push(at);
            } else if (held !== undefined && held.version !== null) {
                left.push(at);
            }
        } catch (error) {
            const code = error instanceof ShepherdsError ? error.code : null;
            if (code === "details_changed") {
                left.push(at);
            } else if (
                code === null ||
                !["stream_over", "not_found", "no_such_service", "no_such_field"].includes(code)
            ) {
                logWrite({ target: `plan ${planId}`, ok: false, payload, result: failure(error) });
                notes.push(
                    `It could not be cleared from ${streamLabel(at)}. The next send tries again.`
                );
                continue;
            }
        }
        dropShepherdsSend(db, planId, send.streamId);
    }
    return { cleared, left, notes };
}
