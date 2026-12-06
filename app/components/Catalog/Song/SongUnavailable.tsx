"use client";

import { useRouter } from "next/navigation";
import { buttonClasses } from "@/app/components/ui/buttonClasses";

/**
 * What a Planning Center address says when Planning Center did not answer
 * for a song the app has not copied: not "not found", since the song may be
 * there. Try again asks the server to render the page afresh.
 */
export default function SongUnavailable({ message }: { message: string }) {
    const router = useRouter();
    return (
        <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="text-gray-700 dark:text-gray-300">{message}</p>
            <button type="button" onClick={() => router.refresh()} className={buttonClasses("primary")}>
                Try again
            </button>
        </div>
    );
}
