// Web export. Two things the native build gets from the OS have to be built
// here (see lib/export-report.ts for the native side):
//
//   Share — the Web Share API can hand a file to another app, but only over
//   https and only in browsers that implement level 2 (files). Where it isn't
//   available, "share" on a desktop browser means "put the file somewhere I
//   can attach it", so this falls back to a download of the report as a
//   self-contained HTML file: it opens in any browser, prints to PDF from
//   there, and needs nothing installed.
//
//   Print — a hidden iframe rather than window.open. The popup blocker eats a
//   window opened after an await, and every browser's print dialog offers
//   "Save as PDF", which is the PDF path on the web.

export type ExportResult = {
  error: string | null;
  message: string | null;
};

export const SHARE_ACTION_LABEL = 'Share';
export const PRINT_ACTION_LABEL = 'Print / Save as PDF';

type ShareCapableNavigator = Navigator & {
  canShare?: (data?: ShareData) => boolean;
  share?: (data?: ShareData) => Promise<void>;
};

function downloadHtml(html: string, fileName: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  // Firefox only honours a click on an anchor that's in the document — the
  // same constraint lib/open-document.web.ts works around.
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Revoked on a timer rather than immediately: Safari cancels an in-flight
  // download when its blob URL is revoked in the same tick.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function shareReport({
  html,
  fileName,
  title,
}: {
  html: string;
  fileName: string;
  title: string;
}): Promise<ExportResult> {
  const htmlFileName = fileName.replace(/\.pdf$/, '.html');
  const nav = navigator as ShareCapableNavigator;

  try {
    const file = new File([html], htmlFileName, { type: 'text/html' });
    if (nav.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title });
      return { error: null, message: null };
    }
  } catch (error) {
    // A cancelled share sheet is not a failure, and there's nothing left to
    // do about it — the user chose not to share.
    if (error instanceof Error && error.name === 'AbortError') {
      return { error: null, message: null };
    }
    // Anything else (a browser that claims canShare and then refuses) falls
    // through to the download, which always works.
  }

  downloadHtml(html, htmlFileName);
  return { error: null, message: `Saved ${htmlFileName}` };
}

export async function printReport({
  html,
  title,
}: {
  html: string;
  title: string;
}): Promise<ExportResult> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('title', title);
    frame.setAttribute('aria-hidden', 'true');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve({ error: null, message: null });
      } catch (error) {
        resolve({
          error: error instanceof Error ? error.message : 'The report could not be printed.',
          message: null,
        });
      }
      // Left in the document until the print dialog has certainly been
      // dismissed — removing the frame mid-dialog cancels the print in
      // Chrome. It's an empty 0×0 frame; nothing sees it.
      setTimeout(() => frame.remove(), 60000);
    };
    document.body.appendChild(frame);
    frame.srcdoc = html;
  });
}
