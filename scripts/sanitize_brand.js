#!/usr/bin/env node
/**
 * Sanitize legacy brand strings ("LUNVYR") from backup settings.json files
 * and optionally from uploaded PDF files.
 *
 * Usage:
 *   node scripts/sanitize_brand.js            # sanitize backup settings
 *   node scripts/sanitize_brand.js --delete-pdfs   # also delete PDFs containing legacy brand
 *   node scripts/sanitize_brand.js --strip-pdfs    # attempt in-place redaction (replace bytes with spaces) (experimental)
 *   node scripts/sanitize_brand.js --force-empty   # blank brand/company even if not equal to legacy token
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RELEASE_DIR = path.join(ROOT, 'release');
const BACKUPS_DIR = path.join(RELEASE_DIR, 'data', 'backups');
const UPLOADS_DIR = path.join(RELEASE_DIR, 'data', 'uploads');

const LEGACY = 'LUNVYR';
const args = process.argv.slice(2);
const DELETE_PDFS = args.includes('--delete-pdfs');
const STRIP_PDFS = args.includes('--strip-pdfs');
const FORCE_EMPTY = args.includes('--force-empty');

function sanitizeSettings() {
  let processed = 0, modified = 0; let errors = 0;
  if (!fs.existsSync(BACKUPS_DIR)) return { processed, modified, errors };
  for (const entry of fs.readdirSync(BACKUPS_DIR)) {
    const dir = path.join(BACKUPS_DIR, entry);
    if (!fs.statSync(dir).isDirectory()) continue;
    const settingsPath = path.join(dir, 'settings.json');
    if (!fs.existsSync(settingsPath)) continue;
    processed++;
    try {
      const data = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      let changed = false;
      for (const key of ['brand','company']) {
        if (data[key] !== undefined) {
          if (FORCE_EMPTY || (typeof data[key] === 'string' && data[key].toUpperCase() === LEGACY)) {
            data[key] = '';
            changed = true;
          }
        }
      }
      if (changed) {
        fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2));
        modified++;
      }
    } catch (e) {
      errors++;
    }
  }
  return { processed, modified, errors };
}

function sanitizePDFs() {
  if (!fs.existsSync(UPLOADS_DIR)) return { scanned:0, deleted:0, stripped:0 };
  let scanned=0, deleted=0, stripped=0;
  for (const file of fs.readdirSync(UPLOADS_DIR)) {
    if (!file.toLowerCase().endsWith('.pdf')) continue;
    const full = path.join(UPLOADS_DIR, file);
    let buf;
    try { buf = fs.readFileSync(full); } catch { continue; }
    scanned++;
    const idx = buf.indexOf(LEGACY);
    if (idx !== -1) {
      if (DELETE_PDFS) {
        fs.unlinkSync(full); deleted++; continue;
      } else if (STRIP_PDFS) {
        // Replace the ASCII token with same-length spaces to keep file length
        buf.fill(0x20, idx, idx + LEGACY.length);
        fs.writeFileSync(full, buf); stripped++; continue;
      }
    }
  }
  return { scanned, deleted, stripped };
}

const settingsResult = sanitizeSettings();
const pdfResult = (DELETE_PDFS || STRIP_PDFS) ? sanitizePDFs() : null;

console.log(JSON.stringify({ settings: settingsResult, pdfs: pdfResult, options: { DELETE_PDFS, STRIP_PDFS, FORCE_EMPTY } }, null, 2));
