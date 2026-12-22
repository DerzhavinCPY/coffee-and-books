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

test('Статус отправки письма не обещает его доставку', () => {
  assert.match(confirmationMessage('sent'), /Письмо с подтверждением бронирования отправлено/);
  assert.match(confirmationMessage('sent'), /не гарантирует доставку письма/);
  assert.match(confirmationMessage('not_configured'), /недоступна/);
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
  const result = { status: 'confirmed', confirmation: { status: 'sent' } };
  const feedback = bookingFeedback(result, { confirmationTracking: 'unavailable' });
  assert.equal(feedback.warning, true);
  assert.match(feedback.message, /^Бронирование подтверждено\./);
  assert.match(feedback.message, /Записать статус отправки письма не удалось/);
  assert.match(feedback.message, /Доставка письма не подтверждена/);
  assert.doesNotMatch(feedback.message, /Письмо с подтверждением бронирования отправлено/);
  assert.equal(bookingFeedback(result, { confirmationTracking: 'saved' }).warning, false);
  assert.equal(bookingFeedback(null, null), null);
});

test('Подтверждённая бронь сохраняет смысл при любом статусе письма, старая заявка не становится бронью', () => {
  for (const status of ['sent', 'failed', 'pending', 'not_configured', undefined]) {
    const feedback = bookingFeedback({ status: 'confirmed', confirmation: { status } });
    assert.match(feedback.message, /^Бронирование подтверждено\./);
    assert.doesNotMatch(feedback.message, /ручн|свободного столика|отдельного подтверждения/);
  }
  const oldRequest = bookingFeedback({ status: 'requested', confirmation: { status: 'not_configured' } });
  assert.match(oldRequest.message, /^Заявка на бронирование сохранена\./);
  assert.doesNotMatch(oldRequest.message, /Бронирование подтверждено/);
  assert.equal(bookingFeedback({ status: 'saved' }), null);
});
