/**
 * Shared upload limits for routes that buffer files in memory (OCR batches, bank
 * statement parsing). Mirrors app/api/ocr/batch/upload.
 */

import { NextResponse } from 'next/server'

export const UPLOAD_MAX_FILES = 20
export const UPLOAD_MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB per file
export const UPLOAD_MAX_TOTAL_BYTES = 50 * 1024 * 1024 // 50 MB per request

/** Multipart framing overhead allowed on top of the file payload. */
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024

export const OCR_ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  'image/jpeg',
  // Non-standard but sent by some Android/React Native pickers.
  'image/jpg',
  'image/png',
  'image/webp',
  'image/tiff',
])

function tooLarge(message = 'Upload exceeds the maximum allowed size'): NextResponse {
  return NextResponse.json({ error: message, code: 'PAYLOAD_TOO_LARGE' }, { status: 413 })
}

/**
 * Reject a request body before it is buffered. `request.formData()` / `.json()` read
 * the whole body, so the only pre-buffer control is Content-Length; requests without
 * one (chunked) are refused so the cap cannot be sidestepped.
 */
export function checkDeclaredBodySize(
  request: Request,
  maxBytes: number = UPLOAD_MAX_TOTAL_BYTES + MULTIPART_OVERHEAD_BYTES
): NextResponse | null {
  const header = request.headers.get('content-length')
  if (!header) {
    return NextResponse.json(
      { error: 'Content-Length header is required', code: 'LENGTH_REQUIRED' },
      { status: 411 }
    )
  }
  const declared = Number(header)
  if (!Number.isFinite(declared) || declared < 0) {
    return NextResponse.json({ error: 'Invalid Content-Length', code: 'VALIDATION_ERROR' }, { status: 400 })
  }
  if (declared > maxBytes) return tooLarge()
  return null
}

/**
 * Validate count, per-file size (from File.size, before reading any bytes), total size
 * and, optionally, MIME type.
 */
export function checkFiles(
  files: unknown[],
  options: { maxFiles?: number; allowedTypes?: ReadonlySet<string> } = {}
): { ok: true; files: File[] } | { ok: false; response: NextResponse } {
  const maxFiles = options.maxFiles ?? UPLOAD_MAX_FILES
  const realFiles = files.filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f)

  if (realFiles.length === 0) {
    return { ok: false, response: NextResponse.json({ error: 'No files provided' }, { status: 400 }) }
  }
  if (realFiles.length !== files.length) {
    return { ok: false, response: NextResponse.json({ error: 'Invalid file field' }, { status: 400 }) }
  }
  if (realFiles.length > maxFiles) {
    return {
      ok: false,
      response: NextResponse.json({ error: `Maximum ${maxFiles} files allowed per request` }, { status: 400 }),
    }
  }

  let total = 0
  for (const file of realFiles) {
    if (options.allowedTypes && !options.allowedTypes.has(file.type)) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Unsupported file type', code: 'UNSUPPORTED_MEDIA_TYPE' }, { status: 415 }),
      }
    }
    if (file.size > UPLOAD_MAX_FILE_BYTES) {
      return { ok: false, response: tooLarge(`Each file must be at most ${UPLOAD_MAX_FILE_BYTES / (1024 * 1024)}MB`) }
    }
    total += file.size
    if (total > UPLOAD_MAX_TOTAL_BYTES) return { ok: false, response: tooLarge() }
  }

  return { ok: true, files: realFiles }
}

/** Decoded byte length of a base64 string, computed without decoding it. */
export function base64DecodedLength(b64: string): number {
  const clean = b64.replace(/\s+/g, '')
  if (clean.length === 0) return 0
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0
  return Math.floor((clean.length * 3) / 4) - padding
}
