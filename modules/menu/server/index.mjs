import catalog from '../data/items.json' with { type: 'json' };
import { HttpError } from '../../../platform/server/index.mjs';

const categories = [{ id: 'coffee', label: 'Кофе' }, { id: 'desserts', label: 'Десерты' }];
const availabilityFilters = [{ id: 'vegan', label: 'Веганское' }, { id: 'lactose-free', label: 'Безлактозное' }];

export function getMenu(parameters = new URLSearchParams()) {
  const category = parameters.get('category');
  const availability = parameters.get('availability');
  if (category && !categories.some(item => item.id === category)) {
    throw new HttpError(400, 'INVALID_CATEGORY', 'Указана неизвестная категория меню.');
  }
  if (availability && !availabilityFilters.some(item => item.id === availability)) {
    throw new HttpError(400, 'INVALID_AVAILABILITY', 'Указан неизвестный вариант фильтра.');
  }
  const items = catalog.items.filter(item => (!category || item.category === category) &&
    (!availability || (availability === 'vegan' ? item.vegan === true : item.lactoseFree === true)));
  return { items: structuredClone(items), categories: structuredClone(categories), availabilityFilters: structuredClone(availabilityFilters) };
}
