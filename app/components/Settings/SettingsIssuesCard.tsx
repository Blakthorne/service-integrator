import Link from "next/link";
import { routes } from "@/lib/routes";
import type { SettingIssue } from "@/lib/settings";
import { describeSettingIssue } from "@/lib/settingsText";

interface SettingsIssuesCardProps {
    /** The stored settings that no longer parse, whose defaults are in use. */
    issues: readonly SettingIssue[];
    /** Why the saved settings could not be read at all (the defaults are shown), or null. */
    error: string | null;
}

const CARD_CLASS =
    "rounded-lg border border-amber-300 bg-amber-50 text-amber-950 shadow-sm p-4 sm:p-6 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50";

/** A link inside the card's text: the text's own colour, underlined. */
const TEXT_LINK_CLASS = "font-medium underline underline-offset-2";

/**
 * A warning at the top of each Settings page with a form, only when there is
 * something to warn of, about settings the forms cannot show as they are
 * stored:
 *
 * - `error`: the saved settings could not be read at all, so every form
 *   shows the defaults, and saving fails until the database works (the
 *   Database card, on the Data page, says more);
 * - `issues`: stored values that no longer parse (a value another build
 *   saved, say), on whichever page they are. Each is named with what is
 *   stored, why it is refused, the default now in use and a link to the card
 *   that replaces it: saving that card does.
 *
 * Nothing when both are empty.
 */
export default function SettingsIssuesCard({ issues, error }: SettingsIssuesCardProps) {
    if (error !== null) {
        return (
            <section aria-labelledby="settings-issues-heading" className={CARD_CLASS}>
                <h2 id="settings-issues-heading" className="mb-2 text-lg font-semibold">
                    Saved settings could not be read
                </h2>
                <p className="text-sm">
                    These are the defaults, and saving fails until the{" "}
                    <Link href={routes.settingsData()} className={TEXT_LINK_CLASS}>
                        database
                    </Link>{" "}
                    works.
                </p>
                <p className="mt-2 text-sm break-words">{error}</p>
            </section>
        );
    }
    if (issues.length === 0) {
        return null;
    }
    return (
        <section aria-labelledby="settings-issues-heading" className={CARD_CLASS}>
            <h2 id="settings-issues-heading" className="mb-2 text-lg font-semibold">
                Saved settings that could not be used
            </h2>
            <p className="mb-4 text-sm">The defaults are in use until you save these again.</p>
            <ul role="list" className="divide-y divide-amber-200 dark:divide-amber-800">
                {issues.map((issue) => {
                    const text = describeSettingIssue(issue);
                    return (
                        <li key={issue.key} className="py-3 first:pt-0 last:pb-0 text-sm">
                            <p className="font-semibold">
                                {text.label}
                                <span className="font-normal">
                                    {" "}
                                    (
                                    <Link href={text.href} className={TEXT_LINK_CLASS}>
                                        {text.card}
                                    </Link>
                                    )
                                </span>
                            </p>
                            <p className="mt-1 break-words">
                                Saved: <code className="break-all">{text.stored}</code>
                            </p>
                            <p className="break-words">{text.message}</p>
                            <p className="break-words">{text.usingDefault}</p>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
