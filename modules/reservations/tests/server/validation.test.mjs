import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBooking, getCalendar, createBooking } from '../../server/index.mjs';
import { emailField } from '../../../../platform/server/index.mjs';

const fields = {
  date: '2028-02-29', time: '23:59', guests: 2, name: 'Посетитель',
  phone: '+7 (999) 000-00-00', email: 'visitor@example.test',
};

test('бронь сохраняет исходные поля без вымышленного ограничения вместимости', () => {
  assert.deepEqual(validateBooking({ ...fields, extra: true }), fields);
  assert.equal(validateBooking({ ...fields, guests: 200 }).guests, 200);
});
test('проверяются существующая дата, время, число гостей, имя и телефон', () => {
  for (const change of [
    { date: '2027-02-29' }, { date: '2028-04-31' }, { date: '0000-01-01' },
    { time: '24:00' }, { guests: 0 }, { guests: 1.5 }, { guests: '2' },
    { name: [] }, { phone: 'не телефон' }, { email: undefined }, { email: 'visitor' },
  ]) assert.throws(() => validateBooking({ ...fields, ...change }), { status: 422 });
  assert.throws(() => validateBooking(null), { status: 422 });
});

test('email проверяет единственный адрес, структуру домена, CRLF и ограничения длины', () => {
  assert.equal(emailField(' Visitor+booking@EXAMPLE.TEST '), 'Visitor+booking@example.test');
  assert.equal(emailField('visitor@пример.рф'), 'visitor@xn--e1afmkfd.xn--p1ai');
  const longest = 'a'.repeat(64) + '@' + ['b'.repeat(63), 'c'.repeat(63), 'd'.repeat(61)].join('.');
  assert.equal(longest.length, 254);
  assert.equal(emailField(longest), longest);
  for (const value of [
    null, [], {}, '', ' ', 'a@localhost', 'a@b.123', 'a@@example.test', '.a@example.test',
    'a.@example.test', 'a..b@example.test', 'a b@example.test', 'a@-example.test', 'a@example-.test',
    'a@example..test', 'a@' + 'b'.repeat(64) + '.test', 'a'.repeat(65) + '@example.test', longest + 'd',
    'Visitor <a@example.test>', 'a@example.test,b@example.test', 'a@example.test; b@example.test',
    'a@example.test\r\nBcc: other@example.test', 'a@example.test\n', 'a@example.test/path',
    'a@example.test?x', 'a@example.test#x', 'a@example.test:25', 'a@[127.0.0.1]',
  ]) assert.throws(() => emailField(value));
});

test('новая бронь автоматически подтверждается и сохраняется до отправки письма', async () => {
  const writes = [];
  let delivered;
  const result = await createBooking({ ...fields, extra: true, status: 'requested' }, {
    async insert(collection, document) {
      writes.push({ collection, document });
      return collection === 'bookingRequests' ? 'saved-booking-id' : 'attempt-id';
    },
  }, {
    async confirm(booking) {
      assert.equal(writes[0].collection, 'bookingRequests');
      assert.equal(writes[0].document.email, fields.email);
      delivered = booking;
      return { status: 'sent' };
    },
  });
  assert.deepEqual(delivered, { ...fields, bookingId: 'saved-booking-id' });
  assert.equal(writes[0].document.extra, undefined);
  assert.equal(writes[0].document.status, 'confirmed');
  assert.ok(Number.isFinite(Date.parse(writes[0].document.createdAt)));
  assert.equal(writes[1].collection, 'notificationAttempts');
  assert.deepEqual(result, {
    data: { id: 'saved-booking-id', status: 'confirmed', confirmation: { status: 'sent' } },
    meta: { confirmationTracking: 'saved' },
  });
});

test('ошибка сохранения и неверный email не вызывают подтверждение', async () => {
  let sent = 0;
  let writes = 0;
  const adapter = { async confirm() { sent++; return { status: 'sent' }; } };
  const storage = { async insert() { writes++; throw new Error('База недоступна'); } };
  await assert.rejects(createBooking({ ...fields, email: '' }, storage, adapter), { status: 422 });
  assert.equal(writes, 0);
  await assert.rejects(createBooking(fields, storage, adapter), /База недоступна/);
  assert.equal(sent, 0);
});

test('сбой SMTP не отменяет подтверждённую бронь', async () => {
  const writes = [];
  const result = await createBooking(fields, {
    async insert(collection, document) { writes.push({ collection, document }); return 'saved-id'; },
  }, { async confirm() { throw new Error('SMTP недоступен'); } });
  assert.equal(result.data.status, 'confirmed');
  assert.equal(result.data.confirmation.status, 'failed');
  assert.equal(writes[0].document.email, fields.email);
  assert.equal(writes[0].document.status, 'confirmed');
  assert.equal(writes[1].document.status, 'failed');
});
test('календарь не назначает доступность при неизвестной вместимости', () => {
  assert.deepEqual(getCalendar('2026-12'), { month: '2026-12', days: [], availabilityKnown: false });
  for (const value of [null, '2026-00', '2026-13', '0000-01']) {
    assert.throws(() => getCalendar(value), { status: 400 });
  }
});
