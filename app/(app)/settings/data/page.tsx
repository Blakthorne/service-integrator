import type { Metadata } from "next";
import DatabaseCard from "@/app/components/Settings/DatabaseCard";
import ExportCard from "@/app/components/Settings/ExportCard";
import SyncCard from "@/app/components/Settings/SyncCard";
import {
    getDatabaseStatus,
    getLastHistorySync,
    getLastPcoSongsSync,
} from "@/lib/queries/system";

export const metadata: Metadata = { title: "Data · Settings" };

/**
 * Settings › Data: the syncs from Planning Center, each with Sync now; the
 * database and its backups; and the catalog's export. It reads only the
 * local database, and no query throws: a database that cannot be opened is
 * what the Database card is there to say.
 */
export default function DataSettingsPage() {
    return (
        <>
            <SyncCard songs={getLastPcoSongsSync()} history={getLastHistorySync()} />
            <DatabaseCard status={getDatabaseStatus()} />
            <ExportCard />
        </>
    );
}
