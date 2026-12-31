import { describe, expect, test } from "vitest";
import { openDatabase } from "../connection";
import { migrate } from "../migrate";
import { MIGRATIONS } from ".";

describe("0010_shepherds_sends", () => {
    test("adds its table to a database that has every migration before it", () => {
        const db = openDatabase(":memory:");
        const at = MIGRATIONS.findIndex(({ id }) => id === "0010_shepherds_sends");
        migrate(db, MIGRATIONS.slice(0, at));
        expect(migrate(db).applied).toContain("0010_shepherds_sends");
        const columns = db
            .prepare("SELECT name FROM pragma_table_info('shepherds_sends') ORDER BY cid")
            .all()
            .map((row) => String(row.name));
        expect(columns).toEqual([
            "plan_id",
            "stream_id",
            "stream_name",
            "stream_date",
            "field_id",
            "text",
            "version",
            "sent_at",
        ]);
        db.close();
    });
});
