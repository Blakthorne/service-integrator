import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
    ShepherdsError,
    listStreamFields,
    listStreams,
    shepherdsStatus,
    writeStreamField,
} from "./shepherds";
import { SHEPHERDS_BASE, SHEPHERDS_KEY, fakeShepherds, refusal } from "./shepherdsTesting";

let fetchMock: ReturnType<typeof vi.fn>;
const answers = (...list: (() => Response | Promise<Response>)[]) => {
    fetchMock = vi.fn(async () => {
        const next = list.length > 1 ? list.shift() : list[0];
        if (next === undefined) {
            throw new Error("No answer staged");
        }
        return next();
    });
    vi.stubGlobal("fetch", fetchMock);
};
const caught = async (promise: Promise<unknown>): Promise<ShepherdsError> => {
    const error = await promise.then(
        () => null,
        (reason: unknown) => reason
    );
    expect(error).toBeInstanceOf(ShepherdsError);
    return error as ShepherdsError;
};

beforeEach(() => {
    vi.stubEnv("SHEPHERDS_MESSAGE_KEY", SHEPHERDS_KEY);
    vi.stubEnv("SHEPHERDS_MESSAGE_URL", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("shepherdsStatus", () => {
    test("needs a key that is one, and never says what is there", () => {
        expect(shepherdsStatus()).toEqual({ configured: true });
        for (const key of ["", "  ", "pk_live_abc", "sk_live_a b", "secret"]) {
            vi.stubEnv("SHEPHERDS_MESSAGE_KEY", key);
            const status = shepherdsStatus();
            expect(status.configured, key).toBe(false);
            if (key.trim() !== "") {
                expect(JSON.stringify(status)).not.toContain(key);
            }
        }
    });

    test("sends the key over https alone, but for a server on this machine", () => {
        for (const [url, configured] of [
            ["https://api.staging.example.org", true],
            ["http://localhost:8802", true],
            ["http://127.0.0.1:8802", true],
            ["http://api.example.org", false],
            ["api.example.org", false],
        ] as const) {
            vi.stubEnv("SHEPHERDS_MESSAGE_URL", url);
            expect(shepherdsStatus().configured, url).toBe(configured);
        }
    });
});

describe("a request", () => {
    test("goes to the API with the key, follows no redirect and is never cached", async () => {
        answers(() => new Response(JSON.stringify({ data: [] })));
        await listStreams({ service: "am", from: "2026-10-04", to: "2026-10-04" });
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe(`${SHEPHERDS_BASE}/v1/streams?service=am&from=2026-10-04&to=2026-10-04`);
        expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
        expect(new Headers(init.headers).get("authorization")).toBe(`Bearer ${SHEPHERDS_KEY}`);
    });

    test("is tried once more when it is only too busy", async () => {
        vi.useFakeTimers();
        const busy = () => refusal(503, "busy", "Try again.");
        answers(busy, () => new Response(JSON.stringify({ data: [] })));
        const read = listStreamFields();
        await vi.advanceTimersByTimeAsync(1000);
        expect(await read).toEqual([]);
        answers(busy);
        const again = caught(listStreamFields());
        await vi.advanceTimersByTimeAsync(5000);
        expect((await again).status).toBe(503);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    test("says a refusal in its own words where what to do is here, else in Shepherd's Message's", async () => {
        for (const [answer, words] of [
            [() => refusal(403, "missing_scope", "theirs"), "Change live stream details"],
            [() => refusal(401, "something_new", "theirs"), "does not know this key"],
            [() => refusal(403, "livemode_mismatch", "theirs"), "test key"],
            [() => refusal(400, "bad_input", "YouTube doesn't allow < or > in Music."), "in Music"],
            [() => new Response("<html>", { status: 502 }), "could not answer (502)"],
            [() => new Response("not json"), "cannot read"],
            [() => new Response("{}"), "cannot read"],
        ] as const) {
            answers(answer);
            expect((await caught(listStreams())).message).toContain(words);
        }
    });

    test("that never gets an answer says so without the key", async () => {
        answers(() => Promise.reject(new TypeError("fetch failed")));
        const error = await caught(listStreams());
        expect(error).toMatchObject({ status: null, code: null });
        expect(error.message).toContain("did not answer");
        expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(SHEPHERDS_KEY);
    });
});

describe("writeStreamField", () => {
    test("names what it replaces, and a refusal carries what is there now", async () => {
        const fake = fakeShepherds();
        fake.streams = [
            { id: "service:am:2026-10-04", name: "Sunday Morning", service: "am", date: "2026-10-04", fields: { fld_music: "Theirs" } },
        ];
        vi.stubGlobal("fetch", (url: string, init?: RequestInit) => fake.handle(new URL(url), init));
        const write = (version: string | null) =>
            writeStreamField("service:am:2026-10-04", "fld_music", "Ours", version);
        const error = await caught(write(null));
        expect(error.code).toBe("details_changed");
        expect(error.now.fld_music.value).toBe("Theirs");
        const written = await write(error.now.fld_music.version);
        expect(written.fields.fld_music.value).toBe("Ours");
        expect(written.notShown).toEqual([]);
        expect(fake.calls[0]).toBe("PATCH /v1/streams/service:am:2026-10-04/details");
    });
});
