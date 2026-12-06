"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
    leaveOutAction,
    linkSongAction,
} from "@/app/(app)/catalog/songs/linkActions";
import { buttonClasses } from "@/app/components/ui/buttonClasses";
import {
    LINK_REASON_DESCRIPTIONS,
    LINK_REASON_LABELS,
    ignoredMessage,
    linkedMessage,
} from "@/lib/catalog/linkText";
import { songOptionLabel } from "@/lib/catalog/pickers";
import type { CatalogSongOption, LinkSuggestion } from "@/lib/domain";
import { routes } from "@/lib/routes";
import { LINK_CLASS } from "../CatalogCard";
import EntryLabels from "../EntryLabels";
import ActionError from "./ActionError";
import LinkButton from "./LinkButton";
import SongPicker from "./SongPicker";
import { useClickAction } from "./useClickAction";

interface MatchPanelProps {
    /** The Planning Center song to match. */
    pcoSong: { id: string; title: string };
    /** The catalog songs it may be, best first. */
    suggestions: readonly LinkSuggestion[];
    /** Every catalog song, by title, for the search and for naming the song linked. */
    catalogSongs: readonly CatalogSongOption[];
    /** Where the new-song form goes back to afterwards (a path `safeCallbackUrl` accepts). */
    returnTo: string;
    /** Called once the song is linked, with the catalog song and what to say. */
    onLinked: (linked: { songId: number; message: string }) => void;
    /** Called once the song is left out of the catalog, with what to say. */
    onLeftOut: (message: string) => void;
}

/** The look of a secondary action that is a link, such as "Add to the catalog". */
const SECONDARY_LINK_CLASS =
    "px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors";

/** The key of the pending Leave out call; a Link's key is its song's id. */
const LEAVE_OUT = "leave-out";

/** A suggestion's reason, as a small tag (the song page's other direction uses it too) with its explanation as a tooltip. */
export function ReasonTag({ suggestion }: { suggestion: Pick<LinkSuggestion, "reason"> }) {
    return (
        <span
            title={LINK_REASON_DESCRIPTIONS[suggestion.reason]}
            className="inline-flex shrink-0 items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-300"
        >
            {LINK_REASON_LABELS[suggestion.reason]}
        </span>
    );
}

/**
 * What can be done with a Planning Center song that is not in the catalog:
 * the catalog songs it may be (each with its reason and Link, or a note
 * when that song is linked to another Planning Center song), "Choose
 * another song" (a search over every catalog song, with Link), "Add to the
 * catalog" (the new-song form, prefilled from it) and "Leave out of the
 * catalog". Reconcile's rows and the song page share it, each in a frame of
 * its own.
 *
 * Link and Leave out are called from clicks, with their pending state in
 * `useState` (convention 15): one at a time. A refusal shows here, as an
 * alert; a success goes out through `onLinked` or `onLeftOut`, and the
 * panel stays pending, since its frame then removes it or navigates away.
 */
export default function MatchPanel({
    pcoSong,
    suggestions,
    catalogSongs,
    returnTo,
    onLinked,
    onLeftOut,
}: MatchPanelProps) {
    const pickerId = useId();
    const [pickerOpen, setPickerOpen] = useState(false);
    const { pending, refusal, run } = useClickAction();
    const busy = pending !== null;

    async function link(songId: number, songLabel: string) {
        const done = await run(String(songId), () => linkSongAction(pcoSong.id, songId));
        if (done) {
            onLinked({ songId: done.songId, message: linkedMessage(pcoSong.title, songLabel) });
        }
    }

    async function leaveOut() {
        const done = await run(LEAVE_OUT, () => leaveOutAction(pcoSong.id));
        if (done) {
            onLeftOut(ignoredMessage(pcoSong.title));
        }
    }

    const pendingSongId = pending !== null && pending !== LEAVE_OUT ? Number(pending) : null;

    return (
        <div className="space-y-4">
            {suggestions.length > 0 ? (
                <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Catalog songs it may be
                    </p>
                    <ul className="divide-y divide-gray-200 dark:divide-gray-700 rounded-md border border-gray-200 dark:border-gray-700">
                        {suggestions.map((suggestion) => {
                            const label = songOptionLabel(suggestion);
                            return (
                                <li
                                    key={suggestion.songId}
                                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
                                >
                                    <div className="min-w-0 space-y-0.5">
                                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                            {/* Default prefetch: a song's page reads the local database (convention 13). */}
                                            <Link
                                                href={routes.catalogSong(suggestion.songId)}
                                                className={`font-medium ${LINK_CLASS}`}
                                            >
                                                {label}
                                            </Link>
                                            <ReasonTag suggestion={suggestion} />
                                        </p>
                                        <div className="text-sm text-gray-600 dark:text-gray-400">
                                            <EntryLabels entries={suggestion.entries} />
                                        </div>
                                    </div>
                                    {suggestion.pcoSongId === null ? (
                                        <LinkButton
                                            onLink={() => void link(suggestion.songId, label)}
                                            songLabel={label}
                                            pending={pendingSongId === suggestion.songId}
                                            busy={busy}
                                        />
                                    ) : (
                                        <p className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                                            Linked to another Planning Center song
                                        </p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                    No catalog song has a title like this one.
                </p>
            )}

            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    aria-expanded={pickerOpen}
                    aria-controls={pickerOpen ? pickerId : undefined}
                    onClick={() => setPickerOpen((open) => !open)}
                    className={`${SECONDARY_LINK_CLASS} cursor-pointer`}
                >
                    {pickerOpen ? "Close the search" : "Choose another song"}
                </button>
                {/* No prefetch: the form loads every hymn and tune. */}
                <Link
                    prefetch={false}
                    href={routes.catalogSongNew({ pcoSongId: pcoSong.id, returnTo })}
                    className={SECONDARY_LINK_CLASS}
                >
                    Add to the catalog
                </Link>
                <button
                    type="button"
                    aria-disabled={busy}
                    onClick={() => {
                        if (!busy) {
                            void leaveOut();
                        }
                    }}
                    className={buttonClasses("secondary", busy)}
                >
                    {pending === LEAVE_OUT ? "Leaving out…" : "Leave out of the catalog"}
                </button>
            </div>

            {pickerOpen && (
                <SongPicker
                    id={pickerId}
                    catalogSongs={catalogSongs}
                    onLink={(songId, songLabel) => void link(songId, songLabel)}
                    pendingSongId={pendingSongId}
                    busy={busy}
                />
            )}

            <ActionError refusal={refusal} />
        </div>
    );
}
