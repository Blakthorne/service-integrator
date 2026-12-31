"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { sendPlanMusicAction } from "@/app/(app)/plans/[serviceTypeId]/[planId]/actions";
import Dialog from "@/app/components/ui/Dialog";
import LocalTime from "@/app/components/ui/LocalTime";
import { buttonClasses } from "@/app/components/ui/buttonClasses";
import { buildCopyrightCopyAllText } from "@/lib/copyright";
// Type-only, so nothing server-only reaches the client bundle.
import type { SendMusicChoice, SendMusicResult } from "@/lib/queries/shepherds";
import { routes } from "@/lib/routes";
import { musicText, streamLabel } from "@/lib/shepherdsText";
import { DialogButtons, HEADER_BUTTON_CLASS, LINK_CLASS } from "./PlanDialogParts";
import { usePlan } from "./PlanProvider";

type Asked = Extract<SendMusicResult, { kind: "conflict" | "events" }>;

/** Shown when the action never answered. A send is safe to press again: what is there already is left as it is. */
const NO_ANSWER: SendMusicResult = {
    ok: false,
    kind: "failed",
    message: "The server did not answer. Press Send again: it changes nothing that is already there.",
};

/** One text of the two, scrolling in its own box. */
function TextBox({ label, text }: { label: string; text: string }) {
    const id = useId();
    return (
        <div className="min-w-0">
            <p id={id} className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {label}
            </p>
            <div
                role="region"
                aria-labelledby={id}
                tabIndex={0}
                className="mt-1 max-h-[24vh] overflow-auto rounded-md border border-gray-200 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:max-h-[36vh] dark:border-gray-700 dark:bg-gray-900"
            >
                <pre className="whitespace-pre-wrap break-words p-3 font-mono text-xs text-gray-900 dark:text-gray-100">
                    {text === "" ? "Nothing: it was cleared." : text}
                </pre>
            </div>
        </div>
    );
}

/**
 * "Send to Shepherd's Message", in the plan's header: one press puts the
 * plan's copyright text on that day's live stream there, with nothing to
 * choose, and the line under it says where it went. The line stays: when the
 * plan was last sent, and that its songs have changed since when they have.
 *
 * Only two things ask a person: somebody changed the text there since the last
 * send, which shows both and is replaced only on their word; and a day with an
 * event in place of the plan's own service, which asks which. It shows nothing
 * until a key is on the server, and leads to Settings until the service type
 * is paired.
 */
export default function SendMusicAction() {
    const { plan, serviceType, items, scheduleSettings, shepherds } = usePlan();
    const button = useRef<HTMLButtonElement>(null);
    const [pending, setPending] = useState(false);
    const [result, setResult] = useState<SendMusicResult | null>(null);
    const [asked, setAsked] = useState<Asked | null>(null);
    const [open, setOpen] = useState(false);

    if (!shepherds.configured) {
        return null;
    }

    async function send(choice?: SendMusicChoice) {
        if (pending) {
            return;
        }
        setPending(true);
        let next: SendMusicResult;
        try {
            next = await sendPlanMusicAction(serviceType.id, plan.id, choice);
        } catch (error) {
            console.error("Sending the music failed:", error);
            next = NO_ANSWER;
        }
        setPending(false);
        setResult(next);
        if (!next.ok && (next.kind === "conflict" || next.kind === "events")) {
            setAsked(next);
            setOpen(true);
        } else {
            setOpen(false);
        }
    }

    const text = musicText(buildCopyrightCopyAllText(items, scheduleSettings));
    const last = shepherds.sends;
    const stale = last.some((sent) => sent.text !== text);
    const problem =
        result !== null && !result.ok && result.kind !== "conflict" && result.kind !== "events"
            ? result
            : null;

    return (
        <div className="flex flex-col gap-1 sm:max-w-xs">
            {shepherds.ready ? (
                <button
                    ref={button}
                    type="button"
                    onClick={() => void send()}
                    // aria-disabled, not disabled, so it keeps focus while it sends.
                    aria-disabled={pending}
                    className={`${HEADER_BUTTON_CLASS} ${pending ? "opacity-70" : ""}`}
                >
                    {pending ? "Sending…" : "Send to Shepherd's Message"}
                </button>
            ) : (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                    To send this plan to Shepherd&apos;s Message,{" "}
                    {/* prefetch={false}: the page reads Planning Center and Shepherd's Message. */}
                    <Link href={routes.settingsLiveStream()} prefetch={false} className={LINK_CLASS}>
                        choose where it goes in Settings
                    </Link>
                    .
                </p>
            )}
            {/* Always there, so that what a send says is announced when it comes. */}
            <div role="status" className="text-sm text-gray-600 dark:text-gray-300">
                {!pending && result?.ok && (
                    <>
                        <p className="font-medium text-green-700 dark:text-green-400">
                            {result.message}
                        </p>
                        {result.notes.map((note) => (
                            <p key={note} className="text-amber-800 dark:text-amber-300">
                                {note}
                            </p>
                        ))}
                    </>
                )}
                {!pending && problem !== null && (
                    <p className="text-red-600 dark:text-red-400">
                        {problem.message}{" "}
                        {problem.kind === "settings" && (
                            <Link href={routes.settingsLiveStream()} prefetch={false} className={LINK_CLASS}>
                                Open Settings
                            </Link>
                        )}
                    </p>
                )}
                {!pending && stale && (
                    <p className="font-medium text-amber-800 dark:text-amber-300">
                        The songs have changed since this was sent.
                    </p>
                )}
                {!pending && !result?.ok &&
                    last.map((sent) => (
                        <p key={sent.streamId}>
                            Sent{" "}
                            <LocalTime
                                iso={sent.sentAt}
                                options={{ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }}
                            />{" "}
                            to {streamLabel({ name: sent.streamName, date: sent.streamDate })}
                        </p>
                    ))}
            </div>
            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                title={
                    asked?.kind === "events"
                        ? "Send it to an event?"
                        : "Replace what's there now?"
                }
                returnFocusRef={button}
                dismissible={!pending}
            >
                {asked?.kind === "events" && (
                    <>
                        <p className="text-sm text-gray-900 dark:text-gray-100">{asked.message}</p>
                        <DialogButtons>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                disabled={pending}
                                className={buttonClasses("secondary", pending)}
                            >
                                Don&apos;t send
                            </button>
                            {asked.events.map((event) => (
                                <button
                                    key={event.id}
                                    type="button"
                                    onClick={() => void send({ events: [event.id] })}
                                    aria-disabled={pending}
                                    className={buttonClasses("primary", pending)}
                                >
                                    Send to {event.name}
                                </button>
                            ))}
                        </DialogButtons>
                    </>
                )}
                {asked?.kind === "conflict" && (
                    <>
                        <p className="text-sm text-gray-900 dark:text-gray-100">
                            {asked.message !== null && `${asked.message} `}
                            What&apos;s in Shepherd&apos;s Message now didn&apos;t come from this
                            plan, so nothing was replaced.
                        </p>
                        <div className="mt-4 grid gap-4">
                            {asked.conflicts.map((conflict) => (
                                <TextBox
                                    key={conflict.streamId}
                                    label={`There now, on ${conflict.label}`}
                                    text={conflict.theirs}
                                />
                            ))}
                            <TextBox label="From this plan" text={asked.text} />
                        </div>
                        <DialogButtons>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                disabled={pending}
                                className={buttonClasses("secondary", pending)}
                            >
                                Keep what&apos;s there
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    void send({
                                        replace: Object.fromEntries(
                                            asked.conflicts.map(({ streamId, version }) => [
                                                streamId,
                                                version,
                                            ])
                                        ),
                                        // An event chosen a moment ago is still the one it goes to.
                                        ...(asked.conflicts.every(({ streamId }) =>
                                            streamId.startsWith("oneoff:")
                                        ) && {
                                            events: asked.conflicts.map(({ streamId }) => streamId),
                                        }),
                                    })
                                }
                                aria-disabled={pending}
                                className={buttonClasses("primary", pending)}
                            >
                                {pending ? "Replacing…" : "Replace it"}
                            </button>
                        </DialogButtons>
                    </>
                )}
            </Dialog>
        </div>
    );
}
