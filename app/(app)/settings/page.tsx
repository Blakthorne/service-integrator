import type { Metadata } from "next";
import { Suspense } from "react";
import CopyrightCard from "@/app/components/Settings/CopyrightCard";
import CreditsCard from "@/app/components/Settings/CreditsCard";
import DataCard from "@/app/components/Settings/DataCard";
import DatabaseCard from "@/app/components/Settings/DatabaseCard";
import EmailCard from "@/app/components/Settings/EmailCard";
import HistorySyncCard from "@/app/components/Settings/HistorySyncCard";
import PcoSyncCard from "@/app/components/Settings/PcoSyncCard";
import RecentWritesCard from "@/app/components/Settings/RecentWritesCard";
import NewSongCreditsCard from "@/app/components/Settings/NewSongCreditsCard";
import RepeatWarningsCard from "@/app/components/Settings/RepeatWarningsCard";
import ScheduleTextCard, {
    ScheduleTextCardFallback,
} from "@/app/components/Settings/ScheduleTextCard";
import SettingsIssuesCard from "@/app/components/Settings/SettingsIssuesCard";
import ShepherdsCard, { ShepherdsCardFallback } from "@/app/components/Settings/ShepherdsCard";
import PageHeader from "@/app/components/ui/PageHeader";
import { withDeadline } from "@/lib/deadline";
import { getCreditLabelSets } from "@/lib/queries/credits";
import { getEmailStatus } from "@/lib/queries/email";
import { getShepherdsStatus, readShepherdsChoices } from "@/lib/queries/shepherds";
import {
    getRecentWrites,
    getSettings,
    getSettingsIssues,
    readServiceTypes,
} from "@/lib/queries/settings";
import {
    getDatabaseStatus,
    getLastHistorySync,
    getLastPcoSongsSync,
} from "@/lib/queries/system";
import { PCO_WAIT_MS, pcoTimedOutReason } from "@/lib/settingsText";

export const metadata: Metadata = { title: "Settings" };

/**
 * The Settings page. The everyday settings come first, a card and a form
 * each (Copyright, Credits, New songs' credits, Schedule text, Repeat
 * warnings, Email), then what the app has written to Planning Center, then
 * the song sync, the plan history sync and the database.
 *
 * The Data card, last, exports the catalog as a JSON file. Everything
 * else reads the local database (and, for the Email card, the server's
 * environment), which is quick, and no query throws.
 * The Schedule text card also needs Planning Center, for the service types:
 * the page starts that read before it renders (`readServiceTypes`, which
 * never rejects) and the card waits for it under its own Suspense boundary,
 * so the rest of the page is on screen at once and Planning Center being
 * slow or down never holds back, or fails, the page. So the page has no
 * loading or error boundary of its own.
 *
 * The wait has a deadline (`PCO_WAIT_MS`). While the page's response is
 * still open, a navigation away from it waits too, and a Planning Center
 * that hangs can take 15 s: it must not hold the page, or the way out of
 * it, for that long. When the deadline passes the card says that Planning
 * Center did not answer, as it does when it fails.
 */
export default function SettingsPage() {
    const { settings, error } = getSettings();
    const labelSets = getCreditLabelSets();
    const issues = getSettingsIssues();
    const recentWrites = getRecentWrites();
    const status = getDatabaseStatus();
    const sync = getLastPcoSongsSync();
    const historySync = getLastHistorySync();
    const emailStatus = getEmailStatus();
    const serviceTypes = withDeadline(readServiceTypes(), PCO_WAIT_MS, () => ({
        ok: false as const,
        error: pcoTimedOutReason(PCO_WAIT_MS),
    }));
    const shepherdsChoices = withDeadline(readShepherdsChoices(), PCO_WAIT_MS, () => ({
        ok: false as const,
        error: "Shepherd's Message did not answer in time.",
    }));

    return (
        <div className="font-sans">
            <PageHeader
                title="Settings"
                description="The text the app writes, the email it sends, what it writes to Planning Center, the song and plan history syncs, the database and an export of the catalog."
            />
            <div className="space-y-6">
                <SettingsIssuesCard issues={issues} error={error} />
                <CopyrightCard ccliLicenseNumber={settings.ccliLicenseNumber} />
                <CreditsCard
                    creditRoles={settings.creditRoles}
                    creditPhrases={settings.creditPhrases}
                    labelSets={labelSets.error === null ? labelSets.sets : null}
                />
                <NewSongCreditsCard since={settings.creditAutoLabelSince} />
                <Suspense fallback={<ScheduleTextCardFallback />}>
                    <ScheduleTextCard settings={settings} serviceTypes={serviceTypes} />
                </Suspense>
                <RepeatWarningsCard repeatWarningWeeks={settings.repeatWarningWeeks} />
                <EmailCard
                    recipients={settings.emailRecipients}
                    subjectTemplate={settings.emailSubjectTemplate}
                    status={emailStatus}
                />
                <Suspense fallback={<ShepherdsCardFallback />}>
                    <ShepherdsCard
                        settings={settings}
                        status={getShepherdsStatus()}
                        serviceTypes={serviceTypes}
                        choices={shepherdsChoices}
                    />
                </Suspense>
                <RecentWritesCard recent={recentWrites} />
                <PcoSyncCard status={sync} />
                <HistorySyncCard status={historySync} />
                <DatabaseCard status={status} />
                <DataCard />
            </div>
        </div>
    );
}
