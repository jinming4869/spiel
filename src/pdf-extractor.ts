// Extension-owned PDF extraction entrypoint.
//
// offscreen.ts imports this bundle lazily only for local file:// PDFs. Keeping it
// separate means ordinary audio playback does not pay the pdf.js parse/bundle cost.
export { extractPdfFromUrl } from './shared/pdf-extraction';
export type { PdfExtractionResult } from './shared/pdf-extraction';
