import mammoth from 'mammoth';

export const RESUME_TEXT_MAX = 20000;

export type ResumeParseResult =
  | { ok: true; text: string; source: 'pdf' | 'docx' }
  | { ok: false; error: string };

function normalize(raw: string): string {
  return String(raw || '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, RESUME_TEXT_MAX);
}

function isPdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 5).toString('latin1') === '%PDF-';
}

function isDocx(bytes: Buffer): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function isLegacyDoc(bytes: Buffer): boolean {
  return bytes.length > 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
}

async function pdfText(bytes: Buffer): Promise<string> {
  // pdf-parse@1.x is CommonJS: module.exports = function(buffer)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const parse = require('pdf-parse') as (buf: Buffer) => Promise<{ text?: string }>;
  const result = await parse(bytes);
  return String(result?.text || '');
}

async function docxText(bytes: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer: bytes });
  return String(result?.value || '');
}

/** Read plain text from a resume upload. PDF and DOCX only — no OCR for scanned pages. */
export async function extractResumeText(bytes: Buffer, extHint = ''): Promise<ResumeParseResult> {
  const ext = String(extHint || '').toLowerCase().replace(/^\./, '');
  try {
    if (isPdf(bytes) || ext === 'pdf') {
      const text = normalize(await pdfText(bytes));
      if (text.length < 40) {
        return { ok: false, error: 'The PDF had almost no readable text. It may be a scan — ask for a text PDF or DOCX.' };
      }
      return { ok: true, text, source: 'pdf' };
    }
    if (isDocx(bytes) || ext === 'docx') {
      const text = normalize(await docxText(bytes));
      if (text.length < 40) {
        return { ok: false, error: 'The Word file had almost no readable text.' };
      }
      return { ok: true, text, source: 'docx' };
    }
    if (isLegacyDoc(bytes) || ext === 'doc') {
      return { ok: false, error: 'Old .doc files cannot be read here. Ask the applicant to send a PDF or DOCX.' };
    }
    return { ok: false, error: 'That file type is not a readable resume. Use PDF or DOCX.' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read the resume file.';
    return { ok: false, error: message.slice(0, 180) };
  }
}
