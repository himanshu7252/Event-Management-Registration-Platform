const { z } = require('zod');
const { landingSectionTypes, landingLimits, landingColorPattern, landingFonts } = require('../models/landing-page');
const { optionalUrl } = require('./urls');

const id = z.string().trim().min(1, 'A stable ID is required.').max(80);
const heading = z.string().trim().min(1, 'Enter a heading or title.').max(landingLimits.heading);

function uniqueIds(items) {
  return new Set(items.map((item) => item.id)).size === items.length;
}

const itemSchema = z.strictObject({
  id,
  title: heading,
  description: z.string().trim().max(landingLimits.itemDescription).default(''),
});

const sectionSchema = z.strictObject({
  id,
  type: z.enum(landingSectionTypes),
  heading,
  description: z.string().trim().max(landingLimits.description).default(''),
  image: optionalUrl(['https:']).default(''),
  items: z.array(itemSchema).max(landingLimits.items).refine(uniqueIds, 'Item IDs must be unique.').default([]),
});

const color = z.string().trim().regex(landingColorPattern, 'Use a six-digit hex color, such as #008fbe.').toLowerCase();
const theme = z.strictObject({
  accent: color.optional(),
  background: color.optional(),
  text: color.optional(),
  font: z.enum(landingFonts).optional(),
}).refine((value) => Object.keys(value).length > 0, 'Provide at least one theme setting.');

const landingPageUpdateSchema = z.strictObject({
  revision: z.int().nonnegative(),
  sections: z.array(sectionSchema).max(landingLimits.sections).refine(uniqueIds, 'Section IDs must be unique.').optional(),
  heading: z.string().trim().max(landingLimits.heading).optional(),
  description: z.string().trim().max(landingLimits.description).optional(),
  highlights: z.array(z.string().trim().min(1, 'Enter highlight text.').max(landingLimits.heading))
    .max(landingLimits.highlights).optional(),
  banner: optionalUrl(['https:']),
  theme: theme.optional(),
}).refine((value) => Object.keys(value).length > 1, 'Provide at least one landing page setting.');

module.exports = { landingPageUpdateSchema };
