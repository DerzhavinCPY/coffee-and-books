import React, { useState } from 'react';
import { API_PATHS } from '../../../platform/contracts/index.mjs';
import { useApi, useSubmission } from '../../../platform/client/hooks.jsx';
import { FormField, FormResult, Icon, LoadState, PageHeading } from '../../../platform/client/ui.jsx';
import { calendarCells, shiftMonth, bookingFeedback } from './calendar.mjs';
import './reservations.css';

function initialMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function BookingPage() {
  const [month, setMonth] = useState(initialMonth);
  const [date, setDate] = useState('');
  const calendar = useApi(`${API_PATHS.calendar}?month=${month}`);
  const submission = useSubmission();
  const fields = submission.error?.fields || {};
  const feedback = bookingFeedback(submission.result, submission.meta);
  const cells = calendarCells(month);
  const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`));
  async function send(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await submission.submit(API_PATHS.bookings, {
      date: form.get('date'), time: form.get('time'), guests: Number(form.get('guests')),
      name: form.get('name').trim(), phone: form.get('phone').trim(), email: form.get('email').trim(),
    });
  }
  return <div className="container booking-page"><PageHeading eyebrow="Оставьте время для встречи" title="Столик для вашей истории">Выберите дату и оставьте заявку на бронирование.</PageHeading><div className="booking-layout section"><aside className="booking-aside"><div className="booking-aside-top"><Icon name="calendar" size={32} /><h2>Планируйте<br /><em>приятные паузы.</em></h2><p>Книга, чашка кофе и неспешный разговор. Начните с удобной даты.</p></div><div className="calendar-panel"><div className="calendar-heading"><button type="button" className="icon-button" aria-label="Предыдущий месяц" onClick={() => setMonth(value => shiftMonth(value, -1))}><Icon name="chevron" className="turn-back" size={17} /></button><h3>{monthLabel}</h3><button type="button" className="icon-button" aria-label="Следующий месяц" onClick={() => setMonth(value => shiftMonth(value, 1))}><Icon name="chevron" size={17} /></button></div><div className="calendar-weekdays">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <span key={day}>{day}</span>)}</div><div className="calendar-days">{cells.map((day, i) => day ? <button type="button" key={day} aria-label={`Выбрать ${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))}`} aria-pressed={date === day} className={date === day ? 'is-selected' : ''} onClick={() => setDate(day)}>{Number(day.slice(-2))}</button> : <span key={`empty-${i}`} />)}</div><LoadState loading={calendar.loading} error={calendar.error} retry={calendar.reload}><p className="calendar-note">{calendar.data?.availabilityKnown ? 'Выберите дату посещения.' : 'Информация о свободных столиках пока недоступна. Выбор даты не подтверждает наличие мест.'}</p></LoadState></div></aside>
      <form className="booking-form form-card" onSubmit={send}><p className="eyebrow">Ваша заявка</p><h2>Когда вас ждать?</h2><div className="form-two-columns"><FormField label="Дата посещения" name="date" type="date" value={date} required onChange={event => { setDate(event.target.value); if (event.target.value) setMonth(event.target.value.slice(0, 7)); }} error={fields.date} /><FormField label="Время" name="time" type="time" required error={fields.time} /></div><FormField label="Количество гостей" type="number" name="guests" min="1" step="1" defaultValue="2" required error={fields.guests} /><FormField label="Ваше имя" name="name" autoComplete="name" required maxLength={120} error={fields.name} /><FormField label="Контактный телефон" type="tel" name="phone" autoComplete="tel" required maxLength={40} error={fields.phone} /><FormField label="Электронная почта" type="email" name="email" autoComplete="email" required maxLength={254} error={fields.email} /><p className="form-note">Письмо подтвердит получение заявки. Наличие свободного столика требует отдельного подтверждения.</p><FormResult error={submission.error} tone={feedback?.warning ? 'warning' : 'success'}>{feedback?.message}</FormResult><button className="button button-primary button-wide" disabled={submission.pending}>{submission.pending ? 'Сохраняем заявку…' : 'Отправить заявку'}<Icon size={18} /></button></form></div></div>;
}
