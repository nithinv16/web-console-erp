#!/usr/bin/env node
// Fails (exit 1) if any git-tracked file contains a committed credential:
//   - a JWT whose payload has "role":"service_role" (Supabase service key)
//   - a Stripe live secret key (sk_live_...)
//   - an AWS access key id (AKIA...), except the AWS documentation example
//   - in .env*.example files: a long hex/base64 value assigned to *_SECRET / *_API_KEY /
//     *_TOKEN that is not an obvious placeholder
// No dependencies. Usage: node scripts/check-secrets.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 5 * 1024 * 1024;
const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp', '.tiff', '.psd',
  '.pdf', '.zip', '.gz', '.tgz', '.bz2', '.7z', '.rar', '.jar', '.apk', '.aab', '.ipa',
  '.ttf', '.otf', '.woff', '.woff2', '.eot', '.mp3', '.mp4', '.mov', '.wav', '.webm',
  '.pkl', '.joblib', '.h5', '.onnx', '.bin', '.so', '.dylib', '.dll', '.exe', '.wasm',
  '.sqlite', '.db', '.xlsx', '.xls', '.docx', '.pptx',
]);

const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g;
const STRIPE_RE = /sk_live_[0-9a-zA-Z]{20,}/g;
const AWS_RE = /AKIA[0-9A-Z]{16}/g;
const AWS_DOC_EXAMPLE = 'AKIAIOSFODNN7EXAMPLE';
const ENV_EXAMPLE_FILE_RE = /(^|\/)\.env[^/]*\.example$/;
const ENV_ASSIGN_RE = /^\s*(?:export\s+)?([A-Z0-9_]*(?:_SECRET|_API_KEY|_TOKEN))\s*=\s*(.*)$/;
const LONG_SECRET_VALUE_RE = /^(?:[0-9a-fA-F]{32,}|[A-Za-z0-9+/_-]{32,}={0,2})$/;
const PLACEHOLDER_RE = /your|xxx|placeholder|example|change|</i;
// Hyphen/underscore-joined lowercase words (e.g. "generate-with-openssl-rand-hex-32") are
// instructions, not secrets. Random secrets are hex, or mixed-case base64.
const PROSE_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/;
const isProse = (v) => PROSE_RE.test(v) && v.split(/[-_]/).some((w) => /[g-z]{3,}/.test(w));

function decodeJwtPayload(segment) {
  try {
    const json = Buffer.from(segment.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function redact(s) {
  return s.length <= 12 ? s : `${s.slice(0, 8)}…(${s.length} chars)`;
}

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .split('\0')
  .filter(Boolean)
  .filter((f) => !f.split('/').includes('node_modules'))
  .filter((f) => !BINARY_EXT.has(path.extname(f).toLowerCase()));

const findings = [];

for (const file of files) {
  let buf;
  try {
    const st = statSync(file);
    if (!st.isFile() || st.size > MAX_BYTES) continue;
    buf = readFileSync(file);
  } catch {
    continue; // tracked but deleted in the working tree, or a submodule
  }
  if (buf.subarray(0, 8000).includes(0)) continue; // binary
  const text = buf.toString('utf8');

  for (const m of text.matchAll(JWT_RE)) {
    const payload = decodeJwtPayload(m[1]);
    if (payload && payload.role === 'service_role') {
      findings.push({ file, line: lineOf(text, m.index), kind: 'Supabase service_role JWT', value: m[0] });
    }
  }
  for (const m of text.matchAll(STRIPE_RE)) {
    findings.push({ file, line: lineOf(text, m.index), kind: 'Stripe live secret key', value: m[0] });
  }
  for (const m of text.matchAll(AWS_RE)) {
    if (m[0] === AWS_DOC_EXAMPLE) continue;
    findings.push({ file, line: lineOf(text, m.index), kind: 'AWS access key id', value: m[0] });
  }
  if (ENV_EXAMPLE_FILE_RE.test(file)) {
    text.split(/\r?\n/).forEach((raw, i) => {
      const m = raw.match(ENV_ASSIGN_RE);
      if (!m) return;
      let value = m[2].replace(/\s+#.*$/, '').trim().replace(/^(['"])(.*)\1$/, '$2');
      if (!value || PLACEHOLDER_RE.test(value) || isProse(value)) return;
      if (LONG_SECRET_VALUE_RE.test(value)) {
        findings.push({ file, line: i + 1, kind: `secret-looking value for ${m[1]}`, value });
      }
    });
  }
}

if (findings.length) {
  console.error(`check-secrets: ${findings.length} potential secret(s) in tracked files:`);
  for (const f of findings) console.error(`  ${f.file}:${f.line}  ${f.kind}  ${redact(f.value)}`);
  console.error('Remove the value (rotate it if it was real) or replace it with a placeholder.');
  process.exit(1);
}
console.log(`check-secrets: OK (${files.length} tracked text files scanned)`);
