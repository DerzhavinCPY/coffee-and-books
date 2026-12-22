import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfirmationAdapter, confirmBooking } from '../../server/index.mjs';

test('неподключённый провайдер не сообщает об отправке', async () => {
  assert.deepEqual(await createConfirmationAdapter().confirm({}), { status: 'not_configured' });
});
test('ошибка учёта не скрывает факт отсутствия отправки', async () => {
  const storage = { async insert() { throw new Error('Недоступно'); } };
  const result = await confirmBooking('booking-id', '+79990000000', storage);
  assert.deepEqual(result, { confirmation: { status: 'not_configured' }, recorded: false });
});
test('неожиданный ответ или ошибка адаптера дают failed', async () => {
  const storage = { async insert() { return 'attempt-id'; } };
  for (const adapter of [{ async confirm() { return {}; } }, { async confirm() { throw new Error(); } }]) {
    const result = await confirmBooking('booking-id', '+79990000000', storage, adapter);
    assert.equal(result.confirmation.status, 'failed');
    assert.equal(result.recorded, true);
  }
});
