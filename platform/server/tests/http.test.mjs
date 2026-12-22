import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startServer } from '../index.mjs';
import { createStorage } from '../storage.mjs';

const staticDir = fileURLToPath(new URL('./fixtures/', import.meta.url));

test('HTTP API: исходное чтение, ошибки форм и отсутствие базы', async t => {
  const running = await startServer({
    host: '127.0.0.1', port: 0, mongoUri: '', databaseName: '', staticDir,
  });
  t.after(() => running.close());
  const request = async (pathname, options) => {
    const response = await fetch(running.url + pathname, options);
    return { status: response.status, body: await response.json() };
  };
  const post = (pathname, body) => request(pathname, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  await t.test('health отделяет работающий сервер от неподключённой базы', async () => {
    const result = await request('/api/health');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data, { server: 'ok', database: 'not_configured' });
  });
  await t.test('исходные контакты и описание доступны без базы', async () => {
    const result = await request('/api/site');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.contacts.city, 'Калуга');
    assert.equal(result.body.data.contacts.address, 'СНТ Мичуринец, 2-я Автозаводская улица, 15');
    const map = new URL(result.body.data.contacts.mapUrl);
    assert.equal(map.origin, 'https://yandex.ru');
    assert.equal(map.pathname, '/map-widget/v1/');
    assert.equal(map.searchParams.get('ouri'), 'ymapsbm1://geo?data=IgoNVJYQQhURh1pC');
    assert.equal(result.body.data.description.length, 3);
    assert.deepEqual(result.body.data.slides.slice(0, 2), [{
      id: 'mango-chia', label: 'Новинки меню', title: 'Манго Чиа',
      description: 'Семена чиа, кокосовое молоко, манго и клубника. Порция 173 г — 340 ₽.',
      href: '/menu', link: 'Посмотреть меню',
    }, {
      id: 'coffee-discount-2026-12', label: 'Акции', title: 'Скидка 10% на кофе до 31.12.2026',
      description: 'Скидка на кофе до 31 декабря 2026 года.', href: '/menu', link: 'Посмотреть меню',
    }]);
    const program = await request('/api/events');
    const nextEvent = program.body.data.upcoming[0];
    const eventSlides = result.body.data.slides.filter(slide => slide.label === 'События');
    assert.equal(eventSlides.length, nextEvent ? 1 : 0);
    if (nextEvent) {
      assert.deepEqual(eventSlides[0], {
        id: 'event-' + nextEvent.id, label: 'События', title: nextEvent.title,
        description: [nextEvent.date.split('-').reverse().join('.'), nextEvent.time, nextEvent.description]
          .filter(Boolean).join(' · '),
        href: '/events', link: 'Посмотреть события',
      });
    }
    result.body.data.slides[0].title = 'Изменённая новинка';
    assert.equal((await request('/api/site')).body.data.slides[0].title, 'Манго Чиа');
    assert.equal(result.body.meta.storage, 'not_configured');
  });
  await t.test('отзывы не подменяют отсутствующие записи пользователя', async () => {
    const result = await request('/api/reviews');
    assert.deepEqual(result.body.data.items.map(item => item.name), ['Марина', 'Ольга', 'Сергей']);
    assert.ok(result.body.data.items.every(item => item.createdAt === null));
  });
  await t.test('проверенное меню, согласованная программа и неизвестная вместимость', async () => {
    const menu = await request('/api/menu');
    assert.equal(menu.body.data.items.find(item => item.id === 'espresso').priceRub, 179);
    assert.deepEqual(menu.body.data.availabilityFilters.map(item => item.id), ['vegan', 'lactose-free']);
    const events = await request('/api/events');
    assert.equal(events.body.data.undated.length, 0);
    const program = Object.values(events.body.data).flat();
    assert.equal(program.length, 4);
    assert.equal(program.filter(item => item.registrationOpen).length, 3);
    assert.deepEqual(program.find(item => item.id === 'readers-meeting-2026-12-19').photos, [{
      asset: 'literary-meeting', alt: 'Книжная встреча', caption: 'Фотоиллюстрация',
    }]);
    const calendar = await request('/api/bookings/calendar?month=2026-12');
    assert.deepEqual(calendar.body.data, { month: '2026-12', days: [], availabilityKnown: false });
  });
  await t.test('валидные формы не сообщают об успехе без MongoDB', async () => {
    const bodies = [
      ['/api/reviews', { name: 'Посетитель', text: 'Текст отзыва' }],
      ['/api/feedback', { name: 'Посетитель', contact: 'visitor@example.test', message: 'Вопрос' }],
      ['/api/bookings', { name: 'Посетитель', phone: '+79990000000', email: 'visitor@example.test', guests: 2, date: '2027-01-03', time: '12:00' }],
      ['/api/events/author-evening-2026-12-24/registrations', { name: 'Посетитель', phone: '+79990000000' }],
    ];
    for (const [pathname, body] of bodies) {
      const result = await post(pathname, body);
      assert.equal(result.status, 503);
      assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
      assert.equal(result.body.data, undefined);
    }
    const reviews = await request('/api/reviews');
    assert.equal(reviews.body.data.items.length, 3);
  });
  await t.test('ошибки полей проверяются до обращения к базе', async () => {
    for (const pathname of ['/api/reviews', '/api/feedback', '/api/bookings', '/api/events/author-evening-2026-12-24/registrations']) {
      const result = await post(pathname, {});
      assert.equal(result.status, 422);
      assert.ok(result.body.error.fields.name);
    }
  });
  await t.test('отсутствующее событие и закрытая регистрация различаются', async () => {
    const body = { name: 'Посетитель', phone: '+79990000000' };
    assert.equal((await post('/api/events/unknown/registrations', body)).status, 404);
    assert.equal((await post('/api/events/readers-meeting-2026-12-19/registrations', body)).status, 409);
  });
  await t.test('email брони обязателен и проверяется до записи или SMTP', async () => {
    const input = { name: 'Посетитель', phone: '+79990000000', guests: 2, date: '2027-01-03', time: '12:00' };
    for (const email of [undefined, '', 'not-email', 'a@example.test,b@example.test', 'a@example.test\r\nBcc:b@example.test']) {
      const result = await post('/api/bookings', { ...input, email });
      assert.equal(result.status, 422);
      assert.ok(result.body.error.fields.email);
    }
  });
  await t.test('ошибки JSON, размера, параметров и API остаются JSON', async () => {
    const malformed = await request('/api/reviews', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    });
    assert.equal(malformed.status, 400);
    const tooLarge = await post('/api/reviews', { name: 'Посетитель', text: 'я'.repeat(40000) });
    assert.equal(tooLarge.status, 413);
    assert.equal((await request('/api/bookings/calendar?month=2026-13')).status, 400);
    assert.equal((await request('/api/menu?category=unknown')).status, 400);
    assert.equal((await request('/api/unknown')).status, 404);
  });
  await t.test('SPA fallback и отсутствие ресурсов обрабатываются отдельно', async () => {
    for (const pathname of ['/', '/menu', '/booking', '/events', '/contacts']) {
      const response = await fetch(running.url + pathname);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(await response.text(), /Кофе и Книги/);
    }
    assert.equal((await request('/assets/missing.js')).status, 404);
    assert.equal((await request('/.env')).status, 404);
    const head = await fetch(running.url + '/menu', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
  });
});

test('хранилище без конфигурации не принимает записи', async () => {
  const storage = await createStorage();
  assert.equal(storage.state, 'not_configured');
  assert.equal(await storage.check(), 'not_configured');
  await assert.rejects(storage.insert('reviews', { name: 'Посетитель' }), { status: 503 });
  await assert.rejects(storage.readReviews(), { status: 503 });
  await storage.close();
});

test('некорректная конфигурация MongoDB не считается доступной базой', async () => {
  const storage = await createStorage({ mongoUri: 'invalid-uri', databaseName: 'unavailable' });
  assert.equal(storage.state, 'unavailable');
  assert.equal(await storage.check(), 'unavailable');
  await assert.rejects(storage.insert('reviews', {}), { status: 503 });
  await storage.close();
});

test('сервер отклоняет некорректный порт до открытия соединений', async () => {
  await assert.rejects(startServer({ port: -1 }), /HOST и PORT/);
});
