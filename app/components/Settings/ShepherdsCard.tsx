import type { ServiceTypesRead } from "@/lib/queries/settings";
import type { ShepherdsChoices } from "@/lib/queries/shepherds";
import type { AppSettings } from "@/lib/settings";
import { SERVICE_TYPES_UNAVAILABLE_TEXT, SETTINGS_CARD_TITLES } from "@/lib/settingsText";
import type { ShepherdsStatus } from "@/lib/shepherds";
import { shepherdsRows } from "@/lib/shepherdsText";
import { FormNotice } from "../Catalog/SongForm/Fields";
import SettingsCard, { SettingsCardFallback } from "./SettingsCard";
import ShepherdsForm from "./ShepherdsForm";
import StatusText from "./StatusText";

const HEADING_ID = "shepherds-heading";
const DESCRIPTION = "Where a plan's copyright text goes.";

/** What the card shows while Shepherd's Message and Planning Center are asked for what there is. */
export function ShepherdsCardFallback() {
    return (
        <SettingsCardFallback
            title={SETTINGS_CARD_TITLES.shepherds}
            headingId={HEADING_ID}
            label="Reading the services from Shepherd's Message…"
        />
    );
}

interface ShepherdsCardProps {
    settings: AppSettings;
    /** Whether the server has a key (`getShepherdsStatus`: it reads only the environment). */
    status: ShepherdsStatus;
    /** The service types, and what Shepherd's Message has: neither read rejects. */
    serviceTypes: Promise<ServiceTypesRead>;
    choices: Promise<ShepherdsChoices>;
}

/**
 * Settings › Live stream: the field in Shepherd's Message that a plan's music
 * goes in, and the service each service type's plans go to. It
 * opens on a suggestion for each that is not chosen yet, which counts for
 * nothing until it is saved. When either system cannot be reached it says so,
 * and what is saved stays.
 */
export default async function ShepherdsCard({
    settings,
    status,
    serviceTypes,
    choices,
}: ShepherdsCardProps) {
    if (!status.configured) {
        return (
            <SettingsCard
                title={SETTINGS_CARD_TITLES.shepherds}
                headingId={HEADING_ID}
                description={DESCRIPTION}
                status={<StatusText tone="warning">Not set up</StatusText>}
            >
                <FormNotice tone="warning">
                    <p>It is not set up on the server. {status.problem}</p>
                    <p>
                        An owner of the church makes the key there, in Settings, API keys: Create a
                        key, Choose exactly what it can do, Change live stream details.
                    </p>
                </FormNotice>
            </SettingsCard>
        );
    }
    const [types, there] = await Promise.all([serviceTypes, choices]);
    const view = shepherdsRows({
        serviceTypes: types.ok ? types.serviceTypes : [],
        services: there.ok ? there.services : [],
        fields: there.ok ? there.fields : [],
        savedField: settings.shepherdsField,
        savedServices: settings.shepherdsServices,
    });
    return (
        <SettingsCard
            title={SETTINGS_CARD_TITLES.shepherds}
            headingId={HEADING_ID}
            description={DESCRIPTION}
            status={
                there.ok ? (
                    <StatusText tone="ok">Connected</StatusText>
                ) : (
                    <StatusText tone="warning">Not answering</StatusText>
                )
            }
        >
            {!there.ok && (
                <div className="mb-4">
                    <FormNotice tone="warning">
                        <p>
                            Shepherd&apos;s Message could not be read, so only what is saved is
                            listed.
                        </p>
                        <p className="break-words">{there.error}</p>
                    </FormNotice>
                </div>
            )}
            {!types.ok && (
                <div className="mb-4">
                    <FormNotice tone="warning">
                        <p>{SERVICE_TYPES_UNAVAILABLE_TEXT}</p>
                        <p className="break-words">{types.error}</p>
                    </FormNotice>
                </div>
            )}
            {there.ok && there.fields.length === 0 && (
                <div className="mb-4">
                    <FormNotice tone="warning">
                        <p>
                            The church has no field of its own there yet. Add one, such as Music, to
                            the livestream&apos;s description in Shepherd&apos;s Message, in
                            Settings, Live stream, Titles and descriptions.
                        </p>
                    </FormNotice>
                </div>
            )}
            <ShepherdsForm view={view} />
        </SettingsCard>
    );
}
