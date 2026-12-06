"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { unlinkSongAction } from "@/app/(app)/catalog/songs/linkActions";
import Dialog from "@/app/components/ui/Dialog";
import LocalTime from "@/app/components/ui/LocalTime";
import { buttonClasses } from "@/app/components/ui/buttonClasses";
import { LINK_SOURCE_DESCRIPTIONS, LINK_SOURCE_LABELS } from "@/lib/catalog/linkText";
import { createdSongStage, describeCreatedSong } from "@/lib/catalog/newPcoSong";
import type { SongLinkSource } from "@/lib/domain";
import { routes } from "@/lib/routes";
import type { CopyrightSettings, CreditSettings } from "@/lib/settings";
import type { PcoHalf, PlanRef } from "@/lib/songPage";
import { MISSING_PCO_TEXT } from "@/lib/songPageText";
import CatalogCard, { CardField, NoValue } from "../CatalogCard";
import PcoSongWebLink from "../Reconcile/PcoSongWebLink";
import ActionError from "./ActionError";
import AddToPlanAction from "./AddToPlanAction";
import CopyrightBlock from "./CopyrightBlock";
import LinkToPcoSongPanel from "./LinkToPcoSongPanel";
import CreatePcoSongForm, { type CreatedPcoSong } from "./CreatePcoSongForm";
import PcoSongFields from "./PcoSongFields";
import RefreshRead from "./RefreshRead";
import { WARNING_CLASS } from "./styles";
import { useClickAction } from "./useClickAction";

/**
 * The card's links, each in a line of text: underlined, since their colour
 * alone is under 3:1 against the text around them.
 */
const TEXT_LINK_CLASS =
    "text-blue-600 underline hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300";

/** The catalog song a page is for, as the card names it. */
export interface CardCatalogSong {
    id: number;
    /** "Amazing Grace (NEW BRITAIN)", for the confirmations. */
    label: string;
}

interface PcoSongCardProps {
    /** The song's Planning Center half, from the page's model. */
    pco: PcoHalf;
    /** The catalog song, when the page is for one: it can be unlinked, and created in Planning Center. */
    catalogSong: CardCatalogSong | null;
    /** Whether the song can be added to a plan (the model's `addToPlan`). */
    addToPlan: boolean;
    /** How fresh the details are (`describeRead`), worked out on the server so it matches the page. */
    readText: string;
    /** The credit roles and their phrases, for the create form's credits. */
    creditSettings: CreditSettings;
    /** What the copyright block follows of the settings. */
    copyrightSettings: CopyrightSettings;
    /** The plan the page was opened from, kept on the links to the song's other address. */
    plan: PlanRef | null;
}

/** The id of the card's heading. */
const HEADING_ID = "pco-link-heading";

/** How the link was made: a small tag, with its full wording beside it. */
function LinkSource({ linkedBy, linkedAt }: { linkedBy: SongLinkSource | null; linkedAt: string }) {
    return (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {linkedBy && (
                <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/40 dark:text-blue-200">
                    {LINK_SOURCE_LABELS[linkedBy]}
                </span>
            )}
            <span>
                {linkedBy ? LINK_SOURCE_DESCRIPTIONS[linkedBy] : "Linked"}, <LocalTime iso={linkedAt} />
            </span>
        </span>
    );
}

/** The song just unlinked here: what the notice says, and where its own page is. */
interface UnlinkedSong {
    title: string;
    pcoSongId: string;
}

/**
 * What the card says after something done on it changed the link: the song
 * just unlinked, or the song just created in Planning Center, with what did
 * not go as planned. Nothing otherwise.
 */
function CardNoticeText({
    unlinked,
    created,
    stage,
    plan,
    linkedText,
}: {
    linkedText: string | null;
    unlinked: UnlinkedSong | null;
    created: CreatedPcoSong | null;
    stage: ReturnType<typeof createdSongStage>;
    plan: PlanRef | null;
}) {
    if (created !== null && stage !== null) {
        return (
            <>
                <p className="text-gray-900 dark:text-gray-100">{describeCreatedSong(created.title, stage)}</p>
                {created.warnings.length > 0 && (
                    <ul className={`mt-2 list-disc pl-8 ${WARNING_CLASS}`}>
                        {created.warnings.map((warning) => (
                            <li key={warning}>{warning}</li>
                        ))}
                    </ul>
                )}
                {stage === "not-linked" && (
                    <p className="mt-2 text-gray-700 dark:text-gray-300">
                        The song is in Planning Center: do not create it again.{" "}
                        {/* No prefetch: a song the app has not copied yet is read from Planning Center. */}
                        <Link
                            prefetch={false}
                            href={routes.catalogPcoSong(created.pcoSongId, { plan })}
                            className={TEXT_LINK_CLASS}
                        >
                            Open the new song
                        </Link>{" "}
                        to link it to a catalog song.
                    </p>
                )}
            </>
        );
    }
    if (linkedText !== null) {
        return <p className="text-gray-900 dark:text-gray-100">{linkedText}</p>;
    }
    if (unlinked !== null) {
        return (
            <p className="text-gray-900 dark:text-gray-100">
                Unlinked from &ldquo;{unlinked.title}&rdquo;.{" "}
                <Link
                    prefetch={false}
                    href={routes.catalogPcoSong(unlinked.pcoSongId, { plan })}
                    className={TEXT_LINK_CLASS}
                >
                    Open the Planning Center song
                </Link>
                .
            </p>
        );
    }
    return null;
}

/**
 * The song page's Planning Center card, for each state of the song's
 * Planning Center half:
 *
 * - `mirrored` or `live`: the song's details (title, author, CCLI number,
 *   copyright, administration, themes, when it was last scheduled), when
 *   the app read it and Refresh, how and when the link was made (on a
 *   catalog page), its copyright block with Copy, "Add to a plan…" (for a
 *   song still in Planning Center), Unlink (confirmed in a dialog, on a
 *   catalog page) and a link to the song in Planning Center.
 * - `missing`: the song is linked, but the app has not copied it: what
 *   that means, Refresh, Add to a plan and Unlink.
 * - `none`: the "Create in Planning Center" form.
 *
 * It is a client component so that it stays mounted when an action's
 * revalidation swaps its content, and can say what happened: after Unlink,
 * what was unlinked, with a link to the Planning Center song's own page;
 * after a create, the song created and any warning, also while the page
 * that shows the new link is on its way. Its notice sits at the top of the
 * card in either case, and takes focus when it appears, rather than leave
 * focus on the page's body when the button that had it goes. Unlink is
 * called from the dialog's button, with its pending state in `useState`
 * (convention 15).
 */
export default function PcoSongCard({
    pco,
    catalogSong,
    addToPlan,
    readText,
    creditSettings,
    copyrightSettings,
    plan,
}: PcoSongCardProps) {
    const [open, setOpen] = useState(false);
    /** The Planning Center song just unlinked here, for the notice. */
    const [unlinked, setUnlinked] = useState<UnlinkedSong | null>(null);
    /** The Planning Center song just created here, for the notice. */
    const [created, setCreated] = useState<CreatedPcoSong | null>(null);
    /** What was just linked from this card, for the notice, until the page's refresh shows the link. */
    const [linkedText, setLinkedText] = useState<string | null>(null);
    const router = useRouter();
    const unlinkButtonRef = useRef<HTMLButtonElement>(null);
    const noticeRef = useRef<HTMLDivElement>(null);
    const { pending, refusal, run, reset } = useClickAction();

    const song = pco.kind === "mirrored" || pco.kind === "live" ? pco.song : null;
    const pcoSongId =
        song !== null ? song.id : pco.kind === "missing" ? pco.pcoSongId : null;
    const removedAt = pco.kind === "mirrored" ? pco.song.removedAt : null;
    /** Whether the page's catalog song is linked to this Planning Center song. */
    const linkedHere =
        catalogSong !== null && pcoSongId !== null && (pco.kind === "missing" || (pco.kind === "mirrored" && pco.link !== null));
    const pcoTitle = song?.title ?? `Planning Center song ${pcoSongId ?? ""}`;

    async function unlink() {
        if (catalogSong === null || pcoSongId === null) {
            return;
        }
        const done = await run("unlink", () => unlinkSongAction(catalogSong.id, pcoSongId));
        if (done) {
            startTransition(() => {
                setUnlinked({ title: pcoTitle, pcoSongId });
                setCreated(null);
                setLinkedText(null);
                setOpen(false);
            });
            // This card stays mounted, and may be linked again.
            reset();
        }
    }

    const stage = createdSongStage(created, linkedHere ? pcoSongId : null);
    const showUnlinked = pco.kind === "none" && unlinked !== null && stage === null;
    // What the notice says, as a key: a new one moves focus to it.
    const noticeKey =
        stage !== null
            ? `created-${stage}`
            : linkedText !== null
              ? "linked"
              : showUnlinked
                ? "unlinked"
                : null;
    useEffect(() => {
        if (noticeKey !== null) {
            noticeRef.current?.focus();
        }
    }, [noticeKey]);

    return (
        <CatalogCard
            title="Planning Center"
            headingId={HEADING_ID}
            action={pcoSongId !== null && <PcoSongWebLink pcoSongId={pcoSongId}>View in Planning Center</PcoSongWebLink>}
        >
            <div className="space-y-4">
                <div
                    ref={noticeRef}
                    tabIndex={-1}
                    role="status"
                    className={noticeKey === null ? "sr-only" : "focus:outline-none"}
                >
                    <CardNoticeText
                        unlinked={showUnlinked ? unlinked : null}
                        created={created}
                        stage={stage}
                        plan={plan}
                        linkedText={stage === null ? linkedText : null}
                    />
                </div>
                {pco.kind === "none" ? (
                    stage === null &&
                    catalogSong !== null &&
                    linkedText === null && (
                        <>
                            <p className="text-gray-700 dark:text-gray-300">
                                Not in Planning Center. Link it to a song there, or create it below.
                            </p>
                            <LinkToPcoSongPanel
                                songId={catalogSong.id}
                                songLabel={catalogSong.label}
                                suggestions={pco.suggestions}
                                pcoSongs={pco.pcoSongs}
                                plan={plan}
                                onLinked={(message) => {
                                    setUnlinked(null);
                                    setCreated(null);
                                    setLinkedText(message);
                                    router.refresh();
                                }}
                            />
                            <hr className="border-gray-200 dark:border-gray-700" />
                            <CreatePcoSongForm
                                songId={catalogSong.id}
                                title={pco.newPcoSongTitle}
                                settings={creditSettings}
                                onCreated={(newSong) => {
                                    setUnlinked(null);
                                    setCreated(newSong);
                                }}
                            />
                        </>
                    )
                ) : (
                    <>
                        {pco.kind === "missing" && (
                            <>
                                <dl className="grid gap-4 sm:grid-cols-2">
                                    <CardField label="Song">
                                        Planning Center song {pco.pcoSongId}{" "}
                                        <NoValue>(not in the app&apos;s copy of the library yet)</NoValue>
                                    </CardField>
                                </dl>
                                <RefreshRead pcoSongId={pco.pcoSongId} text={MISSING_PCO_TEXT} />
                            </>
                        )}
                        {song !== null && (
                            <>
                                <dl className="grid gap-4 sm:grid-cols-2">
                                    <PcoSongFields song={song} removedAt={removedAt} />
                                    {pco.kind === "mirrored" && pco.link !== null && (
                                        <CardField label="Link">
                                            <LinkSource linkedBy={pco.link.linkedBy} linkedAt={pco.link.linkedAt} />
                                        </CardField>
                                    )}
                                </dl>
                                <RefreshRead pcoSongId={song.id} text={readText} />
                                <CopyrightBlock song={song} settings={copyrightSettings} />
                            </>
                        )}
                        {pcoSongId !== null && (
                            <div className="flex flex-wrap gap-3">
                                {addToPlan && (
                                    <AddToPlanAction
                                        pcoSongId={pcoSongId}
                                        songLabel={catalogSong?.label ?? pcoTitle}
                                        pcoTitle={pcoTitle}
                                    />
                                )}
                                {linkedHere && (
                                    <button
                                        ref={unlinkButtonRef}
                                        type="button"
                                        onClick={() => setOpen(true)}
                                        className={buttonClasses("secondary")}
                                    >
                                        Unlink
                                    </button>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {linkedHere && (
                <Dialog
                    open={open}
                    onClose={() => setOpen(false)}
                    title="Unlink from Planning Center?"
                    description={`"${catalogSong.label}" will no longer be linked to the Planning Center song "${pcoTitle}". Plan pages will not show its numbers for that song, and no sync will link the two again; you can link them by hand from the Planning Center song's page.`}
                    returnFocusRef={unlinkButtonRef}
                >
                    <ActionError refusal={refusal} className="mb-4" />
                    <div className="flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className={buttonClasses("secondary")}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            aria-disabled={pending !== null}
                            onClick={() => {
                                if (pending === null) {
                                    void unlink();
                                }
                            }}
                            className={buttonClasses("danger", pending !== null)}
                        >
                            {pending !== null ? "Unlinking…" : "Unlink"}
                        </button>
                    </div>
                </Dialog>
            )}
        </CatalogCard>
    );
}
