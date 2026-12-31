/** Each tone's colours. The words carry the state; the colour only backs them up. */
const TONE_CLASSES = {
    ok: { dot: "bg-green-500", text: "text-green-700 dark:text-green-400" },
    warning: { dot: "bg-amber-500", text: "text-amber-800 dark:text-amber-300" },
    error: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400" },
    neutral: { dot: "bg-gray-400", text: "text-gray-600 dark:text-gray-300" },
} as const;

interface StatusTextProps {
    tone: keyof typeof TONE_CLASSES;
    /** A few words that say the state without the colour: "Mail server set up". Inline content only. */
    children: React.ReactNode;
}

/** How something stands, in a line: a coloured dot and a few words. */
export default function StatusText({ tone, children }: StatusTextProps) {
    const { dot, text } = TONE_CLASSES[tone];
    return (
        <span className={`inline-flex items-baseline gap-2 text-sm font-medium ${text}`}>
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
            <span className="min-w-0 break-words">{children}</span>
        </span>
    );
}
