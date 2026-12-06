"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { parseCatalogId } from "@/lib/catalog/ids";
import { FORM_FAILURE_MESSAGE } from "@/lib/forms";
import { parsePcoId } from "@/lib/pco";
import { unlinkCatalogSong } from "@/lib/queries/catalogEdit";
import { refreshPcoSong } from "@/lib/queries/pcoSongs";
import {
    leaveOutOfCatalog,
    linkCatalogSong,
    putBackInCatalog,
    undoAutoLink,
} from "@/lib/queries/reconcile";
import { routes } from "@/lib/routes";

/**
 * Every change to a link between a catalog song and a Planning Center song,
 * and to whether a Planning Center song is in the catalog, made from the
 * catalog's pages and the plans'. They are called from clicks, not forms
 * (convention 15), so each takes plain arguments, which are untrusted
 * network input: each checks the session first, parses every id (convention
 * 19), calls one `lib/queries` function, and gives back `{ ok, message }`.
 * A refusal passes through with its message; a failure nobody expected is
 * logged and gives the generic message.
 */
export type LinkActionResult = { ok: true; message: string } | { ok: false; message: string };

/** `linkSongAction`'s result: a success also names the catalog song, so the caller can open its page. */
export type LinkSongResult =
    | { ok: true; message: string; songId: number }
    | { ok: false; message: string };

/** What an action says when an id it was given is not one: a stale or tampered page. */
const NOT_AN_ID_MESSAGE = "This page asked for a change that cannot be made. Reload it and try again.";

/**
 * A server action is a public POST endpoint, so each one checks the session
 * itself rather than relying on the middleware (convention 15), and throws
 * without one.
 */
async function requireSession(): Promise<void> {
    const session = await auth();
    if (!session) {
        throw new Error("Not signed in");
    }
}

/**
 * Revalidate every page that shows whether songs are linked or in the
 * catalog: the catalog's (the songs list, Unmatched, each song's page), the
 * plans' (their numbers and suggestions come from the links) and the
 * dashboard ("Not in the catalog").
 */
function revalidateLinks(): void {
    revalidatePath(routes.catalog(), "layout");
    revalidatePath(routes.plans(), "layout");
    revalidatePath(routes.home());
}

/** Log a failure nobody expected, and give the caller the generic message. */
function failed(what: string, error: unknown): { ok: false; message: string } {
    console.error(`Failed to ${what}:`, error);
    return { ok: false, message: FORM_FAILURE_MESSAGE };
}

/** A catalog id as a click passes it (a number) or as a stale caller might (a string), through its parser. */
function catalogIdOf(raw: unknown): number | null {
    return parseCatalogId(typeof raw === "number" ? String(raw) : raw);
}

const REFUSED_IDS = { ok: false, message: NOT_AN_ID_MESSAGE } as const;

/** What the queries that change one thing say: done, or refused with a message. */
type Outcome = { ok: true } | { ok: false; message: string };

/** Run `change` for one Planning Center song, and say `done` once it has. */
async function changeOne(
    pcoSongId: unknown,
    what: string,
    change: (pcoSongId: string) => Outcome | Promise<Outcome>,
    done: string
): Promise<LinkActionResult> {
    await requireSession();
    const id = parsePcoId(pcoSongId);
    if (id === null) {
        return REFUSED_IDS;
    }
    let result: Outcome;
    try {
        result = await change(id);
    } catch (error) {
        return failed(`${what} Planning Center song ${id}`, error);
    }
    if (!result.ok) {
        return { ok: false, message: result.message };
    }
    revalidateLinks();
    return { ok: true, message: done };
}

/** Run `change` for a catalog song and a Planning Center song, and say `done` once it has. */
async function changePair(
    songId: unknown,
    pcoSongId: unknown,
    what: string,
    change: (songId: number, pcoSongId: string) => Outcome | Promise<Outcome>,
    done: string
): Promise<LinkActionResult> {
    await requireSession();
    const catalogId = catalogIdOf(songId);
    const pcoId = parsePcoId(pcoSongId);
    if (catalogId === null || pcoId === null) {
        return REFUSED_IDS;
    }
    let result: Outcome;
    try {
        result = await change(catalogId, pcoId);
    } catch (error) {
        return failed(`${what} (catalog song ${catalogId}, Planning Center song ${pcoId})`, error);
    }
    if (!result.ok) {
        return { ok: false, message: result.message };
    }
    revalidateLinks();
    return { ok: true, message: done };
}

/**
 * Link Planning Center song `pcoSongId` to catalog song `songId` by hand
 * (`linkCatalogSong`). A refusal (either song is linked to another already)
 * comes back with its message. A success names the catalog song.
 */
export async function linkSongAction(pcoSongId: string, songId: number): Promise<LinkSongResult> {
    const result = await changePair(songId, pcoSongId, "link", (catalogId, pcoId) =>
        linkCatalogSong(catalogId, pcoId), "Linked.");
    if (!result.ok) {
        return result;
    }
    // changePair parsed it already: it is a catalog id.
    return { ok: true, message: result.message, songId: catalogIdOf(songId) as number };
}

/**
 * Unlink catalog song `songId` from Planning Center song `pcoSongId`, which
 * syncs then leave alone (`unlinkCatalogSong`). Refused when the songs are
 * no longer linked to each other.
 */
export async function unlinkSongAction(songId: number, pcoSongId: string): Promise<LinkActionResult> {
    return changePair(songId, pcoSongId, "unlink", unlinkCatalogSong, "Unlinked from Planning Center.");
}

/**
 * Undo an auto-link: unlink the two songs and stop syncs from making that
 * link again (`undoAutoLink`). Refused when the songs are no longer linked
 * to each other.
 */
export async function undoAutoLinkAction(songId: number, pcoSongId: string): Promise<LinkActionResult> {
    return changePair(
        songId,
        pcoSongId,
        "undo the auto-link",
        undoAutoLink,
        "Unlinked. The next sync will not link them again."
    );
}

/**
 * Keep Planning Center song `pcoSongId` out of the catalog: it leaves the
 * Unmatched list (`leaveOutOfCatalog`). Refused when it is linked to a
 * catalog song.
 */
export async function leaveOutAction(pcoSongId: string): Promise<LinkActionResult> {
    return changeOne(pcoSongId, "leave out of the catalog", leaveOutOfCatalog, "Left out of the catalog.");
}

/** Put a Planning Center song that was left out back on the Unmatched list (`putBackInCatalog`). */
export async function putBackAction(pcoSongId: string): Promise<LinkActionResult> {
    return changeOne(pcoSongId, "put back", putBackInCatalog, "Put back.");
}

/**
 * Read Planning Center song `pcoSongId` again from Planning Center into the
 * app's copy of the library (`refreshPcoSong`). Only the catalog's pages
 * show what that changes, so only they are revalidated.
 */
export async function refreshPcoSongAction(pcoSongId: string): Promise<LinkActionResult> {
    await requireSession();
    const id = parsePcoId(pcoSongId);
    if (id === null) {
        return REFUSED_IDS;
    }
    let result: Outcome;
    try {
        result = await refreshPcoSong(id);
    } catch (error) {
        return failed(`refresh Planning Center song ${id}`, error);
    }
    if (!result.ok) {
        return { ok: false, message: result.message };
    }
    revalidatePath(routes.catalog(), "layout");
    return { ok: true, message: "Refreshed from Planning Center." };
}
