import "server-only";
import type { EntryEditorBook } from "@/lib/catalog/entryEditor";
import { getDb } from "@/lib/db";
import { listCatalogSongs } from "@/lib/db/catalog";
import { findLinkedSong } from "@/lib/db/links";
import { findPcoSong, listLinkablePcoSongs } from "@/lib/db/pcoSongs";
import { latestSuccessfulSyncRun } from "@/lib/db/syncRuns";
import { withDeadline } from "@/lib/deadline";
import type { CatalogSongDetail, MirroredPcoSong, PcoLibrarySong, PcoTag, PcoTagGroup } from "@/lib/domain";
import { PcoError, getSong, parsePcoId } from "@/lib/pco";
import {
    TOP_SUGGESTIONS,
    buildCatalogIndex,
    suggestLinks,
    suggestPcoSongs,
    type IndexableSong,
} from "@/lib/reconcile";
import type { SongHistory } from "@/lib/reports";
import { routes } from "@/lib/routes";
import type { CopyrightSettings, CreditSettings } from "@/lib/settings";
import { PCO_WAIT_MS } from "@/lib/settingsText";
import {
    songPageModel,
    type PcoSongOption,
    type PcoSongSuggestion,
    type PlanRef,
    type SongAddress,
    type SongPageModel,
} from "@/lib/songPage";
import { getCatalogBooks, getCatalogSong, labelOr } from "./catalog";
import { pcoSongTitleFor } from "./pcoSongs";
import { getSongHistory } from "./reports";
import { getSettings } from "./settings";
import { getLastHistorySync } from "./system";
import { getPcoSongTags, getSongTagGroups } from "./tags";

/**
 * What a song's page reads, by either of its two addresses (a catalog song's
 * id, or its Planning Center song's id). Reads the local database, except
 * for a Planning Center address whose song the mirror lacks, which is read
 * from Planning Center once, under a deadline, and stored nowhere. Never
 * throws for Planning Center failing: that is `unavailable`. The service
 * type names for the History card are left to the page, which starts that
 * read and streams it.
 */

/** What the History card shows, apart from the service type names. */
export interface SongPageHistory {
    history: SongHistory;
    /** Whether the plan history holds any plan (a song never sung, or a history not read yet). */
    historyRead: boolean;
    /** When the last successful history sync finished, for "Plan history as of …"; null before the first. */
    asOf: string | null;
}

/** Everything the page renders. */
export interface SongPageData {
    model: SongPageModel;
    /** Every book, for the Books card and its editor; empty for a song not in the catalog. */
    books: EntryEditorBook[];
    creditSettings: CreditSettings;
    /**
     * What the copyright block follows of the settings: the CCLI license
     * number, and the credit roles and phrases it reads and prints the
     * author with, as the plan's Copyright tab does.
     */
    copyrightSettings: CopyrightSettings;
    /** Planning Center's song tag groups, for the Tags card; none when it is not offered. */
    tagGroups: PcoTagGroup[];
    /** The song's tags as the mirror has them; none for a song the mirror lacks. */
    songTags: PcoTag[];
    /** The History card's input; null for a song with no Planning Center song. */
    history: SongPageHistory | null;
}

/** What `getSongPage` found. */
export type SongPageResult =
    | ({ kind: "page" } & SongPageData)
    /** A song with both halves lives at its catalog address: go there (a 307). */
    | { kind: "redirect"; href: string }
    | { kind: "not-found" }
    /** Planning Center did not answer for a song the mirror lacks: say so, with Try again. */
    | { kind: "unavailable"; message: string };

/** Options of `getSongPage`. */
export interface SongPageOptions {
    plan: PlanRef | null;
    /** How long to wait for Planning Center, for a song the mirror lacks; `PCO_WAIT_MS` by default. */
    waitMs?: number;
}

const UNAVAILABLE_MESSAGE = "Planning Center did not answer. Try again in a moment.";

class PcoWaitTimedOut extends Error {}

/** The song as Planning Center has it: null for a 404, `"unavailable"` for a failure or a timeout. */
async function readLive(pcoSongId: string, waitMs: number): Promise<PcoLibrarySong | null | "unavailable"> {
    try {
        return await withDeadline(getSong(pcoSongId), waitMs, () => {
            throw new PcoWaitTimedOut("Planning Center did not answer in time");
        });
    } catch (error) {
        if (error instanceof PcoError && error.status === 404) {
            return null;
        }
        console.error(`Failed to read Planning Center song ${pcoSongId} for its page:`, error);
        return "unavailable";
    }
}

/** Whether the plan history holds any plan; true when its state cannot be read, so the card lists what the song's own read found. */
function historyRead(): boolean {
    const status = getLastHistorySync();
    return !status.ok || status.counts.plans > 0;
}

/** The rest of the page, around the model. */
function readPage(
    model: SongPageModel,
    mirrored: MirroredPcoSong | null,
    now: Date
): SongPageData {
    const db = getDb();
    const { creditRoles, creditPhrases, ccliLicenseNumber } = getSettings().settings;
    const catalogSong = model.catalog.kind === "in-catalog" ? model.catalog.song : null;
    return {
        model,
        books:
            catalogSong === null
                ? []
                : getCatalogBooks().map(
                      ({ id, code, name, shortName, numbered, labelFormat, active, entryCount }) => ({
                          id,
                          code,
                          name,
                          shortName,
                          numbered,
                          labelFormat,
                          active,
                          entryCount,
                      })
                  ),
        creditSettings: { creditRoles, creditPhrases },
        copyrightSettings: { ccliLicenseNumber, creditRoles, creditPhrases },
        tagGroups: model.tags.offered ? getSongTagGroups() : [],
        songTags: model.tags.offered && mirrored !== null ? getPcoSongTags(mirrored.id) : [],
        history:
            model.pcoSongId === null || !model.history.offered
                ? null
                : {
                      history: getSongHistory(model.pcoSongId, now),
                      historyRead: historyRead(),
                      asOf: latestSuccessfulSyncRun(db, "history")?.finishedAt ?? null,
                  },
    };
}

/** The suggestions and the search list for a song that is not in the catalog. */
function matchReads(title: string) {
    const songs = listCatalogSongs(getDb());
    return {
        suggestions: suggestLinks({ title }, buildCatalogIndex(songs)).slice(0, TOP_SUGGESTIONS),
        catalogSongs: songs.map((song) => ({
            songId: song.id,
            title: song.title,
            tuneName: song.tuneName,
            labels: song.entries.map(({ label }) => label),
            pcoSongId: song.pcoSongId,
        })),
    };
}

/**
 * For a catalog song with no link: the Planning Center songs it may be (the
 * reverse of `suggestLinks`, compared only against this song's titles and
 * tune names), and every Planning Center song that can be linked, for the
 * search. Each is cut to what the picker shows.
 */
function linkReads(song: CatalogSongDetail): {
    pcoSuggestions: PcoSongSuggestion[];
    pcoSongs: PcoSongOption[];
} {
    const library = listLinkablePcoSongs(getDb());
    const options = new Map<string, PcoSongOption>(
        library.map(({ id, title, author, ignoredAt }) => [
            id,
            { id, title, author, leftOut: ignoredAt !== null },
        ])
    );
    const indexable: IndexableSong = {
        id: song.id,
        hymnId: song.hymnId,
        title: song.hymn.title,
        aliases: song.hymn.aliases,
        tuneId: song.tuneId,
        tuneName: song.tune?.name ?? null,
        tuneAliases: song.tune?.aliases ?? [],
        pcoSongId: song.pcoSongId,
        entries: song.entries,
    };
    return {
        pcoSuggestions: suggestPcoSongs(indexable, [...options.values()]).map(
            ({ pcoSong, reason }) => ({ ...pcoSong, reason })
        ),
        pcoSongs: [...options.values()],
    };
}

function catalogPage(song: CatalogSongDetail, plan: PlanRef | null, now: Date): SongPageResult {
    const mirrored = song.pcoSongId === null ? null : findPcoSong(getDb(), song.pcoSongId);
    const model = songPageModel({
        catalogSong: song,
        mirrored,
        live: null,
        suggestions: [],
        catalogSongs: [],
        ...(song.pcoSongId === null ? linkReads(song) : { pcoSuggestions: [], pcoSongs: [] }),
        newPcoSongTitle: pcoSongTitleFor(
            song.hymn.title,
            song.tune?.name ?? null,
            song.otherTunes.length > 0
        ),
        plan,
    });
    return { kind: "page", ...readPage(model, mirrored, now) };
}

function pcoPage(
    mirrored: MirroredPcoSong | null,
    live: PcoLibrarySong | null,
    plan: PlanRef | null,
    now: Date
): SongPageResult {
    const song = mirrored ?? live;
    if (song === null) {
        return { kind: "not-found" };
    }
    const leftOut = mirrored !== null && mirrored.ignoredAt !== null;
    const model = songPageModel({
        catalogSong: null,
        mirrored,
        live,
        ...(leftOut ? { suggestions: [], catalogSongs: [] } : matchReads(song.title)),
        pcoSuggestions: [],
        pcoSongs: [],
        newPcoSongTitle: song.title,
        plan,
    });
    return { kind: "page", ...readPage(model, mirrored, now) };
}

/**
 * Read the song page at `address`, as of `now`.
 *
 * - A Planning Center address whose song is linked to a catalog song:
 *   `redirect` to the catalog address (keeping the plan). The link is read
 *   before the mirror, so a link to a song the mirror lacks redirects too.
 *   A catalog address never redirects.
 * - A Planning Center address in the mirror: the page, from the database.
 * - One the mirror lacks: the song is read from Planning Center. Its 404 is
 *   `not-found`; a failure or a wait over `options.waitMs` is `unavailable`.
 * - A catalog address: the catalog song, or `not-found`; never a live read.
 *
 * An id that is not a valid one is `not-found`. Throws only when the
 * database fails.
 */
export async function getSongPage(
    address: SongAddress,
    options: SongPageOptions,
    now: Date = new Date()
): Promise<SongPageResult> {
    const { plan, waitMs = PCO_WAIT_MS } = options;
    if (address.kind === "catalog") {
        const song = getCatalogSong(address.songId);
        return song === null ? { kind: "not-found" } : catalogPage(song, plan, now);
    }
    const pcoSongId = parsePcoId(address.pcoSongId);
    if (pcoSongId === null) {
        return { kind: "not-found" };
    }
    const db = getDb();
    const linked = findLinkedSong(db, pcoSongId);
    if (linked !== null) {
        return { kind: "redirect", href: routes.catalogSong(linked.songId, { plan }) };
    }
    const mirrored = findPcoSong(db, pcoSongId);
    if (mirrored !== null) {
        return pcoPage(mirrored, null, plan, now);
    }
    const live = await readLive(pcoSongId, waitMs);
    if (live === "unavailable") {
        return { kind: "unavailable", message: UNAVAILABLE_MESSAGE };
    }
    return pcoPage(null, live, plan, now);
}

/**
 * A Planning Center address's tab title for `generateMetadata`
 * (convention 12): the mirror's title for the song, or "Song". Reads the
 * database only and never throws.
 */
export function getPcoSongLabel(raw: string): string {
    return labelOr(raw, parsePcoId, (id) => findPcoSong(getDb(), id)?.title ?? null, "Song");
}
