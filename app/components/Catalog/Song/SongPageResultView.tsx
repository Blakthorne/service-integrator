import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import type { SongPageResult } from "@/lib/queries/songPage";
import SongPageView from "./SongPageView";
import SongUnavailable from "./SongUnavailable";

/**
 * What either song route renders for what `getSongPage` found: a redirect
 * (a song with both halves lives at its catalog address), `notFound()`,
 * Planning Center not answering (said inline, with Try again, never a 404)
 * or the page.
 */
export default function SongPageResultView({
    result,
    serviceTypeNames,
}: {
    result: SongPageResult;
    serviceTypeNames: Promise<Record<string, string>>;
}) {
    switch (result.kind) {
        case "redirect":
            // The query builds the href with `routes.catalogSong`, which is a route.
            return redirect(result.href as Route);
        case "not-found":
            return notFound();
        case "unavailable":
            return <SongUnavailable message={result.message} />;
        case "page":
            return <SongPageView data={result} serviceTypeNames={serviceTypeNames} />;
    }
}
