/**
 * A stand-in for Shepherd's Message's API, for tests: its streams and fields
 * in memory, answering as the real one does (a version for each value, a
 * write refused where somebody has changed what it replaces, all of it or
 * none). Only *.test.ts files import this module.
 */
import { createHash } from "node:crypto";

export const SHEPHERDS_BASE = "https://api.shepherdsmessage.com";
export const SHEPHERDS_KEY = "sk_live_not-a-real-key";

const versionOf = (value: string | null) =>
    value === null ? null : createHash("sha256").update(value).digest("hex").slice(0, 16);

export interface FakeStream {
    id: string;
    kind?: "service" | "event" | "other";
    status?: "live" | "upcoming" | "skipped";
    name: string;
    service?: string;
    date: string;
    fields?: Record<string, string>;
    notShown?: { field: string; reason: string }[];
}

export interface FakeShepherds {
    streams: FakeStream[];
    fields: { id: string; name: string; own: boolean }[];
    /** A service that was merged away, and the one that took over. */
    merged: Record<string, string>;
    /** The services there are; one that is not answers `no_such_service`. */
    services: Record<string, string>;
    /** Every request, as "METHOD path". */
    calls: string[];
    /** Answers the next requests in place of the usual one. */
    next: (() => Response | Promise<Response>)[];
    /** Runs just before a write is looked at, to stage somebody typing meanwhile. */
    beforeWrite?: () => void;
    handle: (url: URL, init: RequestInit | undefined) => Promise<Response>;
    /** What a stream's field holds. */
    text: (streamId: string, field: string) => string | null;
}

const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers });
export const refusal = (status: number, code: string, message = code, more: object = {}) =>
    answer({ error: { type: "invalid_request_error", code, message, ...more } }, status);

export function fakeShepherds(over: Partial<FakeShepherds> = {}): FakeShepherds {
    const held = (stream: FakeStream, id: string) => stream.fields?.[id] ?? null;
    const shown = (fake: FakeShepherds, stream: FakeStream) => ({
        id: stream.id,
        kind: stream.kind ?? "service",
        status: stream.status ?? "upcoming",
        name: stream.name,
        service:
            stream.service === undefined ? null : { id: stream.service, name: fake.services[stream.service] },
        date: stream.date,
        fields: Object.fromEntries(
            fake.fields.map(({ id }) => [
                id,
                { value: held(stream, id), version: versionOf(held(stream, id)) },
            ])
        ),
    });
    const fake: FakeShepherds = {
        streams: [],
        fields: [
            { id: "title", name: "Sermon title", own: false },
            { id: "fld_music", name: "Music", own: true },
        ],
        merged: {},
        services: { am: "Sunday Morning", pm: "Sunday Evening" },
        calls: [],
        next: [],
        text: (streamId, field) => {
            const stream = fake.streams.find(({ id }) => id === streamId);
            return stream === undefined ? null : held(stream, field);
        },
        handle: async (url, init) => {
            const method = init?.method ?? "GET";
            fake.calls.push(`${method} ${decodeURIComponent(url.pathname + url.search)}`);
            const staged = fake.next.shift();
            if (staged !== undefined) {
                return staged();
            }
            if (new Headers(init?.headers).get("authorization") !== `Bearer ${SHEPHERDS_KEY}`) {
                return refusal(401, "invalid_api_key");
            }
            if (url.pathname === "/v1/streams/fields") {
                return answer({ data: fake.fields });
            }
            if (url.pathname === "/v1/streams") {
                const asked = url.searchParams.get("service");
                const service = asked === null ? null : (fake.merged[asked] ?? asked);
                if (service !== null && !Object.hasOwn(fake.services, service)) {
                    return refusal(404, "no_such_service");
                }
                const from = url.searchParams.get("from") ?? "";
                const to = url.searchParams.get("to") ?? "9999";
                return answer({
                    data: fake.streams
                        .filter(
                            (stream) =>
                                (service === null || stream.service === service) &&
                                stream.date >= from &&
                                stream.date <= to
                        )
                        .map((stream) => shown(fake, stream)),
                    has_more: false,
                });
            }
            const [, id, details] =
                /^\/v1\/streams\/([^/]+)(\/details)?$/.exec(url.pathname) ?? [];
            const stream = fake.streams.find((one) => one.id === decodeURIComponent(id ?? ""));
            if (stream === undefined) {
                return refusal(409, "stream_over");
            }
            if (details === undefined) {
                return answer({ ...shown(fake, stream), youtube: null });
            }
            fake.beforeWrite?.();
            const { fields } = JSON.parse(String(init?.body)) as {
                fields: Record<string, { value: string | null; version: string | null }>;
            };
            const now: Record<string, unknown> = {};
            for (const [field, write] of Object.entries(fields)) {
                if (!fake.fields.some((one) => one.id === field)) {
                    return refusal(404, "no_such_field");
                }
                const is = held(stream, field);
                if (is !== write.value && versionOf(is) !== write.version) {
                    now[field] = { value: is, version: versionOf(is) };
                }
            }
            if (Object.keys(now).length > 0) {
                return refusal(409, "details_changed", "Somebody has changed this.", { now });
            }
            for (const [field, { value }] of Object.entries(fields)) {
                stream.fields = { ...stream.fields };
                if (value === null) {
                    delete stream.fields[field];
                } else {
                    stream.fields[field] = value;
                }
            }
            return answer({
                ...shown(fake, stream),
                youtube: { state: "pending", not_shown: stream.notShown ?? [] },
            });
        },
        ...over,
    };
    return fake;
}
