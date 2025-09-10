// backend/src/util/dateFormat.js
// Shared date formatting helper for server-side HTML/PDF rendering.
// Uses settings.localization.dateFormat (supports: YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY).
// Falls back gracefully to ISO yyyy-mm-dd or the original value if parsing fails.

export function formatDateOut(value, settings) {
  if (!value) return '';
  try {
    // Accept already date-only strings; new Date('YYYY-MM-DD') is UTC parsed.
    const d = new Date(value);
    if (isNaN(d.getTime())) return value; // leave untouched if invalid
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const fmt = settings?.localization?.dateFormat;
    switch (fmt) {
      case 'DD/MM/YYYY': return `${dd}/${mm}/${yyyy}`;
      case 'MM/DD/YYYY': return `${mm}/${dd}/${yyyy}`;
      case 'YYYY-MM-DD':
      default: return `${yyyy}-${mm}-${dd}`;
    }
  } catch {
    return value;
  }
}
