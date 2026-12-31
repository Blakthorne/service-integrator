/**
 * What the lists with Move up and Move down buttons need to slide a row to
 * its new place (`ui/useMoveAnimation`): whether a list was put in another
 * order, and how far each of its rows has to travel. Pure.
 */

/** A list's rows as they were last laid out: each one's key, and how far its top is below the first row's. */
export interface RowLayout {
    keys: readonly (string | number)[];
    tops: readonly number[];
}

/**
 * How far above (-) or below (+) its new place each row of `after` was in
 * `before`, in pixels and in the order of `after`; null when the list was
 * not just put in another order. A row that comes or goes is not a move, so
 * nothing slides then: the page under the list jumps, and rows sliding over
 * it would only blur what changed.
 */
export function rowOffsets(before: RowLayout, after: RowLayout): number[] | null {
    if (
        before.keys.length !== after.keys.length ||
        before.keys.every((key, place) => key === after.keys[place])
    ) {
        return null;
    }
    const was = new Map(before.keys.map((key, place) => [key, before.tops[place]]));
    const offsets: number[] = [];
    for (const [place, key] of after.keys.entries()) {
        const top = was.get(key);
        if (top === undefined) {
            return null;
        }
        offsets.push(top - after.tops[place]);
    }
    return offsets;
}
