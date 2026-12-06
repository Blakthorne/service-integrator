import type { ActionRefusal } from "./useClickAction";

/**
 * A refusal of a click's action, as an alert. Its key is the attempt, so a
 * refusal that repeats is announced again. Nothing when there is none.
 */
export default function ActionError({
    refusal,
    className = "",
}: {
    refusal: ActionRefusal | null;
    className?: string;
}) {
    if (refusal === null) {
        return null;
    }
    return (
        <p
            key={refusal.attempt}
            role="alert"
            className={`text-sm text-red-600 dark:text-red-400 ${className}`}
        >
            {refusal.message}
        </p>
    );
}
