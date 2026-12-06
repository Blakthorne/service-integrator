"use client";

import Link from "next/link";
import { formatLastScheduled } from "@/lib/catalog/lastScheduled";
import type { CatalogSongOption, UnlinkedPcoSong } from "@/lib/domain";
import { routes } from "@/lib/routes";
import { LINK_CLASS } from "../CatalogCard";
import MatchPanel from "../Song/MatchPanel";
import PcoSongWebLink from "./PcoSongWebLink";

interface UnlinkedSongRowProps {
    row: UnlinkedPcoSong;
    /** Every catalog song, by title, for the picker and for naming the song linked. */
    catalogSongs: readonly CatalogSongOption[];
    /** The id of the row's heading, where focus goes when the row above it leaves. */
    headingId: string;
    /** Called once the row's song is linked or left out (it then leaves the list), with what to say. */
    onResolved: (pcoSongId: string, message: string) => void;
}

/**
 * A Planning Center song with no catalog song, on Unmatched (Reconcile): its
 * title, author and when it was last scheduled, and the `MatchPanel` for
 * what can be done with it. This is the row's frame; once the panel links
 * the song or leaves it out, the row leaves the list (the action
 * revalidates the page), so it tells the list first (`onResolved`), which
 * says what was done and moves focus on. A refusal stays in the panel.
 */
export default function UnlinkedSongRow({
    row,
    catalogSongs,
    headingId,
    onResolved,
}: UnlinkedSongRowProps) {
    const { pcoSong, suggestions } = row;
    const scheduled = formatLastScheduled(pcoSong.lastScheduledAt);
    const details = [
        pcoSong.author,
        scheduled ? `last scheduled ${scheduled}` : "never scheduled",
        pcoSong.hidden ? "hidden in Planning Center" : null,
    ].filter(Boolean);

    return (
        <article
            aria-labelledby={headingId}
            className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4 sm:p-5 space-y-4"
        >
            <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                    <h3
                        id={headingId}
                        tabIndex={-1}
                        className="text-lg font-semibold text-gray-900 dark:text-gray-100 focus:outline-none"
                    >
                        {/* No prefetch: a song the app has not copied is read from Planning Center (convention 13). */}
                        <Link
                            prefetch={false}
                            href={routes.catalogPcoSong(pcoSong.id)}
                            className={LINK_CLASS}
                        >
                            {pcoSong.title}
                        </Link>
                    </h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{details.join(" · ")}</p>
                </div>
                <PcoSongWebLink pcoSongId={pcoSong.id} />
            </header>

            <MatchPanel
                pcoSong={pcoSong}
                suggestions={suggestions}
                catalogSongs={catalogSongs}
                returnTo={routes.catalogReconcile()}
                onLinked={({ message }) => onResolved(pcoSong.id, message)}
                onLeftOut={(message) => onResolved(pcoSong.id, message)}
            />
        </article>
    );
}
