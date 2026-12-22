import sourceReviews from '../data/reviews.json' with { type: 'json' };
import { validateFields, nameField, messageField } from '../../../platform/server/index.mjs';

export function validateReview(input) {
  return validateFields(input, { name: nameField, text: messageField });
}

export async function getReviews(storage) {
  let rows = [];
  if (storage.state === 'ready') {
    try { rows = await storage.readReviews(); } catch { rows = []; }
  }
  return { items: [...structuredClone(sourceReviews), ...rows.map(row => ({
    id: row._id.toString(), name: row.name, text: row.text, createdAt: row.createdAt,
  }))] };
}

export async function createReview(input, storage) {
  const fields = validateReview(input);
  const id = await storage.insert('reviews', { ...fields, createdAt: new Date().toISOString() });
  return { id, status: 'saved' };
}
