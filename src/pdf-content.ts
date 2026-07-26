// Spiel PDF extractor — injected on demand into http/https PDF tabs only.
//
// Chrome renders PDFs inside a plugin whose text the DOM cannot reach, so this script
// fetches the PDF's own bytes (same-origin) and parses them locally with pdf.js. Local
// file:// PDFs deliberately do NOT use this path: an injected script has origin "null"
// there and fetch(file://...) is blocked by CORS even when file access is enabled. The
// background routes those PDFs through the extension-owned offscreen document instead.

import { extractPdfFromUrl } from './shared/pdf-extraction';

const log = (...a: any[]) => console.log('[Spiel:PDF]', ...a);
const err = (...a: any[]) => console.error('[Spiel:PDF]', ...a);

async function extractPdf() {
  log('Fetching PDF bytes from', location.href);
  const result = await extractPdfFromUrl(location.href, document.title || 'PDF');
  log(`Extracted ${result.sentences.length} sentences`);
  return result;
}

// Injected possibly more than once across plays — register the listener only once.
if (!(window as any).__spielPdfReady) {
  (window as any).__spielPdfReady = true;
  chrome.runtime.onMessage.addListener((msg: any, _sender, sendResponse) => {
    if (msg?.type !== 'EXTRACT_PDF') return;
    extractPdf()
      .then((result) => {
        if (!result.sentences.length) sendResponse({ error: 'pdf-empty' });
        else sendResponse(result);
      })
      .catch((e) => {
        err('PDF extraction failed:', e);
        sendResponse({ error: 'pdf-parse', message: String(e?.message || e) });
      });
    return true; // async response
  });
  log('PDF extractor ready');
}
