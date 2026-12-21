/**
 * PDF font registration.
 *
 * pdfkit's 14 built-in fonts (Helvetica, Times, Courier, ...) are encoded with
 * WinAnsi, which has no code point for the Indian Rupee sign (U+20B9). Writing
 * `₹` with a built-in font does not fail loudly — pdfkit maps it to 0xB9 and
 * the reader renders `¹`, so every invoice and financial report silently prints
 * `¹1,234.56` instead of `₹1,234.56`.
 *
 * The fix is to embed a TrueType font that actually contains the glyph. Noto
 * Sans (SIL Open Font License) covers Latin, the Rupee sign and the rest of the
 * common currency/punctuation range.
 *
 * Adding another script (Devanagari, Tamil, Bengali, Arabic, CJK ...) is a
 * drop-in: put the Noto TTF for that script in `assets/fonts/` and add an entry
 * to SCRIPT_FONTS below. Nothing else needs to change.
 */

import fs from 'fs'
import path from 'path'
import type PDFDocument from 'pdfkit'

/** Logical font names to use with `doc.font(...)`. */
export const PDF_FONT = {
  regular: 'Body',
  bold: 'Body-Bold',
} as const

const FONT_DIR = 'assets/fonts'

interface FontFile {
  logicalName: string
  fileName: string
  /** Built-in pdfkit font to fall back to when the TTF is unavailable. */
  fallback: string
}

const BASE_FONTS: FontFile[] = [
  { logicalName: PDF_FONT.regular, fileName: 'NotoSans-Regular.ttf', fallback: 'Helvetica' },
  { logicalName: PDF_FONT.bold, fileName: 'NotoSans-Bold.ttf', fallback: 'Helvetica-Bold' },
]

/**
 * Optional per-script fonts. Drop the TTF into `assets/fonts` to activate.
 * Scripts with no font present fall back to the base font, which renders
 * missing glyphs as blanks rather than crashing.
 */
const SCRIPT_FONTS: Record<string, string> = {
  devanagari: 'NotoSansDevanagari-Regular.ttf',
  bengali: 'NotoSansBengali-Regular.ttf',
  gujarati: 'NotoSansGujarati-Regular.ttf',
  tamil: 'NotoSansTamil-Regular.ttf',
  telugu: 'NotoSansTelugu-Regular.ttf',
  kannada: 'NotoSansKannada-Regular.ttf',
  malayalam: 'NotoSansMalayalam-Regular.ttf',
  arabic: 'NotoSansArabic-Regular.ttf',
}

/**
 * Resolve a font file across the environments this runs in: local dev (cwd is
 * the repo root), a compiled Next.js server (cwd is still the project root but
 * the file may sit under `.next/server`), and a traced serverless bundle.
 */
function resolveFontPath(fileName: string): string | null {
  const candidates = [
    path.join(process.cwd(), FONT_DIR, fileName),
    path.join(process.cwd(), '..', FONT_DIR, fileName),
    // Traced output places the project tree under the function root.
    path.join(process.cwd(), '.next', 'server', FONT_DIR, fileName),
    path.join(__dirname, '..', '..', '..', FONT_DIR, fileName),
  ]

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate
      }
    } catch {
      // Unreadable path — try the next candidate.
    }
  }
  return null
}

let warnedMissing = false

/**
 * Register the embedded fonts on a document and return the font names to use.
 *
 * Always returns a usable pair of names: if the TTFs cannot be found the
 * built-in Helvetica pair is returned so that PDF generation still succeeds
 * (with the Rupee caveat) instead of throwing. A single warning is logged so
 * the misconfiguration is visible in server logs.
 */
export function registerPdfFonts(doc: PDFKit.PDFDocument): {
  regular: string
  bold: string
  embedded: boolean
} {
  const resolved = BASE_FONTS.map((font) => ({
    ...font,
    filePath: resolveFontPath(font.fileName),
  }))

  const allPresent = resolved.every((f) => f.filePath !== null)

  if (!allPresent) {
    if (!warnedMissing) {
      warnedMissing = true
      const missing = resolved.filter((f) => !f.filePath).map((f) => f.fileName)
      // console.error, not warn: every invoice generated in this state is wrong (₹ cannot
      // be drawn, so amounts fall back to "Rs."), and the fix is a deployment change.
      console.error(
        `[pdf/fonts] MISSING EMBEDDED FONTS: ${missing.join(', ')} not found under ` +
          `"${FONT_DIR}/". Falling back to Helvetica — the Rupee sign (₹) cannot be ` +
          `rendered and non-Latin text will be blank. Ship the TTFs with the server bundle ` +
          `(e.g. outputFileTracingIncludes for ${FONT_DIR}/**).`
      )
    }
    return {
      regular: BASE_FONTS[0].fallback,
      bold: BASE_FONTS[1].fallback,
      embedded: false,
    }
  }

  try {
    for (const font of resolved) {
      doc.registerFont(font.logicalName, font.filePath as string)
    }
    return { regular: PDF_FONT.regular, bold: PDF_FONT.bold, embedded: true }
  } catch (error) {
    console.error(
      '[pdf/fonts] FAILED TO REGISTER EMBEDDED FONTS, falling back to Helvetica (₹ will not render):',
      error instanceof Error ? error.message : error
    )
    return {
      regular: BASE_FONTS[0].fallback,
      bold: BASE_FONTS[1].fallback,
      embedded: false,
    }
  }
}

/**
 * Register any available per-script fonts, returning the logical names that
 * were successfully registered. Callers that render user-supplied names in
 * Indic or Arabic scripts can switch to these.
 */
export function registerScriptFonts(doc: PDFKit.PDFDocument): Record<string, string> {
  const registered: Record<string, string> = {}

  for (const [script, fileName] of Object.entries(SCRIPT_FONTS)) {
    const filePath = resolveFontPath(fileName)
    if (!filePath) continue
    const logicalName = `Script-${script}`
    try {
      doc.registerFont(logicalName, filePath)
      registered[script] = logicalName
    } catch {
      // Skip a font that fontkit cannot parse.
    }
  }

  return registered
}

/** True when the embedded Rupee-capable fonts are present on disk. */
export function embeddedFontsAvailable(): boolean {
  return BASE_FONTS.every((font) => resolveFontPath(font.fileName) !== null)
}
