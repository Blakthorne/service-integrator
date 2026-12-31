import type { SyncRun } from "@/lib/db/syncRuns";
import { describeRun } from "@/lib/settingsText";
import LocalTime from "../ui/LocalTime";
import StatusText from "./StatusText";

interface RunStatusProps {
    /** The latest run, finished or not, or null before the first. */
    run: SyncRun | null;
    /** The word for a run that worked: "Synced", "Backed up". */
    done: string;
}

/**
 * A background job's latest run in one line, "● Synced Dec 31, 2026, 3:10 AM",
 * with why when it failed (`describeRun`). `SyncRunStatus` says more, on the
 * pages that are about what a run did.
 */
export default function RunStatus({ run, done }: RunStatusProps) {
    const { tone, words, at, reason } = describeRun(run, done);
    return (
        <StatusText tone={tone}>
            {words}
            {at !== null && (
                <>
                    {" "}
                    <LocalTime iso={at} />
                </>
            )}
            {reason !== null && <>: {reason}</>}
        </StatusText>
    );
}
