import { File as FsFile } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// Native export: the report becomes a real PDF on disk and goes out through
// the system share sheet, which is what makes it usable by the people this
// feature exists for — a daughter who never installed the app, a doctor's
// receptionist who wants it emailed ahead. Same two calls the web build
// answers with a download and a print dialog (lib/export-report.web.ts).

export type ExportResult = {
  error: string | null;
  // What to tell the user afterwards, or null when the OS has already given
  // them feedback of its own (the share sheet, the print preview).
  message: string | null;
};

// Wording differs per platform because the actions genuinely differ — see the
// web file, where "Share" is a download for most browsers.
export const SHARE_ACTION_LABEL = 'Share PDF';
export const PRINT_ACTION_LABEL = 'Print';

export async function shareReport({
  html,
  fileName,
  title,
}: {
  html: string;
  fileName: string;
  title: string;
}): Promise<ExportResult> {
  try {
    const { uri } = await Print.printToFileAsync({ html });
    // printToFileAsync names the file after a random id; the recipient sees
    // the filename, so rename it to something that says what it is. A
    // collision (two exports of the same report in one session) is not worth
    // failing the share over — the default name still works.
    const file = new FsFile(uri);
    try {
      file.rename(fileName);
    } catch {
      // Keep the generated name.
    }

    if (!(await Sharing.isAvailableAsync())) {
      // No share sheet on this device: printing is the remaining way to get
      // the report off the phone (most print dialogs offer "Save to Files").
      await Print.printAsync({ uri: file.uri });
      return { error: null, message: null };
    }

    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: title,
    });
    return { error: null, message: null };
  } catch (error) {
    return { error: describeError(error), message: null };
  }
}

export async function printReport({
  html,
}: {
  html: string;
  title: string;
}): Promise<ExportResult> {
  try {
    await Print.printAsync({ html });
    return { error: null, message: null };
  } catch (error) {
    return { error: describeError(error), message: null };
  }
}

function describeError(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error);
  // A user backing out of the share sheet surfaces as a rejection on some
  // platforms; that isn't a failure worth a toast.
  if (/cancel|dismiss/i.test(message)) return null;
  return message || 'The report could not be exported.';
}
