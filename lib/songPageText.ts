/**
 * The words of the song page that depend on a value: how long ago the app
 * read the song, what its notices say. Pure, so the server and the tests say
 * them the same way.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** How often the app copies new songs from Planning Center, as the song sync's interval says it. */
export const SONG_SYNC_MINUTES = 15;

function plural(count: number, unit: string): string {
    return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/**
 * How long before `now` `iso` was, in words: "just now" (under a minute, or
 * a time ahead of `now`), "14 minutes ago", "3 hours ago", "2 days ago".
 * A time that does not parse is "a while ago".
 */
export function describeAge(iso: string, now: Date): string {
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) {
        return "a while ago";
    }
    const elapsed = now.getTime() - then;
    if (elapsed < MINUTE_MS) {
        return "just now";
    }
    if (elapsed < HOUR_MS) {
        return `${plural(Math.floor(elapsed / MINUTE_MS), "minute")} ago`;
    }
    if (elapsed < DAY_MS) {
        return `${plural(Math.floor(elapsed / HOUR_MS), "hour")} ago`;
    }
    return `${plural(Math.floor(elapsed / DAY_MS), "day")} ago`;
}

/**
 * What the Planning Center card says about how fresh its details are: for a
 * song the app has copied, when it last read it; for one read for this page
 * alone (`readAt` null), that it was read just now, and why the app does not
 * have it.
 */
export function describeRead(readAt: string | null, now: Date): string {
    if (readAt === null) {
        return `Read from Planning Center just now: the app copies new songs every ${SONG_SYNC_MINUTES} minutes.`;
    }
    return `Read from Planning Center ${describeAge(readAt, now)}.`;
}

/** What the page says once a song is left out of the catalog from it. */
export function leftOutNotice(title: string): string {
    return `Left "${title}" out of the catalog.`;
}

/** What the page says once a song that was left out is put back. */
export function putBackNotice(title: string): string {
    return `"${title}" is not left out of the catalog any more.`;
}

/** What the Not in the catalog card says when Planning Center no longer has the song. */
export const NOT_LINKABLE_TEXT =
    "Planning Center deleted this song, so it cannot be linked to a catalog song.";

/** What the Planning Center card says for a catalog song linked to a song the app has not copied yet. */
export const MISSING_PCO_TEXT = `The app has not copied this Planning Center song yet: it copies new songs every ${SONG_SYNC_MINUTES} minutes. Refresh reads it now.`;

/** What the Tags card says when its tags cannot be changed, by why. */
export const TAGS_READ_ONLY_TEXT = {
    deleted: "This song was deleted from Planning Center, so its tags cannot be changed here.",
    live: "The app has not copied this song's tags yet. Refresh reads them from Planning Center, and then they can be changed.",
} as const;

/**
 * What the Tags card says when it shows no tags: for a song read live, whose
 * tags the app has not read, that they are not known yet, not that there are
 * none.
 */
export function noTagsText(readOnlyReason: keyof typeof TAGS_READ_ONLY_TEXT | null): string {
    return readOnlyReason === "live" ? "Its tags have not been read yet." : "No tags in Planning Center.";
}

/** What a Planning Center song's row says when it was left out of the catalog (linking it puts it back). */
export const LEFT_OUT_OPTION_TEXT = "Left out of the catalog";
