import { HttpError } from '../../../platform/server/index.mjs';

const categories = [{ id: 'coffee', label: 'Кофе' }, { id: 'desserts', label: 'Десерты' }];

export function getMenu(parameters = new URLSearchParams()) {
  const category = parameters.get('category');
  if (category && !categories.some(item => item.id === category)) {
    throw new HttpError(400, 'INVALID_CATEGORY', 'Указана неизвестная категория меню.');
  }
  if (parameters.get('availability')) {
    throw new HttpError(400, 'AVAILABILITY_NOT_CONFIGURED', 'Признаки позиций меню пока не определены.');
  }
  return { items: [], categories: structuredClone(categories), availabilityFilters: [] };
}
