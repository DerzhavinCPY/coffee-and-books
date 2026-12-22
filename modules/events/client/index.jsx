import React, { useState } from 'react';
import { API_PATHS, registrationPath } from '../../../platform/contracts/index.mjs';
import { useApi, useSubmission } from '../../../platform/client/hooks.jsx';
import { safeUrl } from '../../../platform/client/http.mjs';
import { EmptyState, FormField, FormResult, Icon, LoadState, PageHeading, SectionHeading } from '../../../platform/client/ui.jsx';
import meeting from '../assets/literary-meeting.webp';
import './events.css';

const eventTypeLabels = { 'author-meeting': 'Встреча с автором', 'book-club': 'Книжный клуб', workshop: 'Мастер-класс', literary: 'Литературное событие' };

function EventPhotos({ photos = [], title }) {
  const images = photos.map(photo => {
    const url = safeUrl(typeof photo === 'string' ? photo : photo?.asset === 'literary-meeting' ? meeting : photo?.url);
    return url ? { url, alt: photo?.alt || `Фотоотчёт: ${title}`, caption: photo?.caption } : null;
  }).filter(Boolean);
  return images.length ? <div className="event-photos">{images.map((photo, i) => <figure key={i}><img src={photo.url} alt={photo.alt} loading="lazy" />{photo.caption && <figcaption>{photo.caption}</figcaption>}</figure>)}</div> : null;
}

function EventRegistration({ event, close }) {
  const submission = useSubmission();
  async function send(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await submission.submit(registrationPath(event.id), { name: form.get('name').trim(), phone: form.get('phone').trim() });
  }
  return <section className="event-registration form-card" aria-label={`Регистрация: ${event.title}`}><div className="registration-heading"><div><p className="eyebrow">До встречи</p><h3>{event.title}</h3></div><button className="icon-button" onClick={close} aria-label="Закрыть форму регистрации"><Icon name="close" /></button></div><form onSubmit={send}><div className="form-two-columns"><FormField label="Ваше имя" name="name" autoComplete="name" required maxLength={120} error={submission.error?.fields?.name} /><FormField label="Контактный телефон" name="phone" type="tel" autoComplete="tel" required maxLength={40} error={submission.error?.fields?.phone} /></div><FormResult error={submission.error}>{submission.result?.status === 'saved' ? 'Ваша регистрация сохранена.' : null}</FormResult><button className="button button-primary" disabled={submission.pending || submission.result?.status === 'saved'}>{submission.pending ? 'Сохраняем…' : submission.result?.status === 'saved' ? 'Регистрация сохранена' : 'Зарегистрироваться'}<Icon size={18} /></button></form></section>;
}

function EventCard({ event, upcoming, register }) {
  const date = event.date && /^\d{4}-\d{2}-\d{2}$/.test(event.date) ? new Date(`${event.date}T12:00:00Z`) : null;
  return <article className="event-card"><div className="event-date"><Icon name="calendar" size={22} />{date && !Number.isNaN(date.valueOf()) ? <><strong>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', timeZone: 'UTC' }).format(date)}</strong><span>{new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' }).format(date)}</span><small>{date.getUTCFullYear()}</small></> : <span>Дата<br />уточняется</span>}</div><div className="event-card-copy">{event.type && <p className="eyebrow">{eventTypeLabels[event.type] || 'Литературное событие'}</p>}<h3>{event.title}</h3>{event.description && <p>{event.description}</p>}<div className="event-details">{event.time && <span><Icon name="clock" size={15} />{event.time}</span>}{event.venue && <span><Icon name="pin" size={15} />{event.venue}</span>}</div>{upcoming && event.registrationOpen && <button className="text-link" onClick={() => register(event)}>Зарегистрироваться <Icon size={17} /></button>}<EventPhotos photos={event.photos || []} title={event.title} /></div></article>;
}

export function EventsPage() {
  const state = useApi(API_PATHS.events);
  const [selected, setSelected] = useState(null);
  const data = state.data;
  return <div className="events-page"><div className="container"><PageHeading eyebrow="Объединённые историями" title="Встречаемся между строк">Литературные встречи, книжные клубы и мастер-классы.</PageHeading><div className="events-banner"><img src={meeting} alt="Люди беседуют в пространстве с книжными полками" width="1600" height="1200" /><div><Icon name="book" size={32} /><p>У хороших книг<br /><em>есть продолжение.</em></p><span>В разговорах, идеях и встречах</span></div></div><section className="section"><SectionHeading eyebrow="Афиша" title="Ближайшие события" /><LoadState loading={state.loading} error={state.error} retry={state.reload}>{data?.upcoming?.length ? <div className="event-list">{data.upcoming.map(event => <EventCard key={event.id} event={event} upcoming register={setSelected} />)}</div> : <EmptyState icon="calendar" title="Новые даты пока не объявлены">Подтверждённые события и регистрация появятся в афише.</EmptyState>}</LoadState>{selected && <EventRegistration key={selected.id} event={selected} close={() => setSelected(null)} />}</section>
      {!state.loading && !state.error && data?.undated?.length > 0 && <section className="section section-topless"><SectionHeading eyebrow="Материалы о встречах" title="Литературный календарь"><p>Даты, актуальность и площадки этих событий требуют уточнения. Регистрация пока не открыта.</p></SectionHeading><div className="event-list">{data.undated.map(event => <EventCard key={event.id} event={event} />)}</div></section>}
      {!state.loading && !state.error && <section className="section section-topless"><SectionHeading eyebrow="Сохраняем воспоминания" title="Архив событий" />{data?.past?.length ? <div className="event-list">{data.past.map(event => <EventCard key={event.id} event={event} />)}</div> : <EmptyState title="Фотоотчёты пока не опубликованы">Здесь появятся материалы прошедших встреч.</EmptyState>}</section>}
    </div></div>;
}
