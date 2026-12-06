import "server-only";
import { getDb } from "@/lib/db";
import { findPcoSong, upsertPcoSongs } from "@/lib/db/pcoSongs";
import type { PcoLibrarySong } from "@/lib/domain";
import { PcoError, getSong, parsePcoId } from "@/lib/pco";

/**
 * Make sure the mirror has Planning Center song `pcoSongId`: when it lacks
 * the song, read it from Planning Center (one request, unpaced: someone is
 * waiting) and store it, so that a link made before the first sync still
 * points at a mirrored song. True when the mirror has the song now; false
 * when the id is not a Planning Center id or Planning Center has no such
 * song. Any other failure throws.
 */
export async function mirrorPcoSong(
    pcoSongId: string,
    now: Date = new Date()
): Promise<boolean> {
    if (parsePcoId(pcoSongId) === null) {
        return false;
    }
    if (findPcoSong(getDb(), pcoSongId)) {
        return true;
    }
    let song: PcoLibrarySong;
    try {
        song = await getSong(pcoSongId);
    } catch (error) {
        if (error instanceof PcoError && error.status === 404) {
            return false;
        }
        throw error;
    }
    upsertPcoSongs(getDb(), [song], now);
    return true;
}
