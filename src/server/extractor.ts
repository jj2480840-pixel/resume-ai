import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { extractText as extractPdfText } from 'unpdf';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'resumes');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export function detectAndValidateFileType(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
): 'pdf' | 'docx' {
  const ext = path.extname(originalName).toLowerCase();

  const isPdfHeader =
    buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const isZipHeader =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);

  if (
    ext === '.pdf' ||
    mimeType === 'application/pdf'
  ) {
    if (!isPdfHeader) {
      throw new Error(`Invalid PDF signature in file "${originalName}".`);
    }
    return 'pdf';
  }

  if (
    ext === '.docx' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (!isZipHeader) {
      throw new Error(`Invalid DOCX archive signature in file "${originalName}".`);
    }
    return 'docx';
  }

  throw new Error(
    `Unsupported file format for "${originalName}". Only PDF and DOCX resumes are accepted.`,
  );
}

export function saveResumeBufferSecurely(
  buffer: Buffer,
  fileType: 'pdf' | 'docx',
): string {
  const safeFilename = `${crypto.randomUUID()}.${fileType}`;
  const resolved = path.resolve(UPLOAD_DIR, safeFilename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  fs.writeFileSync(resolved, buffer);
  return safeFilename;
}

export function resolveStoredResumePath(storedFilename: string): string | null {
  if (!storedFilename) return null;
  const cleanName = path.basename(storedFilename);
  const resolved = path.resolve(UPLOAD_DIR, cleanName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  return resolved;
}

export async function extractResumeText(
  buffer: Buffer,
  fileType: 'pdf' | 'docx',
): Promise<string> {
  if (fileType === 'pdf') {
    const result = await extractPdfText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const text = typeof result.text === 'string' ? result.text : '';
    return text.replace(/\u0000/g, '').trim();
  }

  const docxResult = await mammoth.extractRawText({ buffer });
  return (docxResult.value || '').replace(/\u0000/g, '').trim();
}
