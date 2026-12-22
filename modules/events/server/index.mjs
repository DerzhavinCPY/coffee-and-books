import events from '../data/events.json' with { type: 'json' };
import { HttpError, validateFields, nameField, phoneField } from '../../../platform/server/index.mjs';

export function getEvents() {
  return { upcoming: [], past: [], undated: structuredClone(events) };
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
