// Web wants the opposite of native (see open-document.ts): an anchor with a
// download attribute, pointed at a URL the storage API has already marked as
// an attachment.
//
// window.open would be the obvious call and is the wrong one — the signed
// URL is fetched first, so by the time there's a URL to open the click's
// user activation may have lapsed and the popup blocker eats it. A
// programmatic anchor click isn't a popup and isn't subject to that.
export const PREFERS_DOWNLOAD_URL = true;

export async function openDocumentUrl(url: string, name: string): Promise<void> {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.rel = 'noopener';
  // Firefox only honours a click on an anchor that's in the document.
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
