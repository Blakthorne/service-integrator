"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { rowOffsets, type RowLayout } from "@/lib/rowMotion";

/** How long a row takes to reach its new place, and how it slows into it: the same for every list. */
const MOVE_TIMING: KeyframeAnimationOptions = {
    duration: 220,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
};

/** Marks a row's own animation among any others on it (a colour's transition). */
const MOVE_ANIMATION_ID = "row-move";

/**
 * How far each row's top is below the first row's as laid out: a slide
 * under way does not count (`offsetTop` leaves transforms out). From the
 * first row and not from the list, since a table's body and its rows
 * measure from different ancestors.
 */
function measure(list: HTMLElement): number[] {
    const rows = Array.from(list.children) as HTMLElement[];
    return rows.map((row) => row.offsetTop - rows[0].offsetTop);
}

/**
 * Slides the rows of a list to their new places when it is put in another
 * order, for the lists with Move up and Move down buttons (`MoveButtons`),
 * so a move looks the same in all of them. Give the list element the ref it
 * returns, and `keys`, the rows' React keys in order: the element's children
 * must be exactly those rows, keyed by the same keys, so that a row that
 * moves keeps its DOM node.
 *
 * A row moved again before it has arrived goes on from where it is. Nothing
 * slides when a row comes or goes, or for a person who asked their system
 * for less motion.
 *
 * Give each row `focus-within:z-10` and a background: every list puts focus
 * back on the moved row's button, so that is the row that passes over the
 * other one.
 */
export function useMoveAnimation<T extends HTMLElement>(
    keys: readonly (string | number)[]
): React.RefObject<T | null> {
    const listRef = useRef<T>(null);
    const layoutRef = useRef<RowLayout | null>(null);

    // After every render, not only a move's: an error under a field, or a
    // longer name, changes where the rows are.
    useLayoutEffect(() => {
        const list = listRef.current;
        if (!list) {
            layoutRef.current = null;
            return;
        }
        const before = layoutRef.current;
        const after = { keys: [...keys], tops: measure(list) };
        layoutRef.current = after;
        const offsets = before && rowOffsets(before, after);
        if (!offsets || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }
        offsets.forEach((offset, place) => {
            const row = list.children[place];
            const underway = row.getAnimations().filter(({ id }) => id === MOVE_ANIMATION_ID);
            const from =
                underway.length === 0
                    ? offset
                    : offset + new DOMMatrixReadOnly(getComputedStyle(row).transform).m42;
            underway.forEach((animation) => animation.cancel());
            if (Math.abs(from) >= 1) {
                row.animate(
                    { transform: [`translateY(${from}px)`, "translateY(0)"] },
                    { ...MOVE_TIMING, id: MOVE_ANIMATION_ID }
                );
            }
        });
    });

    // A narrower window wraps the rows' text without a render.
    useEffect(() => {
        function remeasure() {
            if (listRef.current && layoutRef.current) {
                layoutRef.current = { ...layoutRef.current, tops: measure(listRef.current) };
            }
        }
        window.addEventListener("resize", remeasure);
        return () => window.removeEventListener("resize", remeasure);
    }, []);

    return listRef;
}
