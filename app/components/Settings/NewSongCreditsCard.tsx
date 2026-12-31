import { SETTINGS_CARD_TITLES } from "@/lib/settingsText";
import NewSongCreditsForm from "./NewSongCreditsForm";
import SettingsCard from "./SettingsCard";

interface NewSongCreditsCardProps {
    /** When labelling new songs automatically was turned on; null while it is off. */
    since: string | null;
}

/**
 * Settings › Copyright: whether the app labels the author of a song added to
 * Planning Center by itself, in the credits convention, when it has one name
 * or two joined by "and" and its copyright text stays the same. It reads
 * only the local database (its value comes from the page), so it never
 * waits.
 */
export default function NewSongCreditsCard({ since }: NewSongCreditsCardProps) {
    return (
        <SettingsCard title={SETTINGS_CARD_TITLES.newSongCredits} headingId="new-song-credits-heading">
            <NewSongCreditsForm since={since} />
        </SettingsCard>
    );
}
