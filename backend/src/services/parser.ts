// Require pdf-parse; in some environments the export shape can vary.
// If it's not a callable function, we'll gracefully fall back to raw text.
// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-explicit-any
const pdfParseModule: any = require('pdf-parse');
const pdfParseFn: any =
  typeof pdfParseModule === 'function'
    ? pdfParseModule
    : typeof pdfParseModule?.default === 'function'
    ? pdfParseModule.default
    : null;

export async function extractTextFromFile(
  buffer: Buffer,
  mimeType?: string,
  originalName?: string
): Promise<string> {
  const lower = (mimeType || '').toLowerCase();
  const nameLower = (originalName || '').toLowerCase();
  const isPdf =
    lower === 'application/pdf' ||
    nameLower.endsWith('.pdf');

  if (isPdf) {
    if (pdfParseFn) {
      const data = await pdfParseFn(buffer);
      return data.text;
    }
  }

  return buffer.toString('utf-8');
}
