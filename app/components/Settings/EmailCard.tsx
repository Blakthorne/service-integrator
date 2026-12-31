import type { EmailStatus } from "@/lib/email";
import { describeEmailTransport } from "@/lib/planEmailText";
import { SETTINGS_CARD_TITLES } from "@/lib/settingsText";
import EmailForm from "./EmailForm";
import EmailSetupNotice from "./EmailSetupNotice";
import SettingsCard from "./SettingsCard";
import StatusText from "./StatusText";

interface EmailCardProps {
    /** The saved recipients. */
    recipients: readonly string[];
    /** The saved subject template. */
    subjectTemplate: string;
    /** Whether email is set up on the server (`getEmailStatus`: it reads only the environment). */
    status: EmailStatus;
}

/**
 * Settings › Email: who a plan's email goes to and what its subject says,
 * with whether the server can send at all beside the heading (`SMTP_URL` and
 * `EMAIL_FROM` are set in its environment, which the app reads when it
 * starts). When it cannot, what is missing is said above the form, and never
 * a value. It reads only the environment and the local database, so it never
 * waits.
 */
export default function EmailCard({ recipients, subjectTemplate, status }: EmailCardProps) {
    const transport = describeEmailTransport(status);
    return (
        <SettingsCard
            title={SETTINGS_CARD_TITLES.email}
            headingId="email-heading"
            status={<StatusText tone={transport.tone}>{transport.status}</StatusText>}
        >
            {transport.setup && (
                <div className="mb-5">
                    <EmailSetupNotice setup={transport.setup} />
                </div>
            )}
            <EmailForm recipients={recipients} subjectTemplate={subjectTemplate} />
        </SettingsCard>
    );
}
