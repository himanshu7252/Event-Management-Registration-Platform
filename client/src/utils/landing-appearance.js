export const landingFonts = {
  sans: { label: 'Sans serif', family: 'system-ui, sans-serif' },
  serif: { label: 'Serif', family: 'Georgia, serif' },
  mono: { label: 'Monospace', family: 'ui-monospace, monospace' },
};

const defaultTheme = { accent: '#008fbe', background: '#151619', text: '#f5f8fa', font: 'sans' };
export const colorLabels = { accent: 'Primary color', background: 'Background color', text: 'Text color' };
export const highlightLimit = 12;
export const headingLimit = 150;
export const isHexColor = (value) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value.trim());

export function renderTheme(theme = {}) {
  const color = (key) => isHexColor(theme[key]) ? theme[key].trim().toLowerCase() : defaultTheme[key];
  const background = color('background');
  const text = isHexColor(theme.text) ? color('text') : (themeColorScheme(background) === 'dark' ? defaultTheme.text : '#18232b');
  return {
    accent: color('accent'),
    background,
    text,
    font: Object.hasOwn(landingFonts, theme.font) ? theme.font : defaultTheme.font,
  };
}

export function pageAppearance(page = {}) {
  return {
    theme: renderTheme(page.theme),
    heading: page.heading || '',
    description: page.description || '',
    banner: page.banner || '',
    highlights: (page.highlights || []).join('\n'),
  };
}

export function highlightLines(value) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function appearanceChanges(appearance, storedPage) {
  const stored = pageAppearance(storedPage);
  const theme = Object.fromEntries(Object.entries(appearance.theme).filter(([key, value]) => (
    value.trim().toLowerCase() !== stored.theme[key]
  )));
  const patch = {};
  if (Object.keys(theme).length) patch.theme = theme;
  for (const key of ['heading', 'description', 'banner']) {
    if (appearance[key].trim() !== stored[key]) patch[key] = appearance[key].trim();
  }
  const highlights = highlightLines(appearance.highlights);
  if (JSON.stringify(highlights) !== JSON.stringify(highlightLines(stored.highlights))) patch.highlights = highlights;
  return patch;
}

export function appearanceErrors(appearance, patch) {
  const errors = {};
  for (const key of Object.keys(colorLabels)) {
    if (!isHexColor(appearance.theme[key])) errors['theme.' + key] = 'Enter a six-digit hex color, such as #008fbe.';
  }
  if (patch.highlights?.length > highlightLimit) errors.highlights = 'Use up to 12 highlights.';
  else if (patch.highlights?.some((line) => line.length > headingLimit)) errors.highlights = 'Keep each highlight to 150 characters.';
  return errors;
}

function luminance(color) {
  const channels = [1, 3, 5].map((index) => {
    const value = Number.parseInt(color.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function themeColorScheme(background) {
  return luminance(background) < 0.179 ? 'dark' : 'light';
}

export function hasLowContrast(theme) {
  if (!isHexColor(theme.text) || !isHexColor(theme.background)) return false;
  const text = luminance(theme.text.trim());
  const background = luminance(theme.background.trim());
  return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05) < 4.5;
}
