"use client";

import Link from "next/link";
import { saveNewSongCreditsAction } from "@/app/(app)/settings/actions";
import LocalTime from "@/app/components/ui/LocalTime";
import { fieldErrorOf } from "@/lib/forms";
import { routes } from "@/lib/routes";
import { CREDIT_AUTO_LABEL_FIELD, NO, YES } from "@/lib/settingsForms";
import { FieldErrorText, HINT_CLASS } from "../Catalog/SongForm/Fields";
import { SettingsFormFooter } from "./SettingsFields";
import { SettingsRowsFooter } from "./SettingsRow";
import { useSettingsForm } from "./useSettingsForm";

interface NewSongCreditsFormProps {
    /** When labelling new songs automatically was turned on; null while it is off. */
    since: string | null;
}

/**
 * The New songs card's form: whether the app labels new songs'
 * authors by itself. The yes or no is posted through a hidden field, since
 * an unchecked box posts nothing; the action turns it into when it was
 * turned on.
 * While it is on, the form says since when.
 */
export default function NewSongCreditsForm({ since }: NewSongCreditsFormProps) {
    const form = useSettingsForm({ [CREDIT_AUTO_LABEL_FIELD]: since === null ? NO : YES }, saveNewSongCreditsAction);
    const { values, state } = form;
    const checked = values[CREDIT_AUTO_LABEL_FIELD] === YES;
    const error = fieldErrorOf(state, CREDIT_AUTO_LABEL_FIELD);

    return (
        <form onSubmit={form.onSubmit} className="space-y-5">
            <div className="space-y-1">
                <input type="hidden" name={CREDIT_AUTO_LABEL_FIELD} value={checked ? YES : NO} />
                <label className="flex items-start gap-3 text-sm font-medium text-gray-700 dark:text-gray-300">
                    <input
                        type="checkbox"
                        checked={checked}
                        // Not `disabled`, which would grey the box for the moment a
                        // save lasts; the form ignores a change while it saves.
                        aria-disabled={form.pending || undefined}
                        onChange={(event) =>
                            form.setValue(CREDIT_AUTO_LABEL_FIELD, event.target.checked ? YES : NO)
                        }
                        aria-describedby={["new-song-credits-hint", error ? "new-song-credits-error" : null]
                            .filter(Boolean)
                            .join(" ")}
                        aria-invalid={error ? true : undefined}
                        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-blue-600"
                    />
                    <span>Label new songs automatically</span>
                </label>
                <p id="new-song-credits-hint" className={`pl-7 ${HINT_CLASS}`}>
                    Labels the author in Planning Center when it is one name, or two joined by
                    “and”. The rest wait on{" "}
                    <Link
                        href={routes.catalogCredits()}
                        // In a line of text, blue against the grey around it is under the 3:1
                        // a link needs to be told apart by colour alone, so it is underlined.
                        className="text-blue-600 underline underline-offset-2 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        Credits
                    </Link>
                    .
                    {since !== null && (
                        <span className="block">
                            On since <LocalTime iso={since} />
                        </span>
                    )}
                </p>
                <div className="pl-7">
                    <FieldErrorText id="new-song-credits-error" error={error} />
                </div>
            </div>
            <SettingsRowsFooter>
                <SettingsFormFooter form={form} saveLabel="Save automatic labelling" />
            </SettingsRowsFooter>
        </form>
    );
}
