interface SettingsCardProps {
    /** The card's heading, an `<h2>` that names the card for screen readers. */
    title: string;
    /** The heading's id, unique on the page. */
    headingId: string;
    /** One short line under the heading, only for what the heading and the labels cannot say. Inline content only. */
    description?: React.ReactNode;
    /** How what the card is about stands, at the right of the heading (a `StatusText`). */
    status?: React.ReactNode;
    children: React.ReactNode;
}

/** A card of a Settings page: a titled section, how it stands, then its rows. */
export default function SettingsCard({
    title,
    headingId,
    description,
    status,
    children,
}: SettingsCardProps) {
    return (
        <section
            aria-labelledby={headingId}
            className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4 sm:p-6"
        >
            <div className="mb-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2
                        id={headingId}
                        className="text-lg font-semibold text-gray-900 dark:text-gray-100"
                    >
                        {title}
                    </h2>
                    {status}
                </div>
                {description && (
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{description}</p>
                )}
            </div>
            {children}
        </section>
    );
}

interface SettingsCardFallbackProps {
    title: string;
    headingId: string;
    /** What is being read, e.g. "Reading the service types from Planning Center…". */
    label: string;
}

/**
 * What a card shows until the Planning Center reads it depends on come
 * back: its heading, so the page does not jump, and what it is waiting
 * for, announced to screen readers.
 */
export function SettingsCardFallback({ title, headingId, label }: SettingsCardFallbackProps) {
    return (
        <SettingsCard title={title} headingId={headingId}>
            <p role="status" className="text-sm text-gray-600 dark:text-gray-300">
                {label}
            </p>
        </SettingsCard>
    );
}
