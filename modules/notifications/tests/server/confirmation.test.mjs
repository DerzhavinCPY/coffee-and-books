import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfirmationAdapter, confirmBooking } from '../../server/index.mjs';

const booking = {
  bookingId: 'booking-id', date: '2027-01-03', time: '12:00', guests: 2,
  name: 'Посетитель', phone: '+79990000000', email: 'visitor@example.test',
};
const smtp = {
  SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_SECURE: 'true',
  SMTP_USER: 'sender@example.test', SMTP_PASS: 'transport-test-password',
};
const storage = { async insert() { return 'attempt-id'; } };

test('неподключённый провайдер не сообщает об отправке', async () => {
  for (const key of Object.keys(smtp)) {
    let called = false;
    const adapter = createConfirmationAdapter({
      env: { ...smtp, [key]: '' }, transportFactory() { called = true; },
    });
    assert.deepEqual(await adapter.confirm(booking), { status: 'not_configured' });
    assert.deepEqual(await adapter.verify(), { status: 'not_configured' });
    assert.equal(called, false);
  }
  assert.deepEqual(await createConfirmationAdapter({ env: {} }).confirm(booking), { status: 'not_configured' });
});

test('некорректная SMTP-конфигурация не открывает транспорт', async () => {
  for (const change of [
    { SMTP_PORT: '0' }, { SMTP_PORT: '65536' }, { SMTP_PORT: '465x' },
    { SMTP_SECURE: 'yes' }, { SMTP_HOST: 'smtp.example.test\r\n' + 'other' },
    { SMTP_FROM: 'Sender <sender@example.test>' }, { SMTP_FROM: 'a@example.test,b@example.test' },
  ]) {
    let called = false;
    const adapter = createConfirmationAdapter({
      env: { ...smtp, ...change }, transportFactory() { called = true; },
    });
    assert.deepEqual(await adapter.verify(), { status: 'failed' });
    assert.deepEqual(await adapter.confirm(booking), { status: 'failed' });
    assert.equal(called, false);
  }
});

test('проверка SMTP выполняет verify без отправки письма и сохраняет TLS-настройки', async () => {
  for (const secure of [true, false]) {
    let sent = 0;
    let options;
    const adapter = createConfirmationAdapter({
      env: { ...smtp, SMTP_SECURE: String(secure), SMTP_PORT: secure ? '465' : '587' },
      transportFactory(settings) {
        options = settings;
        return { async verify() { return true; }, async sendMail() { sent++; } };
      },
    });
    assert.deepEqual(await adapter.verify(), { status: 'ready' });
    assert.equal(sent, 0);
    assert.equal(options.secure, secure);
    assert.equal(options.requireTLS, !secure);
    assert.equal(options.port, secure ? 465 : 587);
    assert.equal(options.logger, false);
    assert.equal(options.debug, false);
    assert.equal(options.disableFileAccess, true);
    assert.equal(options.disableUrlAccess, true);
    assert.equal(options.tls?.rejectUnauthorized, undefined);
  }
});

test('письмо одному посетителю содержит данные заявки и получает sent только после SMTP accepted', async () => {
  let message;
  const adapter = createConfirmationAdapter({
    env: smtp,
    transportFactory: async () => ({
      async sendMail(mail) { message = mail; return { accepted: [booking.email], rejected: [] }; },
    }),
  });
  assert.deepEqual(await adapter.confirm(booking), { status: 'sent' });
  assert.equal(message.from, smtp.SMTP_USER);
  assert.deepEqual(message.to, { address: booking.email });
  assert.deepEqual(message.envelope, { from: smtp.SMTP_USER, to: [booking.email] });
  assert.equal(message.cc, undefined);
  assert.equal(message.bcc, undefined);
  for (const value of [booking.bookingId, booking.name, booking.date, booking.time, String(booking.guests)]) {
    assert.ok(message.text.includes(value));
  }
  assert.match(message.subject, /Бронирование подтверждено/);
  assert.match(message.text, /Ваше бронирование подтверждено/);
  assert.match(message.text, /Номер брони:/);
  assert.doesNotMatch(message.text, /пока не подтверждено|ручного подтверждения|получили вашу заявку/);
  assert.equal(message.html, undefined);
});

test('явный SMTP_FROM заменяет логин только в адресе отправителя', async () => {
  let message;
  const adapter = createConfirmationAdapter({
    env: { ...smtp, SMTP_FROM: 'booking@example.test' },
    transportFactory: () => ({ async sendMail(mail) { message = mail; return { accepted: [booking.email] }; } }),
  });
  assert.equal((await adapter.confirm(booking)).status, 'sent');
  assert.equal(message.from, 'booking@example.test');
  assert.deepEqual(message.envelope.to, [booking.email]);
});

test('пустой accepted, другой получатель или отклонённый адрес не считаются отправкой', async () => {
  for (const result of [
    undefined, {}, { accepted: [] }, { accepted: ['other@example.test'] },
    { accepted: [booking.email], rejected: [booking.email] }, { accepted: true },
  ]) {
    const adapter = createConfirmationAdapter({
      env: smtp, transportFactory: () => ({ async sendMail() { return result; } }),
    });
    assert.deepEqual(await adapter.confirm(booking), { status: 'failed' });
  }
});

test('ошибка SMTP или создания транспорта даёт failed без подробностей провайдера', async () => {
  const error = new Error('Ошибка транспорта с внутренними настройками');
  for (const transportFactory of [
    () => { throw error; },
    () => ({ async verify() { throw error; }, async sendMail() { throw error; } }),
  ]) {
    const adapter = createConfirmationAdapter({ env: smtp, transportFactory });
    assert.deepEqual(await adapter.verify(), { status: 'failed' });
    assert.deepEqual(await adapter.confirm(booking), { status: 'failed' });
  }
});

test('некорректные данные письма отклоняются до создания транспорта', async () => {
  for (const change of [{ email: 'a@example.test,b@example.test' }, { email: 'a@example.test\r\nBcc:x@example.test' },
    { date: '2027-02-29' }, { time: '24:00' }, { guests: 0 }, { name: '' }, { bookingId: '' }]) {
    let called = false;
    const adapter = createConfirmationAdapter({
      env: smtp, transportFactory() { called = true; },
    });
    assert.deepEqual(await adapter.confirm({ ...booking, ...change }), { status: 'failed' });
    assert.equal(called, false);
  }
});

test('ошибка учёта не скрывает факт отсутствия отправки', async () => {
  const unavailableStorage = { async insert() { throw new Error('Недоступно'); } };
  const result = await confirmBooking('booking-id', booking, unavailableStorage, createConfirmationAdapter({ env: {} }));
  assert.deepEqual(result, { confirmation: { status: 'not_configured' }, recorded: false });
});

test('неожиданный ответ или ошибка адаптера дают failed', async () => {
  for (const adapter of [{ async confirm() { return {}; } }, { async confirm() { throw new Error(); } }]) {
    const result = await confirmBooking('booking-id', booking, storage, adapter);
    assert.equal(result.confirmation.status, 'failed');
    assert.equal(result.recorded, true);
  }
});

test('учёт сохраняет только статус, ID и время; ответ не раскрывает данные транспорта', async () => {
  let document;
  let received;
  const result = await confirmBooking('saved-booking-id', booking, {
    async insert(collection, data) { assert.equal(collection, 'notificationAttempts'); document = data; },
  }, {
    async confirm(data) { received = data; return { status: 'sent', providerData: 'internal' }; },
  });
  assert.deepEqual(received, { ...booking, bookingId: 'saved-booking-id' });
  assert.deepEqual(result, { confirmation: { status: 'sent' }, recorded: true });
  assert.equal(document.bookingId, 'saved-booking-id');
  assert.equal(document.status, 'sent');
  assert.ok(Number.isFinite(Date.parse(document.createdAt)));
  assert.deepEqual(Object.keys(document).sort(), ['bookingId', 'createdAt', 'status']);
});

test('сбой учёта после принятия SMTP не объявляет письмо неотправленным', async () => {
  const result = await confirmBooking('booking-id', booking, {
    async insert() { throw new Error('Недоступно'); },
  }, { async confirm() { return { status: 'sent' }; } });
  assert.deepEqual(result, { confirmation: { status: 'sent' }, recorded: false });
});
