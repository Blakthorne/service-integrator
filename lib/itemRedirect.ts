import type { PlanItemWithSong } from "./domain";
import { routes } from "./routes";

/**
 * Where the old item address, `/plans/{serviceType}/{plan}/items/{itemId}`,
 * goes now: the item's song page (by its Planning Center address, with the
 * plan as its way back), or the plan for any other item (a header, an
 * announcement, a song item whose song is missing) and for an id the plan
 * does not have. Old links and bookmarks keep working.
 */
export function itemRedirectTarget(
    items: readonly Pick<PlanItemWithSong, "id" | "song">[],
    plan: { serviceTypeId: string; planId: string },
    itemId: string
) {
    const song = items.find((item) => item.id === itemId)?.song;
    return song
        ? routes.catalogPcoSong(song.id, { plan })
        : routes.plan(plan.serviceTypeId, plan.planId);
}
