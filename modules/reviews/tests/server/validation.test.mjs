import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReview } from '../../server/index.mjs';

test('отзыв принимает только имя и текст', () => {
  assert.deepEqual(validateReview({ name: ' Посетитель ', text: ' Текст ', rating: 5 }), {
    name: 'Посетитель', text: 'Текст',
  });
  for (const input of [{}, { name: {}, text: 'Текст' }, { name: 'Имя', text: '' },
    { name: 'Имя', text: 'а'.repeat(5001) }]) {
    assert.throws(() => validateReview(input), { status: 422 });
  }
});
