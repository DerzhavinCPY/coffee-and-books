import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRegistration, registerForEvent, getEvents } from '../../server/index.mjs';

test('регистрация проверяет имя и телефон без лишних полей', () => {
  assert.deepEqual(validateRegistration({ name: 'Посетитель', phone: '+79990000000', email: 'unused' }), {
    name: 'Посетитель', phone: '+79990000000',
  });
  assert.throws(() => validateRegistration({ name: '', phone: [] }), { status: 422 });
});
test('неизвестные даты не превращают анонсы в открытую программу', async () => {
  const events = getEvents();
  assert.equal(events.undated.length, 8);
  assert.ok(events.undated.every(item => !item.date && !item.registrationOpen));
  const fields = { name: 'Посетитель', phone: '+79990000000' };
  await assert.rejects(registerForEvent('unknown', fields, null), { status: 404 });
  await assert.rejects(registerForEvent(events.undated[0].id, fields, null), { status: 409 });
});
