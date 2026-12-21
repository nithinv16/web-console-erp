/**
 * Open Graph / Twitter card image for /sellers, generated at build time.
 *
 * Generated rather than a checked-in PNG so the wording stays in sync with the page
 * and there is no binary asset to maintain. Next serves this at
 * /sellers/opengraph-image and wires the correct <meta> tags automatically, so the
 * `openGraph` block in page.tsx does not need to declare an image URL.
 *
 * 1200x630 is the size Facebook, LinkedIn, WhatsApp and Twitter all crop from.
 */

/* eslint-disable react/forbid-dom-props --
 * Satori (the renderer behind next/og) resolves layout from inline `style` objects
 * only. It never loads stylesheets, so CSS modules and the useDynamicStyles hook
 * have no effect here. Inline styles are the required API for this file, not a
 * shortcut around the project convention. */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'DukaaOn for sellers — reach more retailers across India';

/**
 * Satori's built-in font has no ₹ glyph, and its fallback fetches a font from Google at
 * build time (that request returned 400, so ₹ rendered as a box). Use the bundled
 * Noto Sans (also used for invoice PDFs), which has ₹.
 */
async function loadFonts() {
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  try {
    const [regular, bold] = await Promise.all([
      readFile(path.join(dir, 'NotoSans-Regular.ttf')),
      readFile(path.join(dir, 'NotoSans-Bold.ttf')),
    ]);
    return [
      { name: 'Noto Sans', data: regular, weight: 400 as const, style: 'normal' as const },
      { name: 'Noto Sans', data: bold, weight: 700 as const, style: 'normal' as const },
      { name: 'Noto Sans', data: bold, weight: 800 as const, style: 'normal' as const },
    ];
  } catch {
    return undefined; // fall back to Satori's default font rather than failing the build
  }
}

export default async function OpengraphImage() {
  const fonts = await loadFonts();
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '72px 80px',
          background: 'linear-gradient(135deg, #ff6b35 0%, #e55a2b 44%, #004e89 100%)',
          color: '#ffffff',
          fontFamily: fonts ? 'Noto Sans' : 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            fontSize: 30,
            fontWeight: 700,
            color: '#ffe0b2',
            letterSpacing: 2,
            textTransform: 'uppercase',
          }}
        >
          DukaaOn · For Sellers
        </div>

        <div
          style={{
            marginTop: 26,
            fontSize: 64,
            lineHeight: 1.08,
            fontWeight: 800,
            letterSpacing: -2,
            maxWidth: 960,
            display: 'flex',
          }}
        >
          Reach more retailers and run your whole distribution business from one place.
        </div>

        <div
          style={{
            marginTop: 30,
            fontSize: 30,
            color: 'rgba(255,255,255,0.92)',
            maxWidth: 900,
            display: 'flex',
          }}
        >
          For wholesalers, distributors and manufacturers across India.
        </div>

        <div
          style={{
            marginTop: 44,
            display: 'flex',
            gap: 16,
            fontSize: 24,
            color: 'rgba(255,255,255,0.95)',
          }}
        >
          <span
            style={{
              padding: '12px 26px',
              borderRadius: 999,
              background: '#ffb703',
              color: '#4a2c00',
              fontWeight: 800,
            }}
          >
            ₹0 / month · Limited period
          </span>
          <span
            style={{
              padding: '12px 26px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.3)',
            }}
          >
            Stock · GST billing · Orders
          </span>
        </div>
      </div>
    ),
    { ...size, ...(fonts ? { fonts } : {}) }
  );
}
