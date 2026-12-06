import LocalTime from "@/app/components/ui/LocalTime";
import { formatLastScheduled } from "@/lib/catalog/lastScheduled";
import type { PcoLibrarySong } from "@/lib/domain";
import { CardField, NoValue } from "../CatalogCard";

interface PcoSongFieldsProps {
    song: PcoLibrarySong;
    /** When a sync found the song gone from Planning Center; null while it is there. */
    removedAt: string | null;
}

/** A text value, or "Not recorded". */
function Recorded({ value }: { value: string | number | null }) {
    return value === null || value === "" ? <NoValue>Not recorded</NoValue> : <>{value}</>;
}

/** The Planning Center song's fields, as the app has them (or read live): everything its card lists. */
export default function PcoSongFields({ song, removedAt }: PcoSongFieldsProps) {
    const scheduled = formatLastScheduled(song.lastScheduledAt);
    return (
        <>
            <CardField label="Song">
                {song.title}
                {removedAt && (
                    <span className="block text-sm text-amber-700 dark:text-amber-300">
                        Deleted from Planning Center, <LocalTime iso={removedAt} />
                    </span>
                )}
                {song.hidden && <NoValue> (hidden in Planning Center)</NoValue>}
            </CardField>
            <CardField label="Author">
                <Recorded value={song.author} />
            </CardField>
            <CardField label="CCLI number">
                <Recorded value={song.ccliNumber} />
            </CardField>
            <CardField label="Copyright">
                <Recorded value={song.copyright} />
            </CardField>
            <CardField label="Administration">
                <Recorded value={song.admin} />
            </CardField>
            <CardField label="Themes">
                <Recorded value={song.themes} />
            </CardField>
            <CardField label="Last scheduled">{scheduled ?? <NoValue>Never</NoValue>}</CardField>
        </>
    );
}
