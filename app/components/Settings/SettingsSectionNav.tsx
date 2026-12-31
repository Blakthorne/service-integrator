"use client";

import { usePathname } from "next/navigation";
import { SETTINGS_SECTIONS, navAriaCurrent } from "@/lib/routes";
import SectionNav from "../ui/SectionNav";

/**
 * Settings' sections (Copyright · Schedule · Email · Live stream · Data ·
 * Activity), one link per entry of `SETTINGS_SECTIONS`, in the same row as the catalog's.
 */
export default function SettingsSectionNav() {
    const pathname = usePathname();
    return (
        <SectionNav
            label="Settings sections"
            links={SETTINGS_SECTIONS.map((section) => ({
                href: section.href,
                label: section.label,
                ariaCurrent: navAriaCurrent(section, pathname),
            }))}
        />
    );
}
