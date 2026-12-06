import type { Metadata } from "next";
import SongPageResultView from "@/app/components/Catalog/Song/SongPageResultView";
import { withDeadline } from "@/lib/deadline";
import { getPcoSongLabel, getSongPage } from "@/lib/queries/songPage";
import { getServiceTypeNames } from "@/lib/queries/reports";
import { PCO_WAIT_MS } from "@/lib/settingsText";
import { parsePlanRef } from "@/lib/songPage";

type PcoSongPageProps = PageProps<"/catalog/songs/pco/[pcoSongId]">;

/**
 * The tab title: the title of the song the app has copied, or "Song".
 * `getPcoSongLabel` reads the database only and never throws (convention 12).
 */
export async function generateMetadata({
    params,
}: Pick<PcoSongPageProps, "params">): Promise<Metadata> {
    const { pcoSongId } = await params;
    return { title: getPcoSongLabel(pcoSongId) };
}

/**
 * A song's page by its Planning Center id, which plans, history and
 * reports link to because it survives links, unlinks and merges. A song
 * linked to a catalog song redirects to the catalog address (keeping
 * `?plan=`); one the app has copied is read from the local database; one it
 * has not is read from Planning Center, under a deadline. An id that is not
 * a Planning Center id, or that Planning Center does not have, ends in
 * `not-found.tsx`; Planning Center not answering is said inline, with Try
 * again.
 *
 * It has no `loading.tsx`, like the catalog song page: the only Planning
 * Center request is the live read, for a song the app lacks. The service
 * type names for the History card are started before the page renders and
 * stream in under their own Suspense boundary, with a deadline.
 */
export default async function PcoSongPage({ params, searchParams }: PcoSongPageProps) {
    const { pcoSongId } = await params;
    const { plan } = await searchParams;
    // Started now, so Planning Center answers while the page renders.
    const serviceTypeNames = withDeadline(getServiceTypeNames(), PCO_WAIT_MS, () => ({}));
    const result = await getSongPage(
        { kind: "pco", pcoSongId },
        { plan: parsePlanRef(plan) }
    );
    return <SongPageResultView result={result} serviceTypeNames={serviceTypeNames} />;
}
