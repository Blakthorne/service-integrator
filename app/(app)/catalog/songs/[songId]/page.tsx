import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SongPageResultView from "@/app/components/Catalog/Song/SongPageResultView";
import { parseCatalogId } from "@/lib/catalog/ids";
import { withDeadline } from "@/lib/deadline";
import { getCatalogSongLabel } from "@/lib/queries/catalog";
import { getServiceTypeNames } from "@/lib/queries/reports";
import { getSongPage } from "@/lib/queries/songPage";
import { PCO_WAIT_MS } from "@/lib/settingsText";
import { parsePlanRef } from "@/lib/songPage";

type CatalogSongPageProps = PageProps<"/catalog/songs/[songId]">;

/**
 * The tab title, "Amazing Grace (NEW BRITAIN)". `getCatalogSongLabel` never
 * throws, and gives "Song" for an ID that is invalid or unknown (convention 12).
 */
export async function generateMetadata({
    params,
}: Pick<CatalogSongPageProps, "params">): Promise<Metadata> {
    const { songId } = await params;
    return { title: getCatalogSongLabel(songId) };
}

/**
 * A song's page by its catalog id: the same page as the Planning Center
 * address (`SongPageView`), for a song in the catalog, with both halves
 * (where it is in the books, and the Planning Center song it is linked to,
 * or what "Create in Planning Center" starts with). An ID that is not a
 * catalog ID, or that no song has, ends in `not-found.tsx`. This address
 * never redirects. `?plan=` adds "Back to the plan".
 *
 * The page reads only the local database, so it has no `loading.tsx`: a
 * link to it keeps the previous page on screen until it is ready. The one
 * thing it takes from Planning Center is the names of the service types,
 * for the History card: that read is started before the page renders,
 * streams in under its own Suspense boundary and has a deadline, so it never
 * holds the page back, and it is cached for five minutes and shared by every
 * song page. What reads Planning Center otherwise or writes to it is a
 * server action, called from a click.
 */
export default async function CatalogSongPage({ params, searchParams }: CatalogSongPageProps) {
    const songId = parseCatalogId((await params).songId) ?? notFound();
    const { plan } = await searchParams;
    // Started now, so Planning Center answers while the page renders.
    const serviceTypeNames = withDeadline(getServiceTypeNames(), PCO_WAIT_MS, () => ({}));
    const result = await getSongPage({ kind: "catalog", songId }, { plan: parsePlanRef(plan) });
    return <SongPageResultView result={result} serviceTypeNames={serviceTypeNames} />;
}
