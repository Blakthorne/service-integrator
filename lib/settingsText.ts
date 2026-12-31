import type { Route } from "next";
import { formatCopyrightText } from "./copyright";
import { CREDIT_ROLES_MIN } from "./creditRows";
import { renderCreditLine } from "./credits";
// Types only: the module itself is server-only.
import type { SyncRun } from "./db/syncRuns";
import type { ServiceType } from "./domain";
import { formatPlanEmailSubject } from "./planEmail";
import { recipientCount } from "./planEmailText";
import { describeRepeatWarning } from "./repeatWarnings";
import { routes } from "./routes";
import { formatScheduleNumbers, type ScheduleEntry } from "./serviceSchedule";
import {
    CREDIT_ROLES_MAX,
    DEFAULT_SETTINGS,
    defaultScheduleHeaderLabel,
    parseCreditPhrase,
    parseCreditRole,
    parseEmailAddress,
    parseSetting,
    type ScheduleHeaderLabels,
    type SettingIssue,
    type SettingKey,
} from "./settings";
import { splitRecipients } from "./settingsForms";

/**
 * The Settings pages' words: the previews of what a setting makes, what a
 * blank field stands for, how a background run stands, and what a stored
 * setting that no longer parses is. Pure and safe on both sides: the forms
 * preview as the person types, and the cards are built from what these
 * return.
 *
 * The pages say things with headings, labels, previews and status lines, not
 * paragraphs: a hint is one short line, and only where the label and the
 * preview leave something out. How a setting works is in
 * docs/architecture.md.
 */

/** The headings of the Settings cards that edit a setting, which the issues name. */
export const SETTINGS_CARD_TITLES = {
    copyright: "CCLI license",
    scheduleText: "Schedule text",
    credits: "Credit roles",
    email: "Plan email",
    repeatWarnings: "Repeat warnings",
    newSongCredits: "New songs",
    shepherds: "Shepherd's Message",
} as const;

/** What each setting is called, the card that edits it, and the Settings page that card is on. */
export const SETTING_DESCRIPTIONS: Readonly<
    Record<SettingKey, { label: string; card: string; href: Route }>
> = {
    ccliLicenseNumber: {
        label: "CCLI license number",
        card: SETTINGS_CARD_TITLES.copyright,
        href: routes.settings(),
    },
    scheduleHeaderLabels: {
        label: "Schedule header labels",
        card: SETTINGS_CARD_TITLES.scheduleText,
        href: routes.settingsSchedule(),
    },
    numberSeparator: {
        label: "Number separator",
        card: SETTINGS_CARD_TITLES.scheduleText,
        href: routes.settingsSchedule(),
    },
    creditRoles: {
        label: "Credit roles",
        card: SETTINGS_CARD_TITLES.credits,
        href: routes.settings(),
    },
    creditPhrases: {
        label: "Credit phrases",
        card: SETTINGS_CARD_TITLES.credits,
        href: routes.settings(),
    },
    emailRecipients: {
        label: "Email recipients",
        card: SETTINGS_CARD_TITLES.email,
        href: routes.settingsEmail(),
    },
    emailSubjectTemplate: {
        label: "Email subject",
        card: SETTINGS_CARD_TITLES.email,
        href: routes.settingsEmail(),
    },
    repeatWarningWeeks: {
        label: "Repeat warning window",
        card: SETTINGS_CARD_TITLES.repeatWarnings,
        href: routes.settingsSchedule(),
    },
    creditAutoLabelSince: {
        label: "Label new songs automatically",
        card: SETTINGS_CARD_TITLES.newSongCredits,
        href: routes.settings(),
    },
    shepherdsField: {
        label: "Shepherd's Message field",
        card: SETTINGS_CARD_TITLES.shepherds,
        href: routes.settingsLiveStream(),
    },
    shepherdsServices: {
        label: "Shepherd's Message services",
        card: SETTINGS_CARD_TITLES.shepherds,
        href: routes.settingsLiveStream(),
    },
};

/** The longest stored value an issue shows. */
const STORED_TEXT_MAX_LENGTH = 120;

/** A setting's default, in words. */
function defaultInWords(key: SettingKey): string {
    switch (key) {
        case "scheduleHeaderLabels":
            return "no labels of its own, so each service type gets its default header";
        case "creditRoles":
            return DEFAULT_SETTINGS.creditRoles.join(", ");
        case "creditPhrases":
            return Object.entries(DEFAULT_SETTINGS.creditPhrases)
                .map(([role, phrase]) => `${role}: "${phrase}"`)
                .join(", ");
        case "emailRecipients":
            return "no recipients";
        case "repeatWarningWeeks":
            return `${DEFAULT_SETTINGS.repeatWarningWeeks} weeks`;
        case "creditAutoLabelSince":
            return "off";
        case "shepherdsField":
            return "no field, so nothing can be sent";
        case "shepherdsServices":
            return "no services, so nothing can be sent";
        default:
            return JSON.stringify(DEFAULT_SETTINGS[key]);
    }
}

/** A stored setting that no longer parses, as Settings tells it. */
export interface SettingIssueText {
    /** What the setting is called: "CCLI license number". */
    label: string;
    /** The heading of the card that edits it: "CCLI license". */
    card: string;
    /** The Settings page that card is on. */
    href: Route;
    /** What is stored, as JSON text, cut short. */
    stored: string;
    /** Why it does not parse. */
    message: string;
    /** What is used until it is saved again. */
    usingDefault: string;
}

export function describeSettingIssue(issue: SettingIssue): SettingIssueText {
    const { label, card, href } = SETTING_DESCRIPTIONS[issue.key];
    return {
        label,
        card,
        href,
        stored:
            issue.stored.length > STORED_TEXT_MAX_LENGTH
                ? `${issue.stored.slice(0, STORED_TEXT_MAX_LENGTH)}…`
                : issue.stored,
        message: issue.message,
        usingDefault: `The default is in use: ${defaultInWords(issue.key)}.`,
    };
}

/** The two numbers a preview uses, as a song in both books has them. */
const SAMPLE_ENTRIES: readonly ScheduleEntry[] = [
    { label: "R-396", variantNote: null },
    { label: "G-317", variantNote: null },
];

/**
 * A song's numbers as the schedule text writes them,
 * with `separator` between: "R-396 / G-317". Null when `separator` is not
 * one the setting accepts (empty, too long), so there is nothing to show.
 */
export function previewNumbers(separator: string): string | null {
    const parsed = parseSetting("numberSeparator", separator);
    return parsed.ok ? formatScheduleNumbers(SAMPLE_ENTRIES, parsed.value) : null;
}

/**
 * The last line of a copyright block with this CCLI license number, as the
 * copyright text writes it ("Used by permission. CCLI Streaming License
 * 1564484."): the line itself, from the copyright text's own function, so
 * the preview cannot drift from it. Null when `ccliLicenseNumber` is not one
 * the setting accepts.
 */
export function previewCopyrightFooter(ccliLicenseNumber: string): string | null {
    const parsed = parseSetting("ccliLicenseNumber", ccliLicenseNumber);
    if (!parsed.ok) {
        return null;
    }
    // Only the footer is shown, so the credit roles the line is read with do not matter.
    const text = formatCopyrightText(
        { title: "Amazing Grace", author: null, copyright: null },
        { ...DEFAULT_SETTINGS, ccliLicenseNumber: parsed.value }
    );
    return text.split("\n").at(-1) ?? null;
}

/**
 * What a song's card says with this window, as the form's preview: the
 * warning for a song sung two weeks before, or one week before when the
 * window is a single week, which two would fall outside. Null when `weeks` is
 * not one the setting accepts; with 0 there are no warnings, and it says so.
 * The words come from the same function the card uses
 * (`describeRepeatWarning`), so the preview cannot drift from it.
 */
export function previewRepeatWarnings(weeks: string): string | null {
    const parsed = parseSetting("repeatWarningWeeks", weeks);
    if (!parsed.ok) {
        return null;
    }
    if (parsed.value === 0) {
        return "No warnings";
    }
    return describeRepeatWarning(
        parsed.value === 1
            ? { planDate: "2026-09-27", daysAgo: 7 }
            : { planDate: "2026-09-20", daysAgo: 14 }
    );
}

/** A service type in the Schedule text card: the header label it has of its own, and the one it gets without. */
export interface HeaderLabelRow {
    serviceTypeId: string;
    serviceTypeName: string;
    /** Its own label as saved; "" when it has none. */
    label: string;
    /**
     * What it gets with none (`defaultScheduleHeaderLabel`): "Sunday AM" for
     * a type named exactly "Sunday Morning", and null, no header, for most.
     */
    defaultLabel: string | null;
}

/** A row for each of `serviceTypes`, in the order given, with its saved label. */
export function headerLabelRows(
    serviceTypes: readonly Pick<ServiceType, "id" | "name">[],
    labels: ScheduleHeaderLabels
): HeaderLabelRow[] {
    return serviceTypes.map(({ id, name }) => ({
        serviceTypeId: id,
        serviceTypeName: name,
        label: Object.hasOwn(labels, id) ? labels[id] : "",
        defaultLabel: defaultScheduleHeaderLabel(name),
    }));
}

/** What a blank header label shows in its field: the default it gets, or that it gets no header. */
export function headerLabelPlaceholder(defaultLabel: string | null): string {
    return defaultLabel ?? "No header";
}

/**
 * How long Settings' Schedule page waits for Planning Center before it says so and
 * goes on without it. A page response that is still open holds up leaving
 * the page (the router's navigation waits for it), so a Planning Center
 * that hangs must not hold the page open for the 15 s of its timeout.
 */
export const PCO_WAIT_MS = 5000;

/** Why the Schedule page stopped waiting for Planning Center: it is shown as the reason, beside what could not be read. */
export function pcoTimedOutReason(ms: number): string {
    return `Planning Center did not answer within ${Math.round(ms / 1000)} seconds.`;
}

/**
 * What the Schedule text card says when Planning Center could not give it
 * the service types. "Could not read", not "could not be reached": Planning
 * Center may have answered with an error.
 */
export const SERVICE_TYPES_UNAVAILABLE_TEXT =
    "Could not read the service types from Planning Center, so header labels cannot be edited now. Saved labels are kept.";

/** What the Schedule text card says when Planning Center has no service types. */
export const NO_SERVICE_TYPES_TEXT = "Planning Center has no service types.";

/** What each credit role's fieldset is called: the first two are the words' and the music's. */
export function creditRoleLegend(index: number): string {
    return index === 0 ? "Role 1 (the words)" : index === 1 ? "Role 2 (the music)" : `Role ${index + 1}`;
}

/** What a blank phrase prints, shown in its field: "Words by". Nothing for a role with no name yet. */
export function creditPhrasePlaceholder(role: string): string {
    const name = role.trim();
    return name === "" ? "" : `${name} by`;
}

/** What a blank phrase for the first two roles together prints, shown in its field: "Words and Music by". */
export function creditPairPhrasePlaceholder(firstRole: string, secondRole: string): string {
    const [first, second] = [firstRole.trim(), secondRole.trim()];
    return first === "" || second === "" ? "" : `${first} and ${second} by`;
}

/**
 * What the row for the first two roles together is called: "Words & Music",
 * as Planning Center's author names both. A role with no name yet is its place.
 */
export function creditPairLabel(firstRole: string, secondRole: string): string {
    return `${firstRole.trim() || "Role 1"} & ${secondRole.trim() || "Role 2"}`;
}

/** Why a role cannot be added, or removed, when there are `count`; "" when both can be. */
export function creditRolesLimitHint(count: number): string {
    if (count >= CREDIT_ROLES_MAX) {
        return `At most ${CREDIT_ROLES_MAX} roles.`;
    }
    return count <= CREDIT_ROLES_MIN ? `At least ${CREDIT_ROLES_MIN} roles.` : "";
}

/** The names a credit preview gives each role in turn: no two next to each other are the same. */
const SAMPLE_CREDIT_NAMES = ["Isaac Watts", "Lowell Mason", "John Doe", "Jane Roe", "Sam Poe"];

/** The one person a preview has hold both the words and the music. */
const SAMPLE_SAME_PERSON = "John Newton";

/** A credit line as the copyright text prints it, for two sample songs. */
export interface CreditPreview {
    /** A song with a different person for each role: "Words by Isaac Watts. Music by Lowell Mason." */
    apart: string;
    /** A song whose words and music are by the same person: "Words and Music by John Newton." */
    together: string;
}

/**
 * The credit line the copyright text prints with these rows (the role and
 * the phrase typed for each, in order) and the phrase for the first two
 * roles together, as the form holds them: the text itself, from the credits'
 * own function (`renderCreditLine`), so the preview cannot drift from it. A
 * role that is not one the setting takes, or is listed twice, is left out,
 * and so is a phrase that is blank or not one the setting takes (the text
 * prints "<role> by" for it). Null when fewer than two roles are left.
 */
export function previewCreditLines(
    rows: readonly { role: string; phrase: string }[],
    pairPhrase: string
): CreditPreview | null {
    const roles: string[] = [];
    const phrases: Record<string, string> = {};
    const seen = new Set<string>();
    for (const row of rows) {
        const role = parseCreditRole(row.role);
        if (!role.ok || seen.has(role.value.toLowerCase())) {
            continue;
        }
        seen.add(role.value.toLowerCase());
        roles.push(role.value);
        const phrase = parseCreditPhrase(row.phrase);
        if (phrase.ok) {
            phrases[role.value] = phrase.value;
        }
    }
    if (roles.length < 2) {
        return null;
    }
    const pair = parseCreditPhrase(pairPhrase);
    if (pair.ok) {
        phrases[`${roles[0]} & ${roles[1]}`] = pair.value;
    }
    return {
        apart: renderCreditLine(
            roles.map((role, i) => ({
                role,
                names: [SAMPLE_CREDIT_NAMES[i % SAMPLE_CREDIT_NAMES.length]],
            })),
            phrases
        ),
        together: renderCreditLine(
            [
                { role: roles[0], names: [SAMPLE_SAME_PERSON] },
                { role: roles[1], names: [SAMPLE_SAME_PERSON] },
            ],
            phrases
        ),
    };
}

/** How many songs' authors read as each status, as `rederiveAllCredits` counts them. */
export interface RederivedCreditCounts {
    songs: number;
    ok: number;
    legacy: number;
    unparsed: number;
}

/** What the Credits form says when the roles are saved but the songs' credits could not be read again. */
export const CREDITS_NOT_REREAD_MESSAGE =
    "The roles were saved, but the songs' credits could not be read again. They follow the new roles at the next song sync, within the hour.";

/** "1 song", "397 songs". */
function songCount(count: number): string {
    return `${count} ${count === 1 ? "song" : "songs"}`;
}

/** "a", "a and b", "a, b and c". */
function listedParts(parts: readonly string[]): string {
    return parts.length <= 1
        ? parts.join("")
        : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * What the Credits form says once it is saved: how many songs' credits were
 * read again with the new roles, and how they read: following the roles,
 * with no labels at all (read as the copyright text always read them), or
 * with labels that no role matches (a role renamed or removed: they print
 * their whole author in place of their credit line, and are flagged on the
 * song's page; see lib/creditRoleImpact.ts).
 */
export function describeRederivedCredits(counts: RederivedCreditCounts): string {
    if (counts.songs === 0) {
        return "Saved. No songs have been synced from Planning Center yet, so there were no credits to read again.";
    }
    const parts: string[] = [];
    if (counts.ok > 0) {
        parts.push(`${counts.ok} follow${counts.ok === 1 ? "s" : ""} the roles`);
    }
    if (counts.legacy > 0) {
        parts.push(`${counts.legacy} ${counts.legacy === 1 ? "has" : "have"} no labels`);
    }
    if (counts.unparsed > 0) {
        parts.push(
            `${counts.unparsed} ${counts.unparsed === 1 ? "has" : "have"} labels that no role matches`
        );
    }
    return `Saved. Read the credits of ${songCount(counts.songs)} again: ${listedParts(parts)}.`;
}

/** What the subject field explains: its two placeholders. */
export const EMAIL_SUBJECT_HINT = "{date} and {service} come from the plan.";

/** What the recipients field explains: how to list them. */
export const EMAIL_RECIPIENTS_HINT = "One address on each line.";

/** The plan a subject preview is for. */
const SAMPLE_PLAN = { dates: "October 4, 2026", sortDate: "2026-10-04T11:00:00Z" } as const;
const SAMPLE_SERVICE_TYPE = { name: "Sunday Morning" } as const;

/**
 * The subject of a plan's email with this template, for a sample plan
 * (`SAMPLE_PLAN`): "Songs for 10/4/26 · Sunday Morning", from the email's
 * own function (`formatPlanEmailSubject`). Null when `template` is not one
 * the setting accepts (blank, too long, an unknown placeholder), so there is
 * nothing to show.
 */
export function previewEmailSubject(template: string): string | null {
    const parsed = parseSetting("emailSubjectTemplate", template);
    return parsed.ok ? formatPlanEmailSubject(parsed.value, SAMPLE_PLAN, SAMPLE_SERVICE_TYPE) : null;
}

/** What the recipients field says under it while nothing is typed. */
export const NO_RECIPIENTS_PREVIEW = "No recipients yet, so nothing is sent.";

/** The most entries a preview names. */
const NAMED_ENTRIES_MAX = 3;

/**
 * What the recipients typed come to, as they are typed: how many people the
 * email goes to, or which entries are not email addresses, or what is wrong
 * with the list (an address twice, too many). Said quietly under the field:
 * the save marks the field.
 */
export function previewRecipients(text: string): string {
    const entries = splitRecipients(text);
    if (entries.length === 0) {
        return NO_RECIPIENTS_PREVIEW;
    }
    const refused = entries.filter((entry) => !parseEmailAddress(entry).ok);
    if (refused.length > 0) {
        const named = refused
            .slice(0, NAMED_ENTRIES_MAX)
            .map((entry) => JSON.stringify(entry.length > 40 ? `${entry.slice(0, 40)}…` : entry));
        const more =
            refused.length > NAMED_ENTRIES_MAX ? ` and ${refused.length - NAMED_ENTRIES_MAX} more` : "";
        return `Not an email address: ${named.join(", ")}${more}.`;
    }
    const parsed = parseSetting("emailRecipients", entries);
    return parsed.ok ? recipientCount(entries.length) : parsed.message;
}

/** How a background run stands, for a status line: a colour's tone, the words that say the same, and the time. */
export interface RunStatusText {
    tone: "ok" | "error" | "neutral";
    /** "Synced", "Failed", "Running since" or "Not run yet": what goes before the time. */
    words: string;
    /** When, as an ISO instant, or null before the first run. */
    at: string | null;
    /** Why a run failed, when it said; null otherwise. */
    reason: string | null;
}

/**
 * A background job's latest run (null before the first) as Settings' Data
 * page says it in one line, with `done` the word for a run that worked:
 * "Synced", "Backed up". What a run that worked did is left to the pages that
 * are about it; why one failed is always said.
 */
export function describeRun(run: SyncRun | null, done: string): RunStatusText {
    if (run === null) {
        return { tone: "neutral", words: "Not run yet", at: null, reason: null };
    }
    if (run.finishedAt === null) {
        return { tone: "neutral", words: "Running since", at: run.startedAt, reason: null };
    }
    return run.ok
        ? { tone: "ok", words: done, at: run.finishedAt, reason: null }
        : { tone: "error", words: "Failed", at: run.finishedAt, reason: run.message };
}
