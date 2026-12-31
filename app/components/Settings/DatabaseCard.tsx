import type { DatabaseStatus } from "@/lib/queries/system";
import RunStatus from "./RunStatus";
import SettingsCard from "./SettingsCard";
import StatusText from "./StatusText";

interface DatabaseCardProps {
    status: DatabaseStatus;
}

interface FieldProps {
    label: string;
    children: React.ReactNode;
}

/** One labelled value of the card: the label at the left of it, or above it on a phone. */
function Field({ label, children }: FieldProps) {
    return (
        <div className="sm:grid sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-6">
            <dt className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</dt>
            <dd className="min-w-0 text-sm text-gray-900 dark:text-gray-100">{children}</dd>
        </div>
    );
}

/** A file or folder path, wrapped anywhere so a long one never overflows on a phone. */
function PathText({ path }: { path: string }) {
    return <code className="break-all">{path}</code>;
}

/**
 * Settings › Data: whether the database opens, beside the heading, and its
 * last backup; its file, backup folder and migrations are under Details. When
 * it does not open, the reason takes their place.
 */
export default function DatabaseCard({ status }: DatabaseCardProps) {
    return (
        <SettingsCard
            title="Database"
            headingId="database-heading"
            status={
                status.ok ? (
                    <StatusText tone="ok">OK</StatusText>
                ) : (
                    <StatusText tone="error">Unavailable</StatusText>
                )
            }
        >
            {status.ok ? (
                <div className="space-y-4">
                    <dl>
                        <Field label="Backup">
                            <RunStatus run={status.lastBackup} done="Backed up" />
                        </Field>
                    </dl>
                    <details>
                        <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-300">
                            Details
                        </summary>
                        <dl className="mt-3 space-y-3">
                            <Field label="File">
                                <PathText path={status.path} />
                            </Field>
                            <Field label="Backup folder">
                                <PathText path={status.backupDir} />
                            </Field>
                            {status.lastBackup?.ok && status.lastBackup.message && (
                                <Field label="Backup file">
                                    <span className="break-all">{status.lastBackup.message}</span>
                                </Field>
                            )}
                            <Field label="Migrations">
                                {status.appliedMigrations}
                                {status.latestMigration && <> (latest {status.latestMigration})</>}
                            </Field>
                        </dl>
                    </details>
                </div>
            ) : (
                <p role="alert" className="text-sm text-gray-700 dark:text-gray-300 break-words">
                    {status.error}
                </p>
            )}
        </SettingsCard>
    );
}
