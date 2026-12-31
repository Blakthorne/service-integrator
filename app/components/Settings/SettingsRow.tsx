import type { FieldError } from "@/lib/forms";
import { FieldErrorText, HINT_CLASS, INPUT_CLASS } from "../Catalog/SongForm/Fields";
import { PreviewSample } from "./SettingsFields";

/**
 * A Settings input. Its placeholder is darker than the app's other fields',
 * since here it says what a blank field gives ("Sunday AM"), which has to be
 * read and not only noticed.
 */
export const SETTINGS_INPUT_CLASS = `${INPUT_CLASS} placeholder:text-gray-500! dark:placeholder:text-gray-400!`;

/** How wide a field is: no wider than what goes in it. */
const WIDTH_CLASSES = {
    /** A few characters: a number of weeks, a separator. */
    short: "max-w-20",
    /** A number or a couple of words: a license number, a header label. */
    medium: "max-w-52",
    full: "",
} as const;

interface SettingsRowFrameProps {
    /** The id of the control the label names. */
    controlId: string;
    label: string;
    children: React.ReactNode;
}

/** A setting's label at the left and what sets it at the right; on a phone the label is above. */
export function SettingsRowFrame({ controlId, label, children }: SettingsRowFrameProps) {
    return (
        <div className="sm:grid sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-6">
            <label
                htmlFor={controlId}
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300 sm:mb-0 sm:pt-2"
            >
                {label}
            </label>
            <div className="min-w-0 space-y-1.5">{children}</div>
        </div>
    );
}

interface SettingsRowProps {
    /** The control's id, unique on the page. */
    id: string;
    /** The field's name in the form data. */
    name: string;
    /** What the setting is, at the left of the control from `sm` and above it on a phone. */
    label: string;
    value: string;
    onChange: (value: string) => void;
    /** One short line under the control, only for what the label and the preview leave out. */
    hint?: string;
    /** What the value makes, word for word, under the control: "R-396 / G-317". */
    preview?: string | null;
    /** What the typed value comes to, when that is not a sample of text: "3 recipients". */
    note?: string;
    /** What the action found wrong with the field. */
    error?: FieldError;
    /** What follows the control, on its line: "weeks". It is read out with the control. */
    suffix?: string;
    width?: keyof typeof WIDTH_CLASSES;
    /** How many lines, for a list typed one entry to a line; one line of text without it. */
    rows?: number;
    inputMode?: "text" | "numeric" | "email";
    /** What a blank field gives, or an example. */
    placeholder?: string;
    autoCapitalize?: "none" | "sentences";
    /** True while the form saves: the field takes no input (`useSettingsForm` ignores it anyway). */
    readOnly?: boolean;
}

/**
 * One setting of a card: its label at the left, its control at the right,
 * and under the control what the value makes. On a phone the label is above.
 *
 * The value lives in the form's state (`useSettingsForm`), so the preview
 * follows what is typed. The suffix, hint, preview, note and error all
 * describe the control (`aria-describedby`), so they are read when it gets
 * focus, not at every keystroke. The value is never trimmed here: a
 * separator's spaces are part of it. The browser sends a text area's line
 * breaks as CRLF, which the form's reader takes like LF.
 */
export default function SettingsRow({
    id,
    name,
    label,
    value,
    onChange,
    hint,
    preview,
    note,
    error,
    suffix,
    width = "full",
    rows,
    inputMode,
    placeholder,
    autoCapitalize,
    readOnly,
}: SettingsRowProps) {
    const describedBy =
        [
            suffix && `${id}-suffix`,
            hint && `${id}-hint`,
            preview && `${id}-preview`,
            note && `${id}-note`,
            error && `${id}-error`,
        ]
            .filter(Boolean)
            .join(" ") || undefined;
    const control = {
        id,
        name,
        value,
        inputMode,
        placeholder,
        autoComplete: "off",
        autoCapitalize,
        readOnly,
        spellCheck: false,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
    } as const;
    return (
        <SettingsRowFrame controlId={id} label={label}>
            {rows === undefined ? (
                <div className="flex items-center gap-3">
                    <input
                        {...control}
                        type="text"
                        onChange={(event) => onChange(event.target.value)}
                        className={`${SETTINGS_INPUT_CLASS} ${WIDTH_CLASSES[width]}`}
                    />
                    {suffix && (
                        <span id={`${id}-suffix`} className={HINT_CLASS}>
                            {suffix}
                        </span>
                    )}
                </div>
            ) : (
                <textarea
                    {...control}
                    rows={rows}
                    onChange={(event) => onChange(event.target.value)}
                    className={`${SETTINGS_INPUT_CLASS} block resize-y`}
                />
            )}
            {hint && (
                <p id={`${id}-hint`} className={HINT_CLASS}>
                    {hint}
                </p>
            )}
            {preview && (
                <p id={`${id}-preview`} className={HINT_CLASS}>
                    Preview: <PreviewSample>{preview}</PreviewSample>
                </p>
            )}
            {note && (
                <p id={`${id}-note`} className={HINT_CLASS}>
                    {note}
                </p>
            )}
            <FieldErrorText id={`${id}-error`} error={error} />
        </SettingsRowFrame>
    );
}

/** The heading of a group of rows, as its fieldset's legend. */
export const GROUP_HEADING_CLASS = "text-sm font-semibold text-gray-900 dark:text-gray-100";

/** The bottom of a card's form, under a rule: what the action refused, and Save (`SettingsFormFooter`). */
export function SettingsRowsFooter({ children }: { children: React.ReactNode }) {
    return (
        <div className="border-t border-gray-200 pt-4 dark:border-gray-700">{children}</div>
    );
}
