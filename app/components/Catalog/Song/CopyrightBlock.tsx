import CopyButton from "@/app/components/ui/CopyButton";
import SongCopyright from "@/app/components/SongCopyright";
import { formatCopyrightText, type CopyrightSong } from "@/lib/copyright";
import type { CopyrightSettings } from "@/lib/settings";

interface CopyrightBlockProps {
    song: CopyrightSong;
    /** The settings the block follows: the CCLI license number, and the credit roles and phrases. */
    settings: CopyrightSettings;
}

/**
 * The song's copyright block, as the Copyright tab of a plan shows it, with
 * Copy: the text copied is the text shown (`formatCopyrightText`).
 */
export default function CopyrightBlock({ song, settings }: CopyrightBlockProps) {
    const { title, author, copyright, admin } = song;
    return (
        <div>
            <div className="mb-2 flex items-center justify-between gap-4">
                <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">
                    Copyright information
                </h3>
                <CopyButton
                    label="Copy"
                    text={formatCopyrightText({ title, author, copyright, admin }, settings)}
                />
            </div>
            <SongCopyright
                title={title}
                author={author}
                copyright={copyright}
                admin={admin}
                settings={settings}
            />
        </div>
    );
}
