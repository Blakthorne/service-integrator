import SettingsSectionNav from "@/app/components/Settings/SettingsSectionNav";
import PageHeader from "@/app/components/ui/PageHeader";

/**
 * The frame of every Settings page: the title and the section nav
 * (`SETTINGS_SECTIONS`), with the section's cards below. It reads nothing:
 * a layout does not run again when a section's link is followed, so what a
 * page warns of (settings that cannot be read) is each page's own to read.
 */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
    return (
        <div className="w-full max-w-3xl mx-auto font-sans">
            <PageHeader title="Settings" />
            <SettingsSectionNav />
            <div className="space-y-6">{children}</div>
        </div>
    );
}
