// backend/src/util/typography.js
// Shared helpers to unify document typography & color variables.

export function fontAssets(settings = {}) {
  const map = {
    'Cinzel': 'Cinzel:wght@400;500;600;700;900',
    'Merriweather': 'Merriweather:wght@300;400;700',
    'Playfair Display': 'Playfair+Display:wght@400;500;600;700',
    'Libre Baskerville': 'Libre+Baskerville:wght@400;700',
    'Cormorant Garamond': 'Cormorant+Garamond:wght@400;500;600;700',
    'Inter': 'Inter:wght@300;400;500;600;700',
    'Roboto': 'Roboto:wght@300;400;500;700',
    'Lato': 'Lato:wght@300;400;700',
    'Source Sans 3': 'Source+Sans+3:wght@300;400;600;700',
    'Montserrat': 'Montserrat:wght@400;500;600;700',
    'Poppins': 'Poppins:wght@400;500;600;700',
    'Raleway': 'Raleway:wght@300;400;500;600;700',
    'Nunito': 'Nunito:wght@300;400;600;700',
    'Open Sans': 'Open+Sans:wght@300;400;600;700'
  };
  const raw = [settings.fontTitle, settings.fontSubtitle, settings.fontBody, settings.fontAccent].filter(Boolean);
  const baseNames = [...new Set(raw.map(f => (f || '').split(',')[0].replace(/"/g, '').trim()))];
  const families = baseNames.map(n => map[n]).filter(Boolean);
  if (!families.length) return '';
  return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${families.map(f => 'family=' + f).join('&')}&display=swap" rel="stylesheet">`;
}

export function resolveFonts(settings = {}) {
  const titleFont = settings.fontTitle || 'Cinzel, serif';
  const bodyFont = settings.fontBody || 'Inter, system-ui, sans-serif';
  const subtitleFont = settings.fontSubtitle || titleFont;
  const accentFont = settings.fontAccent || titleFont;
  return { titleFont, bodyFont, subtitleFont, accentFont };
}

export function resolveColorVars(settings = {}) {
  return {
    backgroundColor: settings.backgroundColor || '#ffffff',
    surfaceColor: settings.surfaceColor || '#ffffff',
    textColor: settings.textColor || '#111',
    textMutedColor: settings.textMutedColor || '#6b7280',
    borderColor: settings.borderColor || '#e5e7eb',
    brandColor: settings.brandColor || '#111827',
    accentColor: settings.accentColor || settings.brandColor || '#c4a962'
  };
}
