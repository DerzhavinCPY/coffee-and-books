import events from '../data/events.json' with { type: 'json' };
import { HttpError, validateFields, nameField, phoneField, dateField } from '../../../platform/server/index.mjs';

export const EVENT_TIME_ZONE = 'Europe/Moscow';

const calendarFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: EVENT_TIME_ZONE, calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
});

export function eventCalendarDate(instant) {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError('Укажите существующий момент времени.');
  }
  const parts = calendarFormatter.formatToParts(instant);
  const part = type => parts.find(item => item.type === type).value;
  return dateField(`${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`);
}

export function groupEvents(records, referenceDate) {
  const today = dateField(referenceDate);
  const groups = { upcoming: [], past: [], undated: [] };
  for (const record of records) {
    const event = structuredClone(record);
    try { event.date = dateField(event.date); }
    catch { event.date = null; }
    if (!Array.isArray(event.photos)) event.photos = [];
    const group = event.date === null ? 'undated' : event.date < today ? 'past' : 'upcoming';
    groups[group].push(event);
  }
  return groups;
}

export function getEvents() {
  return groupEvents(events, eventCalendarDate(new Date()));
}

export function validateRegistration(input) {
  return validateFields(input, { name: nameField, phone: phoneField });
}

export async function registerForEvent(eventId, input, storage) {
  const fields = validateRegistration(input);
  const event = events.find(item => item.id === eventId);
  if (!event) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Мероприятие не найдено.');
  if (!event.registrationOpen) {
    throw new HttpError(409, 'REGISTRATION_CLOSED', 'Регистрация на это мероприятие сейчас не открыта.');
  }
  const id = await storage.insert('eventRegistrations', {
    ...fields, eventId, createdAt: new Date().toISOString(),
  });
  return { id, status: 'saved' };
}
