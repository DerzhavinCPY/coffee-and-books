import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFeedback } from '../../server/index.mjs';

test('обратная связь принимает явно выбранные поля', () => {
  assert.deepEqual(validateFeedback({ name: 'Посетитель', contact: 'visitor@example.test', message: 'Вопрос', other: 1 }), {
    name: 'Посетитель', contact: 'visitor@example.test', message: 'Вопрос',
  });
  for (const change of [{ name: '' }, { contact: [] }, { message: '' }]) {
    assert.throws(() => validateFeedback({ name: 'Посетитель', contact: 'Контакт', message: 'Вопрос', ...change }), { status: 422 });
  }
});
