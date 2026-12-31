"use client";

import { saveShepherdsAction } from "@/app/(app)/settings/actions";
import { fieldErrorOf, type FieldError, type FormValues } from "@/lib/forms";
import {
    SHEPHERDS_FIELD_FIELD,
    shepherdsRefValue,
    shepherdsServiceField,
} from "@/lib/settingsForms";
import type { ShepherdsOption, ShepherdsView } from "@/lib/shepherdsText";
import { FieldErrorText, HINT_CLASS, INPUT_CLASS } from "../Catalog/SongForm/Fields";
import { SettingsFormFooter } from "./SettingsFields";
import { GROUP_HEADING_CLASS, SettingsRowFrame, SettingsRowsFooter } from "./SettingsRow";
import { useSettingsForm } from "./useSettingsForm";

const valueOf = (option: ShepherdsOption | null) =>
    option === null ? "" : shepherdsRefValue(option);

function initialValues(view: ShepherdsView): FormValues {
    return {
        [SHEPHERDS_FIELD_FIELD]: valueOf(view.field),
        ...Object.fromEntries(
            view.rows.flatMap((row) => [
                [shepherdsServiceField(row.serviceTypeId, 1), valueOf(row.services[0] ?? null)],
                [shepherdsServiceField(row.serviceTypeId, 2), valueOf(row.services[1] ?? null)],
            ])
        ),
    };
}

interface ChoiceProps {
    id: string;
    name: string;
    none: string;
    options: readonly ShepherdsOption[];
    value: string;
    onChange: (value: string) => void;
    error: FieldError | undefined;
    hint?: string;
    /** Settings' other fields are read-only while a save runs; a select can only be held still. */
    pending: boolean;
}

/** One choice of what Shepherd's Message has. Its label is the caller's. */
function Choice({ id, name, none, options, value, onChange, error, hint, pending }: ChoiceProps) {
    const notes = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
    return (
        <>
            <select
                id={id}
                name={name}
                value={value}
                onChange={(event) => {
                    if (!pending) {
                        onChange(event.target.value);
                    }
                }}
                aria-invalid={error !== undefined}
                aria-describedby={notes || undefined}
                className={`${INPUT_CLASS} cursor-pointer`}
            >
                <option value="">{none}</option>
                {options.map((option) => (
                    <option key={option.id} value={shepherdsRefValue(option)}>
                        {option.gone ? `${option.name} (not there now)` : option.name}
                    </option>
                ))}
            </select>
            {hint && (
                <p id={`${id}-hint`} className={HINT_CLASS}>
                    {hint}
                </p>
            )}
            <FieldErrorText id={`${id}-error`} error={error} />
        </>
    );
}

/**
 * The Shepherd's Message card's form: the field, then a row for each service
 * type with the service its plans go to, and a second for a plan used twice in
 * its day, asked for only once there is a first. A row that opens on a
 * suggestion says so, since nothing is chosen until Save.
 */
export default function ShepherdsForm({ view }: { view: ShepherdsView }) {
    const form = useSettingsForm(initialValues(view), saveShepherdsAction);
    const { values, state, pending } = form;
    const suggested = "Suggested by its name. Save to use it.";
    return (
        <form onSubmit={form.onSubmit} className="space-y-5">
            <SettingsRowFrame controlId="shepherds-field" label="Field">
                <Choice
                    id="shepherds-field"
                    name={SHEPHERDS_FIELD_FIELD}
                    none="Choose a field"
                    options={view.fields}
                    value={values[SHEPHERDS_FIELD_FIELD] ?? ""}
                    onChange={(value) => form.setValue(SHEPHERDS_FIELD_FIELD, value)}
                    error={fieldErrorOf(state, SHEPHERDS_FIELD_FIELD)}
                    hint={view.fieldSuggested && !form.saved ? suggested : undefined}
                    pending={pending}
                />
            </SettingsRowFrame>
            {view.rows.length > 0 && (
                <fieldset className="min-w-0 border-t border-gray-200 pt-5 dark:border-gray-700">
                    {/* Floated, so that it sits below the rule and not on it, as a legend otherwise does. */}
                    <legend className={`float-left mb-3 w-full ${GROUP_HEADING_CLASS}`}>
                        Service for each service type
                    </legend>
                    <div className="clear-both space-y-4">
                        {view.rows.map((row) => {
                            const first = shepherdsServiceField(row.serviceTypeId, 1);
                            const second = shepherdsServiceField(row.serviceTypeId, 2);
                            const firstId = `shepherds-${row.serviceTypeId}-1`;
                            const secondId = `shepherds-${row.serviceTypeId}-2`;
                            const firstValue = values[first] ?? "";
                            const secondValue = values[second] ?? "";
                            const more = row.options.length > 1 && (firstValue !== "" || secondValue !== "");
                            return (
                                <SettingsRowFrame
                                    key={row.serviceTypeId}
                                    controlId={firstId}
                                    label={row.serviceTypeName}
                                >
                                    <Choice
                                        id={firstId}
                                        name={first}
                                        none="Not sent"
                                        options={row.options}
                                        value={firstValue}
                                        onChange={(value) => form.setValue(first, value)}
                                        error={fieldErrorOf(state, first)}
                                        hint={row.suggested && !form.saved ? suggested : undefined}
                                        pending={pending}
                                    />
                                    {more ? (
                                        <>
                                            <label htmlFor={secondId} className={`block pt-1 ${HINT_CLASS}`}>
                                                Also to, when {row.serviceTypeName} is used twice
                                            </label>
                                            <Choice
                                                id={secondId}
                                                name={second}
                                                none="Nowhere else"
                                                options={row.options}
                                                value={secondValue}
                                                onChange={(value) => form.setValue(second, value)}
                                                error={fieldErrorOf(state, second)}
                                                pending={pending}
                                            />
                                        </>
                                    ) : (
                                        <input type="hidden" name={second} value="" />
                                    )}
                                </SettingsRowFrame>
                            );
                        })}
                    </div>
                </fieldset>
            )}
            <SettingsRowsFooter>
                <SettingsFormFooter form={form} saveLabel="Save Shepherd's Message" />
            </SettingsRowsFooter>
        </form>
    );
}
