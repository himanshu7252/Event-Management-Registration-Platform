const { z } = require('zod');
const { landingSectionTypes, landingLimits } = require('../models/landing-page');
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

const landingSectionsSchema = z.strictObject({
  revision: z.int().nonnegative(),
  sections: z.array(sectionSchema).max(landingLimits.sections).refine(uniqueIds, 'Section IDs must be unique.'),
});

module.exports = { landingSectionsSchema };
