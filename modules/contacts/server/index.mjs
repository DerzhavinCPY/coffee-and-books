import contacts from '../data/contacts.json' with { type: 'json' };
import { validateFields, nameField, contactField, messageField } from '../../../platform/server/index.mjs';

export function getContacts() { return structuredClone(contacts); }

export function validateFeedback(input) {
  return validateFields(input, { name: nameField, contact: contactField, message: messageField });
}

export async function createFeedback(input, storage) {
  const fields = validateFeedback(input);
  const id = await storage.insert('feedback', { ...fields, createdAt: new Date().toISOString() });
  return { id, status: 'saved' };
}
