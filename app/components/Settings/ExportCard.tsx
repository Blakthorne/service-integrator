import { EXPORT_DESCRIPTION } from "@/lib/catalog/exportText";
import ExportCatalogButton from "./ExportCatalogButton";
import SettingsCard from "./SettingsCard";

/**
 * Settings › Data: the catalog as a JSON file, to keep in git. The card
 * itself reads nothing: the button asks the server for the catalog when it
 * is pressed, so the card never waits and never fails the page.
 */
export default function ExportCard() {
    return (
        <SettingsCard
            title="Export catalog"
            headingId="export-heading"
            description={EXPORT_DESCRIPTION}
        >
            <ExportCatalogButton />
        </SettingsCard>
    );
}
