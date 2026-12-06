"use client";

import { useRouter } from "next/navigation";
import { refreshPcoSongAction } from "@/app/(app)/catalog/songs/linkActions";
import { buttonClasses } from "@/app/components/ui/buttonClasses";
import ActionError from "./ActionError";
import { useClickAction } from "./useClickAction";

interface RefreshReadProps {
    pcoSongId: string;
    /** When and how the app read the song (`describeRead`), or what is missing when it has not. */
    text: string;
}

/**
 * How fresh the Planning Center card's details are, with Refresh: it reads
 * the song and its tags from Planning Center again (`refreshPcoSongAction`),
 * then refreshes the page. Called from a click, with its pending state in
 * `useState` (convention 15).
 */
export default function RefreshRead({ pcoSongId, text }: RefreshReadProps) {
    const router = useRouter();
    const { pending, refusal, run, reset } = useClickAction();

    async function refresh() {
        const done = await run("refresh", () => refreshPcoSongAction(pcoSongId));
        if (done) {
            router.refresh();
            reset();
        }
    }

    return (
        <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
                <span>{text}</span>
                <button
                    type="button"
                    aria-disabled={pending !== null}
                    onClick={() => {
                        if (pending === null) {
                            void refresh();
                        }
                    }}
                    className={buttonClasses("secondary", pending !== null)}
                >
                    {pending !== null ? "Refreshing…" : "Refresh"}
                </button>
            </p>
            <ActionError refusal={refusal} />
        </div>
    );
}
