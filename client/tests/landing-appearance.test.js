import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appearanceChanges, appearanceErrors, hasLowContrast, pageAppearance, renderTheme } from '../src/utils/landing-appearance.js';

test('uses a default text color for existing landing pages without adding an unrelated change', () => {
  const page = { theme: { accent: '#123ABC', background: '#f4fff0', font: 'serif' }, heading: 'Welcome' };
  const appearance = pageAppearance(page);
  assert.deepEqual(appearance.theme, { accent: '#123abc', background: '#f4fff0', text: '#18232b', font: 'serif' });
  appearance.heading = '';
  appearance.theme.font = 'mono';
  assert.deepEqual(appearanceChanges(appearance, page), { theme: { font: 'mono' }, heading: '' });
});

test('normalizes highlight edits and catches malformed colors and long highlights', () => {
  const page = { highlights: ['Workshop', 'Demonstrations'] };
  const appearance = pageAppearance(page);
  appearance.highlights = ' Workshop \n\n Demonstrations ';
  assert.deepEqual(appearanceChanges(appearance, page), {});
  appearance.highlights = 'x'.repeat(151);
  appearance.theme.background = 'red';
  const patch = appearanceChanges(appearance, page);
  assert.deepEqual(Object.keys(appearanceErrors(appearance, patch)), ['theme.background', 'highlights']);
  assert.equal(renderTheme(appearance.theme).background, '#151619');
  assert.equal(renderTheme().text, '#f5f8fa');
});

test('warns when the selected text and background have low contrast', () => {
  assert.equal(hasLowContrast({ text: '#ffffff', background: '#f4fff0' }), true);
  assert.equal(hasLowContrast({ text: '#000000', background: '#ffffff' }), false);
});
