const { Schema } = require('mongoose');
const { stableId, limitedUniqueIds } = require('./fields');

const landingSectionTypes = ['hero', 'about', 'schedule', 'speakers', 'sponsors', 'venue', 'faq', 'contact'];
const landingLimits = { sections: 24, items: 30, highlights: 12, heading: 150, description: 5000, image: 1000, itemDescription: 1500 };
const landingColorPattern = /^#[a-f0-9]{6}$/i;
const landingFonts = ['sans', 'serif', 'mono'];
const embedded = { _id: false };

const landingItemSchema = new Schema({
  id: stableId(),
  title: { type: String, required: true, trim: true, maxlength: landingLimits.heading },
  description: { type: String, trim: true, maxlength: landingLimits.itemDescription },
}, embedded);

const landingSectionSchema = new Schema({
  id: stableId(),
  type: { type: String, required: true, enum: landingSectionTypes },
  heading: { type: String, required: true, trim: true, maxlength: landingLimits.heading },
  description: { type: String, trim: true, maxlength: landingLimits.description },
  image: { type: String, trim: true, maxlength: landingLimits.image },
  items: { type: [landingItemSchema], validate: limitedUniqueIds(landingLimits.items) },
}, embedded);

const landingPageSchema = new Schema({
  heading: { type: String, trim: true, maxlength: landingLimits.heading },
  description: { type: String, trim: true, maxlength: landingLimits.description },
  highlights: [{ type: String, trim: true, maxlength: landingLimits.heading }],
  banner: { type: String, trim: true, maxlength: landingLimits.image },
  theme: {
    accent: { type: String, match: landingColorPattern, default: '#5439ad' },
    background: { type: String, match: landingColorPattern, default: '#f8f7fc' },
    text: { type: String, match: landingColorPattern, default: '#211a32' },
    font: { type: String, enum: landingFonts, default: 'sans' },
  },
  sections: { type: [landingSectionSchema], validate: limitedUniqueIds(landingLimits.sections) },
}, embedded);

module.exports = { landingPageSchema, landingSectionTypes, landingLimits, landingColorPattern, landingFonts };
