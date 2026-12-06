"use client";

import { buttonClasses } from "@/app/components/ui/buttonClasses";

interface LinkButtonProps {
    /** Called from the click, unless the panel is busy. */
    onLink: () => void;
    /** The catalog song's label, which names the button for screen readers: "Link to …". */
    songLabel: string;
    /** True while this button's link is being made: it says "Linking…". */
    pending: boolean;
    /** True while any action of the panel runs: the button ignores clicks. */
    busy: boolean;
}

/**
 * Link one catalog song to the panel's Planning Center song: a plain button
 * that calls its action from the click (convention 15). Each suggestion and
 * each picker match has one. It is `aria-disabled` while busy, not
 * `disabled`, so a keyboard user keeps focus when the action is refused.
 */
export default function LinkButton({ onLink, songLabel, pending, busy }: LinkButtonProps) {
    return (
        <button
            type="button"
            aria-disabled={busy}
            onClick={() => {
                if (!busy) {
                    onLink();
                }
            }}
            className={`${buttonClasses("primary", busy)} shrink-0`}
        >
            {pending ? (
                "Linking…"
            ) : (
                <>
                    Link<span className="sr-only"> to {songLabel}</span>
                </>
            )}
        </button>
    );
}
