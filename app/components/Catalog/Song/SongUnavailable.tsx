"use client";

import { useRouter } from "next/navigation";
import PageHeader from "@/app/components/ui/PageHeader";
import { buttonClasses } from "@/app/components/ui/buttonClasses";
import { routes } from "@/lib/routes";

/**
 * What a Planning Center address says when Planning Center did not answer
 * for a song the app has not copied: not "not found", since the song may be
 * there. Try again asks the server to render the page afresh.
 */
export default function SongUnavailable({ message }: { message: string }) {
    const router = useRouter();
    return (
        <div className="w-full max-w-4xl mx-auto">
            <PageHeader
                title="Planning Center did not answer"
                breadcrumbs={[
                    { label: "Catalog", href: routes.catalog() },
                    { label: "Songs", href: routes.catalog() },
                    { label: "Song" },
                ]}
            />
            <div role="alert" className="flex flex-col items-center gap-4 py-8 text-center">
                <p className="text-gray-700 dark:text-gray-300">{message}</p>
                <button type="button" onClick={() => router.refresh()} className={buttonClasses("primary")}>
                    Try again
                </button>
            </div>
        </div>
    );
}
