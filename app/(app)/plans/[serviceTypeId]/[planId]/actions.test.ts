import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// vi.hoisted is required: vi.mock is hoisted above const declarations.
const {
    auth,
    revalidatePath,
    saveSelection,
    reorderItems,
    sendPlanMusic,
} = vi.hoisted(() => ({
    auth: vi.fn(),
    revalidatePath: vi.fn(),
    saveSelection: vi.fn(),
    reorderItems: vi.fn(),
    sendPlanMusic: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/queries/planItems", () => ({ reorderItems }));
vi.mock("@/lib/queries/shepherds", () => ({ sendPlanMusic }));
// The real module's messages, with only the write mocked.
vi.mock("@/lib/queries/selections", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/queries/selections")>()),
    saveScheduleSelection: saveSelection,
}));

import { SELECTION_NOT_SAVED_MESSAGE } from "@/lib/queries/selections";
import {
    reorderItemsAction,
    saveScheduleSelection,
    sendPlanMusicAction,
} from "./actions";

const SESSION = {
    user: { email: "someone@example.com" },
    expires: "2026-11-03T12:00:00.000Z",
};

const ST = "1405391";
const PLAN = "81234567";
const ITEM = "91000001";

beforeEach(() => {
    for (const mock of [
        auth,
        revalidatePath,
        saveSelection,
        reorderItems,
        sendPlanMusic,
    ]) {
        mock.mockReset();
    }
    auth.mockResolvedValue(SESSION);
    saveSelection.mockReturnValue({ ok: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** The save action called with its three ids, any of which `overrides` replaces, and a choice. */
function save(
    overrides: Partial<Record<"serviceTypeId" | "planId" | "itemId", unknown>> = {},
    option: unknown = "numbers",
    customText?: unknown
) {
    const ids = { serviceTypeId: ST, planId: PLAN, itemId: ITEM, ...overrides };
    // An action's arguments come from the network, so they may be anything.
    return saveScheduleSelection(
        ids.serviceTypeId as string,
        ids.planId as string,
        ids.itemId as string,
        option as "numbers",
        customText as string | undefined
    );
}

describe("saveScheduleSelection", () => {
    test("throws without a session, before it saves anything", async () => {
        auth.mockResolvedValue(null);

        await expect(save()).rejects.toThrow("Not signed in");
        expect(saveSelection).not.toHaveBeenCalled();
    });

    test("saves the choice for the plan's item, and revalidates nothing", async () => {
        await expect(save({}, "blank")).resolves.toEqual({ ok: true });

        expect(auth).toHaveBeenCalledTimes(1);
        expect(saveSelection).toHaveBeenCalledTimes(1);
        expect(saveSelection).toHaveBeenCalledWith(PLAN, ITEM, "blank", undefined);
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("passes Custom's text on as it was typed", async () => {
        await expect(save({}, "custom", "  last verse only ")).resolves.toEqual({ ok: true });

        expect(saveSelection).toHaveBeenCalledWith(PLAN, ITEM, "custom", "  last verse only ");
    });

    test.each([
        ["service type", "serviceTypeId"],
        ["plan", "planId"],
        ["item", "itemId"],
    ] as const)("refuses a %s id that is not one, without saving anything", async (_name, field) => {
        for (const value of ["", "abc", "0", "01", "-1", " 1", "../1", "1/2", 42, null, undefined, ["1"]]) {
            await expect(save({ [field]: value })).resolves.toEqual({
                ok: false,
                message: SELECTION_NOT_SAVED_MESSAGE,
            });
        }
        expect(saveSelection).not.toHaveBeenCalled();
    });

    test("returns a refusal of the option or the text as it is", async () => {
        const refusal = { ok: false, message: "Custom text is at most 500 characters." };
        saveSelection.mockReturnValue(refusal);

        await expect(save({}, "custom", "x".repeat(501))).resolves.toEqual(refusal);
        // The query checks the option and the text, so they reach it as sent.
        await save({}, "verse 2", { text: "x" });
        expect(saveSelection).toHaveBeenLastCalledWith(PLAN, ITEM, "verse 2", { text: "x" });
    });

    test("returns a message, and logs the cause, when the database cannot be written", async () => {
        const cause = new Error("database is locked");
        saveSelection.mockImplementation(() => {
            throw cause;
        });

        await expect(save()).resolves.toEqual({
            ok: false,
            message: "The database could not be written.",
        });
        expect(console.error).toHaveBeenCalledWith(
            `Failed to save the Schedule tab's choice for plan ${ST}/${PLAN} item ${ITEM}:`,
            cause
        );
    });
});

describe("reorderItemsAction", () => {
    const SHOWN = ["91000001", "91000002", "91000003", "91000004"];
    const ORDER = ["91000003", "91000001", "91000002", "91000004"];
    const PREVIEWED = { shown: SHOWN, order: ORDER };

    beforeEach(() => {
        reorderItems.mockResolvedValue({ ok: true, itemIds: ORDER, moved: 3 });
    });

    test("throws without a session, before it reads or writes anything", async () => {
        auth.mockResolvedValue(null);

        await expect(reorderItemsAction(ST, PLAN, PREVIEWED)).rejects.toThrow("Not signed in");
        expect(reorderItems).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("puts the items in the order sent, held to the order the page showed, and revalidates the plan's pages", async () => {
        await expect(reorderItemsAction(ST, PLAN, PREVIEWED)).resolves.toEqual({ ok: true, moved: 3 });

        expect(reorderItems).toHaveBeenCalledTimes(1);
        expect(reorderItems).toHaveBeenCalledWith(ST, PLAN, { shown: SHOWN, order: ORDER });
        expect(revalidatePath.mock.calls).toEqual([[`/plans/${ST}/${PLAN}`, "layout"]]);
    });

    test("sends the query only the two lists, rebuilt from their checked ids", async () => {
        const forged = { shown: SHOWN, order: ORDER, extra: "x", __proto__: { admin: true } };
        await reorderItemsAction(ST, PLAN, forged);

        expect(reorderItems.mock.calls[0][2]).toStrictEqual({ shown: SHOWN, order: ORDER });
    });

    test("answers an order that was the order shown as made, and revalidates nothing: nothing was written", async () => {
        reorderItems.mockResolvedValue({ ok: true, itemIds: SHOWN, moved: 0 });

        await expect(reorderItemsAction(ST, PLAN, { shown: SHOWN, order: SHOWN })).resolves.toEqual({
            ok: true,
            moved: 0,
        });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("returns a plan that changed as it is, and revalidates, so the page shows what Planning Center has now", async () => {
        reorderItems.mockResolvedValue({ ok: false, reason: "changed", message: "Items were added." });

        await expect(reorderItemsAction(ST, PLAN, PREVIEWED)).resolves.toEqual({
            ok: false,
            reason: "changed",
            message: "Items were added.",
        });
        expect(revalidatePath.mock.calls).toEqual([[`/plans/${ST}/${PLAN}`, "layout"]]);
    });

    test.each(["busy", "refused"] as const)("returns a %s refusal as it is, and changes no page", async (reason) => {
        reorderItems.mockResolvedValue({ ok: false, reason, message: "Not now." });

        await expect(reorderItemsAction(ST, PLAN, PREVIEWED)).resolves.toEqual({
            ok: false,
            reason,
            message: "Not now.",
        });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test.each(["invalid", "not-found"] as const)(
        "returns a %s refusal as a failure with its message, and changes no page",
        async (reason) => {
            reorderItems.mockResolvedValue({ ok: false, reason, message: "There is no such plan." });

            await expect(reorderItemsAction(ST, PLAN, PREVIEWED)).resolves.toEqual({
                ok: false,
                reason: "failed",
                message: "There is no such plan.",
            });
            expect(revalidatePath).not.toHaveBeenCalled();
        }
    );

    test("answers ids that are not ids with a message, before it reads anything", async () => {
        for (const [st, plan] of [
            ["abc", PLAN],
            [ST, "../etc"],
            ["", PLAN],
        ]) {
            await expect(reorderItemsAction(st, plan, PREVIEWED)).resolves.toMatchObject({
                ok: false,
                reason: "failed",
                message: expect.stringContaining("plan that cannot be found"),
            });
        }
        expect(reorderItems).not.toHaveBeenCalled();
    });

    test.each([
        ["no body", undefined],
        ["not an object", "shown"],
        ["lists of other items", { shown: SHOWN, order: ["91000001", "91000002", "91000003", "91000009"] }],
        ["an id that is not an id", { shown: ["a", "b"], order: ["b", "a"] }],
        ["an item twice", { shown: ["1", "2"], order: ["1", "1"] }],
        ["no items", { shown: [], order: [] }],
        ["one list", { shown: SHOWN }],
    ])("refuses %s before it reads or writes anything", async (_name, previewed) => {
        await expect(
            reorderItemsAction(ST, PLAN, previewed as unknown as { shown: string[]; order: string[] })
        ).resolves.toMatchObject({
            ok: false,
            reason: "failed",
            message: expect.stringContaining("could not check"),
        });
        expect(reorderItems).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("returns a message, and logs the cause, when the reorder throws: it may or may not have been written", async () => {
        const cause = new Error("PCO request failed (status: 500)");
        reorderItems.mockRejectedValue(cause);

        await expect(reorderItemsAction(ST, PLAN, PREVIEWED)).resolves.toEqual({
            ok: false,
            reason: "failed",
            message: expect.stringContaining("may not have been put in order"),
        });
        expect(console.error).toHaveBeenCalledWith(`Failed to reorder the items of plan ${ST}/${PLAN}:`, cause);
        expect(revalidatePath).not.toHaveBeenCalled();
    });
});

describe("sendPlanMusicAction", () => {
    const SENT = { ok: true, message: "Sent to Sunday Morning, October 4.", notes: [] };

    test("sends the plan's music, and shows the plan again once it went", async () => {
        auth.mockResolvedValue(SESSION);
        sendPlanMusic.mockResolvedValue(SENT);
        expect(await sendPlanMusicAction(ST, PLAN)).toEqual(SENT);
        expect(sendPlanMusic).toHaveBeenCalledWith(ST, PLAN, {});
        expect(revalidatePath).toHaveBeenCalledWith(`/plans/${ST}/${PLAN}`, "layout");
    });

    test("passes on what the person chose, and nothing else a page sends", async () => {
        auth.mockResolvedValue(SESSION);
        const asked = { ok: false, kind: "events", message: "", events: [] };
        sendPlanMusic.mockResolvedValue(asked);
        const choice = { events: ["oneoff:eve"], replace: { "service:am:2026-10-04": null }, extra: 1 };
        expect(await sendPlanMusicAction(ST, PLAN, choice)).toEqual(asked);
        expect(sendPlanMusic).toHaveBeenCalledWith(ST, PLAN, {
            events: ["oneoff:eve"],
            replace: { "service:am:2026-10-04": null },
        });
        expect(revalidatePath).not.toHaveBeenCalled();
    });

    test("needs a session, a plan and a choice that is one", async () => {
        auth.mockResolvedValue(null);
        await expect(sendPlanMusicAction(ST, PLAN)).rejects.toThrow("Not signed in");
        auth.mockResolvedValue(SESSION);
        for (const [plan, choice] of [
            ["x", {}],
            [PLAN, null],
            [PLAN, { events: [] }],
            [PLAN, { events: [1] }],
            [PLAN, { replace: ["a"] }],
            [PLAN, { replace: { a: 1 } }],
            [PLAN, { events: ["x".repeat(201)] }],
        ] as const) {
            const result = await sendPlanMusicAction(ST, plan, choice as never);
            expect(result, JSON.stringify(choice)).toMatchObject({ ok: false, kind: "failed" });
        }
        expect(sendPlanMusic).not.toHaveBeenCalled();
    });

    test("says a failure without its reason, which the log has", async () => {
        auth.mockResolvedValue(SESSION);
        const log = vi.spyOn(console, "error").mockImplementation(() => {});
        sendPlanMusic.mockRejectedValue(new Error("SQLITE_BUSY"));
        const result = await sendPlanMusicAction(ST, PLAN);
        expect(result).toMatchObject({ ok: false, kind: "failed" });
        expect(JSON.stringify(result)).not.toContain("SQLITE");
        expect(log).toHaveBeenCalled();
        log.mockRestore();
    });
});
