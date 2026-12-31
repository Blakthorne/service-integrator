"use client";

import { saveScheduleTextAction } from "@/app/(app)/settings/actions";
import { fieldErrorOf, type FormValues } from "@/lib/forms";
import { NUMBER_SEPARATOR_FIELD, headerLabelField } from "@/lib/settingsForms";
import { headerLabelPlaceholder, previewNumbers, type HeaderLabelRow } from "@/lib/settingsText";
import { SettingsFormFooter } from "./SettingsFields";
import SettingsRow, { GROUP_HEADING_CLASS, SettingsRowsFooter } from "./SettingsRow";
import { useSettingsForm } from "./useSettingsForm";

interface ScheduleTextFormProps {
    /**
     * A row for each service type Planning Center listed, with its saved
     * label; none when Planning Center could not be reached, and then only
     * the separator can be edited.
     */
    rows: readonly HeaderLabelRow[];
    /** The saved number separator. */
    numberSeparator: string;
}

/** What the fields start with: the saved labels and separator. */
function initialValues(rows: readonly HeaderLabelRow[], numberSeparator: string): FormValues {
    return {
        [NUMBER_SEPARATOR_FIELD]: numberSeparator,
        ...Object.fromEntries(rows.map((row) => [headerLabelField(row.serviceTypeId), row.label])),
    };
}

/**
 * The Schedule text card's form: a header label for each service type, which
 * the plan's date follows and whose field shows what it gets when left
 * blank, and the number separator with the numbers it makes. One Save saves
 * all of them (`saveScheduleTextAction`); a label the action refuses is
 * marked on its own field.
 */
export default function ScheduleTextForm({ rows, numberSeparator }: ScheduleTextFormProps) {
    const form = useSettingsForm(initialValues(rows, numberSeparator), saveScheduleTextAction);
    const { values, state } = form;
    const separator = values[NUMBER_SEPARATOR_FIELD];

    return (
        <form onSubmit={form.onSubmit} className="space-y-5">
            {rows.length > 0 && (
                <fieldset className="min-w-0 space-y-3">
                    <legend className={`mb-3 ${GROUP_HEADING_CLASS}`}>Header line</legend>
                    {rows.map((row) => {
                        const field = headerLabelField(row.serviceTypeId);
                        const label = values[field] ?? row.label;
                        // With no label and no default there is no header line, so no date either.
                        const hasHeader = label.trim() !== "" || row.defaultLabel !== null;
                        return (
                            <SettingsRow
                                key={row.serviceTypeId}
                                id={`header-label-${row.serviceTypeId}`}
                                name={field}
                                label={row.serviceTypeName}
                                placeholder={headerLabelPlaceholder(row.defaultLabel)}
                                value={label}
                                onChange={(value) => form.setValue(field, value)}
                                error={fieldErrorOf(state, field)}
                                suffix={hasHeader ? "+ date" : undefined}
                                width="medium"
                                readOnly={form.pending}
                            />
                        );
                    })}
                </fieldset>
            )}
            <fieldset
                className={`min-w-0 ${
                    rows.length > 0 ? "border-t border-gray-200 pt-5 dark:border-gray-700" : ""
                }`}
            >
                {/* Floated, so that it sits below the rule and not on it, as a legend otherwise does. */}
                <legend className={`float-left mb-3 w-full ${GROUP_HEADING_CLASS}`}>
                    Song numbers
                </legend>
                <div className="clear-both">
                    <SettingsRow
                        id="number-separator"
                        name={NUMBER_SEPARATOR_FIELD}
                        label="Separator"
                        value={separator}
                        onChange={(value) => form.setValue(NUMBER_SEPARATOR_FIELD, value)}
                        preview={previewNumbers(separator)}
                        error={fieldErrorOf(state, NUMBER_SEPARATOR_FIELD)}
                        width="short"
                        autoCapitalize="none"
                        readOnly={form.pending}
                    />
                </div>
            </fieldset>
            <SettingsRowsFooter>
                <SettingsFormFooter form={form} saveLabel="Save schedule text" />
            </SettingsRowsFooter>
        </form>
    );
}
