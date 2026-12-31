"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import type { ScheduleSelection } from "@/lib/domain";
import type { ReorderOutcome } from "@/lib/planItemOrderText";
import { parsePcoId } from "@/lib/pco";
import { parsePreviewedItemOrder } from "@/lib/previewedItemOrder";
import { readPreviewedPlanEmail } from "@/lib/previewedPlanEmail";
import {
    previewPlanEmail,
    sendPlanEmail,
    type ExpectedPlanEmail,
    type PlanEmailPreview,
    type SendPlanEmailResult,
} from "@/lib/queries/email";
import { reorderItems, type ReorderItemsResult } from "@/lib/queries/planItems";
import { sendPlanMusic, type SendMusicChoice, type SendMusicResult } from "@/lib/queries/shepherds";
import {
    SELECTION_NOT_SAVED_MESSAGE,
    saveScheduleSelection as saveSelection,
    type SaveScheduleSelectionResult,
} from "@/lib/queries/selections";
import { routes } from "@/lib/routes";

/** What saving a Schedule-tab choice tells the tab: saved, or why not, fit to show. */
export type SaveScheduleSelectionState = SaveScheduleSelectionResult;

/** Shown when the choice could not be written; the log has the details. */
const SELECTION_FAILURE_MESSAGE = "The database could not be written.";

/**
 * Save the Schedule tab's choice for item `itemId` of plan `planId` (of
 * service type `serviceTypeId`): Numbers, Leave blank, or Custom with its
 * text, replacing the one saved before, so it is there when the plan is
 * opened again (`getPlanDetail` reads it back).
 *
 * It checks the session first and throws without one, then passes every id
 * through `parsePcoId` (convention 19); `saveScheduleSelection` checks them
 * again, with the option and the text. A refusal comes back with its
 * message, and so does a failure to write, which is logged.
 *
 * It revalidates nothing. The tab already shows the choice, and the plan's
 * provider owns its choices once it has them, so a fresh plan would change
 * nothing on screen; and revalidating would render the plan again, which
 * reads Planning Center, on every click.
 */
export async function saveScheduleSelection(
    serviceTypeId: string,
    planId: string,
    itemId: string,
    option: ScheduleSelection["option"],
    customText?: string
): Promise<SaveScheduleSelectionState> {
    const session = await auth();
    if (!session) {
        throw new Error("Not signed in");
    }
    const st = parsePcoId(serviceTypeId);
    const plan = parsePcoId(planId);
    const item = parsePcoId(itemId);
    if (st === null || plan === null || item === null) {
        return { ok: false, message: SELECTION_NOT_SAVED_MESSAGE };
    }
    try {
        return saveSelection(plan, item, option, customText);
    } catch (error) {
        console.error(
            `Failed to save the Schedule tab's choice for plan ${st}/${plan} item ${item}:`,
            error
        );
        return { ok: false, message: SELECTION_FAILURE_MESSAGE };
    }
}

/** Shown when the dialog sends ids that are not ids: a stale or tampered page. */
const NOT_A_PLAN_MESSAGE =
    "This page asked about a plan that cannot be found. Reload it and try again.";

/**
 * What the email's preview tells the dialog: the email as it would be sent
 * now, with whether email is set up and who would get it (see
 * `PlanEmailPreview`); or, when Planning Center could not be read, why
 * there is nothing to show.
 */
export type PreviewPlanEmailState =
    | { ok: true; preview: PlanEmailPreview }
    | { ok: false; message: string };

/**
 * What a send tells the dialog (see `SendPlanEmailResult`): who the mail
 * server took the email for, and whether its text had changed since the
 * preview; or why nothing was sent: email is not set up, there are no
 * recipients, the settings could not be read, the plan's email is being
 * sent already ("busy"), the recipients or the subject are not the
 * preview's ("changed"), or the plan could not be read, the preview sent
 * back is not one, or the send failed ("failed").
 */
export type SendPlanEmailState = SendPlanEmailResult;

/** Shown when the preview could not read the plan; the log has the details. */
const EMAIL_PREVIEW_FAILURE_MESSAGE =
    "The plan could not be read from Planning Center, so the email could not be prepared. Try again; the server log has the details.";

/** Shown when the email sent back with Send is not a preview: a stale or tampered page. */
const EMAIL_PREVIEW_NOT_USABLE_MESSAGE =
    "This page sent a preview the send could not check, so the email was not sent. Preview again.";

/** Shown when the send could not read the plan, so nothing was sent; the log has the details. */
const EMAIL_SEND_FAILURE_MESSAGE =
    "The plan could not be read from Planning Center, so the email was not sent. Try again; the server log has the details.";

/**
 * Plan `planId`'s email as it would be sent now (`previewPlanEmail`: the
 * plan is read as its pages read it, and the settings): its recipients,
 * subject and plain-text body, and whether email is set up on the server.
 * It sends and writes nothing.
 *
 * The preview is local but for the plan's Planning Center reads, which it
 * waits on, so the dialog calls it from a click, with its pending state in
 * `useState` (convention 15). It checks the session first and throws
 * without one, then parses both ids; a plan that cannot be read is logged
 * and comes back as a message.
 */
export async function previewPlanEmailAction(
    serviceTypeId: string,
    planId: string
): Promise<PreviewPlanEmailState> {
    const session = await auth();
    if (!session) {
        throw new Error("Not signed in");
    }
    const st = parsePcoId(serviceTypeId);
    const plan = parsePcoId(planId);
    if (st === null || plan === null) {
        return { ok: false, message: NOT_A_PLAN_MESSAGE };
    }
    try {
        return { ok: true, preview: await previewPlanEmail(st, plan) };
    } catch (error) {
        console.error(`Failed to preview the email of plan ${st}/${plan}:`, error);
        return { ok: false, message: EMAIL_PREVIEW_FAILURE_MESSAGE };
    }
}

/**
 * Send plan `planId`'s email to the recipients in the settings, now, as the
 * dialog's preview showed it (`sendPlanEmail`: it reads the plan again and
 * builds the email from what it finds, refuses as "changed", sending
 * nothing, when the recipients or the subject are not the preview's, then
 * sends it and records a `write_log` row, without the email's text), and
 * say what came of it. Email that is not set up, no recipients, unreadable
 * settings and a send of the plan's email already under way refuse the
 * send with their message, and so does a failed send.
 *
 * `previewed` is the email the preview showed (its `to`, `subject` and
 * `text`). It comes from a browser, so its shape is read first
 * (`readPreviewedPlanEmail`, which keeps only those three fields); one that
 * is not a preview is refused before anything is read or sent.
 *
 * A send waits on the SMTP server, so the dialog calls it from its Send
 * button, with its pending state in `useState` (convention 15). It
 * revalidates nothing: no page shows what a send changes but Settings' list
 * of recent writes, which is read afresh whenever Settings is opened, and a
 * revalidation would render the plan's page again, reading Planning Center,
 * while the person waits for the answer. It checks the session first and
 * throws without one, then parses both ids; a plan that cannot be read is
 * logged and comes back as a message ("failed"), with nothing sent.
 */
export async function sendPlanEmailAction(
    serviceTypeId: string,
    planId: string,
    previewed: ExpectedPlanEmail
): Promise<SendPlanEmailState> {
    const session = await auth();
    if (!session) {
        throw new Error("Not signed in");
    }
    const st = parsePcoId(serviceTypeId);
    const plan = parsePcoId(planId);
    if (st === null || plan === null) {
        return { ok: false, kind: "failed", message: NOT_A_PLAN_MESSAGE };
    }
    const expected = readPreviewedPlanEmail(previewed);
    if (expected === null) {
        return { ok: false, kind: "failed", message: EMAIL_PREVIEW_NOT_USABLE_MESSAGE };
    }
    try {
        return await sendPlanEmail(st, plan, expected);
    } catch (error) {
        console.error(`Failed to email plan ${st}/${plan}:`, error);
        return { ok: false, kind: "failed", message: EMAIL_SEND_FAILURE_MESSAGE };
    }
}

/**
 * What a confirmed reorder tells the dialog (see `ReorderOutcome`): the
 * order was written, or how many items moved (0 when the order was the order
 * shown, which writes nothing); or why it was not: the plan changed since
 * the page showed it ("changed"), another reorder of it is under way
 * ("busy"), Planning Center refused the order ("refused"), or something else
 * stopped it ("failed"). The action never answers "unknown": that is the
 * browser's, for an action that did not answer.
 */
export type ReorderItemsState = Exclude<ReorderOutcome, { ok: false; reason: "unknown" }>;

/** Shown when the order sent back is not one the reorder could check: a stale or tampered page. */
const REORDER_NOT_USABLE_MESSAGE =
    "This page sent an order the reorder could not check, so nothing was written. Reload the page and choose the order again.";

/**
 * Shown when the reorder threw: Planning Center or the database could not be
 * reached, or Planning Center failed the write. The write may or may not
 * have been made, so it says to look. Sending the same order again is safe:
 * it is held to the order the page showed, so it is refused as changed when
 * the first was made.
 */
const REORDER_FAILURE_MESSAGE =
    "Planning Center or the database failed, so the items may not have been put in order. Look at the plan to see how they stand, then try again. The server log has the details.";

/** A reorder's result as the dialog tells it: only a few refusals are the dialog's to word, and any other is a failure. */
function reorderOutcome(result: ReorderItemsResult): ReorderItemsState {
    if (result.ok) {
        return { ok: true, moved: result.moved };
    }
    switch (result.reason) {
        case "changed":
        case "busy":
        case "refused":
            return { ok: false, reason: result.reason, message: result.message };
        default:
            // "invalid", "not-found": the plan or the order is not one.
            return { ok: false, reason: "failed", message: result.message };
    }
}

/**
 * Put plan `planId`'s items in the order the person chose on the plan page
 * ("Reorder items": up and down, a preview, then Confirm), and say what came
 * of it (`reorderItems`: it reads the plan's items again first, refuses,
 * writing nothing, when they are not what the page showed, sends every id in
 * the new order and logs it).
 *
 * `previewed` is `{ shown, order }`: the ids of every item of the plan (the
 * headers and plain items too: a partial list would move only the items it
 * names) in the order the page showed them, and in the order the person
 * made. It comes from a browser, so it is parsed first
 * (`parsePreviewedItemOrder`: every id, the lists' lengths, and that the
 * lists are of the same items); one that does not parse is refused before
 * Planning Center is read.
 *
 * After an order was written, or refused because the plan had changed, the
 * plan's pages are revalidated, so the page shows the order Planning Center
 * has now. It waits on Planning Center, so the dialog calls it from a click,
 * with its pending state in `useState` (convention 15). It checks the
 * session first and throws without one, then parses both ids; a failure is
 * logged and comes back as a message ("failed").
 */
export async function reorderItemsAction(
    serviceTypeId: string,
    planId: string,
    previewed: { shown: string[]; order: string[] }
): Promise<ReorderItemsState> {
    const session = await auth();
    if (!session) {
        throw new Error("Not signed in");
    }
    const st = parsePcoId(serviceTypeId);
    const plan = parsePcoId(planId);
    if (st === null || plan === null) {
        return { ok: false, reason: "failed", message: NOT_A_PLAN_MESSAGE };
    }
    const order = parsePreviewedItemOrder(previewed);
    if (order === null) {
        return { ok: false, reason: "failed", message: REORDER_NOT_USABLE_MESSAGE };
    }
    let result: ReorderItemsResult;
    try {
        result = await reorderItems(st, plan, order);
    } catch (error) {
        console.error(`Failed to reorder the items of plan ${st}/${plan}:`, error);
        return { ok: false, reason: "failed", message: REORDER_FAILURE_MESSAGE };
    }
    const outcome = reorderOutcome(result);
    const written = outcome.ok && outcome.moved > 0;
    const planChanged = !outcome.ok && outcome.reason === "changed";
    if (written || planChanged) {
        revalidatePath(routes.plan(st, plan), "layout");
    }
    return outcome;
}

/** Shown when the plan could not be read or the send stopped with no answer; the log has the details. */
const MUSIC_FAILURE_MESSAGE =
    "The music could not be sent. Try again; the server log has the details.";

/** The longest id or version taken from the page. */
const SHEPHERDS_ID_MAX = 200;

/** The choice a page sends with a second press, or null when it is not one. */
function readSendMusicChoice(value: unknown): SendMusicChoice | null {
    const isText = (text: unknown): text is string =>
        typeof text === "string" && text !== "" && text.length <= SHEPHERDS_ID_MAX;
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const { events, replace } = value as Record<string, unknown>;
    if (events !== undefined && !(Array.isArray(events) && events.length > 0 && events.length <= 10 && events.every(isText))) {
        return null;
    }
    if (
        replace !== undefined &&
        !(
            typeof replace === "object" &&
            replace !== null &&
            !Array.isArray(replace) &&
            Object.entries(replace).every(
                ([id, version]) => isText(id) && (version === null || isText(version))
            )
        )
    ) {
        return null;
    }
    return {
        ...(events === undefined ? {} : { events: events as string[] }),
        ...(replace === undefined ? {} : { replace: replace as Record<string, string | null> }),
    };
}

/**
 * Send plan `planId`'s music to Shepherd's Message (`sendPlanMusic`), and say
 * what came of it. `choice` is what the person chose when the first press
 * could not go through by itself: the event it goes to, or whose text it may
 * replace, by the version they were shown. It comes from a browser, so its
 * shape is read first.
 *
 * It waits on Planning Center and on Shepherd's Message, so the plan's page
 * calls it from a click, with its pending state in `useState` (convention
 * 15). A send that went through revalidates the plan's pages, which show when
 * it was sent. It checks the session first and throws without one, then parses
 * both ids; a failure is logged and comes back as a message.
 */
export async function sendPlanMusicAction(
    serviceTypeId: string,
    planId: string,
    choice: SendMusicChoice = {}
): Promise<SendMusicResult> {
    const session = await auth();
    if (!session) {
        throw new Error("Not signed in");
    }
    const st = parsePcoId(serviceTypeId);
    const plan = parsePcoId(planId);
    const chosen = readSendMusicChoice(choice);
    if (st === null || plan === null || chosen === null) {
        return { ok: false, kind: "failed", message: NOT_A_PLAN_MESSAGE };
    }
    let result: SendMusicResult;
    try {
        result = await sendPlanMusic(st, plan, chosen);
    } catch (error) {
        console.error(`Failed to send the music of plan ${st}/${plan}:`, error);
        return { ok: false, kind: "failed", message: MUSIC_FAILURE_MESSAGE };
    }
    if (result.ok) {
        revalidatePath(routes.plan(st, plan), "layout");
    }
    return result;
}
