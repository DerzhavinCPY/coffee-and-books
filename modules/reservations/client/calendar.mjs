export function calendarCells(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const [year, part] = month.split('-').map(Number);
  const first = new Date(0);
  first.setUTCFullYear(year, part - 1, 1);
  const offset = (first.getUTCDay() + 6) % 7;
  const last = new Date(0);
  last.setUTCFullYear(year, part, 0);
  const count = last.getUTCDate();
  return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}

export function shiftMonth(month, step) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isInteger(step)) throw new RangeError('Некорректный месяц или сдвиг');
  const [year, part] = month.split('-').map(Number);
  const shifted = Math.max(0, Math.min(9999 * 12 + 11, year * 12 + part - 1 + step));
  return `${String(Math.floor(shifted / 12)).padStart(4, '0')}-${String(shifted % 12 + 1).padStart(2, '0')}`;
}

export function bookingFeedback(result, meta) {
  if (!['confirmed', 'requested'].includes(result?.status)) return null;
  const bookingMessage = result.status === 'confirmed' ? 'Бронирование подтверждено.' : 'Заявка на бронирование сохранена.';
  if (meta?.confirmationTracking === 'unavailable') {
    return {
      warning: true,
      message: `${bookingMessage} Записать статус отправки письма не удалось. Доставка письма не подтверждена.`,
    };
  }
  return { warning: false, message: `${bookingMessage} ${confirmationMessage(result.confirmation?.status)}` };
}

export function confirmationMessage(status) {
  return {
    not_configured: 'Отправка подтверждения по электронной почте пока недоступна.',
    pending: 'Письмо с подтверждением ожидает отправки.',
    sent: 'Письмо с подтверждением бронирования отправлено. Отправка не гарантирует доставку письма.',
    failed: 'Письмо с подтверждением отправить не удалось.',
  }[status] || 'Статус отправки письма пока неизвестен.';
}
