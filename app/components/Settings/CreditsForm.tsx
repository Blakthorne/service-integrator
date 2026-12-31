"use client";

import { useEffect, useRef, useState } from "react";
import { saveCreditsAction } from "@/app/(app)/settings/actions";
import {
    NO_ROLES_IMPACT,
    ROLES_IMPACT_EXPLANATION,
    ROLES_IMPACT_UNKNOWN_NOTICE,
    confirmRolesImpactLabel,
    creditRolesImpact,
    removeRoleQuestion,
    rolesImpactHeadline,
    rolesImpactKey,
    rolesImpactLabels,
    songsWithRole,
    type CreditLabelSet,
    type CreditRolesImpact,
    type RemoveRoleQuestion,
} from "@/lib/creditRoleImpact";
import {
    CREDIT_PAIR_PHRASE_FIELD,
    addCreditRow,
    canAddCreditRow,
    canRemoveCreditRow,
    creditFormValues,
    creditPhraseField,
    creditRoleField,
    creditRowsOf,
    moveCreditRow,
    removeCreditRow,
} from "@/lib/creditRows";
import { fieldErrorOf, type FieldError } from "@/lib/forms";
import { moveItem } from "@/lib/planItemOrder";
import type { CreditPhrases } from "@/lib/settings";
import { CREDIT_ROLES_CONFIRM_FIELD, CREDIT_ROLES_FIELD } from "@/lib/settingsForms";
import {
    creditPairLabel,
    creditPairPhrasePlaceholder,
    creditPhrasePlaceholder,
    creditRoleLegend,
    creditRolesLimitHint,
    previewCreditLines,
} from "@/lib/settingsText";
import MoveButtons, { ICON_BUTTON_CLASS } from "../Catalog/Books/MoveButtons";
import { FieldErrorText, FormNotice, HINT_CLASS } from "../Catalog/SongForm/Fields";
import { buttonClasses } from "../ui/buttonClasses";
import Dialog from "../ui/Dialog";
import { useMoveAnimation } from "../ui/useMoveAnimation";
import { PreviewSample, SettingsFormFooter } from "./SettingsFields";
import { SETTINGS_INPUT_CLASS, SettingsRowsFooter } from "./SettingsRow";
import { useSettingsForm } from "./useSettingsForm";

interface CreditsFormProps {
    /** The saved credit roles, in order. */
    creditRoles: readonly string[];
    /** The saved credit phrases, by role. */
    creditPhrases: CreditPhrases;
    /** The labels the songs' authors use, read with the saved roles; null when they could not be read. */
    labelSets: readonly CreditLabelSet[] | null;
}

/** Add role: white or the dark card's grey, with a ring that shows. */
const ADD_BUTTON_CLASS =
    "px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors cursor-pointer aria-disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:hover:bg-white dark:aria-disabled:hover:bg-gray-700";

/**
 * The columns every line of the roles shares, the headings' and the pair's
 * too: the role, what is printed before its names, and the row's buttons. On
 * a phone the buttons go under the two fields.
 */
const COLUMNS_CLASS =
    "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_6.5rem]";

/** A role's line: it covers the one it passes when it moves (`useMoveAnimation`), so it has the card's colour. */
const ROW_CLASS = `${COLUMNS_CLASS} relative bg-white focus-within:z-10 dark:bg-gray-800`;

/** The ids of a row's controls, which focus is handed to after a row is added, removed or moved. */
const roleInputId = (index: number) => `credit-role-${index}`;
const upButtonId = (index: number) => `credit-up-${index}`;
const downButtonId = (index: number) => `credit-down-${index}`;

/** The ids of the impact notice's parts, which describe its checkbox. */
const IMPACT_HEADLINE_ID = "credit-roles-impact-headline";
const IMPACT_LABELS_ID = "credit-roles-impact-labels";
const IMPACT_EXPLANATION_ID = "credit-roles-impact-explanation";
const CONFIRM_ERROR_ID = "credit-roles-confirm-error";

interface RoleFieldProps {
    id: string;
    name: string;
    /** The field's name for screen readers: the column's heading names it to the eye. */
    label: string;
    value: string;
    onChange: (value: string) => void;
    /** What a blank field prints. */
    placeholder?: string;
    error: FieldError | undefined;
    readOnly: boolean;
}

/** A field of the roles' table: a bare input, named by its column, with its error under it. */
function RoleField({ id, name, label, value, onChange, placeholder, error, readOnly }: RoleFieldProps) {
    const errorId = `${id}-error`;
    return (
        <div className="min-w-0 space-y-1">
            <input
                id={id}
                name={name}
                type="text"
                aria-label={label}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                autoComplete="off"
                readOnly={readOnly}
                spellCheck={false}
                aria-describedby={error ? errorId : undefined}
                aria-invalid={error ? true : undefined}
                className={SETTINGS_INPUT_CLASS}
            />
            <FieldErrorText id={errorId} error={error} />
        </div>
    );
}

/** The cross of a row's Remove button. */
function CrossIcon() {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
        >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
    );
}

interface RolesImpactNoticeProps {
    /** What the roles in the form would do to songs. */
    impact: CreditRolesImpact;
    /** True when the songs' labels could not be read, so the impact is not known. */
    unknown: boolean;
    /** Whether the checkbox confirms this impact. */
    confirmed: boolean;
    onConfirmedChange: (confirmed: boolean) => void;
    /** What the action found wrong with the confirmation. */
    error: FieldError | undefined;
    /** True while the form saves: the checkbox takes no change. */
    pending: boolean;
}

/**
 * What saving the roles in the form would do to songs, above Save: how many
 * songs' copyright text would change, the labels their authors use that
 * would no longer be roles, what those songs would print, and a checkbox
 * that confirms it, which the action requires (`saveCreditsAction`). The
 * checkbox posts how many songs it confirms, and the parts of the notice
 * describe it. Nothing when no song would change; when the songs' labels
 * could not be read, a note that says so.
 */
function RolesImpactNotice({
    impact,
    unknown,
    confirmed,
    onConfirmedChange,
    error,
    pending,
}: RolesImpactNoticeProps) {
    if (unknown) {
        return (
            <FormNotice tone="warning">
                <p>{ROLES_IMPACT_UNKNOWN_NOTICE}</p>
                <FieldErrorText id={CONFIRM_ERROR_ID} error={error} />
            </FormNotice>
        );
    }
    if (impact.songs === 0) {
        return null;
    }
    return (
        <FormNotice tone="warning">
            <p id={IMPACT_HEADLINE_ID} className="font-semibold">
                {rolesImpactHeadline(impact.songs)}
            </p>
            <p id={IMPACT_LABELS_ID}>{rolesImpactLabels(impact)}</p>
            <p id={IMPACT_EXPLANATION_ID}>{ROLES_IMPACT_EXPLANATION}</p>
            <div className="space-y-1">
                <label className="flex items-start gap-3 font-medium">
                    <input
                        type="checkbox"
                        name={CREDIT_ROLES_CONFIRM_FIELD}
                        value={String(impact.songs)}
                        checked={confirmed}
                        // Not `disabled`, which would grey the box for the moment a
                        // save lasts; the form ignores a change while it saves.
                        aria-disabled={pending || undefined}
                        onChange={(event) => onConfirmedChange(event.target.checked)}
                        aria-describedby={[
                            IMPACT_HEADLINE_ID,
                            IMPACT_LABELS_ID,
                            IMPACT_EXPLANATION_ID,
                            error ? CONFIRM_ERROR_ID : null,
                        ]
                            .filter(Boolean)
                            .join(" ")}
                        aria-invalid={error ? true : undefined}
                        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-blue-600"
                    />
                    <span>{confirmRolesImpactLabel(impact.songs)}</span>
                </label>
                <div className="pl-7">
                    <FieldErrorText id={CONFIRM_ERROR_ID} error={error} />
                </div>
            </div>
        </FormNotice>
    );
}

/** The role a person asked to remove, and what they are asked before it goes. */
interface Removal {
    index: number;
    question: RemoveRoleQuestion;
}

/**
 * The Credit roles card's form: the roles as a table, a line for each with
 * the phrase the copyright text prints before its names and the buttons that
 * move and remove it; a last line for the phrase the words' role and the
 * music's share when the same people hold both; Add role; and a preview of the credit line
 * as it will print, for different people and for the same person. Its action
 * (`saveCreditsAction`) saves them and reads every song's author again with
 * the new roles, and says how many songs that was.
 *
 * Renaming or removing a role that songs' authors use as a label changes
 * those songs' copyright text, so the form shows, as the roles are edited,
 * how many songs that would be and which labels (`creditRolesImpact`, from
 * the page's `labelSets`), and saves only once a checkbox confirms it. The
 * confirmation holds for the impact it was given: any change to what would
 * change clears it. The action checks the same against the mirror.
 *
 * Removing a role asks first, in a dialog that says how many songs use it
 * (`removeRoleQuestion`). A row with nothing in it goes at once: there is
 * nothing to lose.
 *
 * The fields are a flat map like the other forms' (`lib/creditRows.ts` adds,
 * removes and moves rows in it), so the row buttons and the keyboard work
 * as the form's other controls do. The map numbers its rows by their place,
 * so each row's React key is kept beside it (`rowKeys`) and goes with the row
 * when it moves, which is what lets it slide there (`useMoveAnimation`). A row that is added, removed or moved
 * hands focus to the control that stands for it now, and says what was done
 * in a status line, so a keyboard or screen reader user is never left on a
 * button that has gone. The buttons that cannot act (the first row's Move
 * up, Remove at two roles) are `aria-disabled` and keep focus.
 */
export default function CreditsForm({ creditRoles, creditPhrases, labelSets }: CreditsFormProps) {
    const form = useSettingsForm(creditFormValues(creditRoles, creditPhrases), saveCreditsAction);
    const { values, state } = form;
    const rows = creditRowsOf(values);
    const canAdd = canAddCreditRow(values);
    const canRemove = canRemoveCreditRow(values);
    const limitHint = creditRolesLimitHint(rows.length);
    const roles = rows.map((row) => row.role);
    const pairLabel = creditPairLabel(roles);
    const rolesError = fieldErrorOf(state, CREDIT_ROLES_FIELD);
    const preview = previewCreditLines(rows, values[CREDIT_PAIR_PHRASE_FIELD] ?? "");
    // While the fields show what was just saved, no song would change, though
    // `labelSets` may still be the ones read with the roles before, until the
    // page the save revalidated arrives.
    const impact =
        labelSets === null || form.saved
            ? NO_ROLES_IMPACT
            : creditRolesImpact(labelSets, roles);
    const impactKey = rolesImpactKey(impact);
    /** The impact the checkbox was ticked for; it confirms only that one. */
    const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
    const [announcement, setAnnouncement] = useState("");
    const [rowKeys, setRowKeys] = useState<string[]>(() => rows.map(({ index }) => `role-${index}`));
    /** How many rows there have ever been, to give each new one a key of its own. */
    const rowsMade = useRef(rows.length);
    const listRef = useMoveAnimation<HTMLUListElement>(rowKeys);
    const [removal, setRemoval] = useState<Removal | null>(null);
    /** The Remove button that asked, which gets focus back when the answer is Cancel. */
    const askedFromRef = useRef<HTMLButtonElement | null>(null);
    /** The id of the control that takes focus once the rows have changed. */
    const focusRef = useRef<string | null>(null);

    useEffect(() => {
        if (focusRef.current !== null) {
            document.getElementById(focusRef.current)?.focus();
            focusRef.current = null;
        }
    }, [values]);

    function addRole() {
        if (canAdd && form.replaceValues(addCreditRow)) {
            const key = `role-${rowsMade.current}`;
            rowsMade.current += 1;
            setRowKeys((keys) => [...keys, key]);
            focusRef.current = roleInputId(rows.length);
            setAnnouncement(`Added role ${rows.length + 1}.`);
        }
    }

    /** Ask before a role goes; one with nothing in it just goes. */
    function askToRemove(index: number, button: HTMLButtonElement) {
        if (!canRemove || form.pending) {
            return;
        }
        const { role, phrase } = rows[index];
        if (role.trim() === "" && phrase.trim() === "") {
            removeRole(index);
            return;
        }
        askedFromRef.current = button;
        const songs = labelSets === null ? null : songsWithRole(labelSets, role);
        setRemoval({ index, question: removeRoleQuestion(role, songs) });
    }

    function removeRole(index: number) {
        if (canRemove && form.replaceValues((current) => removeCreditRow(current, index))) {
            setRowKeys((keys) => keys.filter((_, place) => place !== index));
            const left = rows.length - 1;
            focusRef.current = roleInputId(Math.min(index, left - 1));
            setAnnouncement(`Removed role ${index + 1}. ${left} roles left.`);
        }
    }

    function moveRole(index: number, by: -1 | 1) {
        const target = index + by;
        if (
            target >= 0 &&
            target < rows.length &&
            form.replaceValues((current) => moveCreditRow(current, index, by))
        ) {
            setRowKeys((keys) => moveItem(keys, keys[index], by < 0 ? "up" : "down"));
            focusRef.current = by < 0 ? upButtonId(target) : downButtonId(target);
            setAnnouncement(
                `Moved ${rows[index].role.trim() || `role ${index + 1}`} to position ${target + 1}.`
            );
        }
    }

    return (
        <>
            <form onSubmit={form.onSubmit} className="space-y-5">
                {/* First, since the form spaces out everything but its last child. */}
                <p role="status" className="sr-only">
                    {announcement}
                </p>
                <fieldset
                    aria-describedby={rolesError ? "credit-roles-error" : undefined}
                    className="min-w-0 space-y-3"
                >
                    <legend className="sr-only">Roles, in print order</legend>
                    <div
                        // Each field says its column and its role itself.
                        aria-hidden="true"
                        className={`${COLUMNS_CLASS} text-sm font-medium text-gray-700 dark:text-gray-300`}
                    >
                        <span>Role</span>
                        <span>Printed as</span>
                    </div>
                    <ul ref={listRef} role="list" className="space-y-3 sm:space-y-2">
                        {rows.map((row, index) => {
                            const roleField = creditRoleField(index);
                            const phraseField = creditPhraseField(index);
                            const legend = creditRoleLegend(index);
                            return (
                                <li key={rowKeys[index]} className={ROW_CLASS}>
                                    <RoleField
                                        id={roleInputId(index)}
                                        name={roleField}
                                        label={legend}
                                        value={row.role}
                                        onChange={(value) => form.setValue(roleField, value)}
                                        error={fieldErrorOf(state, roleField)}
                                        readOnly={form.pending}
                                    />
                                    <RoleField
                                        id={`credit-phrase-${index}`}
                                        name={phraseField}
                                        label={`${legend}, printed as`}
                                        placeholder={creditPhrasePlaceholder(row.role)}
                                        value={row.phrase}
                                        onChange={(value) => form.setValue(phraseField, value)}
                                        error={fieldErrorOf(state, phraseField)}
                                        readOnly={form.pending}
                                    />
                                    <div className="col-span-2 flex items-start justify-end gap-1 sm:col-span-1 sm:pt-[3px]">
                                        <MoveButtons
                                            name={`role ${index + 1}`}
                                            upId={upButtonId(index)}
                                            downId={downButtonId(index)}
                                            first={index === 0}
                                            last={index === rows.length - 1}
                                            pending={form.pending}
                                            onMove={(direction) => moveRole(index, direction === "up" ? -1 : 1)}
                                        />
                                        <button
                                            type="button"
                                            onClick={(event) => askToRemove(index, event.currentTarget)}
                                            aria-disabled={!canRemove || form.pending}
                                            aria-label={`Remove role ${index + 1}`}
                                            aria-describedby={canRemove ? undefined : "credit-roles-limit"}
                                            className={ICON_BUTTON_CLASS}
                                        >
                                            <CrossIcon />
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    <div className={`${COLUMNS_CLASS} border-t border-gray-200 pt-3 dark:border-gray-700`}>
                        <p className="min-w-0 break-words pt-2 text-sm text-gray-900 dark:text-gray-100">
                            {pairLabel}
                        </p>
                        <RoleField
                            id="credit-pair-phrase"
                            name={CREDIT_PAIR_PHRASE_FIELD}
                            label={`${pairLabel} by the same people, printed as`}
                            placeholder={creditPairPhrasePlaceholder(roles)}
                            value={values[CREDIT_PAIR_PHRASE_FIELD] ?? ""}
                            onChange={(value) => form.setValue(CREDIT_PAIR_PHRASE_FIELD, value)}
                            error={fieldErrorOf(state, CREDIT_PAIR_PHRASE_FIELD)}
                            readOnly={form.pending}
                        />
                    </div>
                    <FieldErrorText id="credit-roles-error" error={rolesError} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <button
                            type="button"
                            onClick={addRole}
                            aria-disabled={!canAdd || form.pending}
                            aria-describedby={canAdd ? undefined : "credit-roles-limit"}
                            className={ADD_BUTTON_CLASS}
                        >
                            Add role
                        </button>
                        {limitHint !== "" && (
                            <p id="credit-roles-limit" className={HINT_CLASS}>
                                {limitHint}
                            </p>
                        )}
                    </div>
                </fieldset>
                {preview && (
                    <dl className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 ${HINT_CLASS}`}>
                        <dt>Different people</dt>
                        <dd>
                            <PreviewSample>{preview.apart}</PreviewSample>
                        </dd>
                        <dt>Same person</dt>
                        <dd>
                            <PreviewSample>{preview.together}</PreviewSample>
                        </dd>
                    </dl>
                )}
                <RolesImpactNotice
                    impact={impact}
                    unknown={labelSets === null}
                    confirmed={impact.songs > 0 && confirmedKey === impactKey}
                    onConfirmedChange={(confirmed) => {
                        if (!form.pending) {
                            setConfirmedKey(confirmed ? impactKey : null);
                        }
                    }}
                    error={fieldErrorOf(state, CREDIT_ROLES_CONFIRM_FIELD)}
                    pending={form.pending}
                />
                <SettingsRowsFooter>
                    <SettingsFormFooter form={form} saveLabel="Save credit roles" />
                </SettingsRowsFooter>
            </form>
            <Dialog
                open={removal !== null}
                onClose={() => setRemoval(null)}
                title={removal?.question.title ?? ""}
                description={removal?.question.description}
                returnFocusRef={askedFromRef}
            >
                <div className="flex flex-wrap justify-end gap-3">
                    <button type="button" onClick={() => setRemoval(null)} className={buttonClasses("secondary")}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            if (removal) {
                                removeRole(removal.index);
                                setRemoval(null);
                            }
                        }}
                        className={buttonClasses("danger")}
                    >
                        Remove
                    </button>
                </div>
            </Dialog>
        </>
    );
}
