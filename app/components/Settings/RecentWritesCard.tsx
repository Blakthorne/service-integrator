import Link from "next/link";
import type { WriteLogEntry } from "@/lib/db/writeLog";
import { parsePcoId } from "@/lib/pco";
import { RECENT_WRITES_LIMIT, type RecentWrites } from "@/lib/queries/settings";
import { routes } from "@/lib/routes";
import {
    describeFailureLine,
    describeWrite,
    type WriteDescription,
    type WriteOutcome,
} from "@/lib/writeLogText";
import LocalTime from "../ui/LocalTime";
import SettingsCard from "./SettingsCard";
import StatusText from "./StatusText";

interface RecentWritesCardProps {
    recent: RecentWrites;
}

/** Whether a write was made: "OK" in green, or "Failed" in red, in words as well as colour. */
function Outcome({ outcome }: { outcome: WriteOutcome }) {
    return outcome.ok ? (
        <StatusText tone="ok">OK</StatusText>
    ) : (
        <StatusText tone="error">Failed</StatusText>
    );
}

/**
 * Where a write was made: a link to the plan when the log's ids are ones
 * `parsePcoId` accepts (they come from the database, but every id is checked
 * before it reaches a route builder, convention 19), and the item in it when
 * the write made or changed one, else the log's own words for it. Plan pages
 * are data-heavy, so these links do not prefetch (convention 13). A link sits
 * in a line of text, where blue against the grey around it is under the 3:1
 * a link needs (1.4:1 in light mode, 1.0:1 in dark) to be told apart by
 * colour alone, so it is underlined.
 */
function Place({ place, target }: Pick<WriteDescription, "place" | "target">) {
    if (place === null) {
        return <>{target}</>;
    }
    const serviceTypeId = parsePcoId(place.serviceTypeId);
    const planId = parsePcoId(place.planId);
    return (
        <>
            {serviceTypeId !== null && planId !== null ? (
                <Link
                    href={routes.plan(serviceTypeId, planId)}
                    prefetch={false}
                    className="text-blue-600 underline underline-offset-2 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                >
                    Plan {planId}
                </Link>
            ) : (
                <>Plan {place.planId}</>
            )}
            {place.itemId !== null && <>, item {place.itemId}</>}
        </>
    );
}

/** One row of the log: what and how it went, then where and when. */
function WriteRow({ entry }: { entry: WriteLogEntry }) {
    const { what, detail, place, target, outcome } = describeWrite(entry);
    return (
        <li className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-x-4">
                <p className="min-w-0 text-sm font-medium text-gray-900 dark:text-gray-100 break-words">
                    {what}
                </p>
                <div className="shrink-0">
                    <Outcome outcome={outcome} />
                </div>
            </div>
            {detail && (
                <p className="text-sm text-gray-700 dark:text-gray-300 break-words">{detail}</p>
            )}
            <p className="text-sm text-gray-600 dark:text-gray-400 break-words">
                <LocalTime iso={entry.at} /> · <Place place={place} target={target} />
            </p>
            {!outcome.ok && (
                <p className="mt-1 text-sm text-red-700 dark:text-red-300 break-words">
                    {describeFailureLine(outcome)}
                </p>
            )}
        </li>
    );
}

/**
 * Settings › Activity: the latest rows of the write log
 * (`RECENT_WRITES_LIMIT`), newest first, each with what was done, whether
 * Planning Center or Shepherd's Message made the change or why it did not,
 * and to which plan and item and when (in the viewer's time zone). The log holds the emails the
 * app sent too (to whom and with what subject, never the text), so a plan's
 * email can be checked here. It reads only the local database; when the log
 * cannot be read it says so.
 */
export default function RecentWritesCard({ recent }: RecentWritesCardProps) {
    return (
        <SettingsCard
            title="Changes and emails sent"
            headingId="recent-writes-heading"
            status={
                <span className="text-sm text-gray-600 dark:text-gray-300">
                    Last {RECENT_WRITES_LIMIT}
                </span>
            }
        >
            {!recent.ok ? (
                <p className="text-sm text-gray-700 dark:text-gray-300 break-words">
                    The log cannot be read: {recent.error}
                </p>
            ) : recent.writes.length === 0 ? (
                <p className="text-sm text-gray-600 dark:text-gray-300">Nothing yet</p>
            ) : (
                <ol role="list" className="divide-y divide-gray-200 dark:divide-gray-700">
                    {recent.writes.map((entry) => (
                        <WriteRow key={entry.id} entry={entry} />
                    ))}
                </ol>
            )}
        </SettingsCard>
    );
}
