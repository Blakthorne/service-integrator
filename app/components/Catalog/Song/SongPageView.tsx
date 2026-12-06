import Link from "next/link";
import PageHeader from "@/app/components/ui/PageHeader";
import { songOptionLabel } from "@/lib/catalog/pickers";
import type { SongPageData } from "@/lib/queries/songPage";
import { routes } from "@/lib/routes";
import { describeRead } from "@/lib/songPageText";
import { LINK_CLASS } from "../CatalogCard";
import CreditsCard from "./CreditsCard";
import EntriesCard from "./EntriesCard";
import HymnCard from "./HymnCard";
import PcoSongCard from "./PcoSongCard";
import SongHistorySection from "./SongHistorySection";
import TagsCard from "./TagsCard";
import ToLearnCard from "./ToLearnCard";
import TuneCard from "./TuneCard";
import UncatalogedHalf from "./UncatalogedHalf";

interface SongPageViewProps {
    data: SongPageData;
    /**
     * The service types' names by id, started before the page renders, for
     * the History card (see `SongHistorySection`).
     */
    serviceTypeNames: Promise<Record<string, string>>;
}

/**
 * A song's page, the same for every song, whichever address it was opened
 * by: the header (with "Back to the plan" when it was opened from a plan),
 * the catalog half (the Books, Hymn, Tune and To learn cards for a song in
 * the catalog; the Not in the catalog or Left out card for one that is not),
 * the Planning Center half (its card, whatever state the song is in), then
 * the Credits, Tags and History cards the model offers. The cards of the
 * model's offers follow `editable`. A server component, except for the cards
 * that act. The Hymn card is keyed by the hymn, so a merge that leaves the
 * page on this song starts it afresh; the Credits and Tags cards are keyed by
 * the Planning Center song, so a new link starts them afresh.
 */
export default function SongPageView({ data, serviceTypeNames }: SongPageViewProps) {
    const { model, books, creditSettings, copyrightSettings, tagGroups, songTags, history } = data;
    const { catalog, pco, plan } = model;
    const pcoSongId = model.pcoSongId;
    const catalogSong = catalog.kind === "in-catalog" ? catalog.song : null;
    const pcoSong = pco.kind === "mirrored" || pco.kind === "live" ? pco.song : null;

    return (
        <div className="w-full max-w-4xl mx-auto">
            <PageHeader
                title={model.title}
                description={
                    <>
                        {model.subtitle}
                        {plan !== null && (
                            <>
                                {" · "}
                                <Link href={routes.plan(plan.serviceTypeId, plan.planId)} prefetch={false} className={`${LINK_CLASS} underline`}>
                                    ← Back to the plan
                                </Link>
                            </>
                        )}
                    </>
                }
                breadcrumbs={[
                    { label: "Catalog", href: routes.catalog() },
                    { label: "Songs", href: routes.catalog() },
                    { label: model.title },
                ]}
            />
            <div className="space-y-6">
                {catalogSong !== null ? (
                    <>
                        <EntriesCard songId={catalogSong.id} entries={catalogSong.entries} books={books} />
                        <div className="grid gap-6 md:grid-cols-2">
                            <HymnCard
                                key={catalogSong.hymn.id}
                                songId={catalogSong.id}
                                hymn={catalogSong.hymn}
                                otherTunes={catalogSong.otherTunes}
                            />
                            <TuneCard tune={catalogSong.tune} otherHymns={catalogSong.otherHymns} />
                        </div>
                        <ToLearnCard
                            songId={catalogSong.id}
                            mark={catalogSong.marks.find(({ mark }) => mark === "to-learn") ?? null}
                        />
                    </>
                ) : (
                    catalog.kind !== "in-catalog" &&
                    pcoSongId !== null && (
                        <UncatalogedHalf
                            half={catalog}
                            pcoSong={{ id: pcoSongId, title: model.title }}
                            plan={plan}
                        />
                    )
                )}
                <PcoSongCard
                    pco={pco}
                    catalogSong={
                        catalogSong === null
                            ? null
                            : {
                                  id: catalogSong.id,
                                  label: songOptionLabel({
                                      title: catalogSong.hymn.title,
                                      tuneName: catalogSong.tune?.name ?? null,
                                  }),
                              }
                    }
                    addToPlan={model.addToPlan.offered}
                    readText={describeRead(model.readAt, new Date())}
                    creditSettings={creditSettings}
                    copyrightSettings={copyrightSettings}
                    plan={plan}
                />
                {pcoSong !== null && model.credits.offered && (
                    <CreditsCard
                        key={`credits-${pcoSong.id}`}
                        pcoSongId={pcoSong.id}
                        author={pcoSong.author}
                        settings={creditSettings}
                        editable={model.credits.editable}
                    />
                )}
                {pcoSong !== null && model.tags.offered && (
                    <TagsCard
                        key={`tags-${pcoSong.id}`}
                        pcoSongId={pcoSong.id}
                        groups={tagGroups}
                        songTags={songTags}
                        editable={model.tags.editable}
                        readOnlyReason={model.tags.reason}
                    />
                )}
                {history !== null && (
                    <SongHistorySection
                        history={history.history}
                        historyRead={history.historyRead}
                        asOf={history.asOf}
                        serviceTypeNames={serviceTypeNames}
                    />
                )}
            </div>
        </div>
    );
}
