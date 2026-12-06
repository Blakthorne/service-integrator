import { notFound, redirect } from "next/navigation";
import { itemRedirectTarget } from "@/lib/itemRedirect";
import { getPlanItems, orNotFound, parsePcoId } from "@/lib/pco";

/**
 * The old address of a plan item's page, kept so links and bookmarks work: it
 * redirects to the item's song page, or to the plan for an item with no song
 * or one the plan does not have (`itemRedirectTarget`). An id that is not a
 * PCO ID ends in `not-found.tsx` next to it. The items come from the same
 * `getPlanItems` call the `[planId]` layout makes, deduped on a full load.
 */
export default async function PlanItemPage({
    params,
}: PageProps<"/plans/[serviceTypeId]/[planId]/items/[itemId]">) {
    const raw = await params;
    const serviceTypeId = parsePcoId(raw.serviceTypeId) ?? notFound();
    const planId = parsePcoId(raw.planId) ?? notFound();
    const itemId = parsePcoId(raw.itemId) ?? notFound();
    const { items } = await orNotFound(getPlanItems(serviceTypeId, planId));
    redirect(itemRedirectTarget(items, { serviceTypeId, planId }, itemId));
}
