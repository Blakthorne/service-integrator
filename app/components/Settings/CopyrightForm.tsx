"use client";

import { saveCopyrightAction } from "@/app/(app)/settings/actions";
import { fieldErrorOf } from "@/lib/forms";
import { CCLI_LICENSE_NUMBER_FIELD } from "@/lib/settingsForms";
import { previewCopyrightFooter } from "@/lib/settingsText";
import { SettingsFormFooter } from "./SettingsFields";
import SettingsRow, { SettingsRowsFooter } from "./SettingsRow";
import { useSettingsForm } from "./useSettingsForm";

interface CopyrightFormProps {
    /** The saved CCLI license number. */
    ccliLicenseNumber: string;
}

/**
 * The CCLI license card's form: the Streaming License number, with the line
 * of the copyright text it ends up in, as it will read. Its action
 * (`saveCopyrightAction`) saves it; a refusal shows on the field, with a
 * summary above Save.
 */
export default function CopyrightForm({ ccliLicenseNumber }: CopyrightFormProps) {
    const form = useSettingsForm(
        { [CCLI_LICENSE_NUMBER_FIELD]: ccliLicenseNumber },
        saveCopyrightAction
    );
    const number = form.values[CCLI_LICENSE_NUMBER_FIELD];

    return (
        <form onSubmit={form.onSubmit} className="space-y-5">
            <SettingsRow
                id="ccli-license-number"
                name={CCLI_LICENSE_NUMBER_FIELD}
                label="License number"
                value={number}
                onChange={(value) => form.setValue(CCLI_LICENSE_NUMBER_FIELD, value)}
                preview={previewCopyrightFooter(number)}
                error={fieldErrorOf(form.state, CCLI_LICENSE_NUMBER_FIELD)}
                width="medium"
                inputMode="numeric"
                readOnly={form.pending}
            />
            <SettingsRowsFooter>
                <SettingsFormFooter form={form} saveLabel="Save license" />
            </SettingsRowsFooter>
        </form>
    );
}
