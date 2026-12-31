"use client";

import { saveRepeatWarningsAction } from "@/app/(app)/settings/actions";
import { fieldErrorOf } from "@/lib/forms";
import { REPEAT_WARNING_WEEKS_FIELD } from "@/lib/settingsForms";
import { previewRepeatWarnings } from "@/lib/settingsText";
import { SettingsFormFooter } from "./SettingsFields";
import SettingsRow, { SettingsRowsFooter } from "./SettingsRow";
import { useSettingsForm } from "./useSettingsForm";

interface RepeatWarningsFormProps {
    /** The saved window, in weeks. */
    repeatWarningWeeks: number;
}

/**
 * The Repeat warnings card's form: how many weeks back a song counts as sung
 * lately, with what a song's card then says, as it will read. Its action
 * (`saveRepeatWarningsAction`) saves it; a refusal shows on the field, with a
 * summary above Save.
 */
export default function RepeatWarningsForm({ repeatWarningWeeks }: RepeatWarningsFormProps) {
    const form = useSettingsForm(
        { [REPEAT_WARNING_WEEKS_FIELD]: String(repeatWarningWeeks) },
        saveRepeatWarningsAction
    );
    const weeks = form.values[REPEAT_WARNING_WEEKS_FIELD];

    return (
        <form onSubmit={form.onSubmit} className="space-y-5">
            <SettingsRow
                id="repeat-warning-weeks"
                name={REPEAT_WARNING_WEEKS_FIELD}
                label="Warn if sung within"
                suffix="weeks (0 = off)"
                value={weeks}
                onChange={(value) => form.setValue(REPEAT_WARNING_WEEKS_FIELD, value)}
                preview={previewRepeatWarnings(weeks)}
                error={fieldErrorOf(form.state, REPEAT_WARNING_WEEKS_FIELD)}
                width="short"
                inputMode="numeric"
                readOnly={form.pending}
            />
            <SettingsRowsFooter>
                <SettingsFormFooter form={form} saveLabel="Save repeat warnings" />
            </SettingsRowsFooter>
        </form>
    );
}
