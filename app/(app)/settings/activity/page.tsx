import type { Metadata } from "next";
import RecentWritesCard from "@/app/components/Settings/RecentWritesCard";
import { getRecentWrites } from "@/lib/queries/settings";

export const metadata: Metadata = { title: "Activity · Settings" };

/**
 * Settings › Activity: what the app lately wrote to Planning Center and to
 * Shepherd's Message. It reads only the local database, and never throws.
 */
export default function ActivitySettingsPage() {
    return <RecentWritesCard recent={getRecentWrites()} />;
}
