import { imageFileError, isHttpsImageUrl } from './images.js';

export const sectionLimit = 24;
export const itemLimit = 30;

export const sectionKinds = {
  hero: { label: 'Hero', item: 'Highlight' },
  about: { label: 'About the event', item: 'Detail' },
  schedule: { label: 'Event schedule', item: 'Session' },
  speakers: { label: 'Speakers and guests', item: 'Speaker or guest' },
  sponsors: { label: 'Sponsors', item: 'Sponsor' },
  venue: { label: 'Venue details', item: 'Venue detail' },
  faq: { label: 'FAQs', item: 'Question' },
  contact: { label: 'Contact information', item: 'Contact detail' },
};

export function eventSections(event) {
  return (event.landingPage?.sections || []).map((section) => ({
    id: section.id,
    type: section.type,
    heading: section.heading,
    description: section.description || '',
    image: section.image || '',
    items: (section.items || []).map((item) => ({ id: item.id, title: item.title, description: item.description || '' })),
  }));
}

export function newSection(type, eventName) {
  return {
    id: crypto.randomUUID(),
    type,
    heading: type === 'hero' ? eventName : sectionKinds[type].label,
    description: '',
    image: '',
    items: [],
  };
}

export function sectionErrors(sections, files) {
  const errors = {};
  sections.forEach((section, index) => {
    const path = `sections.${index}`;
    if (!section.heading.trim()) errors[`${path}.heading`] = 'Enter a section heading.';
    const file = files[section.id];
    const fileIssue = imageFileError(file);
    if (fileIssue) errors[`${path}.image`] = fileIssue;
    else if (!file && section.image.trim() && !isHttpsImageUrl(section.image.trim())) {
      errors[`${path}.image`] = 'Enter an HTTPS image URL.';
    }
    section.items.forEach((item, itemIndex) => {
      if (!item.title.trim()) errors[`${path}.items.${itemIndex}.title`] = 'Enter a title.';
    });
  });
  return errors;
}
