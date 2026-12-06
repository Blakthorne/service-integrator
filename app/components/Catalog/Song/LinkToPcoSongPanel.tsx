"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { linkSongAction } from "@/app/(app)/catalog/songs/linkActions";
import { linkedMessage } from "@/lib/catalog/linkText";
import { PICKER_LIMIT } from "@/lib/catalog/pickers";
import { describePcoSongOption, searchPcoSongOptions } from "@/lib/pcoSongSearch";
import { routes } from "@/lib/routes";
import type { PcoSongOption, PcoSongSuggestion, PlanRef } from "@/lib/songPage";
import { LEFT_OUT_OPTION_TEXT } from "@/lib/songPageText";
import { LINK_CLASS } from "../CatalogCard";
import OptionPicker from "../OptionPicker";
import ActionError from "./ActionError";
import LinkButton from "./LinkButton";
import { SMALL_BUTTON_CLASS } from "./styles";
import { ReasonTag } from "./MatchPanel";
import { useClickAction } from "./useClickAction";

interface LinkToPcoSongPanelProps {
    /** The catalog song to link, and its name for the status line. */
    songId: number;
    songLabel: string;
    /** The Planning Center songs it may be, best first. */
    suggestions: readonly PcoSongSuggestion[];
    /** Every Planning Center song that can be linked, by title. */
    pcoSongs: readonly PcoSongOption[];
    plan: PlanRef | null;
    /** Called once linked, with what to say; the card then refreshes the page. */
    onLinked: (message: string) => void;
}

/** One Planning Center song's name, with a note when linking it puts it back in the catalog. */
function OptionName({ song, link, plan }: { song: PcoSongOption; link: boolean; plan: PlanRef | null }) {
    return (
        <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-gray-900 dark:text-gray-100">
                {link ? (
                    // No prefetch: a song the app has not copied yet is read from Planning Center.
                    <Link prefetch={false} href={routes.catalogPcoSong(song.id, { plan })} className={LINK_CLASS}>
                        {song.title}
                    </Link>
                ) : (
                    song.title
                )}
            </p>
            {(song.author !== null || song.leftOut) && (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                    {[song.author, song.leftOut ? LEFT_OUT_OPTION_TEXT : null].filter(Boolean).join(" · ")}
                </p>
            )}
        </div>
    );
}

/**
 * "Link to a Planning Center song", for a catalog song with no link: the
 * Planning Center songs it may be (each with its reason and Link) and
 * "Choose another Planning Center song" (a search by title and author, with
 * Link). A song left out of the catalog may be linked: that puts it back.
 *
 * Link is called from a click, with its pending state in `useState`
 * (convention 15), one at a time. A refusal shows here as an alert; a
 * success goes out through `onLinked`, and the panel stays pending until the
 * page's refresh replaces it.
 */
export default function LinkToPcoSongPanel({
    songId,
    songLabel,
    suggestions,
    pcoSongs,
    plan,
    onLinked,
}: LinkToPcoSongPanelProps) {
    const pickerId = useId();
    const [pickerOpen, setPickerOpen] = useState(false);
    const [query, setQuery] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);
    const { pending, refusal, run } = useClickAction();
    const busy = pending !== null;
    const result = useMemo(() => searchPcoSongOptions(pcoSongs, query, PICKER_LIMIT), [pcoSongs, query]);

    useEffect(() => {
        if (pickerOpen) {
            inputRef.current?.focus();
        }
    }, [pickerOpen]);

    async function link(song: PcoSongOption) {
        const done = await run(song.id, () => linkSongAction(song.id, songId));
        if (done) {
            onLinked(linkedMessage(song.title, songLabel));
        }
    }

    return (
        <div className="space-y-4">
            {suggestions.length > 0 ? (
                <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Planning Center songs it may be
                    </p>
                    <ul className="divide-y divide-gray-200 dark:divide-gray-700 rounded-md border border-gray-200 dark:border-gray-700">
                        {suggestions.map((song) => (
                            <li
                                key={song.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
                            >
                                <div className="min-w-0 space-y-0.5">
                                    <OptionName song={song} link plan={plan} />
                                    <ReasonTag suggestion={song} />
                                </div>
                                <LinkButton
                                    onLink={() => void link(song)}
                                    songLabel={describePcoSongOption(song)}
                                    pending={pending === song.id}
                                    busy={busy}
                                />
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                    No Planning Center song has a title like this one.
                </p>
            )}

            <button
                type="button"
                aria-expanded={pickerOpen}
                aria-controls={pickerOpen ? pickerId : undefined}
                onClick={() => setPickerOpen((open) => !open)}
                className={SMALL_BUTTON_CLASS}
            >
                {pickerOpen ? "Close the search" : "Choose another Planning Center song"}
            </button>

            {pickerOpen && (
                <div
                    id={pickerId}
                    className="rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-3"
                >
                    <OptionPicker
                        label="Search Planning Center's songs"
                        placeholder="Title or author"
                        query={query}
                        onQueryChange={setQuery}
                        result={result}
                        keyOf={(song) => song.id}
                        inputRef={inputRef}
                        renderOption={(song) => (
                            <div className="flex items-center justify-between gap-3 bg-white dark:bg-gray-800 px-3 py-2">
                                <OptionName song={song} link={false} plan={plan} />
                                <LinkButton
                                    onLink={() => void link(song)}
                                    songLabel={describePcoSongOption(song)}
                                    pending={pending === song.id}
                                    busy={busy}
                                />
                            </div>
                        )}
                    />
                </div>
            )}

            <ActionError refusal={refusal} />
        </div>
    );
}
