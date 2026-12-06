"use client";

import { useRouter } from "next/navigation";
import { putBackAction } from "@/app/(app)/catalog/songs/linkActions";
import LocalTime from "@/app/components/ui/LocalTime";
import { buttonClasses } from "@/app/components/ui/buttonClasses";
import { putBackNotice } from "@/lib/songPageText";
import CatalogCard from "../CatalogCard";
import ActionError from "./ActionError";
import { useClickAction } from "./useClickAction";

interface LeftOutCardProps {
    pcoSong: { id: string; title: string };
    /** When it was left out. */
    leftOutAt: string;
    /** Says what was done, where the page can announce it. */
    onNotice: (message: string) => void;
}

/**
 * The catalog half of a Planning Center song that was left out of the
 * catalog: when, and Put back, which refreshes the page (it then offers the
 * matches again). Put back is called from a click, with its pending state in
 * `useState` (convention 15).
 */
export default function LeftOutCard({ pcoSong, leftOutAt, onNotice }: LeftOutCardProps) {
    const router = useRouter();
    const { pending, refusal, run, reset } = useClickAction();

    async function putBack() {
        const done = await run("put-back", () => putBackAction(pcoSong.id));
        if (done) {
            onNotice(putBackNotice(pcoSong.title));
            router.refresh();
            reset();
        }
    }

    return (
        <CatalogCard title="Left out of the catalog" headingId="left-out-heading">
            <div className="space-y-4">
                <p className="text-gray-700 dark:text-gray-300">
                    Left out of the catalog on{" "}
                    <LocalTime iso={leftOutAt} options={{ dateStyle: "medium" }} />. It is not on the
                    Unmatched list.
                </p>
                <button
                    type="button"
                    aria-disabled={pending !== null}
                    onClick={() => {
                        if (pending === null) {
                            void putBack();
                        }
                    }}
                    className={buttonClasses("secondary", pending !== null)}
                >
                    {pending !== null ? "Putting back…" : "Put back"}
                </button>
                <ActionError refusal={refusal} />
            </div>
        </CatalogCard>
    );
}
