"use client";

import { saveShepherdsAction } from "@/app/(app)/settings/actions";
import { fieldErrorOf, type FieldError, type FormValues } from "@/lib/forms";
import {
    SHEPHERDS_FIELD_FIELD,
    shepherdsRefValue,
    shepherdsServiceField,
} from "@/lib/settingsForms";
import type { ShepherdsOption, ShepherdsView } from "@/lib/shepherdsText";
import { FormPart } from "../Catalog/SongForm/Fields";
import { SettingsFormFooter } from "./SettingsFields";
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
    label: string;
    /** Whether the label is for screen readers only, beside one that says more. */
    quiet?: boolean;
    none: string;
    options: readonly ShepherdsOption[];
    value: string;
    onChange: (value: string) => void;
    error: FieldError | undefined;
    hint?: string;
    /** Settings' other fields are read-only while a save runs; a select can only be held still. */
    pending: boolean;
}

/** One choice of what Shepherd's Message has. */
function Choice({
    id,
    name,
    label,
    quiet = false,
    none,
    options,
    value,
    onChange,
    error,
    hint,
    pending,
}: ChoiceProps) {
    const notes = [hint === undefined ? null : `${id}-hint`, error === undefined ? null : `${id}-error`]
        .filter((note) => note !== null)
        .join(" ");
    return (
        <div className="min-w-0">
            <label
                htmlFor={id}
                className={
                    quiet
                        ? "mb-1 block text-sm text-gray-600 dark:text-gray-300"
                        : "mb-1 block text-sm font-medium text-gray-900 dark:text-gray-100"
                }
            >
                {label}
            </label>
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
                aria-describedby={notes === "" ? undefined : notes}
                className="w-full cursor-pointer rounded-md border border-gray-400 bg-white px-3 py-2 text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:border-gray-500 dark:bg-gray-900 dark:text-gray-100 dark:focus:ring-blue-400"
            >
                <option value="">{none}</option>
                {options.map((option) => (
                    <option key={option.id} value={shepherdsRefValue(option)}>
                        {option.gone ? `${option.name} (not there now)` : option.name}
                    </option>
                ))}
            </select>
            {hint !== undefined && (
                <p id={`${id}-hint`} className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                    {hint}
                </p>
            )}
            {error !== undefined && (
                <p id={`${id}-error`} className="mt-1 text-sm text-red-600 dark:text-red-400">
                    {error.message}
                </p>
            )}
        </div>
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
        <form onSubmit={form.onSubmit} className="space-y-6">
            <Choice
                id="shepherds-field"
                name={SHEPHERDS_FIELD_FIELD}
                label="Field for the music"
                none="Choose a field"
                options={view.fields}
                value={values[SHEPHERDS_FIELD_FIELD] ?? ""}
                onChange={(value) => form.setValue(SHEPHERDS_FIELD_FIELD, value)}
                error={fieldErrorOf(state, SHEPHERDS_FIELD_FIELD)}
                hint={view.fieldSuggested && !form.saved ? suggested : undefined}
                pending={pending}
            />
            {view.rows.length > 0 && (
                <FormPart
                    legend="Where each service type goes"
                    description="Leave one alone if its plans are never streamed."
                >
                    <div className="space-y-5">
                        {view.rows.map((row) => {
                            const first = shepherdsServiceField(row.serviceTypeId, 1);
                            const second = shepherdsServiceField(row.serviceTypeId, 2);
                            const firstValue = values[first] ?? "";
                            const secondValue = values[second] ?? "";
                            const more = row.options.length > 1 && (firstValue !== "" || secondValue !== "");
                            return (
                                <div key={row.serviceTypeId} className="grid gap-3 sm:grid-cols-2">
                                    <Choice
                                        id={`shepherds-${row.serviceTypeId}-1`}
                                        name={first}
                                        label={row.serviceTypeName}
                                        none="Not sent"
                                        options={row.options}
                                        value={firstValue}
                                        onChange={(value) => form.setValue(first, value)}
                                        error={fieldErrorOf(state, first)}
                                        hint={row.suggested && !form.saved ? suggested : undefined}
                                        pending={pending}
                                    />
                                    {more ? (
                                        <Choice
                                            id={`shepherds-${row.serviceTypeId}-2`}
                                            name={second}
                                            label={`Also to, when ${row.serviceTypeName} is used twice`}
                                            quiet
                                            none="Nowhere else"
                                            options={row.options}
                                            value={secondValue}
                                            onChange={(value) => form.setValue(second, value)}
                                            error={fieldErrorOf(state, second)}
                                            pending={pending}
                                        />
                                    ) : (
                                        <input type="hidden" name={second} value="" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </FormPart>
            )}
            <SettingsFormFooter form={form} saveLabel="Save Shepherd's Message" />
        </form>
    );
}
