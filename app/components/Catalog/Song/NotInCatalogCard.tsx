"use client";

import { useRouter } from "next/navigation";
import CatalogCard from "../CatalogCard";
import { routes } from "@/lib/routes";
import type { CatalogHalf, PlanRef } from "@/lib/songPage";
import { NOT_LINKABLE_TEXT, leftOutNotice } from "@/lib/songPageText";
import MatchPanel from "./MatchPanel";

type Unmatched = Extract<CatalogHalf, { kind: "unmatched" }>;

interface NotInCatalogCardProps {
    /** The Planning Center song, which the page is for. */
    pcoSong: { id: string; title: string };
    half: Unmatched;
    plan: PlanRef | null;
    /** Says what was done, where the page can announce it. */
    onNotice: (message: string) => void;
}

/**
 * The catalog half of a Planning Center song that is not in the catalog:
 * `MatchPanel` (link a suggestion or a search result, add it to the
 * catalog, or leave it out). Link replaces this page's address with the
 * song's catalog address, keeping the plan; Leave out refreshes the page,
 * which then shows the Left out card. A song Planning Center deleted cannot
 * be linked: the card says so, and offers nothing else.
 */
export default function NotInCatalogCard({ pcoSong, half, plan, onNotice }: NotInCatalogCardProps) {
    const router = useRouter();
    return (
        <CatalogCard title="Not in the catalog" headingId="not-in-catalog-heading">
            {half.linkable ? (
                <MatchPanel
                    pcoSong={pcoSong}
                    suggestions={half.suggestions}
                    catalogSongs={half.catalogSongs}
                    returnTo={routes.catalogPcoSong(pcoSong.id, { plan })}
                    onLinked={({ songId }) => router.replace(routes.catalogSong(songId, { plan }))}
                    onLeftOut={() => {
                        onNotice(leftOutNotice(pcoSong.title));
                        router.refresh();
                    }}
                />
            ) : (
                <p className="text-sm text-amber-700 dark:text-amber-300">{NOT_LINKABLE_TEXT}</p>
            )}
        </CatalogCard>
    );
}
