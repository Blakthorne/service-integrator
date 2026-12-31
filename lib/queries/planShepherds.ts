import "server-only";
import { getDb } from "@/lib/db";
import { shepherdsSendsOf, type ShepherdsSend } from "@/lib/db/shepherdsSends";
import type { AppSettings } from "@/lib/settings";
import { shepherdsStatus } from "@/lib/shepherds";

/** What a plan's page needs to know of its music there. */
export interface PlanShepherds {
    /** Whether the plan can be sent: a key on the server, a field and this service type's services. */
    ready: boolean;
    /** Whether there is a key at all: without one the plan's page says nothing of it. */
    configured: boolean;
    /** What the plan was last sent as, by stream. */
    sends: ShepherdsSend[];
}

/** Never throws: a database that cannot be read gives no sends, and says so in the log. */
export function readPlanShepherds(
    planId: string,
    serviceTypeId: string,
    settings: Pick<AppSettings, "shepherdsField" | "shepherdsServices">
): PlanShepherds {
    const { configured } = shepherdsStatus();
    if (!configured) {
        return { ready: false, configured, sends: [] };
    }
    let sends: ShepherdsSend[] = [];
    try {
        sends = shepherdsSendsOf(getDb(), planId);
    } catch (error) {
        console.error(`Failed to read what plan ${planId} was sent as:`, error);
    }
    const services = settings.shepherdsServices[serviceTypeId] ?? [];
    return {
        ready: settings.shepherdsField !== null && services.length > 0,
        configured,
        sends,
    };
}
