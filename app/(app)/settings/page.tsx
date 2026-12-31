import type { Metadata } from "next";
import CopyrightCard from "@/app/components/Settings/CopyrightCard";
import CreditsCard from "@/app/components/Settings/CreditsCard";
import NewSongCreditsCard from "@/app/components/Settings/NewSongCreditsCard";
import SettingsIssuesCard from "@/app/components/Settings/SettingsIssuesCard";
import { getCreditLabelSets } from "@/lib/queries/credits";
import { getSettings, getSettingsIssues } from "@/lib/queries/settings";

export const metadata: Metadata = { title: "Copyright · Settings" };

/**
 * Settings › Copyright, the section `/settings` opens on: the CCLI license
 * number, the credit roles, and whether new songs' authors are labelled
 * automatically. Everything it reads is in the local database, which is
 * quick, and no query throws, so it has no loading or error boundary.
 */
export default function CopyrightSettingsPage() {
    const { settings, error } = getSettings();
    const labelSets = getCreditLabelSets();

    return (
        <>
            <SettingsIssuesCard issues={getSettingsIssues()} error={error} />
            <CopyrightCard ccliLicenseNumber={settings.ccliLicenseNumber} />
            <CreditsCard
                creditRoles={settings.creditRoles}
                creditPhrases={settings.creditPhrases}
                labelSets={labelSets.error === null ? labelSets.sets : null}
            />
            <NewSongCreditsCard since={settings.creditAutoLabelSince} />
        </>
    );
}
