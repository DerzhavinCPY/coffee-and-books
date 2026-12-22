import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBooking, getCalendar } from '../../server/index.mjs';

const fields = { date: '2028-02-29', time: '23:59', guests: 2, name: 'Посетитель', phone: '+7 (999) 000-00-00' };

test('бронь сохраняет исходные поля без вымышленного ограничения вместимости', () => {
  assert.deepEqual(validateBooking({ ...fields, extra: true }), fields);
  assert.equal(validateBooking({ ...fields, guests: 200 }).guests, 200);
});
test('проверяются существующая дата, время, число гостей, имя и телефон', () => {
  for (const change of [
    { date: '2027-02-29' }, { date: '2028-04-31' }, { date: '0000-01-01' },
    { time: '24:00' }, { guests: 0 }, { guests: 1.5 }, { guests: '2' },
    { name: [] }, { phone: 'не телефон' },
  ]) assert.throws(() => validateBooking({ ...fields, ...change }), { status: 422 });
  assert.throws(() => validateBooking(null), { status: 422 });
});
test('календарь не назначает доступность при неизвестной вместимости', () => {
  assert.deepEqual(getCalendar('2026-12'), { month: '2026-12', days: [], availabilityKnown: false });
  for (const value of [null, '2026-00', '2026-13', '0000-01']) {
    assert.throws(() => getCalendar(value), { status: 400 });
  }
});
