import type { Route } from "next";
import Link from "next/link";

/** A link of a section nav. */
export interface SectionNavLink {
    href: Route;
    label: string;
    /** "page" on the section's own page, "true" on a page inside it, undefined elsewhere. */
    ariaCurrent: "page" | "true" | undefined;
}

interface SectionNavProps {
    /** What the sections are of, for screen readers: "Catalog sections". */
    label: string;
    links: readonly SectionNavLink[];
}

/**
 * The row of links between the sections of one part of the app (the
 * catalog's, Settings'), with the current one filled. It wraps on a phone.
 * Which link is current is the caller's to say, since each part finds it its
 * own way.
 */
export default function SectionNav({ label, links }: SectionNavProps) {
    return (
        <nav
            aria-label={label}
            className="mb-6 flex flex-wrap gap-1 sm:gap-2 border-b border-gray-200 dark:border-gray-700 pb-3"
        >
            {links.map(({ href, label: text, ariaCurrent }) => (
                <Link
                    key={href}
                    href={href}
                    aria-current={ariaCurrent}
                    className={`px-3 sm:px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                        ariaCurrent
                            ? "bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800"
                    }`}
                >
                    {text}
                </Link>
            ))}
        </nav>
    );
}
