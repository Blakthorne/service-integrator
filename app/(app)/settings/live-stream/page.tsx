import type { Metadata } from "next";
import { Suspense } from "react";
import SettingsIssuesCard from "@/app/components/Settings/SettingsIssuesCard";
import ShepherdsCard, { ShepherdsCardFallback } from "@/app/components/Settings/ShepherdsCard";
import { withDeadline } from "@/lib/deadline";
import { getSettings, getSettingsIssues, readServiceTypes } from "@/lib/queries/settings";
import { getShepherdsStatus, readShepherdsChoices } from "@/lib/queries/shepherds";
import { PCO_WAIT_MS, pcoTimedOutReason } from "@/lib/settingsText";

export const metadata: Metadata = { title: "Live stream · Settings" };

/**
 * Settings › Live stream: where in Shepherd's Message a plan's music goes. It
 * needs what is there and Planning Center's service types: it starts both
 * reads before it renders (neither rejects), and the card waits for them
 * under its own Suspense boundary and a deadline, as the Schedule page's card
 * does (see there for why).
 */
export default function LiveStreamSettingsPage() {
    const { settings, error } = getSettings();
    const serviceTypes = withDeadline(readServiceTypes(), PCO_WAIT_MS, () => ({
        ok: false as const,
        error: pcoTimedOutReason(PCO_WAIT_MS),
    }));
    const choices = withDeadline(readShepherdsChoices(), PCO_WAIT_MS, () => ({
        ok: false as const,
        error: "Shepherd's Message did not answer in time.",
    }));

    return (
        <>
            <SettingsIssuesCard issues={getSettingsIssues()} error={error} />
            <Suspense fallback={<ShepherdsCardFallback />}>
                <ShepherdsCard
                    settings={settings}
                    status={getShepherdsStatus()}
                    serviceTypes={serviceTypes}
                    choices={choices}
                />
            </Suspense>
        </>
    );
}
