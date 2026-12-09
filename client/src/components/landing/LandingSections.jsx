import { CalendarDays, MapPin, Video } from 'lucide-react';
import { isHttpsImageUrl } from '../../utils/images.js';

function SectionImage({ url, label }) {
  return isHttpsImageUrl(url) && (
    <img className="landing-image" src={url} alt={label} loading="lazy" referrerPolicy="no-referrer" />
  );
}

function ItemCards({ items }) {
  if (!items.length) return null;
  return (
    <ul className="landing-item-grid">
      {items.map((item) => (
        <li key={item.id}>
          <h4>{item.title}</h4>
          {item.description && <p>{item.description}</p>}
        </li>
      ))}
    </ul>
  );
}

function SectionContent({ section, children, fallback }) {
  return (
    <section className="landing-section">
      <h3>{section.heading}</h3>
      {(section.description || fallback) && <p>{section.description || fallback}</p>}
      <SectionImage url={section.image} label={section.heading} />
      {children}
    </section>
  );
}

function HeroSection({ section, event }) {
  const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: event.timeZone || 'UTC',
  }).format(new Date(event.startTime));
  const venue = event.eventMode === 'online' ? 'Online event' : event.venue;
  return (
    <section className="landing-section landing-hero">
      <SectionImage url={section.image || event.landingPage?.banner || event.banner} label={section.heading} />
      <div className="landing-hero-copy">
        <h3>{section.heading}</h3>
        <p>{section.description || event.description}</p>
        <div className="landing-hero-meta">
          <span><CalendarDays size={17} aria-hidden="true" /><time dateTime={event.startTime}>{date}</time></span>
          {venue && <span>{event.eventMode === 'online' ? <Video size={17} aria-hidden="true" /> : <MapPin size={17} aria-hidden="true" />}{venue}</span>}
        </div>
        <ItemCards items={section.items} />
      </div>
    </section>
  );
}

function CardSection({ section }) {
  return <SectionContent section={section}><ItemCards items={section.items} /></SectionContent>;
}

function ScheduleSection({ section }) {
  return (
    <SectionContent section={section}>
      {section.items.length > 0 && (
        <ol className="landing-schedule">
          {section.items.map((item) => <li key={item.id}><h4>{item.title}</h4>{item.description && <p>{item.description}</p>}</li>)}
        </ol>
      )}
    </SectionContent>
  );
}

function VenueSection({ section, event }) {
  const venue = event.eventMode === 'online' ? 'Online event' : event.venue;
  return <SectionContent section={section} fallback={venue}><ItemCards items={section.items} /></SectionContent>;
}

function FaqSection({ section }) {
  return (
    <SectionContent section={section}>
      {section.items.length > 0 && <div className="landing-faq">
        {section.items.map((item) => (
          <details key={item.id}><summary>{item.title}</summary>{item.description && <p>{item.description}</p>}</details>
        ))}
      </div>}
    </SectionContent>
  );
}

function ContactSection({ section, event }) {
  const { email, phone } = event.contactInformation || {};
  return (
    <SectionContent section={section}>
      {(email || phone) && <ul className="landing-contact">
        {email && <li><strong>Email</strong><span>{email}</span></li>}
        {phone && <li><strong>Phone</strong><span>{phone}</span></li>}
      </ul>}
      <ItemCards items={section.items} />
    </SectionContent>
  );
}

const renderers = {
  hero: HeroSection,
  about: CardSection,
  schedule: ScheduleSection,
  speakers: CardSection,
  sponsors: CardSection,
  venue: VenueSection,
  faq: FaqSection,
  contact: ContactSection,
};

export default function LandingSections({ event, sections }) {
  return <div className="landing-renderer">
    {sections.map((section) => {
      const Section = renderers[section.type];
      return Section ? <Section key={section.id} section={section} event={event} /> : null;
    })}
  </div>;
}
