import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRegistration, registerForEvent } from '../../server/index.mjs';

test('регистрация проверяет имя и телефон без лишних полей', () => {
  assert.deepEqual(validateRegistration({ name: 'Посетитель', phone: '+79990000000', email: 'unused' }), {
    name: 'Посетитель', phone: '+79990000000',
  });
  assert.throws(() => validateRegistration({ name: '', phone: [] }), { status: 422 });
});
test('неизвестное событие и закрытая архивная встреча отклоняются до записи', async () => {
  const fields = { name: 'Посетитель', phone: '+79990000000' };
  await assert.rejects(registerForEvent('unknown', fields, null), { status: 404 });
  await assert.rejects(registerForEvent('readers-meeting-2026-12-19', fields, null), { status: 409 });
});
