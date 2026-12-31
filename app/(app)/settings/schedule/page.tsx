import type { Metadata } from "next";
import { Suspense } from "react";
import RepeatWarningsCard from "@/app/components/Settings/RepeatWarningsCard";
import ScheduleTextCard, {
    ScheduleTextCardFallback,
} from "@/app/components/Settings/ScheduleTextCard";
import SettingsIssuesCard from "@/app/components/Settings/SettingsIssuesCard";
import { withDeadline } from "@/lib/deadline";
import { getSettings, getSettingsIssues, readServiceTypes } from "@/lib/queries/settings";
import { PCO_WAIT_MS, pcoTimedOutReason } from "@/lib/settingsText";

export const metadata: Metadata = { title: "Schedule · Settings" };

/**
 * Settings › Schedule: the schedule text's header labels and number
 * separator, and the repeat warnings.
 *
 * It needs Planning Center, for the service types the header labels are for:
 * it starts that read before it renders (`readServiceTypes`, which never
 * rejects) and the Schedule text card waits for it under its own Suspense
 * boundary, so the rest of the page is on screen at once and Planning Center
 * being slow or down never holds back, or fails, the page. So the page has no
 * loading or error boundary of its own.
 *
 * The wait has a deadline (`PCO_WAIT_MS`). While the page's response is
 * still open, a navigation away from it waits too, and a Planning Center
 * that hangs can take 15 s: it must not hold the page, or the way out of
 * it, for that long. When the deadline passes the card says that Planning
 * Center did not answer, as it does when it fails.
 */
export default function ScheduleSettingsPage() {
    const { settings, error } = getSettings();
    const serviceTypes = withDeadline(readServiceTypes(), PCO_WAIT_MS, () => ({
        ok: false as const,
        error: pcoTimedOutReason(PCO_WAIT_MS),
    }));

    return (
        <>
            <SettingsIssuesCard issues={getSettingsIssues()} error={error} />
            <Suspense fallback={<ScheduleTextCardFallback />}>
                <ScheduleTextCard settings={settings} serviceTypes={serviceTypes} />
            </Suspense>
            <RepeatWarningsCard repeatWarningWeeks={settings.repeatWarningWeeks} />
        </>
    );
}
