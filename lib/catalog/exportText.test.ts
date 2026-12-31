import { describe, expect, test } from "vitest";
import {
    EXPORT_BUTTON_LABEL,
    EXPORT_DESCRIPTION,
    EXPORT_FAILED_MESSAGE,
    describeExported,
} from "./exportText";

describe("the export's words", () => {
    test("the button is named for what it downloads", () => {
        expect(EXPORT_BUTTON_LABEL).toBe("Download JSON");
    });

    test("the description says what is in one, and that it does not stand in for a backup", () => {
        for (const part of ["Books", "hymns", "tunes", "songs"]) {
            expect(EXPORT_DESCRIPTION).toContain(part);
        }
        expect(EXPORT_DESCRIPTION).toContain("Not a full backup");
    });

    test("a failure says nothing was downloaded", () => {
        expect(EXPORT_FAILED_MESSAGE).toContain("nothing was downloaded");
    });

    test("names the file that was downloaded", () => {
        expect(describeExported("catalog-2026-10-04.json")).toBe("Downloaded catalog-2026-10-04.json.");
    });
});
