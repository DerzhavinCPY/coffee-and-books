import description from '../data/description.json' with { type: 'json' };
import slides from '../data/slides.json' with { type: 'json' };
import { getContacts } from '../../contacts/server/index.mjs';
import { getEvents } from '../../events/server/index.mjs';

export function getSite() {
  const siteSlides = structuredClone(slides);
  const nextEvent = getEvents().upcoming[0];
  if (nextEvent) {
    siteSlides.push({
      id: 'event-' + nextEvent.id,
      label: 'События',
      title: nextEvent.title,
      description: [nextEvent.date.split('-').reverse().join('.'), nextEvent.time, nextEvent.description]
        .filter(Boolean).join(' · '),
      href: '/events',
      link: 'Посмотреть события',
    });
  }
  return {
    name: 'Кофе и Книги',
    description: [...description],
    contacts: getContacts(),
    slides: siteSlides,
  };
}
