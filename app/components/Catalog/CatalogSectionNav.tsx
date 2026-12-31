"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { catalogLayoutSegment } from "@/lib/catalog/sections";
import { CATALOG_SECTIONS, catalogSectionFor } from "@/lib/routes";
import SectionNav from "../ui/SectionNav";

/**
 * The catalog's sections (Songs · Tunes · Books · Reconcile · Credits ·
 * Import), one link per entry
 * of `CATALOG_SECTIONS`. The section of the page shown is highlighted, and
 * gets `aria-current` as the top bar's links do: "page" on the section's own
 * page, and "true" on a page inside it (a song's page is in Songs), whose
 * breadcrumb is the current page.
 *
 * Render it from the catalog layout: the section comes from the segments
 * below that layout (see `catalogLayoutSegment`).
 */
export default function CatalogSectionNav() {
    const pathname = usePathname();
    const current = catalogSectionFor(
        catalogLayoutSegment(useSelectedLayoutSegments())
    );

    return (
        <SectionNav
            label="Catalog sections"
            links={CATALOG_SECTIONS.map((section) => ({
                href: section.href,
                label: section.label,
                ariaCurrent:
                    section !== current ? undefined : pathname === section.href ? "page" : "true",
            }))}
        />
    );
}
