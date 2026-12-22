import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarCells, shiftMonth, confirmationMessage, bookingFeedback } from '../../client/calendar.mjs';

test('Календарь учитывает понедельник, високосный февраль и границы года', () => {
  const leap = calendarCells('2024-02');
  assert.equal(leap.filter(Boolean).length, 29);
  assert.deepEqual(leap.slice(0, 3), [null, null, null]);
  assert.equal(leap.at(-1), '2024-02-29');
  assert.equal(calendarCells('2026-02').filter(Boolean).length, 28);
  assert.equal(calendarCells('2026-06')[0], '2026-06-01');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.deepEqual(calendarCells('2026-13'), []);
});

test('Неотправленное подтверждение не представляется отправленным', () => {
  assert.match(confirmationMessage('sent'), /отправлено/);
  assert.match(confirmationMessage('not_configured'), /недоступно/);
  assert.match(confirmationMessage('failed'), /не удалось/);
  assert.match(confirmationMessage('pending'), /ожидает/);
  assert.match(confirmationMessage(undefined), /неизвестен/);
});

test('Годы до 100 сохраняют век при сдвиге месяца и расчёте календаря', () => {
  assert.equal(shiftMonth('0099-12', 1), '0100-01');
  assert.equal(shiftMonth('0100-01', -1), '0099-12');
  assert.equal(shiftMonth('0000-12', 1), '0001-01');
  const month99 = calendarCells('0099-02');
  assert.equal(month99.filter(Boolean).length, 28);
  assert.equal(month99.findIndex(Boolean), 6);
  assert.equal(month99.at(-1), '0099-02-28');
  const yearZero = calendarCells('0000-02');
  assert.equal(yearZero.filter(Boolean).length, 29);
  assert.equal(yearZero.findIndex(Boolean), 1);
  assert.equal(shiftMonth('0000-01', -1), '0000-01');
  assert.equal(shiftMonth('9999-12', 1), '9999-12');
});

test('Сбой записи статуса подтверждения явно отражается даже при статусе sent', () => {
  const result = { status: 'requested', confirmation: { status: 'sent' } };
  const feedback = bookingFeedback(result, { confirmationTracking: 'unavailable' });
  assert.equal(feedback.warning, true);
  assert.match(feedback.message, /записать статус подтверждения не удалось/);
  assert.match(feedback.message, /Доставка сообщения не подтверждена/);
  assert.doesNotMatch(feedback.message, /Сообщение с подтверждением отправлено/);
  assert.equal(bookingFeedback(result, { confirmationTracking: 'saved' }).warning, false);
  assert.equal(bookingFeedback(null, null), null);
});
