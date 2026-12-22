import test from 'node:test';
import assert from 'node:assert/strict';
import { request, ApiError, safeUrl } from '../http.mjs';

test('HTTP-клиент сохраняет структуру запроса и подтверждённого ответа', async () => {
  const original = globalThis.fetch;
  try {
    let received;
    globalThis.fetch = async (path, options) => {
      received = { path, options };
      return Response.json({ data: { id: 'review-1', status: 'saved' }, meta: { storage: 'ready' } });
    };
    const result = await request('/api/reviews', { method: 'POST', body: { name: 'Читатель', text: 'Текст отзыва' } });
    assert.equal(received.path, '/api/reviews');
    assert.equal(received.options.method, 'POST');
    assert.equal(received.options.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(received.options.body), { name: 'Читатель', text: 'Текст отзыва' });
    assert.equal(result.data.status, 'saved');
    assert.equal(result.meta.storage, 'ready');
  } finally { globalThis.fetch = original; }
});

test('Недоступная база не становится успешным сохранением', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Сохранение временно недоступно.' } }, { status: 503 });
    await assert.rejects(request('/api/bookings', { method: 'POST', body: {} }), error => error instanceof ApiError && error.status === 503 && error.message === 'Сохранение временно недоступно.');
  } finally { globalThis.fetch = original; }
});

test('Ошибки полей доступны форме, некорректный ответ не считается успехом', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ error: { message: 'Проверьте телефон.', fields: { phone: 'Укажите телефон' } } }, { status: 422 });
    await assert.rejects(request('/api/bookings'), error => error.fields.phone === 'Укажите телефон');
    globalThis.fetch = async () => new Response('<html>Ошибка</html>', { status: 200 });
    await assert.rejects(request('/api/reviews'), ApiError);
    globalThis.fetch = async () => Response.json({ status: 'saved' });
    await assert.rejects(request('/api/reviews'), ApiError);
  } finally { globalThis.fetch = original; }
});

test('Сетевые ошибки и отмена запроса различаются', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError('network'); };
    await assert.rejects(request('/api/site'), error => error instanceof ApiError && error.status === 0);
    globalThis.fetch = async () => { throw new DOMException('cancelled', 'AbortError'); };
    await assert.rejects(request('/api/site'), error => error.name === 'AbortError');
  } finally { globalThis.fetch = original; }
});

test('Адреса изображений и ссылок не исполняют посторонние протоколы', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('//example.org/image.jpg'), null);
  assert.equal(safeUrl('data:text/html,hello'), null);
  assert.equal(safeUrl('/images/book.webp'), '/images/book.webp');
  assert.equal(safeUrl('https://example.org/books'), 'https://example.org/books');
});
