// Shared PDF extraction used by both the injected PDF content script (http/https)
// and the extension-owned offscreen document (file://). Keeping the parser here
// prevents the two paths from drifting apart.
import * as pdfjsLib from 'pdfjs-dist';
import { splitIntoSentences } from './sentences';

export interface PdfExtractionResult {
  title: string;
  sentences: string[];
  totalWords: number;
}

// pdf.js spins up a module worker from this extension-owned URL. The worker is
// copied into dist/ and declared as a web-accessible resource for injected pages.
pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('pdf.worker.min.mjs');

// pdf.js gives text as positioned fragments with no guaranteed spaces. Join fragments,
// re-join words hyphenated across line breaks, and collapse whitespace into clean prose.
export function cleanupPdfText(raw: string): string {
  return raw
    .replace(/([A-Za-z])-\s*\n\s*([a-z])/g, '$1$2') // de-hyphenate line-broken words
    .replace(/\s*\n\s*/g, ' ')                      // newlines → spaces
    .replace(/[ \t ]+/g, ' ')                       // collapse runs of spaces
    .replace(/\s+([.,;:!?])/g, '$1')                // no space before punctuation
    .trim();
}

export async function extractPdfFromUrl(
  url: string,
  fallbackTitle = 'PDF',
): Promise<PdfExtractionResult> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  const data = await res.arrayBuffer();

  const pdf = await pdfjsLib.getDocument({
    data,
    // Keep it lean and offline: no external cmaps/fonts fetched, no eval.
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;

  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const fragments: string[] = [];
      for (const item of content.items as any[]) {
        if (typeof item.str !== 'string') continue;
        fragments.push(item.str, item.hasEOL ? '\n' : ' ');
      }
      pages.push(fragments.join(''));
      page.cleanup();
    }

    const clean = cleanupPdfText(pages.join('\n'));
    const sentences = splitIntoSentences(clean);

    let title = fallbackTitle || 'PDF';
    try {
      const meta: any = await pdf.getMetadata();
      title = (meta?.info?.Title && String(meta.info.Title).trim()) || title;
    } catch { /* metadata is optional */ }

    return {
      title,
      sentences,
      totalWords: clean ? clean.split(/\s+/).length : 0,
    };
  } finally {
    await pdf.destroy().catch(() => {});
  }
}
