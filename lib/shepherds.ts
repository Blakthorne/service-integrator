import "server-only";

/**
 * Shepherd's Message, the church's sermon and live stream system: what is
 * coming there, and writing one field of a stream's details
 * (lib/queries/shepherds.ts). Two environment variables set it up:
 *
 * - `SHEPHERDS_MESSAGE_KEY`: a key an owner makes there (Settings, API keys,
 *   "Choose exactly what it can do", "Change live stream details"). It is
 *   never shown, logged or put in an error message.
 * - `SHEPHERDS_MESSAGE_URL`: its API's address, only to try the app against
 *   another one. Left out, the real one.
 *
 * Everything is named by its id there, which a rename keeps, and never by its
 * name.
 */

export const SHEPHERDS_DEFAULT_URL = "https://api.shepherdsmessage.com";

/** How long a request may take. */
const TIMEOUT_MS = 15_000;
/** The longest a refusal for being too busy is waited out before the one retry. */
const RETRY_WAIT_MAX_MS = 5_000;

/** Whether it can be reached at all, or what stops it, fit to show. */
export type ShepherdsStatus = { configured: true } | { configured: false; problem: string };

/** The API's address, or null when `SHEPHERDS_MESSAGE_URL` is not one the key may be sent to. */
function baseUrl(): string | null {
    const raw = process.env.SHEPHERDS_MESSAGE_URL?.trim() || SHEPHERDS_DEFAULT_URL;
    try {
        const url = new URL(raw);
        const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
        return url.protocol === "https:" || (local && url.protocol === "http:") ? url.origin : null;
    } catch {
        return null;
    }
}

/** Reads only the environment: it connects to nothing and gives no value. */
export function shepherdsStatus(): ShepherdsStatus {
    const key = process.env.SHEPHERDS_MESSAGE_KEY?.trim() ?? "";
    if (key === "") {
        return {
            configured: false,
            problem: "Set SHEPHERDS_MESSAGE_KEY on the server to a key made in Shepherd's Message.",
        };
    }
    if (!/^sk_[A-Za-z0-9_-]+$/.test(key)) {
        return {
            configured: false,
            problem:
                "SHEPHERDS_MESSAGE_KEY is not a key this can use: it starts with sk_, and has no spaces.",
        };
    }
    if (baseUrl() === null) {
        return {
            configured: false,
            problem: "SHEPHERDS_MESSAGE_URL is not an https address. Leave it out to use the real one.",
        };
    }
    return { configured: true };
}

/** What a field holds, and which value that is; null for nothing. */
export interface ShepherdsValue {
    value: unknown;
    version: string | null;
}

/** One stream: on the air, or to come. */
export interface ShepherdsStream {
    id: string;
    kind: "service" | "event" | "other";
    status: "live" | "upcoming" | "skipped";
    name: string;
    service: { id: string; name: string } | null;
    /** Its date on the church's calendar, `YYYY-MM-DD`. */
    date: string;
    fields: Record<string, ShepherdsValue>;
}

/** A field a stream has. `own` marks the church's own, such as Music. */
export interface ShepherdsField {
    id: string;
    name: string;
    own: boolean;
}

/** Why a field that was written will not be read on YouTube. */
export type NotShownReason = "own_words" | "studio" | "too_long" | "not_in_words";

/** A stream after a write. */
export interface WrittenStream extends ShepherdsStream {
    /** The church's fields YouTube will not show whole; null with no channel connected. */
    notShown: { field: string; reason: NotShownReason }[] | null;
}

/**
 * A request Shepherd's Message refused, or that never got an answer (`status`
 * null). Its message is fit to show and never holds the key.
 */
export class ShepherdsError extends Error {
    constructor(
        message: string,
        /** The HTTP status; null when there was no answer. */
        readonly status: number | null,
        /** Its own word for the refusal, such as `details_changed`. */
        readonly code: string | null,
        /** With `details_changed`: what each field that was refused holds now. */
        readonly now: Record<string, ShepherdsValue> = {}
    ) {
        super(message);
        this.name = "ShepherdsError";
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const NOT_UNDERSTOOD =
    "Shepherd's Message answered with something this app cannot read, so nothing is known to have changed.";

function valuesOf(value: unknown): Record<string, ShepherdsValue> {
    if (!isRecord(value)) {
        return {};
    }
    return Object.fromEntries(
        Object.entries(value).flatMap(([id, held]) =>
            isRecord(held)
                ? [
                      [
                          id,
                          {
                              value: held.value ?? null,
                              version: typeof held.version === "string" ? held.version : null,
                          },
                      ],
                  ]
                : []
        )
    );
}

function streamOf(raw: unknown): ShepherdsStream {
    if (
        !isRecord(raw) ||
        typeof raw.id !== "string" ||
        typeof raw.name !== "string" ||
        typeof raw.date !== "string"
    ) {
        throw new ShepherdsError(NOT_UNDERSTOOD, null, null);
    }
    const service = isRecord(raw.service) ? raw.service : null;
    return {
        id: raw.id,
        kind: raw.kind as ShepherdsStream["kind"],
        status: raw.status as ShepherdsStream["status"],
        name: raw.name,
        service: service && { id: String(service.id), name: String(service.name) },
        date: raw.date,
        fields: valuesOf(raw.fields),
    };
}

/** The refusals this app words itself, because what to do about them is done here. */
const OWN_WORDS: Readonly<Record<string, string>> = {
    missing_scope:
        "The Shepherd's Message key cannot do this. Make one there with Change live stream details chosen.",
    invalid_api_key: "Shepherd's Message does not know this key. It may have been revoked there.",
    livemode_mismatch:
        "The Shepherd's Message key is a test key, which can read but not write. Make a live one.",
};

async function failureOf(response: Response): Promise<ShepherdsError> {
    const body: unknown = await response.json().catch(() => null);
    const error = isRecord(body) && isRecord(body.error) ? body.error : {};
    const code = typeof error.code === "string" ? error.code : null;
    const said = typeof error.message === "string" ? error.message : null;
    const message =
        (code !== null && Object.hasOwn(OWN_WORDS, code) ? OWN_WORDS[code] : null) ??
        (response.status === 401 ? OWN_WORDS.invalid_api_key : null) ??
        (response.status < 500 ? said : null) ??
        `Shepherd's Message could not answer (${response.status}). Try again in a minute.`;
    return new ShepherdsError(message, response.status, code, valuesOf(error.now));
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One request, tried once more when Shepherd's Message is only too busy (429
 * or 503). That is safe for a write too: it names the value it replaces, and
 * one that finds its own text there changes nothing.
 */
async function request(path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
    const status = shepherdsStatus();
    const base = baseUrl();
    if (!status.configured || base === null) {
        throw new ShepherdsError(
            status.configured ? NOT_UNDERSTOOD : status.problem,
            null,
            "not_configured"
        );
    }
    for (let attempt = 1; ; attempt++) {
        let response: Response;
        try {
            response = await fetch(`${base}${path}`, {
                method: init.method ?? "GET",
                headers: {
                    authorization: `Bearer ${process.env.SHEPHERDS_MESSAGE_KEY?.trim()}`,
                    accept: "application/json",
                    ...(init.body === undefined ? {} : { "content-type": "application/json" }),
                },
                ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
                cache: "no-store",
                // The key goes to that address and no other.
                redirect: "error",
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
        } catch (error) {
            // The cause can name the address, and never the key.
            console.error("Shepherd's Message did not answer:", error);
            throw new ShepherdsError(
                "Shepherd's Message did not answer. Try again in a minute.",
                null,
                null
            );
        }
        if (response.ok) {
            return await response.json().catch(() => {
                throw new ShepherdsError(NOT_UNDERSTOOD, response.status, null);
            });
        }
        const busy = response.status === 429 || response.status === 503;
        if (!busy || attempt > 1) {
            throw await failureOf(response);
        }
        const wait = Number(response.headers.get("retry-after"));
        await pause(Math.min(Number.isFinite(wait) && wait > 0 ? wait * 1000 : 1000, RETRY_WAIT_MAX_MS));
    }
}

function dataOf(body: unknown): unknown[] {
    if (!isRecord(body) || !Array.isArray(body.data)) {
        throw new ShepherdsError(NOT_UNDERSTOOD, null, null);
    }
    return body.data;
}

/** What is on and what is coming, the soonest first, narrowed by service and by day. */
export async function listStreams(
    filter: { service?: string; from?: string; to?: string; limit?: number } = {}
): Promise<ShepherdsStream[]> {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(filter)) {
        if (value !== undefined) {
            query.set(name, String(value));
        }
    }
    const text = query.toString();
    return dataOf(await request(`/v1/streams${text === "" ? "" : `?${text}`}`)).map(streamOf);
}

/** Every field a stream has now. */
export async function listStreamFields(): Promise<ShepherdsField[]> {
    return dataOf(await request("/v1/streams/fields")).flatMap((raw) =>
        isRecord(raw) && typeof raw.id === "string" && typeof raw.name === "string"
            ? [{ id: raw.id, name: raw.name, own: raw.own === true }]
            : []
    );
}

export async function readStream(id: string): Promise<ShepherdsStream> {
    return streamOf(await request(`/v1/streams/${encodeURIComponent(id)}`));
}

/**
 * Put `value` in one field of a stream (null clears it) in place of the value
 * `version` names (null: of nothing). Somebody's change since is refused
 * (`details_changed`), with what is there now, and nothing is written.
 */
export async function writeStreamField(
    streamId: string,
    fieldId: string,
    value: string | null,
    version: string | null
): Promise<WrittenStream> {
    const body = await request(`/v1/streams/${encodeURIComponent(streamId)}/details`, {
        method: "PATCH",
        body: { fields: { [fieldId]: { value, version } } },
    });
    const youtube = isRecord(body) && isRecord(body.youtube) ? body.youtube : null;
    return {
        ...streamOf(body),
        notShown:
            youtube === null
                ? null
                : (Array.isArray(youtube.not_shown) ? youtube.not_shown : []).flatMap((item) =>
                      isRecord(item) && typeof item.field === "string"
                          ? [{ field: item.field, reason: item.reason as NotShownReason }]
                          : []
                  ),
    };
}
