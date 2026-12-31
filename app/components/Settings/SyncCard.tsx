import type { HistorySyncStatus, PcoSongsSyncStatus } from "@/lib/queries/system";
import { describeHistory } from "@/lib/reportsView";
import RunStatus from "./RunStatus";
import SettingsCard from "./SettingsCard";
import SyncNowButton from "./SyncNowButton";

interface SyncCardProps {
    songs: PcoSongsSyncStatus;
    history: HistorySyncStatus;
}

const TEXT_CLASS = "text-sm text-gray-600 dark:text-gray-300";

interface SyncHeadingProps {
    title: string;
    /** How often it runs by itself: "Every 15 minutes". */
    cadence: string;
}

/** What a sync keeps a copy of, and how often it runs by itself. */
function SyncHeading({ title, cadence }: SyncHeadingProps) {
    return (
        <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100">{title}</h3>
            <span className={TEXT_CLASS}>{cadence}</span>
        </div>
    );
}

/**
 * Settings › Data: the app's two copies of Planning Center, the song library
 * and which songs each plan held, each with how its last sync went and Sync
 * now. What a sync changed is on the pages about it (Unmatched, Reports).
 * When the database cannot be read it says so, and leaves the reason to the
 * Database card below.
 */
export default function SyncCard({ songs, history }: SyncCardProps) {
    return (
        <SettingsCard title="Planning Center sync" headingId="sync-heading">
            {songs.ok && history.ok ? (
                <div className="divide-y divide-gray-200 dark:divide-gray-700">
                    <div className="pb-4">
                        <SyncNowButton kind="songs" rowName="song library">
                            <SyncHeading title="Song library" cadence="Every 15 minutes" />
                            <RunStatus run={songs.lastRun} done="Synced" />
                        </SyncNowButton>
                    </div>
                    <div className="pt-4">
                        <SyncNowButton kind="history" rowName="plan history">
                            <SyncHeading title="Plan history" cadence="Daily" />
                            <RunStatus run={history.lastRun} done="Synced" />
                            {history.counts.plans > 0 && (
                                <p className={TEXT_CLASS}>{describeHistory(history.counts)}</p>
                            )}
                        </SyncNowButton>
                    </div>
                </div>
            ) : (
                <p className={TEXT_CLASS}>Unavailable: the database cannot be read.</p>
            )}
        </SettingsCard>
    );
}
