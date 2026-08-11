import { openBrowserAsync } from 'expo-web-browser';

// Native wants an inline URL: the in-app browser renders a PDF or an image
// on the spot, which is what "let me see the discharge summary" actually
// means on a phone. Forcing Content-Disposition: attachment here would hand
// the file to a downloads UI the user then has to go find.
export const PREFERS_DOWNLOAD_URL = false;

export async function openDocumentUrl(url: string, _name: string): Promise<void> {
  await openBrowserAsync(url);
}
