import { planDateFromSortDate } from "./format";
import type { NotShownReason } from "./shepherds";
import type { ShepherdsRef, ShepherdsServices } from "./settings";

/**
 * The words of sending a plan's music to Shepherd's Message, and the
 * suggestions its Settings card opens on. Pure and safe on both sides.
 */

const LONG_DATE = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
});

/** Where something went: "Sunday Morning, January 3". */
export function streamLabel({ name, date }: { name: string; date: string }): string {
    const day = planDateFromSortDate(date);
    return day === null ? name : `${name}, ${LONG_DATE.format(new Date(`${day}T00:00:00Z`))}`;
}

/** "a", "a and b", "a, b and c". */
export function listed(items: readonly string[]): string {
    return items.length > 1
        ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
        : (items[0] ?? "");
}

/** A plan's music as Shepherd's Message keeps it: one kind of line end, and no space at the ends. */
export function musicText(text: string): string {
    return text.replace(/\r\n?/g, "\n").trim();
}

/** Why YouTube will not show what was sent, by Shepherd's Message's word for it. */
const NOT_SHOWN: Readonly<Record<NotShownReason, string>> = {
    own_words:
        "YouTube won't show it: that stream has a description written by hand in Shepherd's Message.",
    studio: "YouTube won't show it: somebody changed that video's description in YouTube Studio.",
    too_long: "YouTube won't show all of it: the description is longer than YouTube allows.",
    not_in_words:
        "YouTube won't show it: the church's livestream description in Shepherd's Message doesn't use this field.",
};

export function notShownText(reason: NotShownReason): string {
    return Object.hasOwn(NOT_SHOWN, reason) ? NOT_SHOWN[reason] : "YouTube won't show all of it.";
}

/** What a send came to, in a sentence or two. */
export function sentText(sent: {
    streams: readonly { name: string; date: string; changed: boolean }[];
    cleared: readonly { name: string; date: string }[];
    left: readonly { name: string; date: string }[];
}): string {
    const changed = sent.streams.filter((stream) => stream.changed);
    const to = listed((changed.length > 0 ? changed : sent.streams).map(streamLabel));
    return [
        changed.length > 0 ? `Sent to ${to}.` : `Already there: ${to}.`,
        sent.cleared.length > 0 ? `Cleared from ${listed(sent.cleared.map(streamLabel))}.` : "",
        sent.left.length > 0
            ? `Left as it is on ${listed(sent.left.map(streamLabel))}, where somebody has changed it.`
            : "",
    ]
        .filter((part) => part !== "")
        .join(" ");
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const PARTS: readonly (readonly [string, RegExp])[] = [
    ["morning", /\b(a\.?m|morning|first)\b/],
    ["evening", /\b(p\.?m|evening|night|tonight)\b/],
    ["afternoon", /\bafternoon\b/],
];

/** A service's name as two of them are compared: "Sunday AM Service" is "sunday morning". */
function nameParts(name: string): { plain: string; day: string | null; part: string | null } {
    const plain = name
        .toLowerCase()
        .replace(/[^a-z0-9.]+/g, " ")
        .replace(/\bservices?\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
    return {
        plain,
        day: DAYS.find((day) => plain.includes(day) || new RegExp(`\\b${day.slice(0, 3)}\\b`).test(plain)) ?? null,
        part: PARTS.find(([, pattern]) => pattern.test(plain))?.[0] ?? null,
    };
}

/**
 * The service in Shepherd's Message that a Planning Center service type is
 * most likely to be, by its name, or null: the same name, else the only one
 * on the same day at the same part of it. Never a guess between two.
 */
export function suggestService(
    typeName: string,
    services: readonly ShepherdsRef[]
): ShepherdsRef | null {
    const type = nameParts(typeName);
    const same = services.filter((service) => nameParts(service.name).plain === type.plain);
    if (same.length === 1) {
        return same[0];
    }
    if (type.day === null) {
        return null;
    }
    const alike = services.filter((service) => {
        const parts = nameParts(service.name);
        return parts.day === type.day && parts.part === type.part;
    });
    return alike.length === 1 ? alike[0] : null;
}

/** The field a plan's music most likely goes in: the only one named for it, or null. */
export function suggestField(fields: readonly ShepherdsRef[]): ShepherdsRef | null {
    for (const pattern of [/^music$/i, /\b(music|songs?|hymns?)\b/i]) {
        const named = fields.filter((field) => pattern.test(field.name));
        if (named.length === 1) {
            return named[0];
        }
    }
    return null;
}

/** Something to choose from. `gone`: it was chosen before, and is not there now. */
export interface ShepherdsOption extends ShepherdsRef {
    gone?: boolean;
}

/** What the Settings card offers and opens on. */
export interface ShepherdsView {
    fields: ShepherdsOption[];
    field: ShepherdsOption | null;
    /** The field is a suggestion: nothing was saved. */
    fieldSuggested: boolean;
    rows: {
        serviceTypeId: string;
        serviceTypeName: string;
        options: ShepherdsOption[];
        services: ShepherdsOption[];
        suggested: boolean;
    }[];
}

/** `there` with whatever is saved and missing from it, so that a choice is never lost by looking. */
function withSaved(
    there: readonly ShepherdsRef[],
    saved: readonly ShepherdsRef[]
): ShepherdsOption[] {
    const missing = saved.filter(({ id }) => !there.some((option) => option.id === id));
    return [...there, ...missing.map((option) => ({ ...option, gone: true }))];
}

/**
 * The card's rows: what can be chosen, each under the name it has now, and
 * what is chosen. Something with nothing saved opens on a suggestion, by name.
 * With nothing read from Shepherd's Message, only what is saved is listed.
 */
export function shepherdsRows({
    serviceTypes,
    services,
    fields,
    savedField,
    savedServices,
}: {
    serviceTypes: readonly { id: string; name: string }[];
    services: readonly ShepherdsRef[];
    fields: readonly ShepherdsRef[];
    savedField: ShepherdsRef | null;
    savedServices: ShepherdsServices;
}): ShepherdsView {
    const fieldOptions = withSaved(fields, savedField === null ? [] : [savedField]);
    const optionOf = (options: readonly ShepherdsOption[], id: string) =>
        options.find((option) => option.id === id) ?? null;
    const suggestion = savedField === null ? suggestField(fields) : null;
    return {
        fields: fieldOptions,
        field: savedField === null ? suggestion : optionOf(fieldOptions, savedField.id),
        fieldSuggested: suggestion !== null,
        rows: serviceTypes.map(({ id, name }) => {
            const saved = Object.hasOwn(savedServices, id) ? savedServices[id] : [];
            const options = withSaved(services, saved);
            // Once anything is saved, a type with nothing is one the person left alone.
            const guess =
                saved.length === 0 && savedField === null ? suggestService(name, services) : null;
            return {
                serviceTypeId: id,
                serviceTypeName: name,
                options,
                services:
                    guess === null
                        ? saved.flatMap((ref) => optionOf(options, ref.id) ?? [])
                        : [guess],
                suggested: guess !== null,
            };
        }),
    };
}
