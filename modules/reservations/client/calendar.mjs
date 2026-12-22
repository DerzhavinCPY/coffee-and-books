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
  if (result?.status !== 'requested') return null;
  if (meta?.confirmationTracking === 'unavailable') {
    return {
      warning: true,
      message: 'Заявка на бронирование сохранена, но записать статус подтверждения не удалось. Доставка сообщения не подтверждена.',
    };
  }
  return { warning: false, message: `Заявка на бронирование сохранена. ${confirmationMessage(result.confirmation?.status)}` };
}

export function confirmationMessage(status) {
  return {
    not_configured: 'Автоматическое подтверждение пока недоступно.',
    pending: 'Подтверждение ожидает отправки.',
    sent: 'Сообщение с подтверждением отправлено.',
    failed: 'Подтверждение отправить не удалось.',
  }[status] || 'Статус автоматического подтверждения пока неизвестен.';
}
