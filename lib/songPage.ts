import "server-only";
import type {
    CatalogSongDetail,
    CatalogSongOption,
    LinkReason,
    LinkSuggestion,
    MirroredPcoSong,
    PcoLibrarySong,
    SongLinkSource,
} from "@/lib/domain";
import { parsePcoId } from "@/lib/pco";

/**
 * What a song's page shows, worked out from what the reads found, with no
 * database or Planning Center in it. A song has two halves: its place in the
 * catalog and its place in Planning Center. Either may be missing, and a
 * link joins them. `songPageModel` says which cards each half gets, and what
 * they may do. Import its types with `import type` from client code: it
 * reads ids through `parsePcoId`.
 */

/** The plan a song page was opened from, for its "Back to the plan" link. */
export interface PlanRef {
    serviceTypeId: string;
    planId: string;
}

/**
 * The `?plan=` parameter: exactly `{serviceTypeId}-{planId}`, each a
 * Planning Center id. Anything else (an array, a missing parameter, a third
 * part, a bad id) is null: the page then has no back link, never an error.
 */
export function parsePlanRef(raw: unknown): PlanRef | null {
    if (typeof raw !== "string") {
        return null;
    }
    const parts = raw.split("-");
    if (parts.length !== 2) {
        return null;
    }
    const serviceTypeId = parsePcoId(parts[0]);
    const planId = parsePcoId(parts[1]);
    return serviceTypeId === null || planId === null ? null : { serviceTypeId, planId };
}

/** `parsePlanRef`'s inverse: "1405391-81234567". */
export function formatPlanRef(plan: PlanRef): string {
    return `${plan.serviceTypeId}-${plan.planId}`;
}

/** Which of its two ids a song page was opened by. */
export type SongAddress =
    | { kind: "catalog"; songId: number }
    | { kind: "pco"; pcoSongId: string };

/** The catalog's half of the song. */
export type CatalogHalf =
    /** In the catalog: the Books, Hymn, Tune and To learn cards. */
    | { kind: "in-catalog"; song: CatalogSongDetail }
    /** Not in the catalog yet: link a suggestion, search, add it, or leave it out. */
    | {
          kind: "unmatched";
          suggestions: LinkSuggestion[];
          catalogSongs: CatalogSongOption[];
          /**
           * Whether the song can be linked: not when Planning Center no
           * longer has it (a sync found it gone), which a link refuses.
           */
          linkable: boolean;
      }
    /** Left out of the catalog, when: Put back. */
    | { kind: "left-out"; leftOutAt: string };

/** A Planning Center song a catalog song may be linked to, as the page's picker shows it. */
export interface PcoSongOption {
    id: string;
    title: string;
    author: string | null;
    /** Left out of the catalog: linking it puts it back. */
    leftOut: boolean;
}

/** A Planning Center song this catalog song may be, with why. */
export interface PcoSongSuggestion extends PcoSongOption {
    reason: LinkReason;
}

/** Planning Center's half of the song. */
export type PcoHalf =
    /** The mirror has the song. `link` is null when no catalog song is linked to it. */
    | {
          kind: "mirrored";
          song: MirroredPcoSong;
          link: { linkedBy: SongLinkSource | null; linkedAt: string } | null;
      }
    /** The mirror lacks it: read from Planning Center for this page. */
    | { kind: "live"; song: PcoLibrarySong }
    /** A catalog song is linked to a song the mirror lacks (a sync reads it). */
    | { kind: "missing"; pcoSongId: string }
    /**
     * A catalog song with no link: Create in Planning Center, or link a
     * song: the ones it may be, best first, and every one that can be linked.
     */
    | {
          kind: "none";
          newPcoSongTitle: string;
          suggestions: PcoSongSuggestion[];
          pcoSongs: PcoSongOption[];
      };

/** Whether a card is shown, and whether its person may change what it holds. */
export interface Offer {
    offered: boolean;
    editable: boolean;
}

/** Why a card's fields cannot be changed: the song is deleted from Planning Center, or the app has not copied it yet (`live`). */
export type ReadOnlyReason = "deleted" | "live";

/** The reads `songPageModel` turns into a page. */
export interface SongPageInput {
    /** The catalog song, when the page is a catalog song's (by either address). */
    catalogSong: CatalogSongDetail | null;
    /**
     * The mirror's Planning Center song: the one the catalog song is linked
     * to, or the one the address names. Null when the mirror lacks it, or
     * a catalog song has no link.
     */
    mirrored: MirroredPcoSong | null;
    /** The song as Planning Center has it now, for an address the mirror lacks; else null. */
    live: PcoLibrarySong | null;
    /** For an unmatched song: the catalog songs it may be, best first. */
    suggestions: readonly LinkSuggestion[];
    /** For an unmatched song: every catalog song, for the search. */
    catalogSongs: readonly CatalogSongOption[];
    /** For a catalog song with no link: the Planning Center songs it may be, best first. */
    pcoSuggestions: readonly PcoSongSuggestion[];
    /** For a catalog song with no link: every Planning Center song that can be linked, for the search. */
    pcoSongs: readonly PcoSongOption[];
    /** The title "Create in Planning Center" starts with, for a catalog song with no link. */
    newPcoSongTitle: string;
    plan: PlanRef | null;
}

/** What the song page renders. */
export interface SongPageModel {
    /** The hymn's title for a catalog song, Planning Center's otherwise. */
    title: string;
    /** "Tune · meter", "Tune not recorded", or "Not in the catalog". */
    subtitle: string;
    /** The Planning Center song's id, or null for a catalog song with no link. */
    pcoSongId: string | null;
    catalog: CatalogHalf;
    pco: PcoHalf;
    /** The Credits card: shown for a song the page has (mirrored or live); editable unless Planning Center deleted it. */
    credits: Offer;
    /**
     * The Tags card: shown for a song the page has, editable only for a
     * mirrored song Planning Center still has. A live song's tags are not
     * read (the mirror holds them), so editing would act on what the page
     * did not show: it says why in `reason`.
     */
    tags: Offer & { reason?: ReadOnlyReason };
    /** The History card, for every Planning Center song. */
    history: { offered: boolean };
    /** Add to a plan: for any song Planning Center still has. */
    addToPlan: { offered: boolean };
    /**
     * When the app last read the song from Planning Center (the mirror's
     * `syncedAt`), for "Read from Planning Center 14 minutes ago". Null for a
     * song read live for this page (read just now) and when there is no song.
     */
    readAt: string | null;
    plan: PlanRef | null;
}

/** "Tune · meter", or "Tune not recorded" when the tune is unknown. */
function tuneSubtitle(song: CatalogSongDetail): string {
    const { tune } = song;
    return tune === null ? "Tune not recorded" : [tune.name, tune.meter].filter(Boolean).join(" · ");
}

/** The catalog's half, for a page that is not a catalog song's. */
function halfOfUncataloged(
    pco: MirroredPcoSong | PcoLibrarySong,
    input: SongPageInput
): CatalogHalf {
    if ("ignoredAt" in pco && pco.ignoredAt !== null) {
        return { kind: "left-out", leftOutAt: pco.ignoredAt };
    }
    return {
        kind: "unmatched",
        suggestions: [...input.suggestions],
        catalogSongs: [...input.catalogSongs],
        linkable: !("removedAt" in pco && pco.removedAt !== null),
    };
}

/** The Tags card's offer for a Planning Center half. */
function tagsOffer(pco: PcoHalf): Offer & { reason?: ReadOnlyReason } {
    if (pco.kind === "live") {
        return { offered: true, editable: false, reason: "live" };
    }
    if (pco.kind === "mirrored") {
        return pco.song.removedAt === null
            ? { offered: true, editable: true }
            : { offered: true, editable: false, reason: "deleted" };
    }
    return { offered: false, editable: false };
}

/**
 * Turn the reads for a song's page into what it renders. Throws when there
 * is neither a catalog song nor a Planning Center song: the query gives a
 * page only for one of them.
 */
export function songPageModel(input: SongPageInput): SongPageModel {
    const { catalogSong, mirrored, live, plan } = input;
    let catalog: CatalogHalf;
    let pco: PcoHalf;
    let title: string;
    let subtitle: string;
    let pcoSongId: string | null;
    if (catalogSong !== null) {
        title = catalogSong.hymn.title;
        subtitle = tuneSubtitle(catalogSong);
        catalog = { kind: "in-catalog", song: catalogSong };
        pcoSongId = catalogSong.pcoSongId;
        if (catalogSong.pcoSongId === null) {
            pco = {
                kind: "none",
                newPcoSongTitle: input.newPcoSongTitle,
                suggestions: [...input.pcoSuggestions],
                pcoSongs: [...input.pcoSongs],
            };
        } else if (mirrored === null) {
            pco = { kind: "missing", pcoSongId: catalogSong.pcoSongId };
        } else {
            pco = {
                kind: "mirrored",
                song: mirrored,
                link:
                    catalogSong.linkedAt === null
                        ? null
                        : { linkedBy: catalogSong.linkedBy, linkedAt: catalogSong.linkedAt },
            };
        }
    } else if (mirrored !== null) {
        title = mirrored.title;
        subtitle = "Not in the catalog";
        catalog = halfOfUncataloged(mirrored, input);
        pco = { kind: "mirrored", song: mirrored, link: null };
        pcoSongId = mirrored.id;
    } else if (live !== null) {
        title = live.title;
        subtitle = "Not in the catalog";
        catalog = halfOfUncataloged(live, input);
        pco = { kind: "live", song: live };
        pcoSongId = live.id;
    } else {
        throw new Error("A song page needs a catalog song or a Planning Center song");
    }

    const pcoSong = pco.kind === "mirrored" || pco.kind === "live" ? pco.song : null;
    const deleted = pco.kind === "mirrored" && pco.song.removedAt !== null;
    const has = pcoSong !== null;
    return {
        title,
        subtitle,
        pcoSongId,
        catalog,
        pco,
        credits: { offered: has, editable: has && !deleted },
        tags: tagsOffer(pco),
        history: { offered: pcoSongId !== null },
        // A song linked to one the mirror lacks can still be added: it is read first.
        addToPlan: { offered: pcoSongId !== null && !deleted },
        readAt: pco.kind === "mirrored" ? pco.song.syncedAt : null,
        plan,
    };
}
