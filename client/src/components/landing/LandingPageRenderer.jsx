import { CalendarDays, MapPin, Video } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { imageFileError, isHttpsImageUrl } from '../../utils/images.js';
import { landingFonts, renderTheme, themeColorScheme } from '../../utils/landing-appearance.js';
import '../../styles/landing-renderer.css';

function SectionImage({ url, file, label, className = 'landing-image' }) {
  const image = useRef(null);
  const previewFile = file && !imageFileError(file) ? file : undefined;
  useEffect(() => {
    if (!previewFile) return;
    const objectUrl = URL.createObjectURL(previewFile);
    image.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [previewFile]);

  const src = isHttpsImageUrl(url) ? url : undefined;
  if (!previewFile && !src) return null;
  return <img key={previewFile ? 'local' : 'remote'} ref={image} className={className}
    src={previewFile ? undefined : src} alt={label} loading="lazy" referrerPolicy="no-referrer" />;
}

function ItemCards({ items }) {
  if (!items?.length) return null;
  return (
    <ul className="landing-item-grid">
      {items.map((item) => (
        <li key={item.id}>
          <h3>{item.title}</h3>
          {item.description && <p>{item.description}</p>}
        </li>
      ))}
    </ul>
  );
}

function SectionContent({ section, file, children, fallback }) {
  return (
    <section className="landing-section">
      <h2>{section.heading}</h2>
      {(section.description || fallback) && <p>{section.description || fallback}</p>}
      <SectionImage url={section.image} file={file} label={section.heading} />
      {children}
    </section>
  );
}

function HeroSection({ section = {}, event, page, primary, file, bannerFile }) {
  const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: event.timeZone || 'UTC',
  }).format(new Date(event.startTime));
  const Heading = primary ? 'h1' : 'h2';
  const heading = (primary && page.heading?.trim()) || section.heading?.trim() || event.name;
  const description = (primary && page.description?.trim()) || section.description?.trim() || event.description;
  const highlights = primary ? page.highlights || [] : [];
  const banner = primary && isHttpsImageUrl(page.banner) ? page.banner : undefined;
  const previewBanner = primary && !imageFileError(bannerFile) ? bannerFile : undefined;
  const venue = event.eventMode === 'online' ? 'Online event' : event.venue;
  return (
    <section className="landing-section landing-hero">
      <SectionImage url={banner || section.image || event.banner} file={previewBanner || (banner ? undefined : file)} label={heading} />
      <div className="landing-hero-copy">
        {primary && <SectionImage url={event.logo} label={event.name + ' logo'} className="landing-event-logo" />}
        <Heading>{heading}</Heading>
        <p>{description}</p>
        <div className="landing-hero-meta">
          <span><CalendarDays size={17} aria-hidden="true" /><time dateTime={event.startTime}>{date}</time></span>
          {venue && <span>{event.eventMode === 'online' ? <Video size={17} aria-hidden="true" /> : <MapPin size={17} aria-hidden="true" />}{venue}</span>}
        </div>
        {highlights.length > 0 && <ul className="landing-highlights" aria-label="Highlights">
          {highlights.map((highlight, index) => <li key={index}>{highlight}</li>)}
        </ul>}
        <ItemCards items={section.items || []} />
      </div>
    </section>
  );
}

function CardSection({ section, file }) {
  return <SectionContent section={section} file={file}><ItemCards items={section.items} /></SectionContent>;
}

function ScheduleSection({ section, file }) {
  return (
    <SectionContent section={section} file={file}>
      {section.items?.length > 0 && (
        <ol className="landing-schedule">
          {section.items.map((item) => <li key={item.id}><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}</li>)}
        </ol>
      )}
    </SectionContent>
  );
}

function VenueSection({ section, event, file }) {
  const venue = event.eventMode === 'online' ? 'Online event' : event.venue;
  return <SectionContent section={section} file={file} fallback={venue}><ItemCards items={section.items} /></SectionContent>;
}

function FaqSection({ section, file }) {
  return (
    <SectionContent section={section} file={file}>
      {section.items?.length > 0 && <div className="landing-faq">
        {section.items.map((item) => (
          <details key={item.id}><summary>{item.title}</summary>{item.description && <p>{item.description}</p>}</details>
        ))}
      </div>}
    </SectionContent>
  );
}

function ContactSection({ section, event, file }) {
  const { email, phone } = event.contactInformation || {};
  return (
    <SectionContent section={section} file={file}>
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

export default function LandingPageRenderer({ event, page = event.landingPage || {}, imageFiles = {}, bannerFile, children }) {
  const theme = renderTheme(page.theme);
  const sections = page.sections || [];
  const heroIndex = sections.findIndex((section) => section.type === 'hero');
  const colorScheme = themeColorScheme(theme.background);
  const style = {
    colorScheme,
    '--landing-primary': theme.accent,
    '--landing-background': theme.background,
    '--landing-text': theme.text,
    '--landing-font': landingFonts[theme.font].family,
  };
  return (
    <article className="landing-page" data-bs-theme={colorScheme} style={style}>
      <div className="landing-renderer">
        {heroIndex === -1 && <HeroSection event={event} page={page} primary bannerFile={bannerFile} />}
        {sections.map((section, index) => {
          const Section = renderers[section.type];
          return Section && <Section key={section.id} section={section} event={event} page={page}
            file={imageFiles[section.id]} primary={index === heroIndex} bannerFile={bannerFile} />;
        })}
        {children}
      </div>
    </article>
  );
}
