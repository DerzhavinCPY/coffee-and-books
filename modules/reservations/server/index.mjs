import {
  validateFields, dateField, timeField, guestsField, nameField, phoneField, emailField, monthField,
} from '../../../platform/server/index.mjs';
import { confirmBooking } from '../../notifications/server/index.mjs';

export function getCalendar(month) {
  return { month: monthField(month), days: [], availabilityKnown: false };
}

export function validateBooking(input) {
  return validateFields(input, {
    date: dateField, time: timeField, guests: guestsField, name: nameField, phone: phoneField, email: emailField,
  });
}

export async function createBooking(input, storage, adapter) {
  const fields = validateBooking(input);
  const id = await storage.insert('bookingRequests', {
    ...fields, createdAt: new Date().toISOString(), status: 'confirmed',
  });
  const { confirmation, recorded } = await confirmBooking(id, fields, storage, adapter);
  return {
    data: { id, status: 'confirmed', confirmation },
    meta: { confirmationTracking: recorded ? 'saved' : 'unavailable' },
  };
}
