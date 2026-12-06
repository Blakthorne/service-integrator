import { describe, expect, test } from "vitest";
import { itemRedirectTarget } from "./itemRedirect";

const PLAN = { serviceTypeId: "1405391", planId: "81234567" };
const items = [
    { id: "91000001", song: { id: "26000001" } },
    { id: "91000002", song: null },
] as unknown as Parameters<typeof itemRedirectTarget>[0];

describe("itemRedirectTarget", () => {
    test("a song item goes to its song page, with the plan", () => {
        expect(itemRedirectTarget(items, PLAN, "91000001")).toBe(
            "/catalog/songs/pco/26000001?plan=1405391-81234567"
        );
    });

    test("an item with no song goes to the plan", () => {
        expect(itemRedirectTarget(items, PLAN, "91000002")).toBe("/plans/1405391/81234567");
    });

    test("an id the plan does not have goes to the plan", () => {
        expect(itemRedirectTarget(items, PLAN, "99999999")).toBe("/plans/1405391/81234567");
    });
});
