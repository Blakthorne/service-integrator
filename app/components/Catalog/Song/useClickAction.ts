"use client";

import { useCallback, useRef, useState } from "react";
import { FORM_FAILURE_MESSAGE } from "@/lib/forms";

/** A refusal to show, with the attempt it came from. */
export interface ActionRefusal {
    message: string;
    /** Counts the attempts: a new one is a new React `key`, so a repeated refusal is announced again. */
    attempt: number;
}

/** What the link actions give back: done, or refused with a message. */
type Result = { ok: boolean; message: string };

/**
 * For an action called from a click (convention 15), such as the link
 * actions (`catalog/songs/linkActions.ts`): which call is pending, as a
 * `key` of the caller's choosing, and the last refusal.
 *
 * `run` makes one call at a time: it does nothing while another is pending,
 * and gives back the result when it succeeded, or null when it did not (the
 * refusal is in `refusal`). It stays pending after a success, since the
 * caller then removes what held the button, or navigates away (or calls
 * `reset`, if it stays); a call that
 * throws (signed out, the server unreachable) is a refusal with the generic
 * message.
 */
export function useClickAction() {
    const [pending, setPending] = useState<string | null>(null);
    const [refusal, setRefusal] = useState<ActionRefusal | null>(null);
    const attempts = useRef(0);
    const busy = useRef(false);

    const run = useCallback(async <R extends Result>(
        key: string,
        call: () => Promise<R>
    ): Promise<Extract<R, { ok: true }> | null> => {
        if (busy.current) {
            return null;
        }
        busy.current = true;
        setPending(key);
        setRefusal(null);
        let message: string;
        try {
            const result = await call();
            if (result.ok) {
                return result as Extract<R, { ok: true }>;
            }
            message = result.message;
        } catch {
            message = FORM_FAILURE_MESSAGE;
        }
        attempts.current += 1;
        busy.current = false;
        setPending(null);
        setRefusal({ message, attempt: attempts.current });
        return null;
    }, []);

    /** Make the next call possible again, for a caller that stays mounted after a success. */
    const reset = useCallback(() => {
        busy.current = false;
        setPending(null);
    }, []);

    return { pending, refusal, run, reset };
}
