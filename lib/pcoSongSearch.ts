import { PICKER_LIMIT, type PickerMatches } from "./catalog/pickers";
import { foldForSearch } from "./catalog/filter";
import type { PcoSongOption } from "./songPage";

/**
 * The search of the song page's "Choose another Planning Center song". Pure
 * and safe on both sides (it imports only a type of lib/songPage.ts): the
 * page sends its options once, and the browser searches them as the person
 * types.
 */

/** A Planning Center song's name for a button, a status line or a screen reader: its title, with its author when it has one. */
export function describePcoSongOption(song: Pick<PcoSongOption, "title" | "author">): string {
    return song.author === null ? song.title : `${song.title} (${song.author})`;
}

/**
 * The Planning Center songs whose title or author has every word of
 * `query`, in any order, as the songs list searches (`foldForSearch`): best
 * first (the title is the query, the title starts with it, the rest), at most
 * `limit`. A search with no letters or digits finds nothing.
 */
export function searchPcoSongOptions(
    options: readonly PcoSongOption[],
    query: string,
    limit = PICKER_LIMIT
): PickerMatches<PcoSongOption> {
    const folded = foldForSearch(query);
    if (folded === "") {
        return { matches: [], total: 0 };
    }
    const words = folded.split(" ");
    const ranked: { option: PcoSongOption; rank: number }[] = [];
    for (const option of options) {
        const title = foldForSearch(option.title);
        const text = `${title}\n${foldForSearch(option.author ?? "")}`;
        if (words.every((word) => text.includes(word))) {
            ranked.push({ option, rank: title === folded ? 0 : title.startsWith(folded) ? 1 : 2 });
        }
    }
    // Array.prototype.sort is stable: each rank keeps the options' order (by title).
    ranked.sort((a, b) => a.rank - b.rank);
    return { matches: ranked.slice(0, limit).map(({ option }) => option), total: ranked.length };
}
