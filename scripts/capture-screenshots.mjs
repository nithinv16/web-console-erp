#!/usr/bin/env node
/**
 * Capture product screenshots for the /sellers landing page.
 *
 *   node scripts/capture-screenshots.mjs --placeholders
 *   node scripts/capture-screenshots.mjs --url http://localhost:3000
 *   node scripts/capture-screenshots.mjs --url http://localhost:3000 --profile "$HOME/chrome-dukaaon"
 *
 * WHY THIS EXISTS
 *   Marketing screenshots have to be consistent — same viewport, same scale, same
 *   crop — or the landing page looks like a collage. Capturing by hand on a laptop
 *   gives you a different size every time and bakes in your own OS chrome.
 *
 * NO NEW DEPENDENCIES
 *   Uses the Google Chrome already installed on this machine in --headless mode
 *   rather than pulling in Puppeteer, which would download its own Chromium
 *   (~150 MB) into the repo for a task run a handful of times.
 *
 * THE AUTHENTICATION PROBLEM
 *   Every interesting ERP screen is behind a phone-OTP login, so a plain headless
 *   run only ever reaches /login. Two ways round it:
 *
 *   1. --profile <dir>  Reuse a real Chrome profile directory that is already
 *      signed in. Log in once with:
 *          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *            --user-data-dir="$HOME/chrome-dukaaon" http://localhost:3000/login
 *      complete the OTP, close the window, then pass the same directory here.
 *      The session cookie persists and headless picks it up.
 *
 *   2. Capture manually from a signed-in browser and drop PNGs into
 *      public/screenshots/ using the filenames listed in ROUTES below.
 *
 *   A brand-new seller account is a poor subject either way: every screen is an
 *   empty state. Use an account with realistic demo data.
 */

import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';

const run = promisify(execFile);

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT_DIR = path.resolve('public/screenshots');

/** Desktop-ish and retina-sharp without being enormous. */
const VIEWPORT = { width: 1440, height: 900, scale: 2 };

/**
 * Filenames here are the contract with app/sellers/page.tsx — if you rename one,
 * update SHOWCASE there too.
 */
const ROUTES = [
  { file: 'orders.png', route: '/wholesaler/orders', label: 'Retailer orders queue' },
  { file: 'inventory.png', route: '/erp/inventory/products', label: 'Inventory and warehouses' },
  { file: 'invoicing.png', route: '/erp/sales/invoices', label: 'GST invoicing' },
  { file: 'dashboard.png', route: '/dashboard', label: 'Business dashboard' },
];

const args = process.argv.slice(2);
const flag = name => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? null : args[i + 1] ?? true;
};

const baseUrl = (flag('url') || 'http://localhost:3000').replace(/\/$/, '');
const profileDir = flag('profile');
const placeholdersOnly = args.includes('--placeholders');

/** Brand palette, matched to www.dukaaon.in. */
const C = { primary: '#ff6b35', secondary: '#004e89', yellow: '#ffb703', teal: '#2a9d8f' };

/**
 * Schematic stand-in so the landing page renders correctly before real captures
 * exist. Intentionally abstract — bars and blocks, no invented numbers — so it
 * reads as a diagram and can never be mistaken for a real screenshot.
 */
function placeholderSvg(label) {
  const bars = [68, 44, 82, 30, 58, 74]
    .map(
      (h, i) =>
        `<rect x="${92 + i * 58}" y="${300 - h * 1.6}" width="34" height="${h * 1.6}" rx="6" fill="${
          i % 2 ? C.secondary : C.primary
        }" opacity="0.75"/>`
    )
    .join('');

  const rows = [0, 1, 2, 3]
    .map(
      i => `<g transform="translate(500,${168 + i * 42})">
        <rect width="360" height="30" rx="8" fill="#f3f4f6"/>
        <rect x="12" y="9" width="${120 - i * 14}" height="12" rx="6" fill="#d6dae1"/>
        <rect x="286" y="9" width="60" height="12" rx="6" fill="${
          [C.primary, C.secondary, C.teal, C.yellow][i]
        }" opacity="0.6"/>
      </g>`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750" role="img" aria-label="${label} preview">
  <rect width="1200" height="750" fill="#ffffff"/>
  <rect width="1200" height="64" fill="#f9fafb"/>
  <rect x="28" y="22" width="150" height="20" rx="10" fill="${C.primary}" opacity="0.85"/>
  <rect x="1010" y="20" width="162" height="24" rx="12" fill="#eef1f5"/>
  <rect x="0" y="64" width="220" height="686" fill="#fbfcfd"/>
  ${[0, 1, 2, 3, 4, 5]
    .map(
      i =>
        `<rect x="24" y="${100 + i * 40}" width="${150 - (i % 3) * 22}" height="14" rx="7" fill="#e4e7ec"/>`
    )
    .join('')}
  <text x="500" y="118" font-family="system-ui,sans-serif" font-size="26" font-weight="700" fill="#111827">${label}</text>
  <rect x="92" y="150" width="368" height="200" rx="12" fill="#fbfcfd" stroke="#e9ecf1"/>
  ${bars}
  ${rows}
  <text x="600" y="700" text-anchor="middle" font-family="system-ui,sans-serif" font-size="17" fill="#9ca3af">Placeholder — replace with a real screenshot</text>
</svg>`;
}

async function writePlaceholders() {
  await mkdir(OUT_DIR, { recursive: true });
  for (const { file, label } of ROUTES) {
    const svgName = file.replace(/\.png$/, '.svg');
    await writeFile(path.join(OUT_DIR, svgName), placeholderSvg(label), 'utf8');
    console.log(`  wrote public/screenshots/${svgName}`);
  }
  console.log('\nPlaceholders written. Replace them with real captures when you have a seeded account.');
}

async function capture() {
  await mkdir(OUT_DIR, { recursive: true });

  for (const { file, route, label } of ROUTES) {
    const target = `${baseUrl}${route}`;
    const out = path.join(OUT_DIR, file);

    const chromeArgs = [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      `--force-device-scale-factor=${VIEWPORT.scale}`,
      // Give the SPA time to fetch and paint before the shutter.
      '--virtual-time-budget=6000',
      `--screenshot=${out}`,
      ...(profileDir ? [`--user-data-dir=${profileDir}`] : []),
      target,
    ];

    try {
      await run(CHROME, chromeArgs, { timeout: 90_000 });
      console.log(`  captured ${file}  <-  ${route}   (${label})`);
    } catch (error) {
      console.error(`  FAILED ${file}  <-  ${route}: ${error.shortMessage || error.message}`);
    }
  }

  console.log(
    '\nCheck each PNG. If you see the login page instead of the app, the profile was not signed in —\n' +
      'see the --profile instructions in the header of this script.'
  );
}

if (placeholdersOnly) {
  await writePlaceholders();
} else {
  console.log(`Capturing from ${baseUrl}${profileDir ? ` using profile ${profileDir}` : ' (no profile: expect login pages)'}\n`);
  await capture();
}
