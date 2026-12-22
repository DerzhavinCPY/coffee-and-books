import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startServer } from '../index.mjs';

function databaseFromUri(uri = '') {
  const path = /^mongodb(?:\+srv)?:\/\/[^/]*\/([^?]*)/.exec(uri)?.[1];
  if (!path) return '';
  try { return decodeURIComponent(path); } catch { return ''; }
}

function assertDedicatedDatabase(databaseName, workingName = '', workingUri = '') {
  assert.match(databaseName, /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/, 'Имя тестовой базы содержит недопустимые символы.');
  assert.match(databaseName, /(^|[_-])test([_-]|$)/i, 'В имени отдельной базы нужен сегмент test.');
  assert.ok(!['admin', 'config', 'local'].includes(databaseName.toLowerCase()), 'Системная база недопустима.');
  for (const working of [workingName, databaseFromUri(workingUri)]) {
    if (working) assert.notEqual(databaseName, working, 'Тестовая и рабочая базы должны различаться.');
  }
}

test('защита отдельной тестовой базы проверяется до подключения', () => {
  assert.doesNotThrow(() => assertDedicatedDatabase('coffee_test', 'coffee', 'mongodb://localhost/coffee'));
  for (const name of ['coffee', 'admin', 'config', 'local', 'coffee_test.bad']) {
    assert.throws(() => assertDedicatedDatabase(name));
  }
  assert.throws(() => assertDedicatedDatabase('coffee_test', 'coffee_test'));
  assert.throws(() => assertDedicatedDatabase('coffee_test', '', 'mongodb://localhost/coffee_test'));
});

const mongoUri = process.env.TEST_MONGODB_URI?.trim();
const databaseName = process.env.TEST_MONGODB_DATABASE?.trim();

test('настоящая MongoDB: отзыв, бронь, обращение, регистрация и состояние подтверждения', {
  skip: mongoUri && databaseName ? false : 'Нужны отдельные TEST_MONGODB_URI и TEST_MONGODB_DATABASE.',
  timeout: 45000,
}, async t => {
  const previousSmtpHost = process.env.SMTP_HOST;
  process.env.SMTP_HOST = '';
  t.after(() => {
    if (previousSmtpHost === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = previousSmtpHost;
  });
  assertDedicatedDatabase(databaseName, process.env.MONGODB_DATABASE, process.env.MONGODB_URI);
  const { MongoClient, ObjectId } = await import('mongodb');
  const runId = randomUUID();
  const runName = 'Проверка ' + runId;
  const created = new Map();
  const bookingIds = new Set();
  let client;
  let database;
  let running;

  function remember(collection, id, owner) {
    created.set(collection + '/' + id, { collection, id: new ObjectId(id), owner });
    if (collection === 'bookingRequests') bookingIds.add(id.toString());
  }

  async function mark(collection, id, owner) {
    remember(collection, id, owner);
    const filter = { _id: new ObjectId(id), ...owner };
    const result = await database.collection(collection).updateOne(filter, {
      $set: { integrationTestRun: runId },
    });
    assert.equal(result.matchedCount, 1, 'Найден только документ этой проверки.');
    return database.collection(collection).findOne({ ...filter, integrationTestRun: runId });
  }

  t.after(async () => {
    const failures = [];
    try { await running?.close(); }
    catch { failures.push('Не удалось закрыть тестовый HTTP-сервер.'); }
    if (database) {
      try {
        for (const collection of ['reviews', 'bookingRequests', 'feedback', 'eventRegistrations']) {
          const records = await database.collection(collection).find(
            { name: runName }, { projection: { _id: 1 } },
          ).toArray();
          for (const record of records) remember(collection, record._id.toString(), { name: runName });
        }
        for (const bookingId of bookingIds) {
          const attempts = await database.collection('notificationAttempts').find(
            { bookingId }, { projection: { _id: 1 } },
          ).toArray();
          for (const attempt of attempts) remember('notificationAttempts', attempt._id.toString(), { bookingId });
        }
      } catch {
        failures.push('Не удалось проверить точный список документов этой проверки.');
      }
      const entries = [...created.values()].sort((a, b) =>
        Number(b.collection === 'notificationAttempts') - Number(a.collection === 'notificationAttempts'));
      for (const entry of entries) {
        try {
          const result = await database.collection(entry.collection).deleteOne({
            _id: entry.id, ...entry.owner,
          });
          assert.equal(result.deletedCount, 1);
        } catch {
          failures.push('Не удалён тестовый документ ' + entry.collection + '/' + entry.id.toString());
        }
      }
    }
    try { await client?.close(); }
    catch { failures.push('Не удалось закрыть соединение проверки.'); }
    assert.equal(failures.length, 0, failures.join('\n'));
  });

  try {
    client = new MongoClient(mongoUri, {
      serverSelectionTimeoutMS: 2000, connectTimeoutMS: 2000, socketTimeoutMS: 2000,
    });
    await client.connect();
    database = client.db(databaseName);
    await database.command({ ping: 1 });
  } catch {
    throw new Error('Не удалось подключиться к явно заданной тестовой MongoDB.');
  }
  running = await startServer({ host: '127.0.0.1', port: 0, mongoUri, databaseName });
  const health = await fetch(running.url + '/api/health').then(response => response.json());
  assert.equal(health.data.database, 'ready');

  async function post(pathname, input) {
    const response = await fetch(running.url + pathname, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      signal: AbortSignal.timeout(5000),
    });
    const payload = await response.json();
    assert.equal(response.status, 201);
    assert.equal(payload.meta.storage, 'ready');
    assert.equal(typeof payload.data.id, 'string');
    return payload;
  }

  const review = await post('/api/reviews', { name: runName, text: 'Текст проверки ' + runId });
  assert.equal(review.data.status, 'saved');
  const storedReview = await mark('reviews', review.data.id, { name: runName });
  assert.equal(storedReview.text, 'Текст проверки ' + runId);
  assert.ok(Number.isFinite(Date.parse(storedReview.createdAt)));
  const reviews = await fetch(running.url + '/api/reviews').then(response => response.json());
  const publicReview = reviews.data.items.find(item => item.id === review.data.id);
  assert.equal(publicReview?.text, storedReview.text);
  assert.equal(Object.hasOwn(publicReview, 'integrationTestRun'), false);

  const legacyBooking = {
    _id: new ObjectId(), name: runName, email: 'legacy@example.test', phone: '+79990000000',
    date: '2099-01-01', time: '12:00', guests: 2, status: 'requested',
    createdAt: '2026-01-01T10:00:00.000Z', integrationTestRun: runId,
  };
  await database.collection('bookingRequests').insertOne(legacyBooking);
  remember('bookingRequests', legacyBooking._id.toString(), { name: runName });

  const booking = await post('/api/bookings', {
    name: runName, phone: '+79990000000', email: 'integration@example.test', date: '2099-01-02', time: '12:00', guests: 2,
  });
  assert.equal(booking.data.status, 'confirmed');
  assert.equal(booking.data.confirmation.status, 'not_configured');
  assert.equal(booking.meta.confirmationTracking, 'saved');
  const storedBooking = await mark('bookingRequests', booking.data.id, { name: runName });
  assert.equal(storedBooking.guests, 2);
  assert.equal(storedBooking.email, 'integration@example.test');
  assert.equal(storedBooking.date, '2099-01-02');
  assert.equal(storedBooking.time, '12:00');
  assert.equal(storedBooking.status, 'confirmed');
  const unchangedLegacyBooking = await database.collection('bookingRequests').findOne({ _id: legacyBooking._id });
  assert.deepEqual(unchangedLegacyBooking, legacyBooking);
  const attempts = await database.collection('notificationAttempts').find({ bookingId: booking.data.id }).toArray();
  assert.equal(attempts.length, 1);
  const attempt = await mark('notificationAttempts', attempts[0]._id.toString(), { bookingId: booking.data.id });
  assert.equal(attempt.status, 'not_configured');
  assert.ok(Number.isFinite(Date.parse(attempt.createdAt)));

  const feedback = await post('/api/feedback', {
    name: runName, contact: 'integration@example.test', message: 'Вопрос проверки ' + runId,
  });
  assert.equal(feedback.data.status, 'saved');
  const storedFeedback = await mark('feedback', feedback.data.id, { name: runName });
  assert.equal(storedFeedback.contact, 'integration@example.test');
  assert.equal(storedFeedback.message, 'Вопрос проверки ' + runId);

  const registration = await post('/api/events/author-evening-2026-12-24/registrations', {
    name: runName, phone: '+79990000000',
  });
  assert.equal(registration.data.status, 'saved');
  const storedRegistration = await mark('eventRegistrations', registration.data.id, { name: runName });
  assert.equal(storedRegistration.eventId, 'author-evening-2026-12-24');
  assert.equal(storedRegistration.phone, '+79990000000');
  assert.ok(Number.isFinite(Date.parse(storedRegistration.createdAt)));
  const closed = await fetch(running.url + '/api/events/readers-meeting-2026-12-19/registrations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: runName, phone: '+79990000000' }),
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(closed.status, 409);
  assert.equal((await closed.json()).error.code, 'REGISTRATION_CLOSED');
  assert.equal(await database.collection('eventRegistrations').countDocuments({ name: runName }), 1);
});
