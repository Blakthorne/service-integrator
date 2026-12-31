/**
 * The words of the Export card on Settings' Data page, where the catalog is
 * exported as a JSON file: what is in it, and what the button says as it
 * goes. Pure and safe on both sides.
 */

/** The export button's text. */
export const EXPORT_BUTTON_LABEL = "Download JSON";

/** What the button says while the catalog is being read. */
export const EXPORT_PENDING_LABEL = "Exporting…";

/** What an export holds, and that it is not the database's backup: it leaves out the settings, among others. */
export const EXPORT_DESCRIPTION = "Books, hymns, tunes and songs. Not a full backup.";

/** What the status says while the catalog is being read. */
export const EXPORT_PENDING_STATUS = "Reading the catalog…";

/** What the card says when the catalog could not be read. */
export const EXPORT_FAILED_MESSAGE =
    "The catalog could not be exported, so nothing was downloaded. Try again; the server log has the details.";

/** What the card says when the action could not even be called (no session, a lost connection). */
export const EXPORT_COULD_NOT_START_MESSAGE =
    "The export could not be started. Reload the page and try again.";

/** What the card says once the file has been handed to the browser to save. */
export function describeExported(fileName: string): string {
    return `Downloaded ${fileName}.`;
}
