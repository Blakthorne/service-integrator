import type { Metadata } from "next";
import EmailCard from "@/app/components/Settings/EmailCard";
import SettingsIssuesCard from "@/app/components/Settings/SettingsIssuesCard";
import { getEmailStatus } from "@/lib/queries/email";
import { getSettings, getSettingsIssues } from "@/lib/queries/settings";

export const metadata: Metadata = { title: "Email · Settings" };

/**
 * Settings › Email: who a plan's email goes to, its subject, and whether the
 * server can send at all. It reads the local database and the server's
 * environment, and no query throws.
 */
export default function EmailSettingsPage() {
    const { settings, error } = getSettings();

    return (
        <>
            <SettingsIssuesCard issues={getSettingsIssues()} error={error} />
            <EmailCard
                recipients={settings.emailRecipients}
                subjectTemplate={settings.emailSubjectTemplate}
                status={getEmailStatus()}
            />
        </>
    );
}
