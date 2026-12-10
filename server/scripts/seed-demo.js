const bcrypt = require('bcryptjs');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const Event = require('../src/models/event');
const Organization = require('../src/models/organization');
const { registerParticipant } = require('../src/services/participant-registration');

const email = 'organizer@example.test';
const password = 'DemoFlow!2026';
const name = 'Demo Events Studio';
const phone = '+91 00000 00001';

async function demoOrganization() {
  const existing = await Organization.findOne({ email }).select('+passwordHash');
  if (existing) {
    if (!existing.isActive || !(await bcrypt.compare(password, existing.passwordHash))) {
      throw new Error('The demo email already belongs to a different or inactive account.');
    }
    return existing;
  }
  return Organization.create({ name, email, phone, passwordHash: await bcrypt.hash(password, 12) });
}

async function demoEvent(organization, title, status, daysFromNow) {
  const slug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + organization.id.slice(-8));
  const existing = await Event.findOne({ organizationId: organization.id, slug });
  if (existing) return existing;

  const date = new Date(Date.now() + daysFromNow * 86400000).toISOString().slice(0, 10);
  return Event.create({
    organizationId: organization.id,
    slug, name: title, description: 'A free sample event for exploring EventFlow.', category: 'Workshop',
    date, startTime: date + 'T10:00:00+05:30', endTime: date + 'T15:00:00+05:30', timeZone: 'Asia/Kolkata',
    eventMode: 'offline', venue: 'Demo Studio Hall',
    organizerDetails: { name: organization.name }, contactInformation: { email, phone },
    status, registrationsOpen: status === 'published', maxRegistrations: 25,
    ticketCategories: [
      { id: 'general', name: 'General', quantity: 20 },
      { id: 'student', name: 'Student Pass', quantity: 10 },
    ],
    landingPage: {
      heading: 'Make something together',
      highlights: ['Hands-on design lab', 'Community talks'],
      sections: [{ type: 'about', heading: 'About this workshop', description: 'Bring an idea and build a first prototype.' }],
    },
    formFields: [
      { id: 'name', label: 'Full name', type: 'text', required: true },
      { id: 'phone', label: 'Contact phone', type: 'phone' },
      { id: 'track', label: 'Workshop tracks', type: 'checkbox', options: ['Design lab', 'Community talks'] },
    ],
  });
}

async function seed() {
  if (process.env.NODE_ENV === 'production' || !/^[a-z0-9_-]+_demo$/i.test(process.env.MONGO_DB_NAME ?? '')) {
    throw new Error('Use a separate database name ending in _demo in a development environment.');
  }

  await connectDatabase();
  const organization = await demoOrganization();
  const event = await demoEvent(organization, 'Makers Summit', 'published', 30);
  await demoEvent(organization, 'Community Design Meetup', 'draft', 45);

  if (event.status === 'published' && event.registrationsOpen && event.endTime > new Date()) {
    for (const [index, [participantName, participantEmail, ticketCategoryId]] of [
      ['Asha Rao', 'asha@example.test', 'general'],
      ['Rahul Shah', 'rahul@example.test', 'student'],
    ].entries()) {
      await registerParticipant(event.slug, {
        ticketCategoryId,
        participantEmail,
        requestId: 'a1af7e3b-212f-45b7-8448-6d24cb8c871' + (index + 1),
        answers: [
          { fieldId: 'name', value: participantName },
          { fieldId: 'phone', value: '+91 00000 0000' + (index + 2) },
          { fieldId: 'track', value: ['Design lab'] },
        ],
      });
    }
  }

  console.log('Demo data is ready. Sign in as organizer@example.test.');
}

seed().catch((error) => {
  console.error(error.name === 'Error' ? error.message : 'Could not create demo data (' + error.name + ').');
  process.exitCode = 1;
}).finally(disconnectDatabase);
