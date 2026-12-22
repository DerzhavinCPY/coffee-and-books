import description from '../data/description.json' with { type: 'json' };
import slides from '../data/slides.json' with { type: 'json' };
import { getContacts } from '../../contacts/server/index.mjs';

export function getSite() {
  return {
    name: 'Кофе и Книги',
    description: [...description],
    contacts: getContacts(),
    slides: structuredClone(slides),
  };
}
