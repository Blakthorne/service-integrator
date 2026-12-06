"use client";

import { useEffect, useRef, useState } from "react";
import type { CatalogHalf, PlanRef } from "@/lib/songPage";
import LeftOutCard from "./LeftOutCard";
import NotInCatalogCard from "./NotInCatalogCard";

interface UncatalogedHalfProps {
    /** The catalog half of a song that is not in the catalog: `unmatched` or `left-out`. */
    half: Exclude<CatalogHalf, { kind: "in-catalog" }>;
    pcoSong: { id: string; title: string };
    plan: PlanRef | null;
}

/**
 * The catalog half of a song that is not in the catalog. It holds the
 * notice for what was done on it (left out, put back): one card replaces
 * the other when the page refreshes, so the notice lives here, where it
 * stays, and takes focus when it appears, rather than leave focus on the
 * page's body when the button that had it goes.
 */
export default function UncatalogedHalf({ half, pcoSong, plan }: UncatalogedHalfProps) {
    const [notice, setNotice] = useState<string | null>(null);
    const noticeRef = useRef<HTMLParagraphElement>(null);
    useEffect(() => {
        if (notice !== null) {
            noticeRef.current?.focus();
        }
    }, [notice]);

    return (
        <div className="space-y-4">
            <p
                ref={noticeRef}
                tabIndex={-1}
                role="status"
                className={
                    notice === null
                        ? "sr-only"
                        : "rounded-md bg-gray-100 px-4 py-3 text-gray-900 focus:outline-none dark:bg-gray-700 dark:text-gray-100"
                }
            >
                {notice}
            </p>
            {half.kind === "unmatched" ? (
                <NotInCatalogCard pcoSong={pcoSong} half={half} plan={plan} onNotice={setNotice} />
            ) : (
                <LeftOutCard pcoSong={pcoSong} leftOutAt={half.leftOutAt} onNotice={setNotice} />
            )}
        </div>
    );
}
